import type { Socket } from 'socket.io'
import type { ZodType } from 'zod'
import type { ClientEvents, ErrorCode, Failure, HostSession, PlayerSession, Reply, ServerEvents } from '../shared/protocol'
import { codeOnlySchema, gameSchema, inputSchema, joinSchema, kickSchema, sessionSchema } from '../shared/schemas'
import type { Config } from './config'
import { lanAddress } from './network'
import type { Player } from './player'
import { KeyedLimiter, TokenBucket } from './rate-limit'
import { Room } from './room'
import { channels, type AppServer, type RoomManager, type SocketData } from './room-manager'

type AppSocket = Socket<ClientEvents, ServerEvents, Record<string, never>, SocketData>

const MESSAGES: Record<ErrorCode, string> = {
  INVALID: 'Ces informations ne sont pas valides.',
  NOT_FOUND: 'Aucune partie ne correspond à ce code. Vérifiez les six chiffres.',
  SESSION_EXPIRED: 'Votre place dans cette partie a expiré.',
  NICKNAME_TAKEN: 'Ce pseudo est déjà pris dans cette partie. Choisissez-en un autre.',
  ROOM_FULL: 'Cette partie est complète.',
  ALREADY_STARTED: 'Cette partie a déjà commencé. Attendez la prochaine manche.',
  GAME_OVER: 'Cette manche est terminée. Attendez que l’animateur en relance une.',
  NO_PLAYERS: 'Il faut au moins un participant connecté pour démarrer.',
  BAD_STATE: 'Cette action n’est plus possible à ce stade de la partie.',
  FORBIDDEN: 'Cette action est réservée à l’animateur.',
  RATE_LIMITED: 'Trop de tentatives. Patientez quelques instants.',
  SERVER_FULL: 'Le serveur a atteint son nombre maximal de parties. Réessayez plus tard.',
  NETWORK: 'Connexion au serveur impossible.',
}

const fail = (error: ErrorCode, message = MESSAGES[error], field?: string): Failure => ({ ok: false, error, message, field })

class Refusal extends Error {
  constructor(readonly failure: Failure) {
    super(failure.message)
  }
}
const refuse = (code: ErrorCode): never => {
  throw new Refusal(fail(code))
}

export function registerHandlers(io: AppServer, manager: RoomManager, config: Config) {
  const creations = new KeyedLimiter(config.createPerIp, config.createPerIp / 600)
  // Seuls les échecs comptent : une classe entière partage souvent une même adresse IP.
  const badCodes = new KeyedLimiter(60, 1)
  const sweeper = setInterval(() => {
    creations.sweep()
    badCodes.sweep()
  }, 60_000)
  sweeper.unref()

  io.on('connection', (socket: AppSocket) => {
    const general = new TokenBucket(30, 5)
    const typing = new TokenBucket(60, 12)

    /**
     * Point de passage unique des messages : limite de débit, validation du
     * contenu, puis réponse. Une exception ne traverse jamais jusqu'au socket.
     */
    function handle<P, R extends object>(
      schema: ZodType<P> | null,
      run: (payload: P) => R | void,
      bucket = general,
    ): (...args: unknown[]) => void {
      return (...args) => {
        const ack = args.at(-1)
        const reply = (value: Reply<object>) => typeof ack === 'function' && ack(value)
        if (!bucket.take()) return void reply(fail('RATE_LIMITED'))
        try {
          let payload = undefined as P
          if (schema) {
            const parsed = schema.safeParse(args[0])
            if (!parsed.success) {
              const issue = parsed.error.issues[0]
              return void reply(fail('INVALID', issue?.message, issue?.path.join('.')))
            }
            payload = parsed.data
          }
          reply({ ok: true, ...(run(payload) ?? {}) })
        } catch (error) {
          if (error instanceof Refusal) return void reply(error.failure)
          console.error('Erreur inattendue pendant le traitement d’un message :', error)
          reply(fail('BAD_STATE'))
        }
      }
    }

    const on = (event: keyof ClientEvents, listener: (...args: unknown[]) => void) =>
      socket.on(event, listener as never)

    function findRoom(code: string): Room {
      if (!badCodes.allows(socket.data.ip)) refuse('RATE_LIMITED')
      const room = manager.rooms.get(code)
      if (!room) {
        badCodes.take(socket.data.ip)
        return refuse('NOT_FOUND')
      }
      return room
    }

    function hostRoom(): Room {
      const room = socket.data.role === 'host' ? manager.rooms.get(socket.data.code!) : undefined
      if (!room || room.hostSocketId !== socket.id) return refuse('FORBIDDEN')
      room.lastActivity = Date.now()
      return room
    }

    function playerContext(): { room: Room; player: Player } {
      const room = socket.data.role === 'player' ? manager.rooms.get(socket.data.code!) : undefined
      const player = room?.players.get(socket.data.playerId!)
      if (!room || !player || player.socketId !== socket.id) return refuse('SESSION_EXPIRED')
      return { room, player }
    }

    /** Une session n'est active que dans un onglet : le plus récent l'emporte. */
    function takeOver(previousId: string | null) {
      if (!previousId || previousId === socket.id) return
      const previous = io.sockets.sockets.get(previousId)
      if (!previous) return
      previous.emit('session:replaced')
      detach(previous)
    }

    function detach(target: AppSocket) {
      for (const channel of target.rooms) if (channel !== target.id) target.leave(channel)
      target.data = { ip: target.data.ip }
    }

    /** Un socket réutilisé pour une autre partie quitte d'abord proprement la précédente. */
    function release() {
      disconnected()
      detach(socket)
    }

    function attachHost(room: Room) {
      takeOver(room.hostSocketId)
      room.hostSocketId = socket.id
      room.hostConnected = true
      room.hostDisconnectedAt = null
      room.lastActivity = Date.now()
      Object.assign(socket.data, { role: 'host', code: room.code })
      socket.join([channels.all(room.code), channels.host(room.code)])
    }

    function attachPlayer(room: Room, player: Player) {
      takeOver(player.socketId)
      player.socketId = socket.id
      player.connected = true
      player.disconnectedAt = null
      player.left = player.gone = false
      Object.assign(socket.data, { role: 'player', code: room.code, playerId: player.id })
      socket.join([channels.all(room.code), channels.players(room.code)])
      if (player.finishMs !== null) socket.join(channels.spectators(room.code))
    }

    const hostSession = (room: Room): HostSession => ({
      state: room.hostState(),
      rows: room.startAt === null ? [] : room.rows(Date.now()),
      lanHost: lanAddress(socket.handshake.headers.host),
    })

    function playerSession(room: Room, player: Player): PlayerSession {
      const racing = room.status === 'running'
      const over = room.status === 'finished'
      const rows = over || racing ? room.rows(Date.now()) : []
      const arrived = player.finishMs !== null
      return {
        id: player.id,
        nickname: player.nickname,
        state: room.state(),
        text: racing && !arrived ? room.text : null,
        typing: racing && !arrived ? player.resume(room.round) : null,
        result: over || (racing && arrived) ? room.resultFor(player, rows) : null,
        rows: over || (arrived && room.settings.liveLeaderboard) ? Room.publicRows(rows) : [],
      }
    }

    socket.on('time:sync', (ack) => {
      if (typeof ack === 'function' && general.take()) ack(Date.now())
    })

    // --- Animateur ---------------------------------------------------------

    on('host:create', handle(gameSchema, ({ text, settings }) => {
      if (!creations.take(socket.data.ip)) refuse('RATE_LIMITED')
      const room = manager.create(text, settings) ?? refuse('SERVER_FULL')
      release()
      attachHost(room)
      return { token: room.hostToken, ...hostSession(room) }
    }))

    on('host:resume', handle(sessionSchema, ({ code, token }) => {
      const room = findRoom(code)
      if (room.hostToken !== token) refuse('FORBIDDEN')
      if (socket.data.code !== code || socket.data.role !== 'host') release()
      attachHost(room)
      manager.publishState(room)
      return hostSession(room)
    }))

    on('host:update', handle(gameSchema, ({ text, settings }) => {
      const room = hostRoom()
      if (room.status !== 'waiting') refuse('BAD_STATE')
      room.configure(text, settings)
      manager.publishState(room, true)
    }))

    on('host:kick', handle(kickSchema, ({ playerId }) => {
      const room = hostRoom()
      const player = room.players.get(playerId) ?? refuse('BAD_STATE')
      const target = player.socketId && io.sockets.sockets.get(player.socketId)
      if (target) {
        target.emit('session:kicked')
        detach(target)
      }
      manager.expel(room, player)
    }))

    on('host:start', handle(null, () => {
      const room = hostRoom()
      if (room.status !== 'waiting') refuse('BAD_STATE')
      if (![...room.players.values()].some((p) => p.connected)) refuse('NO_PLAYERS')
      manager.start(room)
    }))

    on('host:end', handle(null, () => {
      const room = hostRoom()
      if (room.status !== 'running') refuse('BAD_STATE')
      manager.finish(room)
    }))

    on('host:replay', handle(null, () => {
      const room = hostRoom()
      if (room.status !== 'finished') refuse('BAD_STATE')
      manager.reopen(room)
    }))

    on('host:close', handle(null, () => manager.close(hostRoom(), 'host')))

    // --- Participant -------------------------------------------------------

    const assertJoinable = (room: Room) => {
      if (room.status === 'countdown' || room.status === 'running') refuse('ALREADY_STARTED')
      if (room.status !== 'waiting') refuse('GAME_OVER')
      if (room.players.size >= room.capacity) refuse('ROOM_FULL')
    }

    on('room:check', handle(codeOnlySchema, ({ code }) => {
      const room = findRoom(code)
      assertJoinable(room)
      return { title: room.settings.title }
    }))

    on('player:join', handle(joinSchema, ({ code, nickname }) => {
      const room = findRoom(code)
      assertJoinable(room)
      if (room.hasNickname(nickname)) refuse('NICKNAME_TAKEN')
      release()
      const player = room.addPlayer(nickname)
      room.lastActivity = Date.now()
      attachPlayer(room, player)
      manager.publishState(room)
      return { token: player.token, ...playerSession(room, player) }
    }))

    on('player:resume', handle(sessionSchema, ({ code, token }) => {
      const room = findRoom(code)
      const player = room.findByToken(token) ?? refuse('SESSION_EXPIRED')
      if (socket.data.playerId !== player.id) release()
      attachPlayer(room, player)
      manager.publishState(room)
      return playerSession(room, player)
    }))

    on('player:leave', handle(null, () => {
      const { room, player } = playerContext()
      detach(socket)
      player.socketId = null
      manager.removePlayer(room, player)
    }))

    on('player:input', handle(inputSchema, ({ round, from, ops }) => {
      const { room, player } = playerContext()
      // Manche terminée ou relancée entre-temps : rien à rejouer.
      if (room.status !== 'running' || round !== room.round) return { opCount: player.opCount }
      const already = player.finishMs !== null
      const aligned = player.applyOps(from, ops, room.elapsed(Date.now()), room.durationMs ?? Infinity)
      if (!already && player.finishMs !== null) {
        socket.join(channels.spectators(room.code))
        manager.publishResult(room, player)
        manager.finishIfDone(room)
      }
      return { opCount: player.opCount, ...(aligned ? {} : { resync: player.resume(round)! }) }
    }, typing))

    // --- Déconnexion -------------------------------------------------------

    function disconnected() {
      const { role, code, playerId } = socket.data
      const room = code ? manager.rooms.get(code) : undefined
      if (!room) return
      if (role === 'host' && room.hostSocketId === socket.id) {
        room.hostSocketId = null
        room.hostConnected = false
        room.hostDisconnectedAt = Date.now()
      } else if (role === 'player') {
        const player = room.players.get(playerId!)
        if (player?.socketId !== socket.id) return
        player.socketId = null
        player.connected = false
        player.disconnectedAt = Date.now()
      }
      manager.publishState(room)
    }
    socket.on('disconnect', disconnected)
  })

  return () => clearInterval(sweeper)
}
