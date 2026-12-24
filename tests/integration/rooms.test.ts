import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createGame, join, next, opsFor, settings, startServer, TEXT, wait, type TestServer } from './helpers'

let server: TestServer
beforeEach(async () => void (server = await startServer()))
afterEach(() => server.stop())

const running = (s: { status: string }) => s.status === 'running'

describe('création et arrivée', () => {
  it('crée une partie et informe l’animateur des arrivées', async () => {
    const { host, code } = await createGame(server)
    expect(code).toMatch(/^\d{6}$/)
    const seen = next(host, 'host:state', (s) => s.playerCount === 2)
    await Promise.all([join(server, code, 'Ada'), join(server, code, 'Grace')])
    expect((await seen).players.map((p) => p.nickname).sort()).toEqual(['Ada', 'Grace'])
  })

  it('n’envoie jamais le texte aux participants avant le départ', async () => {
    const { host, code } = await createGame(server)
    const { socket, session } = await join(server, code, 'Ada')
    expect(JSON.stringify(session)).not.toContain(TEXT)
    const seen: string[] = []
    socket.onAny((...a) => seen.push(JSON.stringify(a)))
    const countdown = next(socket, 'room:state', (s) => s.status === 'countdown')
    await host.emitWithAck('host:start')
    expect(JSON.stringify(await countdown)).not.toContain(TEXT)
    await next(socket, 'game:text')
    expect(seen.filter((s) => s.includes('room:state')).join()).not.toContain(TEXT)
  })

  it('refuse code inconnu, code invalide, doublon, salle pleine et partie commencée', async () => {
    const { host, code } = await createGame(server, { maxPlayers: 1 })
    const c = server.connect()
    const attempt = async (code: string, nickname: string) => {
      const r = await c.emitWithAck('player:join', { code, nickname })
      return r.ok ? 'OK' : r.error
    }
    const other = code === '000000' ? '000001' : '000000'
    expect(await attempt(other, 'Ada')).toBe('NOT_FOUND')
    expect(await attempt('12ab', 'Ada')).toBe('INVALID')
    expect(await attempt(code, '   ')).toBe('INVALID')
    await join(server, code, 'Zoé')
    expect(await attempt(code, 'Ada')).toBe('ROOM_FULL')
    await host.emitWithAck('host:update', { text: TEXT, settings: settings() })
    expect(await attempt(code, ' ZOÉ ')).toBe('NICKNAME_TAKEN')
    await host.emitWithAck('host:start')
    expect(await attempt(code, 'Ada')).toBe('ALREADY_STARTED')
  })

  it('exclut un participant', async () => {
    const { host, code } = await createGame(server)
    const { socket, id, token } = await join(server, code, 'Ada')
    const kicked = next(socket, 'session:kicked')
    expect((await host.emitWithAck('host:kick', { playerId: id })).ok).toBe(true)
    await kicked
    const r = await socket.emitWithAck('player:resume', { code, token })
    expect(r).toMatchObject({ ok: false, error: 'SESSION_EXPIRED' })
  })

  it('ne démarre pas sans participant', async () => {
    const { host } = await createGame(server)
    expect(await host.emitWithAck('host:start')).toMatchObject({ ok: false, error: 'NO_PLAYERS' })
  })
})

describe('autorisations et charges malveillantes', () => {
  it('réserve les commandes à l’animateur', async () => {
    const { code } = await createGame(server)
    const { socket } = await join(server, code, 'Ada')
    for (const event of ['host:start', 'host:end', 'host:close', 'host:replay'] as const)
      expect(await socket.emitWithAck(event)).toMatchObject({ ok: false, error: 'FORBIDDEN' })
    const r = await server.connect().emitWithAck('host:resume', { code, token: 'x'.repeat(32) })
    expect(r).toMatchObject({ ok: false, error: 'FORBIDDEN' })
  })

  it('survit à des messages malformés', async () => {
    const { code } = await createGame(server)
    const { socket } = await join(server, code, 'Ada')
    const raw = socket as unknown as { emit: (...a: unknown[]) => void; emitWithAck: (...a: unknown[]) => Promise<unknown> }
    raw.emit('player:input')
    raw.emit('player:input', null)
    raw.emit('time:sync', 'x')
    raw.emit('host:create', { text: { $gt: '' } }, 'pas une fonction')
    for (const p of [null, 42, [], { round: 1, from: 0, ops: [['x', 'a']] }, { round: 1, from: 0, ops: [[NaN, 'a']] }, { round: 1, from: -1, ops: [] }])
      expect(await raw.emitWithAck('player:input', p)).toMatchObject({ ok: false, error: 'INVALID' })
    expect(await raw.emitWithAck('player:join', { __proto__: { code }, nickname: {} })).toMatchObject({ ok: false })
  })

  it('limite le débit des messages', async () => {
    const c = server.connect()
    const replies = await Promise.all(Array.from({ length: 50 }, () => c.emitWithAck('host:start')))
    expect(replies.some((r) => !r.ok && r.error === 'RATE_LIMITED')).toBe(true)
  })

  it('refuse une origine étrangère', async () => {
    const c = server.connect({ origin: 'https://malveillant.example' })
    const error = await new Promise((r) => (c.once('connect_error', r), c.once('connect', () => r(null))))
    expect(error).not.toBeNull()
  })
})

describe('course', () => {
  it('mène une partie complète avec un classement calculé par le serveur', async () => {
    const { host, code } = await createGame(server)
    const [a, b] = await Promise.all([join(server, code, 'Ada'), join(server, code, 'Bob')])
    const started = [a, b].map((p) => next(p.socket, 'room:state', (s) => s.status === 'countdown'))
    const go = [a, b].map((p) => next(p.socket, 'room:state', running))
    await host.emitWithAck('host:start')
    const starts = await Promise.all(started)
    expect(starts[0]!.startAt).toBe(starts[1]!.startAt)
    // Frappe avant le départ : sans effet.
    expect(await a.socket.emitWithAck('player:input', { round: 1, from: 0, ops: [[0, 'L']] })).toMatchObject({ opCount: 0 })
    await Promise.all(go)

    const live = next(host, 'game:board', (p) => p.rows.some((r) => r.completion > 0 && r.status === 'typing'))
    await b.socket.emitWithAck('player:input', { round: 1, from: 0, ops: opsFor('Le x', 10, 30) })
    expect((await live).rows[0]).toMatchObject({ nickname: 'Bob', errors: 1, correctChars: 3, rank: 1 })

    await wait(500)
    const result = next(a.socket, 'player:result')
    await a.socket.emitWithAck('player:input', { round: 1, from: 0, ops: opsFor(TEXT, 5, 30) })
    expect(await result).toMatchObject({ final: false, row: { rank: 1, completion: 100, accuracy: 100, finishMs: 395 } })

    const finals = [host, a.socket, b.socket].map((s) => next(s, 'game:board', (p) => p.rows.some((r) => r.nickname === 'Bob')))
    const state = next(b.socket, 'room:state', (s) => s.status === 'finished')
    const mine = next(b.socket, 'player:result', (r) => r.final)
    expect((await host.emitWithAck('host:end')).ok).toBe(true)
    await Promise.all([...finals, state])
    expect((await mine).row).toMatchObject({ rank: 2, finishMs: null, accuracy: 75 })
  })

  it('se termine seule quand tout le monde est arrivé', async () => {
    const { host, code } = await createGame(server)
    const a = await join(server, code, 'Ada')
    const go = next(a.socket, 'room:state', running)
    await host.emitWithAck('host:start')
    await go
    await wait(450)
    const end = next(host, 'host:state', (s) => s.status === 'finished')
    await a.socket.emitWithAck('player:input', { round: 1, from: 0, ops: opsFor(TEXT, 5, 28) })
    await end
  })

  it('s’arrête à la limite de temps', async () => {
    const { host, code, session } = await createGame(server)
    // Durée réduite directement en mémoire : le minimum public est de dix secondes.
    server.manager.rooms.get(code)!.settings = { ...session.state.settings, durationSec: 0.4 }
    const a = await join(server, code, 'Ada')
    const end = next(a.socket, 'room:state', (s) => s.status === 'finished')
    await host.emitWithAck('host:start')
    const s = await end
    expect(s.endedAt! - s.startAt!).toBe(400)
  })

  it('refuse une saisie surhumaine et réaligne le client', async () => {
    const text = 'a'.repeat(300)
    const { host, code } = await createGame(server, {}, text)
    const a = await join(server, code, 'Bot')
    const go = next(a.socket, 'room:state', running)
    await host.emitWithAck('host:start')
    await go
    const r = await a.socket.emitWithAck('player:input', { round: 1, from: 0, ops: opsFor(text, 0, 0) })
    expect(r).toMatchObject({ ok: true, opCount: 40, resync: { opCount: 40 } })
    const board = await next(host, 'game:board', (p) => p.rows[0]!.correctChars === 40)
    expect(board.rows[0]!.flagged).toBe(true)
  })

  it('rejoue avec les mêmes participants', async () => {
    const { host, code } = await createGame(server)
    const [a, b] = [await join(server, code, 'Ada'), await join(server, code, 'Bob')]
    const go = next(a.socket, 'room:state', running)
    await host.emitWithAck('host:start')
    await go
    await host.emitWithAck('host:end')
    await b.socket.emitWithAck('player:leave')
    const waiting = next(a.socket, 'room:state', (s) => s.status === 'waiting' && s.round === 2)
    await host.emitWithAck('host:replay')
    expect((await waiting).playerCount).toBe(1)
    expect((await host.emitWithAck('host:update', { text: 'Un autre texte.', settings: settings() })).ok).toBe(true)
    const text = next(a.socket, 'game:text')
    await host.emitWithAck('host:start')
    expect(await text).toEqual({ round: 2, text: 'Un autre texte.' })
  })

  it('conserve la ligne de résultat d’un participant qui quitte l’écran final', async () => {
    const { host, code, token } = await createGame(server)
    const a = await join(server, code, 'Ada')
    const go = next(a.socket, 'room:state', running)
    await host.emitWithAck('host:start')
    await go
    await host.emitWithAck('host:end')
    await a.socket.emitWithAck('player:leave')
    const again = await server.connect().emitWithAck('host:resume', { code, token })
    expect(again.ok && again.rows).toHaveLength(1)
  })
})

describe('reconnexion', () => {
  it('rend sa progression à un participant qui actualise la page', async () => {
    const { host, code } = await createGame(server, { allowCorrection: true })
    const a = await join(server, code, 'Ada')
    const go = next(a.socket, 'room:state', running)
    await host.emitWithAck('host:start')
    await go
    await a.socket.emitWithAck('player:input', { round: 1, from: 0, ops: opsFor('Le x', 0, 20) })
    const gone = next(host, 'game:board', (p) => !p.rows[0]!.connected)
    a.socket.disconnect()
    await gone
    const again = server.connect()
    const r = await again.emitWithAck('player:resume', { code, token: a.token })
    expect(r).toMatchObject({ ok: true, text: TEXT, typing: { opCount: 4, engine: { typed: ['L', 'e', ' ', 'x'], attempts: 4, correctAttempts: 3 } } })
    expect(await again.emitWithAck('player:input', { round: 1, from: 4, ops: [[200, 1], [220, 't']] })).toMatchObject({ opCount: 6 })
  })

  it('rend la main à l’animateur', async () => {
    const { host, code, token } = await createGame(server)
    const a = await join(server, code, 'Ada')
    const away = next(a.socket, 'room:state', (s) => !s.hostConnected)
    host.disconnect()
    await away
    const again = server.connect()
    expect(await again.emitWithAck('host:resume', { code, token })).toMatchObject({ ok: true, state: { playerCount: 1, text: TEXT } })
    expect((await again.emitWithAck('host:start')).ok).toBe(true)
  })

  it('n’active une session que dans l’onglet le plus récent', async () => {
    const { code, token, host } = await createGame(server)
    const replaced = next(host, 'session:replaced')
    const again = server.connect()
    await again.emitWithAck('host:resume', { code, token })
    await replaced
    expect(await host.emitWithAck('host:close')).toMatchObject({ error: 'FORBIDDEN' })
    host.disconnect()
    await wait(50)
    expect(server.manager.rooms.get(code)!.hostConnected).toBe(true)
  })
})

describe('expiration', () => {
  it('libère les absents, puis la salle sans animateur', async () => {
    await server.stop()
    server = await startServer({ playerGraceMs: 80, hostGraceMs: 400 })
    const { host, code } = await createGame(server)
    const a = await join(server, code, 'Ada')
    const b = await join(server, code, 'Bob')
    const left = next(host, 'host:state', (s) => s.playerCount === 1)
    a.socket.disconnect()
    await left
    const closed = next(b.socket, 'room:closed')
    host.disconnect()
    expect(await closed).toEqual({ reason: 'host-absent' })
    expect(server.manager.rooms.size).toBe(0)
    expect(await b.socket.emitWithAck('player:resume', { code, token: b.token })).toMatchObject({ error: 'NOT_FOUND' })
  })

  it('ferme une salle inactive', async () => {
    await server.stop()
    server = await startServer({ roomTtlMs: 100 })
    const { host } = await createGame(server)
    expect(await next(host, 'room:closed')).toEqual({ reason: 'expired' })
  })

  it('prévient les participants à l’arrêt du serveur et à la fermeture', async () => {
    const one = await createGame(server)
    const a = await join(server, one.code, 'Ada')
    const closed = next(a.socket, 'room:closed')
    await one.host.emitWithAck('host:close')
    expect(await closed).toEqual({ reason: 'host' })
    const two = await createGame(server)
    const stopped = next(two.host, 'room:closed')
    server.manager.shutdown()
    expect(await stopped).toEqual({ reason: 'server' })
  })
})

describe('adresse des visiteurs derrière un proxy', () => {
  it('limite chaque visiteur séparément grâce à l’en-tête certifié', async () => {
    const proxied = await startServer({ createPerIp: 1, trustProxy: 1, clientIpHeader: 'cf-connecting-ip' })
    const create = async (ip: string) => {
      const socket = proxied.connect({ 'cf-connecting-ip': ip, 'x-forwarded-for': `${ip}, 10.0.0.1` })
      return socket.emitWithAck('host:create', { text: TEXT, settings: settings() })
    }
    expect((await create('203.0.113.1')).ok).toBe(true)
    expect(await create('203.0.113.1')).toMatchObject({ ok: false, error: 'RATE_LIMITED' })
    expect((await create('203.0.113.2')).ok).toBe(true)
    await proxied.stop()
  })
})
