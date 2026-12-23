import type { CloseReason, ErrorCode, PlayerResult, PlayerRow, PlayerSession, RoomState } from '@shared/protocol'
import { TypingClient } from '@/features/typing/typing-client'
import { createStore } from '@/lib/store'
import { playerTicket } from '@/lib/storage'
import { onReconnect, request, socket } from './connection'

export type PlayerExit = CloseReason | 'lost' | 'replaced' | 'kicked'

interface PlayerView {
  /** Reprise d'une session enregistrée en cours. */
  resuming: boolean
  me: { id: string; nickname: string } | null
  state: RoomState | null
  typing: TypingClient | null
  rank: { rank: number; total: number } | null
  result: PlayerResult | null
  rows: PlayerRow[]
  exit: PlayerExit | null
}

export const playerStore = createStore<PlayerView>({
  resuming: false,
  me: null,
  state: null,
  typing: null,
  rank: null,
  result: null,
  rows: [],
  exit: null,
})

function dropTyping() {
  playerStore.get().typing?.dispose()
  return { typing: null }
}

socket.on('room:state', (state) => {
  const { me, state: before } = playerStore.get()
  if (!me || before?.code !== state.code) return
  const fresh = state.status === 'waiting' || (state.status === 'countdown' && before.status !== 'countdown')
  playerStore.set({ state, ...(fresh ? { ...dropTyping(), rank: null, result: null, rows: [] } : {}) })
})
socket.on('game:text', ({ round, text }) => {
  const { me, state } = playerStore.get()
  if (!me || !state || state.round !== round || state.startAt === null) return
  dropTyping()
  playerStore.set({ typing: new TypingClient(text, round, state.startAt, state.endsAt, state.settings, null) })
})
socket.on('game:rank', ({ round, rank, total }) => {
  if (playerStore.get().state?.round === round) playerStore.set({ rank: { rank, total } })
})
socket.on('game:board', ({ round, rows }) => {
  const { me, state } = playerStore.get()
  if (me && state?.round === round) playerStore.set({ rows })
})
socket.on('player:result', (result) => {
  if (playerStore.get().state?.round === result.round) playerStore.set({ result, ...dropTyping() })
})
socket.on('room:closed', ({ reason }) => leaveWith(reason))
socket.on('session:kicked', () => leaveWith('kicked'))
socket.on('session:replaced', () => leaveWith('replaced', true))

function leaveWith(exit: PlayerExit, keepTicket = false) {
  const { me, state } = playerStore.get()
  if (!me || !state) return
  onReconnect(null)
  if (!keepTicket) playerTicket.clear(state.code)
  dropTyping()
  playerStore.reset()
  playerStore.set({ exit })
}

function enter(session: PlayerSession, token: string) {
  const { state, typing: resume, text } = session
  const current = playerStore.get().typing
  let typing: TypingClient | null = null
  if (resume && current?.round === resume.round && current.text === text) {
    current.reconnected(resume)
    typing = current
  } else {
    current?.dispose()
    if (text !== null && state.startAt !== null)
      typing = new TypingClient(text, state.round, state.startAt, state.endsAt, state.settings, resume)
  }
  playerTicket.set(state.code, { token, nickname: session.nickname })
  playerStore.set({
    resuming: false,
    me: { id: session.id, nickname: session.nickname },
    state,
    typing,
    result: session.result,
    rows: session.rows,
    exit: null,
  })
  onReconnect(() => void resumeWith(state.code, token))
}

async function resumeWith(code: string, token: string): Promise<ErrorCode | null> {
  const reply = await request('player:resume', { code, token })
  if (reply.ok) return enter(reply, token), null
  if (reply.error === 'NETWORK' || reply.error === 'RATE_LIMITED') return reply.error
  const wasPlaying = playerStore.get().me !== null
  playerTicket.clear(code)
  onReconnect(null)
  dropTyping()
  playerStore.reset()
  if (reply.error === 'NOT_FOUND' || wasPlaying) playerStore.set({ exit: 'lost' })
  return reply.error
}

export const player = {
  /** Ouverture de /j/CODE : reprend la place de cet onglet s'il en avait une. */
  open(code: string) {
    if (playerStore.get().state?.code === code) return
    playerStore.reset()
    onReconnect(null)
    const ticket = playerTicket.get(code)
    if (!ticket) return
    playerStore.set({ resuming: true })
    onReconnect(() => void resumeWith(code, ticket.token))
    if (socket.connected) void resumeWith(code, ticket.token)
  },
  resumePrevious: (code: string, token: string) => resumeWith(code, token),
  async join(code: string, nickname: string) {
    const reply = await request('player:join', { code, nickname })
    if (reply.ok) enter(reply, reply.token)
    return reply
  },
  async leave() {
    const code = playerStore.get().state?.code
    onReconnect(null)
    if (code) playerTicket.clear(code)
    dropTyping()
    playerStore.reset()
    await request('player:leave')
  },
}
