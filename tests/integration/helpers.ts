import { io, type Socket } from 'socket.io-client'
import { createApp } from '../../src/server/app'
import { loadConfig, type Config } from '../../src/server/config'
import { DEFAULT_SETTINGS } from '../../src/shared/constants'
import type { TypingOp } from '../../src/shared/engine'
import type { ClientEvents, GameSettings, ServerEvents } from '../../src/shared/protocol'

export type Client = Socket<ServerEvents, ClientEvents>

export async function startServer(overrides: Partial<Config> = {}) {
  const app = createApp({
    ...loadConfig(),
    port: 0,
    host: '127.0.0.1',
    countdownMs: 250,
    boardIntervalMs: 60,
    stateDebounceMs: 10,
    sweepIntervalMs: 40,
    endGraceMs: 60,
    createPerIp: 1000,
    ...overrides,
  })
  const port = await app.listen()
  const clients: Client[] = []
  const connect = (extraHeaders?: Record<string, string>) => {
    const c: Client = io(`http://127.0.0.1:${port}`, { transports: ['websocket'], forceNew: true, reconnection: false, extraHeaders })
    clients.push(c)
    return c
  }
  return {
    ...app,
    port,
    connect,
    async stop() {
      clients.forEach((c) => c.disconnect())
      await app.close()
    },
  }
}
export type TestServer = Awaited<ReturnType<typeof startServer>>

export const settings = (o: Partial<GameSettings> = {}): GameSettings => ({ ...DEFAULT_SETTINGS, ...o })
export const TEXT = 'Le temps file.'

export async function createGame(server: TestServer, o: Partial<GameSettings> = {}, text = TEXT) {
  const host = server.connect()
  const reply = await host.emitWithAck('host:create', { text, settings: settings(o) })
  if (!reply.ok) throw new Error(reply.message)
  return { host, code: reply.state.code, token: reply.token, session: reply }
}

export async function join(server: TestServer, code: string, nickname: string) {
  const socket = server.connect()
  const reply = await socket.emitWithAck('player:join', { code, nickname })
  if (!reply.ok) throw new Error(reply.message)
  return { socket, session: reply, token: reply.token, id: reply.id }
}

export const next = <E extends keyof ServerEvents>(
  socket: Client,
  event: E,
  match: (...args: Parameters<ServerEvents[E]>) => boolean = () => true,
  timeout = 3000,
) =>
  new Promise<Parameters<ServerEvents[E]>[0]>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Pas de message ${event}`)), timeout)
    const listener = (...args: unknown[]) => {
      if (!match(...(args as Parameters<ServerEvents[E]>))) return
      clearTimeout(timer)
      socket.off(event, listener as never)
      resolve(args[0] as never)
    }
    socket.on(event, listener as never)
  })

export const opsFor = (text: string, start: number, gap: number): TypingOp[] =>
  Array.from(text, (c, i) => [start + i * gap, c])

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
