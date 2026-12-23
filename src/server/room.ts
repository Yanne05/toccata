import { randomBytes } from 'node:crypto'
import { assertTransition, type RoomStatus } from '../shared/lifecycle'
import type { GameSettings, HostState, PlayerResult, PlayerRow, RoomState } from '../shared/protocol'
import { rank, speedSeries } from '../shared/scoring'
import { nicknameKey, splitGraphemes } from '../shared/text'
import { Player } from './player'

export const newToken = () => randomBytes(24).toString('base64url')

/** État d'une partie en mémoire. Ne connaît ni les sockets ni les minuteries. */
export class Room {
  readonly hostToken = newToken()
  readonly players = new Map<string, Player>()
  status: RoomStatus = 'waiting'
  round = 1
  hostConnected = true
  hostSocketId: string | null = null
  hostDisconnectedAt: number | null = null
  startAt: number | null = null
  endedAt: number | null = null
  lastActivity: number
  totalChars: number
  private joinCounter = 0

  constructor(
    readonly code: string,
    public text: string,
    public settings: GameSettings,
    private readonly serverCapacity: number,
    now: number,
  ) {
    this.lastActivity = now
    this.totalChars = splitGraphemes(text).length
  }

  get capacity() {
    return Math.min(this.settings.maxPlayers ?? this.serverCapacity, this.serverCapacity)
  }
  get durationMs() {
    return this.settings.durationSec === null ? null : this.settings.durationSec * 1000
  }
  get endsAt() {
    return this.startAt !== null && this.durationMs !== null ? this.startAt + this.durationMs : null
  }

  configure(text: string, settings: GameSettings) {
    this.text = text
    this.settings = settings
    this.totalChars = splitGraphemes(text).length
  }

  hasNickname(nickname: string) {
    const key = nicknameKey(nickname)
    return [...this.players.values()].some((p) => nicknameKey(p.nickname) === key)
  }

  addPlayer(nickname: string): Player {
    const player = new Player(randomBytes(6).toString('base64url'), newToken(), nickname, this.joinCounter++)
    this.players.set(player.id, player)
    return player
  }

  findByToken(token: string) {
    return [...this.players.values()].find((p) => p.token === token)
  }

  private go(to: RoomStatus) {
    assertTransition(this.status, to)
    this.status = to
  }

  beginCountdown(startAt: number) {
    this.go('countdown')
    this.startAt = startAt
    this.endedAt = null
    for (const p of this.players.values()) p.prepare(this.text, this.settings.allowCorrection)
  }

  abortCountdown() {
    this.go('waiting')
    this.startAt = null
    for (const p of this.players.values()) p.clear()
  }

  begin() {
    this.go('running')
  }

  /** `endedAt` ne dépasse jamais la limite de temps, malgré le délai de grâce réseau. */
  finish(now: number) {
    this.go('finished')
    this.endedAt = Math.min(now, this.endsAt ?? Infinity)
  }

  reopen() {
    this.go('waiting')
    this.round++
    this.startAt = this.endedAt = null
    for (const [id, p] of this.players) {
      if (p.gone) this.players.delete(id)
      else p.clear()
    }
  }

  close() {
    if (this.status !== 'closed') this.go('closed')
  }

  elapsed(now: number) {
    if (this.startAt === null) return 0
    return Math.max(0, Math.min(this.endedAt ?? now, this.endsAt ?? Infinity) - this.startAt)
  }

  /** Plus personne ne peut faire évoluer le classement. */
  everyoneDone(now: number, graceMs: number) {
    return [...this.players.values()].every(
      (p) =>
        p.finishMs !== null || p.left || (!p.connected && p.disconnectedAt !== null && now - p.disconnectedAt > graceMs),
    )
  }

  rows(now: number): PlayerRow[] {
    const elapsed = this.elapsed(now)
    return rank([...this.players.values()].map((p) => p.measure(elapsed))).map(({ joinOrder: _, ...row }) => ({
      ...row,
      wpm: Math.round(row.wpm * 10) / 10,
      // Troncature : 99,96 % ne doit jamais s'afficher comme 100 %.
      accuracy: row.accuracy === null ? null : Math.floor(row.accuracy * 10) / 10,
      completion: Math.floor(row.completion * 10) / 10,
    }))
  }

  /** Les signalements ne concernent que l'animateur. */
  static publicRows(rows: PlayerRow[]): PlayerRow[] {
    return rows.map((r) => ({ ...r, flagged: false }))
  }

  resultFor(player: Player, rows: PlayerRow[]): PlayerResult | null {
    const found = rows.find((r) => r.id === player.id)
    if (!found) return null
    const row = { ...found, flagged: false }
    return {
      round: this.round,
      row,
      total: rows.length,
      totalChars: this.totalChars,
      series: speedSeries(player.samplesUntil(row.finishMs ?? (this.endedAt ?? 0) - (this.startAt ?? 0))),
      final: this.status === 'finished',
    }
  }

  state(): RoomState {
    return {
      code: this.code,
      round: this.round,
      status: this.status,
      settings: this.settings,
      capacity: this.capacity,
      playerCount: this.players.size,
      hostConnected: this.hostConnected,
      startAt: this.startAt,
      endsAt: this.endsAt,
      endedAt: this.endedAt,
      totalChars: this.totalChars,
    }
  }

  hostState(): HostState {
    return {
      ...this.state(),
      text: this.text,
      players: [...this.players.values()].map(({ id, nickname, connected }) => ({ id, nickname, connected })),
    }
  }
}
