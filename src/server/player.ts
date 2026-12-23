import { LIMITS } from '../shared/constants'
import { TypingEngine, type TypingOp } from '../shared/engine'
import type { PlayerRow, PlayerStatus, TypingResume } from '../shared/protocol'
import { accuracy, completion, netWpm, type Rankable } from '../shared/scoring'
import { splitGraphemes } from '../shared/text'

/** Une saisie déclarée peut précéder le dernier message reçu de cette durée au plus. */
const BACKDATE_TOLERANCE_MS = 1500
/** Au-delà de ce débit sur une seconde glissante, la saisie n'est pas humaine. */
const MAX_CHARS_PER_SECOND = 40
const SAMPLE_EVERY_MS = 1000

export class Player {
  connected = true
  disconnectedAt: number | null = null
  socketId: string | null = null
  /** A quitté volontairement pendant la partie. */
  left = false
  /** A quitté la salle : sa ligne reste au classement jusqu'à la manche suivante. */
  gone = false
  flagged = false

  engine: TypingEngine | null = null
  opCount = 0
  finishMs: number | null = null
  samples: [number, number][] = [[0, 0]]
  private lastOpT = 0
  private lastReceiptT = 0
  private recentInserts: number[] = []

  constructor(
    readonly id: string,
    readonly token: string,
    readonly nickname: string,
    readonly joinOrder: number,
  ) {}

  prepare(text: string, allowCorrection: boolean) {
    this.engine = new TypingEngine(text, allowCorrection)
    this.reset()
  }

  clear() {
    this.engine = null
    this.reset()
  }

  private reset() {
    this.opCount = 0
    this.finishMs = null
    this.samples = [[0, 0]]
    this.lastOpT = 0
    this.lastReceiptT = 0
    this.recentInserts = []
    this.flagged = false
    this.left = false
  }

  /** Relevés complétés jusqu'à la fin : une pause finale compte dans la courbe. */
  samplesUntil(end: number): [number, number][] {
    const last = this.samples.at(-1)!
    return end - last[0] >= SAMPLE_EVERY_MS ? [...this.samples, [end, last[1]]] : this.samples
  }

  resume(round: number): TypingResume | null {
    return this.engine && { round, opCount: this.opCount, engine: this.engine.snapshot() }
  }

  /**
   * Rejoue les opérations reçues. Le client ne transmet jamais de score : il
   * déclare des frappes horodatées, que le serveur borne et recalcule.
   * Retourne `false` si le client doit se réaligner sur l'état du serveur.
   */
  applyOps(from: number, ops: TypingOp[], elapsedMs: number, limitMs: number): boolean {
    const engine = this.engine
    if (!engine || this.finishMs !== null) return true
    if (from > this.opCount) return false

    const floor = Math.max(0, this.lastReceiptT - BACKDATE_TOLERANCE_MS)
    // Un lot plein annonce une suite (vidage après coupure) : la borne attend le dernier.
    if (ops.length < LIMITS.opsPerBatch) this.lastReceiptT = elapsedMs

    // Les opérations déjà traitées (renvoi après coupure) sont ignorées.
    for (const [claimed, input] of ops.slice(this.opCount - from)) {
      const t = Math.round(Math.min(elapsedMs, Math.max(claimed, this.lastOpT, floor)))
      if (t > limitMs) return true
      if (typeof input === 'string') {
        if (input.length > 1 && splitGraphemes(input).length !== 1) return this.refuse()
        this.recentInserts = this.recentInserts.filter((x) => x > t - 1000)
        if (this.recentInserts.length >= MAX_CHARS_PER_SECOND) return this.refuse()
        this.recentInserts.push(t)
      }
      engine.apply(input)
      this.opCount++
      this.lastOpT = t
      const last = this.samples.at(-1)!
      if (engine.complete) {
        this.finishMs = Math.max(1, t)
        this.samples.push([this.finishMs, engine.correctChars])
        return true
      }
      if (t - last[0] >= SAMPLE_EVERY_MS) this.samples.push([t, engine.correctChars])
    }
    return true
  }

  private refuse() {
    this.flagged = true
    return false
  }

  status(): PlayerStatus {
    if (this.finishMs !== null) return 'finished'
    if (this.left) return 'left'
    return this.engine && this.engine.attempts > 0 ? 'typing' : 'waiting'
  }

  /** Mesures à l'instant `elapsedMs`, figées à l'arrivée pour qui a terminé. */
  measure(elapsedMs: number): Omit<PlayerRow, 'rank'> & Rankable {
    const e = this.engine
    const correct = e?.correctChars ?? 0
    return {
      id: this.id,
      nickname: this.nickname,
      connected: this.connected,
      status: this.status(),
      wpm: netWpm(correct, this.finishMs ?? elapsedMs),
      accuracy: e ? accuracy(e.correctAttempts, e.attempts) : null,
      errors: e?.errors ?? 0,
      correctChars: correct,
      completion: e ? completion(correct, e.target.length) : 0,
      finishMs: this.finishMs,
      flagged: this.flagged,
      joinOrder: this.joinOrder,
    }
  }
}
