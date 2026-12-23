/**
 * Vérifie qu'une partie survit à la coupure périodique des connexions par l'hébergeur.
 * Usage : npx tsx scripts/long-session-test.ts <url> [secondes]
 */
import { io, type Socket } from 'socket.io-client'
import { DEFAULT_SETTINGS } from '../src/shared/constants'
import type { ClientEvents, ServerEvents } from '../src/shared/protocol'

const url = process.argv[2]!
const seconds = Number(process.argv[3] ?? 340)
type Client = Socket<ServerEvents, ClientEvents>
const began = Date.now()
const log = (m: string) => console.log(`${((Date.now() - began) / 1000).toFixed(1)}s ${m}`)
const connect = (): Client => io(url, { transports: ['websocket'], forceNew: true, reconnectionDelay: 400 })
let failures = 0
let cuts = 0

function keep(name: string, socket: Client, resume: () => Promise<{ ok: boolean; error?: string }>) {
  let cutAt = 0
  socket.on('disconnect', (reason) => {
    cuts++
    cutAt = Date.now()
    log(`${name} coupé (${reason})`)
    if (reason === 'io server disconnect') socket.connect()
  })
  socket.on('connect', async () => {
    const reply = await resume()
    if (!reply.ok) failures++
    log(`${name} ${reply.ok ? 'repris' : `PERDU ${reply.error}`} après ${Date.now() - cutAt} ms`)
  })
}

const host = connect()
const game = await host.emitWithAck('host:create', { text: 'Un texte de contrôle assez long.', settings: DEFAULT_SETTINGS })
if (!game.ok) throw new Error(game.message)
const { code } = game.state
keep('animateur', host, () => host.emitWithAck('host:resume', { code, token: game.token }))
for (let i = 1; i <= 4; i++) {
  const socket = connect()
  const me = await socket.emitWithAck('player:join', { code, nickname: `Test ${i}` })
  if (!me.ok) throw new Error(me.message)
  keep(`participant ${i}`, socket, () => socket.emitWithAck('player:resume', { code, token: me.token }))
}
log(`salle ouverte, observation pendant ${seconds} s`)
await new Promise((r) => setTimeout(r, seconds * 1000))
log(`${cuts} coupures, ${failures} reprises refusées`)
await host.emitWithAck('host:close')
process.exit(failures ? 1 : 0)
