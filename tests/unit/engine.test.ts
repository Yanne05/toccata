import { describe, expect, it } from 'vitest'
import { MAX_AHEAD_OF_ERROR } from '../../src/shared/constants'
import { TypingEngine } from '../../src/shared/engine'
import { splitGraphemes } from '../../src/shared/text'

const type = (e: TypingEngine, s: string) => splitGraphemes(s).map((g) => e.insert(g))

describe('moteur de frappe, correction autorisée', () => {
  it('termine quand le texte saisi correspond exactement', () => {
    const e = new TypingEngine('Été 2026 !\nFin.', true)
    type(e, 'Été 2026 !\nFin.')
    expect(e.complete).toBe(true)
    expect([e.attempts, e.correctAttempts, e.errors]).toEqual([15, 15, 0])
  })

  it('garde la trace d’une erreur corrigée', () => {
    const e = new TypingEngine('chat', true)
    type(e, 'chst')
    expect(e.isErrorAt(2)).toBe(true)
    expect(e.correctChars).toBe(3)
    expect(e.complete).toBe(false)
    e.backspace(2)
    type(e, 'at')
    expect(e.complete).toBe(true)
    expect(e.errors).toBe(1)
    expect(e.attempts).toBe(6)
  })

  it('ne termine pas tant qu’une erreur subsiste et ignore la suite', () => {
    const e = new TypingEngine('ab', true)
    type(e, 'ax')
    expect(e.mustCorrect).toBe(true)
    expect(e.insert('z')).toBe('ignored')
    expect(e.attempts).toBe(2)
  })

  it('bloque la frappe au hasard après une erreur', () => {
    const e = new TypingEngine('a'.repeat(100), true)
    e.insert('x')
    const outcomes = type(e, 'a'.repeat(50))
    expect(outcomes.filter((o) => o === 'correct')).toHaveLength(MAX_AHEAD_OF_ERROR)
    expect(e.mustCorrect).toBe(true)
    e.backspace(MAX_AHEAD_OF_ERROR + 1)
    expect(e.mustCorrect).toBe(false)
    expect(e.firstError).toBe(-1)
  })

  it('ne compte pas Retour arrière comme une tentative et ne descend pas sous zéro', () => {
    const e = new TypingEngine('abc', true)
    e.insert('a')
    expect(e.backspace(9)).toBe(1)
    expect(e.backspace()).toBe(0)
    expect(e.attempts).toBe(1)
  })

  it('efface le mot précédent', () => {
    const e = new TypingEngine('un deux trois', true)
    type(e, 'un deux ')
    expect(e.previousWordLength()).toBe(5)
  })

  it('traite émojis composés et accents combinants comme un seul caractère', () => {
    const e = new TypingEngine('a👩‍🏫é', true)
    expect(e.target).toHaveLength(3)
    type(e, 'a👩‍🏫é')
    expect(e.complete).toBe(true)
  })

  it('accepte les équivalents clavier des signes typographiques', () => {
    const e = new TypingEngine('L’« été »\u00a0—', true)
    type(e, 'L\'" été" -'.replace('" été"', '" été "').replace('" -', '" -'))
    expect(e.errors).toBe(0)
  })

  it('se restaure à l’identique', () => {
    const e = new TypingEngine('bonjour', true)
    type(e, 'bxn')
    const copy = new TypingEngine('bonjour', true)
    copy.restore(JSON.parse(JSON.stringify(e.snapshot())))
    expect(copy.snapshot()).toEqual(e.snapshot())
    expect(copy.firstError).toBe(1)
    expect(copy.correctChars).toBe(2)
  })
})

describe('moteur de frappe, correction désactivée', () => {
  it('attend le bon caractère et compte chaque erreur', () => {
    const e = new TypingEngine('oui', false)
    e.insert('o')
    expect(e.insert('x')).toBe('incorrect')
    expect(e.insert('y')).toBe('incorrect')
    expect([e.cursor, e.errors, e.blockedError]).toEqual([1, 2, true])
    expect(e.backspace()).toBe(0)
    type(e, 'ui')
    expect(e.complete).toBe(true)
    expect(e.errors).toBe(2)
  })
})
