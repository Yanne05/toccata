import type { EngineSnapshot, TypingOp } from './engine'
import type { RoomStatus } from './lifecycle'
import type { SpeedPoint } from './scoring'

export type { RoomStatus } from './lifecycle'

export interface GameSettings {
  title: string
  durationSec: number | null
  targetWpm: number | null
  targetAccuracy: number | null
  maxPlayers: number | null
  allowCorrection: boolean
  liveLeaderboard: boolean
}

export type PlayerStatus = 'waiting' | 'typing' | 'finished' | 'left'

export interface LobbyPlayer {
  id: string
  nickname: string
  connected: boolean
}

/** Ligne de classement, toujours calculée par le serveur. */
export interface PlayerRow extends LobbyPlayer {
  rank: number
  status: PlayerStatus
  wpm: number
  accuracy: number | null
  errors: number
  correctChars: number
  completion: number
  finishMs: number | null
  /** Des saisies impossibles à produire au clavier ont été refusées. */
  flagged: boolean
}

/** État commun, sans le texte ni la liste nominative. */
export interface RoomState {
  code: string
  round: number
  status: RoomStatus
  settings: GameSettings
  capacity: number
  playerCount: number
  hostConnected: boolean
  startAt: number | null
  endsAt: number | null
  endedAt: number | null
  totalChars: number
}

export interface HostState extends RoomState {
  text: string
  players: LobbyPlayer[]
}

export interface PlayerResult {
  round: number
  row: PlayerRow
  total: number
  totalChars: number
  series: SpeedPoint[]
  /** Faux tant que la partie continue pour d'autres participants. */
  final: boolean
}

/** Reprise après actualisation de la page ou coupure réseau. */
export interface TypingResume {
  round: number
  opCount: number
  engine: EngineSnapshot
}

export interface HostSession {
  state: HostState
  rows: PlayerRow[]
  /** Adresse du serveur sur le réseau local, quand l'animateur utilise « localhost ». */
  lanHost: string | null
}

export interface PlayerSession {
  id: string
  nickname: string
  state: RoomState
  text: string | null
  typing: TypingResume | null
  result: PlayerResult | null
  rows: PlayerRow[]
}

export type ErrorCode =
  | 'INVALID'
  | 'NOT_FOUND'
  | 'SESSION_EXPIRED'
  | 'NICKNAME_TAKEN'
  | 'ROOM_FULL'
  | 'ALREADY_STARTED'
  | 'GAME_OVER'
  | 'NO_PLAYERS'
  | 'BAD_STATE'
  | 'FORBIDDEN'
  | 'RATE_LIMITED'
  | 'SERVER_FULL'
  | 'NETWORK'

export interface Failure {
  ok: false
  error: ErrorCode
  message: string
  field?: string
}
export type Reply<T = object> = ({ ok: true } & T) | Failure
export type Ack<T = object> = (reply: Reply<T>) => void

export type CloseReason = 'host' | 'expired' | 'host-absent' | 'server'

export interface InputReply {
  opCount: number
  /** Présent si le client doit se réaligner sur l'état du serveur. */
  resync?: TypingResume
}

export interface ClientEvents {
  'time:sync': (ack: (serverNow: number) => void) => void
  'room:check': (p: { code: string }, ack: Ack<{ title: string }>) => void

  'host:create': (p: { text: string; settings: GameSettings }, ack: Ack<{ token: string } & HostSession>) => void
  'host:resume': (p: { code: string; token: string }, ack: Ack<HostSession>) => void
  'host:update': (p: { text: string; settings: GameSettings }, ack: Ack) => void
  'host:kick': (p: { playerId: string }, ack: Ack) => void
  'host:start': (ack: Ack) => void
  'host:end': (ack: Ack) => void
  'host:replay': (ack: Ack) => void
  'host:close': (ack: Ack) => void

  'player:join': (p: { code: string; nickname: string }, ack: Ack<{ token: string } & PlayerSession>) => void
  'player:resume': (p: { code: string; token: string }, ack: Ack<PlayerSession>) => void
  'player:leave': (ack: Ack) => void
  'player:input': (p: { round: number; from: number; ops: TypingOp[] }, ack: Ack<InputReply>) => void
}

export interface ServerEvents {
  'room:state': (state: RoomState) => void
  'host:state': (state: HostState) => void
  /** Texte de la partie, envoyé juste avant le départ. */
  'game:text': (p: { round: number; text: string }) => void
  'game:board': (p: { round: number; rows: PlayerRow[] }) => void
  'game:rank': (p: { round: number; rank: number; total: number }) => void
  'player:result': (result: PlayerResult) => void
  'room:closed': (p: { reason: CloseReason }) => void
  'session:kicked': () => void
  /** La même session vient d'être ouverte dans un autre onglet. */
  'session:replaced': () => void
}
