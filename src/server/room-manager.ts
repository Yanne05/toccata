import { randomInt } from 'node:crypto'
import type { Server } from 'socket.io'
import type { ClientEvents, CloseReason, GameSettings, ServerEvents } from '../shared/protocol'
import type { Config } from './config'
import type { Player } from './player'
import { Room } from './room'

export interface SocketData {
  ip: string
  role?: 'host' | 'player'
  code?: string
  playerId?: string
}
export type AppServer = Server<ClientEvents, ServerEvents, Record<string, never>, SocketData>

interface Timers {
  phase?: NodeJS.Timeout
  text?: NodeJS.Timeout
  board?: NodeJS.Timeout
  state?: NodeJS.Timeout
}

/** Canaux Socket.IO d'une partie. */
export const channels = {
  all: (code: string) => `room:${code}`,
  host: (code: string) => `room:${code}:host`,
  players: (code: string) => `room:${code}:players`,
  /** Participants arrivés, qui suivent la fin de la course. */
  spectators: (code: string) => `room:${code}:spectators`,
}

/** Le texte part vers les navigateurs juste avant le départ, jamais plus tôt. */
const TEXT_LEAD_MS = 600

/** Registre des salles : minuteries, diffusion et nettoyage. */
export class RoomManager {
  readonly rooms = new Map<string, Room>()
  private readonly timers = new Map<string, Timers>()
  private readonly lastRank = new Map<string, string>()
  private readonly sweeper: NodeJS.Timeout

  constructor(
    private readonly io: AppServer,
    private readonly config: Config,
  ) {
    this.sweeper = setInterval(() => this.sweep(), config.sweepIntervalMs)
    this.sweeper.unref()
  }

  create(text: string, settings: GameSettings): Room | null {
    if (this.rooms.size >= this.config.maxRooms) return null
    let code: string
    do code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    while (this.rooms.has(code))
    const room = new Room(code, text, settings, this.config.maxPlayers, Date.now())
    this.rooms.set(code, room)
    this.timers.set(code, {})
    return room
  }

  // --- Diffusion -----------------------------------------------------------

  /** Regroupe les arrivées simultanées d'une classe entière en un seul envoi. */
  publishState(room: Room, immediate = false) {
    const timers = this.timers.get(room.code)
    if (!timers) return
    if (!immediate) {
      timers.state ??= setTimeout(() => this.publishState(room, true), this.config.stateDebounceMs)
      return
    }
    clearTimeout(timers.state)
    timers.state = undefined
    this.io.to(channels.host(room.code)).emit('host:state', room.hostState())
    this.io.to(channels.players(room.code)).emit('room:state', room.state())
  }

  private publishBoard(room: Room) {
    const rows = room.rows(Date.now())
    const { code, round } = room
    this.io.to(channels.host(code)).emit('game:board', { round, rows })
    if (!room.settings.liveLeaderboard) return
    this.io.to(channels.spectators(code)).emit('game:board', { round, rows: Room.publicRows(rows) })
    for (const row of rows) {
      const player = room.players.get(row.id)
      if (!player?.socketId || row.status === 'finished') continue
      const value = `${round}:${row.rank}/${rows.length}`
      if (this.lastRank.get(row.id) === value) continue
      this.lastRank.set(row.id, value)
      this.io.to(player.socketId).emit('game:rank', { round, rank: row.rank, total: rows.length })
    }
  }

  publishResult(room: Room, player: Player) {
    if (!player.socketId) return
    const result = room.resultFor(player, room.rows(Date.now()))
    if (result) this.io.to(player.socketId).emit('player:result', result)
  }

  // --- Cycle de vie --------------------------------------------------------

  start(room: Room) {
    const timers = this.timers.get(room.code)!
    const now = Date.now()
    room.beginCountdown(now + this.config.countdownMs)
    room.lastActivity = now
    this.publishState(room, true)
    timers.text = setTimeout(
      () => this.io.to(channels.players(room.code)).emit('game:text', { round: room.round, text: room.text }),
      Math.max(0, this.config.countdownMs - TEXT_LEAD_MS),
    )
    timers.phase = setTimeout(() => this.run(room), this.config.countdownMs)
  }

  private run(room: Room) {
    const timers = this.timers.get(room.code)!
    room.begin()
    this.publishState(room, true)
    timers.board = setInterval(() => this.publishBoard(room), this.config.boardIntervalMs)
    const limit = room.durationMs === null ? this.config.maxRunMs : room.durationMs + this.config.endGraceMs
    timers.phase = setTimeout(() => this.finish(room), limit)
  }

  finish(room: Room) {
    if (room.status !== 'running') return
    this.clearTimers(room)
    const now = Date.now()
    room.finish(now)
    room.lastActivity = now
    for (const id of room.players.keys()) this.lastRank.delete(id)
    const rows = room.rows(now)
    for (const player of room.players.values()) {
      const result = player.socketId ? room.resultFor(player, rows) : null
      if (result) this.io.to(player.socketId!).emit('player:result', result)
    }
    this.io.to(channels.host(room.code)).emit('game:board', { round: room.round, rows })
    this.io.to(channels.players(room.code)).emit('game:board', { round: room.round, rows: Room.publicRows(rows) })
    this.publishState(room, true)
  }

  finishIfDone(room: Room) {
    if (room.status === 'running' && room.everyoneDone(Date.now(), this.config.playerGraceMs)) this.finish(room)
  }

  reopen(room: Room) {
    room.reopen()
    room.lastActivity = Date.now()
    this.io.in(channels.spectators(room.code)).socketsLeave(channels.spectators(room.code))
    this.publishState(room, true)
  }

  close(room: Room, reason: CloseReason) {
    this.clearTimers(room)
    room.close()
    this.rooms.delete(room.code)
    this.timers.delete(room.code)
    for (const id of room.players.keys()) this.lastRank.delete(id)
    const all = channels.all(room.code)
    this.io.to(all).emit('room:closed', { reason })
    this.io.in(all).socketsLeave([
      all,
      channels.host(room.code),
      channels.players(room.code),
      channels.spectators(room.code),
    ])
  }

  /** Départ volontaire. Dès que la course a commencé, la ligne de résultat est conservée. */
  removePlayer(room: Room, player: Player) {
    if (room.status === 'running' || room.status === 'finished') {
      player.gone = true
      player.connected = false
      if (room.status === 'running') player.left = true
      this.finishIfDone(room)
    } else {
      room.players.delete(player.id)
      this.lastRank.delete(player.id)
      if (room.status === 'countdown' && room.players.size === 0) {
        this.clearTimers(room)
        room.abortCountdown()
        this.publishState(room, true)
      }
    }
    this.publishState(room)
  }

  /** Pendant une course, un participant exclu disparaît aussi du classement. */
  expel(room: Room, player: Player) {
    room.players.delete(player.id)
    this.lastRank.delete(player.id)
    if (room.status === 'countdown' && room.players.size === 0) {
      this.clearTimers(room)
      room.abortCountdown()
    }
    this.finishIfDone(room)
    this.publishState(room, true)
  }

  private clearTimers(room: Room) {
    const timers = this.timers.get(room.code)
    if (!timers) return
    clearTimeout(timers.phase)
    clearTimeout(timers.text)
    clearTimeout(timers.state)
    clearInterval(timers.board)
    this.timers.set(room.code, {})
  }

  /** Libère les salles abandonnées ou expirées et les places des absents. */
  sweep(now = Date.now()) {
    for (const room of [...this.rooms.values()]) {
      const racing = room.status === 'running' || room.status === 'countdown'
      if (!racing && now - room.lastActivity > this.config.roomTtlMs) {
        this.close(room, 'expired')
        continue
      }
      if (!racing && room.hostDisconnectedAt !== null && now - room.hostDisconnectedAt > this.config.hostGraceMs) {
        this.close(room, 'host-absent')
        continue
      }
      if (room.status === 'waiting') {
        for (const player of [...room.players.values()])
          if (player.disconnectedAt !== null && now - player.disconnectedAt > this.config.playerGraceMs)
            this.removePlayer(room, player)
      }
      this.finishIfDone(room)
    }
  }

  shutdown() {
    clearInterval(this.sweeper)
    for (const room of [...this.rooms.values()]) this.close(room, 'server')
  }
}
