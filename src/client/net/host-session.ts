import type { CloseReason, GameSettings, HostSession, HostState, PlayerRow } from '@shared/protocol'
import { createStore } from '@/lib/store'
import { hostTicket } from '@/lib/storage'
import { onReconnect, request, socket } from './connection'

export type HostExit = CloseReason | 'lost' | 'replaced' | 'forbidden'

interface HostView {
  state: HostState | null
  rows: PlayerRow[]
  lanHost: string | null
  exit: HostExit | null
  /** Ouvre l'éditeur dès le retour au salon (« Modifier le texte »). */
  editOnLobby: boolean
}

export const hostStore = createStore<HostView>({ state: null, rows: [], lanHost: null, exit: null, editOnLobby: false })

const active = () => hostStore.get().state?.code ?? null

socket.on('host:state', (state) => {
  if (state.code !== active()) return
  hostStore.set({ state, ...(state.status === 'waiting' || state.status === 'countdown' ? { rows: [] } : {}) })
})
socket.on('game:board', ({ round, rows }) => {
  if (hostStore.get().state?.round === round) hostStore.set({ rows })
})
socket.on('room:closed', ({ reason }) => {
  if (active()) exit(reason)
})
socket.on('session:replaced', () => {
  if (!active()) return
  onReconnect(null)
  hostStore.set({ state: null, exit: 'replaced' })
})

function exit(reason: HostExit) {
  const code = active()
  if (code) hostTicket.clear(code)
  onReconnect(null)
  hostStore.set({ state: null, rows: [], exit: reason })
}

function enter(session: HostSession, token: string) {
  const { code } = session.state
  hostTicket.set(code, token)
  hostStore.set({ state: session.state, rows: session.rows, lanHost: session.lanHost, exit: null })
  onReconnect(() => void resume(code, token))
}

async function resume(code: string, token: string) {
  const reply = await request('host:resume', { code, token })
  if (reply.ok) return enter(reply, token)
  if (reply.error === 'NETWORK' || reply.error === 'RATE_LIMITED') return
  hostTicket.clear(code)
  onReconnect(null)
  hostStore.set({ state: null, rows: [], exit: reply.error === 'NOT_FOUND' ? 'lost' : 'forbidden' })
}

export const host = {
  async create(text: string, settings: GameSettings) {
    const reply = await request('host:create', { text, settings })
    if (reply.ok) enter(reply, reply.token)
    return reply
  },
  /** Ouverture de /hote/CODE : reprend la partie si ce navigateur en est l'animateur. */
  open(code: string) {
    if (active() === code) return
    const ticket = hostTicket.get()
    if (ticket?.code !== code) return hostStore.set({ state: null, exit: 'forbidden' })
    hostStore.set({ state: null, exit: null })
    onReconnect(() => void resume(code, ticket.token))
    if (socket.connected) void resume(code, ticket.token)
  },
  update: (text: string, settings: GameSettings) => request('host:update', { text, settings }),
  kick: (playerId: string) => request('host:kick', { playerId }),
  start: () => request('host:start'),
  end: () => request('host:end'),
  replay(edit = false) {
    hostStore.set({ editOnLobby: edit })
    return request('host:replay')
  },
  async close() {
    const code = active()
    const reply = await request('host:close')
    if (!reply.ok) return reply
    if (code) hostTicket.clear(code)
    onReconnect(null)
    hostStore.reset()
    return reply
  },
}
