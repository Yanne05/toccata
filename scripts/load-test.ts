/**
 * Test de charge : une classe entière tape en même temps, à travers de vraies
 * connexions WebSocket. Usage : npm run test:load -- [participants] [salles] [url]
 */
import { monitorEventLoopDelay } from 'node:perf_hooks'
import { io, type Socket } from 'socket.io-client'
import { createApp } from '../src/server/app'
import { loadConfig } from '../src/server/config'
import { DEFAULT_SETTINGS } from '../src/shared/constants'
import type { ClientEvents, PlayerRow, ServerEvents } from '../src/shared/protocol'

const [players = 50, rooms = 1] = process.argv.slice(2, 4).map(Number)
let url = process.argv[4]
const TEXT = 'Chaque caractère compte, et la régularité vaut mieux que la précipitation. '.repeat(2).trim()
type Client = Socket<ServerEvents, ClientEvents>

const app = url ? null : createApp({ ...loadConfig(), port: 0, createPerIp: 10_000 })
if (app) url = `http://127.0.0.1:${await app.listen()}`
const connect = (): Client => io(url!, { transports: ['websocket'], forceNew: true })
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const percentile = (v: number[], p: number) => v.sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(v.length * p))] ?? 0

const acks: number[] = []
const joins: number[] = []
const spreads: number[] = []
let boardBytes = 0
let boards = 0
const loop = monitorEventLoopDelay({ resolution: 10 })

async function playRoom() {
  const host = connect()
  const game = await host.emitWithAck('host:create', { text: TEXT, settings: { ...DEFAULT_SETTINGS } })
  if (!game.ok) throw new Error(game.message)
  const { code } = game.state
  const all = await Promise.all(
    Array.from({ length: players }, async (_, i) => {
      const socket = connect()
      const t = performance.now()
      const reply = await socket.emitWithAck('player:join', { code, nickname: `Élève ${i + 1}` })
      if (!reply.ok) throw new Error(reply.message)
      joins.push(performance.now() - t)
      return socket
    }),
  )
  let finalRows: PlayerRow[] = []
  host.on('game:board', ({ rows }) => {
    finalRows = rows
    boards++
    boardBytes += JSON.stringify(rows).length
  })
  const over = new Promise<void>((r) => host.on('host:state', (s) => s.status === 'finished' && r()))
  const begun: number[] = []
  const runs = all.map(async (socket, i) => {
    await new Promise<void>((r) => socket.on('room:state', (s) => s.status === 'running' && r()))
    begun.push(performance.now())
    const origin = performance.now()
    const perChar = 75 + (i % 25) * 6 // De 160 à 55 mots/min environ
    let sent = 0
    while (sent < TEXT.length) {
      await sleep(250)
      const until = Math.min(TEXT.length, Math.floor((performance.now() - origin) / perChar))
      if (until === sent) continue
      const ops = Array.from(TEXT.slice(sent, until), (c, k): [number, string] => [(sent + k + 1) * perChar, c])
      const t = performance.now()
      const reply = await socket.emitWithAck('player:input', { round: 1, from: sent, ops })
      acks.push(performance.now() - t)
      if (!reply.ok || reply.resync || reply.opCount !== until) throw new Error(`Saisie désynchronisée : ${JSON.stringify(reply)}`)
      sent = until
    }
  })
  const started = await host.emitWithAck('host:start')
  if (!started.ok) throw new Error(started.message)
  await Promise.all(runs)
  await over
  spreads.push(Math.max(...begun) - Math.min(...begun))
  const complete = finalRows.filter((r) => r.completion === 100 && r.accuracy === 100 && !r.flagged).length
  if (finalRows.length !== players || complete !== players) throw new Error(`Résultats incomplets : ${complete}/${players}`)
  await host.emitWithAck('host:close')
  ;[host, ...all].forEach((s) => s.disconnect())
}

const cpu = process.cpuUsage()
const began = performance.now()
loop.enable()
await Promise.all(Array.from({ length: rooms }, playRoom))
loop.disable()
const { user, system } = process.cpuUsage(cpu)
const seconds = (performance.now() - began) / 1000

console.table({
  'Participants': players * rooms,
  'Durée (s)': +seconds.toFixed(1),
  'Entrée en salle, p95 (ms)': +percentile(joins, 0.95).toFixed(1),
  'Accusé de saisie, médiane (ms)': +percentile(acks, 0.5).toFixed(1),
  'Accusé de saisie, p95 (ms)': +percentile(acks, 0.95).toFixed(1),
  'Accusé de saisie, max (ms)': +percentile(acks, 1).toFixed(1),
  'Écart de départ entre clients (ms)': +Math.max(...spreads).toFixed(1),
  'Classement diffusé, taille moyenne (Ko)': +(boardBytes / boards / 1024).toFixed(1),
  'Boucle d’événements, p99 (ms)': +(loop.percentile(99) / 1e6).toFixed(1),
  'Processeur, serveur et clients (%)': +(((user + system) / 1e6 / seconds) * 100).toFixed(1),
})
await app?.close()
process.exit(percentile(acks, 0.95) > 150 ? 1 : 0)
