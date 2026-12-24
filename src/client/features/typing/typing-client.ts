import { LIMITS } from '@shared/constants'
import { TypingEngine, type InsertOutcome, type TypingOp } from '@shared/engine'
import type { RoomState, TypingResume } from '@shared/protocol'
import { request, serverNow, socket } from '@/net/connection'

const FLUSH_MS = 250

/** Changement affichable : intervalle de caractères à redessiner. */
export interface TypingChange {
  from: number
  to: number
  outcome: InsertOutcome | 'erased' | 'reset'
}

/**
 * Saisie locale d'une manche. L'affichage réagit sans attendre le réseau ; les
 * frappes sont numérotées et envoyées par lots, puis renvoyées après une
 * coupure à partir de la dernière confirmée par le serveur.
 */
export class TypingClient {
  readonly engine: TypingEngine
  /** Saisie refusée localement : temps écoulé ou manche terminée. */
  closed = false
  private acked: number
  private log: TypingOp[] = []
  private sending = false
  private readonly timer: ReturnType<typeof setInterval>
  private readonly listeners = new Set<(change: TypingChange) => void>()

  constructor(
    readonly text: string,
    readonly round: number,
    readonly startAt: number,
    readonly endsAt: number | null,
    settings: RoomState['settings'],
    resume: TypingResume | null,
  ) {
    this.engine = new TypingEngine(text, settings.allowCorrection)
    if (resume) this.engine.restore(resume.engine)
    this.acked = resume?.opCount ?? 0
    this.timer = setInterval(() => void this.flush(), FLUSH_MS)
  }

  dispose() {
    clearInterval(this.timer)
    this.listeners.clear()
  }

  subscribe(listener: (change: TypingChange) => void) {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  private emit(change: TypingChange) {
    this.listeners.forEach((l) => l(change))
  }

  elapsed(now = serverNow()) {
    return Math.max(0, Math.min(now, this.endsAt ?? Infinity) - this.startAt)
  }

  private get accepting() {
    const now = serverNow()
    return !this.closed && !this.engine.complete && now >= this.startAt && (this.endsAt === null || now <= this.endsAt)
  }

  insert(grapheme: string) {
    if (!this.accepting) return
    const from = this.engine.cursor
    const outcome = this.engine.insert(grapheme)
    if (outcome !== 'ignored') this.log.push([Math.round(this.elapsed()), grapheme])
    this.emit({ from, to: this.engine.cursor, outcome })
    if (this.engine.complete) void this.flush()
  }

  backspace(count: number) {
    if (!this.accepting) return
    const to = this.engine.cursor
    const removed = this.engine.backspace(count)
    if (!removed) return
    this.log.push([Math.round(this.elapsed()), removed])
    this.emit({ from: this.engine.cursor, to, outcome: 'erased' })
  }

  /**
   * Le clavier mobile réécrit la fin d'un mot. Sans correction, rien ne s'efface :
   * seuls les caractères attendus avancent, les autres ont déjà été comptés.
   */
  replace(count: number, graphemes: string[]) {
    this.backspace(count)
    for (const g of graphemes) if (this.engine.allowCorrection || this.engine.expects(g)) this.insert(g)
  }

  deleteWord() {
    const n = this.engine.previousWordLength()
    if (n) this.backspace(n)
  }

  async flush() {
    if (this.sending || this.log.length === 0 || !socket.connected) return
    this.sending = true
    const from = this.acked
    const ops = this.log.slice(0, LIMITS.opsPerBatch)
    const reply = await request('player:input', { round: this.round, from, ops })
    this.sending = false
    if (!reply.ok) return // Hors ligne ou ralenti : le même lot repartira au prochain passage.
    if (reply.resync) this.realign(reply.resync)
    else this.confirm(reply.opCount)
    if (this.log.length >= LIMITS.opsPerBatch || (this.log.length && this.engine.complete)) void this.flush()
  }

  private confirm(opCount: number) {
    if (opCount <= this.acked) return
    this.log = this.log.slice(opCount - this.acked)
    this.acked = opCount
  }

  /** Après une reconnexion : garde les frappes que le serveur n'a pas encore reçues. */
  reconnected(resume: TypingResume) {
    if (resume.opCount >= this.acked && resume.opCount <= this.acked + this.log.length) this.confirm(resume.opCount)
    else this.realign(resume)
    void this.flush()
  }

  private realign(resume: TypingResume) {
    this.engine.restore(resume.engine)
    this.acked = resume.opCount
    this.log = []
    this.emit({ from: 0, to: this.engine.target.length, outcome: 'reset' })
  }
}
