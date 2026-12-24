import { MAX_AHEAD_OF_ERROR } from './constants'
import { sameCharacter, splitGraphemes } from './text'

/**
 * Opération de saisie : [instant en ms depuis le départ, caractère saisi]
 * ou [instant, nombre de caractères effacés].
 */
export type TypingOp = [t: number, input: string | number]

export type InsertOutcome = 'correct' | 'incorrect' | 'ignored'

export interface EngineSnapshot {
  typed: string[]
  attempts: number
  correctAttempts: number
  blockedError: boolean
}

/**
 * Moteur de frappe déterministe, exécuté à l'identique dans le navigateur
 * (affichage immédiat) et sur le serveur (score faisant autorité).
 *
 * Correction autorisée : une erreur s'inscrit dans le texte et s'efface avec
 * la touche Retour arrière ; la saisie se bloque MAX_AHEAD_OF_ERROR caractères
 * après la première erreur restante.
 *
 * Correction désactivée : une erreur est comptée, mais le curseur attend le bon
 * caractère. Retour arrière est sans effet.
 */
export class TypingEngine {
  readonly target: string[]
  readonly allowCorrection: boolean
  typed: string[] = []
  attempts = 0
  correctAttempts = 0
  /** Sans correction : la dernière frappe à la position courante était fausse. */
  blockedError = false
  private errorPositions: number[] = []

  constructor(text: string, allowCorrection: boolean) {
    this.target = splitGraphemes(text)
    this.allowCorrection = allowCorrection
  }

  get cursor() {
    return this.typed.length
  }
  get errors() {
    return this.attempts - this.correctAttempts
  }
  get correctChars() {
    return this.typed.length - this.errorPositions.length
  }
  get remainingErrors() {
    return this.errorPositions.length
  }
  get firstError() {
    return this.errorPositions[0] ?? -1
  }
  get complete() {
    return this.typed.length === this.target.length && this.errorPositions.length === 0
  }
  /** Une correction est nécessaire avant de pouvoir continuer. */
  get mustCorrect() {
    if (this.errorPositions.length === 0) return false
    return this.typed.length >= this.target.length || this.typed.length - this.errorPositions[0]! > MAX_AHEAD_OF_ERROR
  }

  isErrorAt(index: number) {
    return index < this.typed.length && !sameCharacter(this.target[index]!, this.typed[index]!)
  }

  /** Le caractère est celui attendu à la position courante. */
  expects(input: string) {
    return this.typed.length < this.target.length && sameCharacter(this.target[this.typed.length]!, input)
  }

  insert(input: string): InsertOutcome {
    if (this.typed.length >= this.target.length || this.mustCorrect) return 'ignored'
    const index = this.typed.length
    const ok = sameCharacter(this.target[index]!, input)
    this.attempts++
    if (ok) {
      this.correctAttempts++
      this.typed.push(input)
      this.blockedError = false
      return 'correct'
    }
    if (this.allowCorrection) {
      this.typed.push(input)
      this.errorPositions.push(index)
    } else {
      this.blockedError = true
    }
    return 'incorrect'
  }

  /** Retourne le nombre de caractères réellement effacés. */
  backspace(count = 1): number {
    if (!this.allowCorrection) return 0
    const removed = Math.min(count, this.typed.length)
    this.typed.length -= removed
    while (this.errorPositions.length && this.errorPositions.at(-1)! >= this.typed.length) this.errorPositions.pop()
    return removed
  }

  /** Nombre de caractères à effacer pour « supprimer le mot précédent ». */
  previousWordLength(): number {
    let i = this.typed.length
    const blank = (index: number) => /^\s$/.test(this.typed[index]!)
    while (i > 0 && blank(i - 1)) i--
    while (i > 0 && !blank(i - 1)) i--
    return this.typed.length - i
  }

  apply(input: string | number): InsertOutcome | 'erased' {
    if (typeof input === 'string') return this.insert(input)
    this.backspace(input)
    return 'erased'
  }

  snapshot(): EngineSnapshot {
    return {
      typed: [...this.typed],
      attempts: this.attempts,
      correctAttempts: this.correctAttempts,
      blockedError: this.blockedError,
    }
  }

  restore(s: EngineSnapshot) {
    this.typed = [...s.typed]
    this.attempts = s.attempts
    this.correctAttempts = s.correctAttempts
    this.blockedError = s.blockedError
    this.errorPositions = []
    for (let i = 0; i < this.typed.length; i++) if (this.isErrorAt(i)) this.errorPositions.push(i)
  }
}
