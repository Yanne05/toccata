import { describe, expect, it } from 'vitest'
import { nicknameSchema, settingsSchema, textSchema } from '../../src/shared/schemas'
import { countWords, nicknameKey, normalizeText, splitGraphemes } from '../../src/shared/text'
import { TypingEngine } from '../../src/shared/engine'
import { DEFAULT_SETTINGS } from '../../src/shared/constants'

describe('texte', () => {
  it('normalise fins de ligne, tabulations, espaces multiples et caractères invisibles', () => {
    expect(normalizeText('  a\tb  c \r\n\r\n\r\n\r\n d\u200b…  ')).toBe('a b c\n\nd...')
  })
  it('compose les accents décomposés', () => {
    expect(splitGraphemes(normalizeText('e\u0301te\u0301'))).toEqual(['é', 't', 'é'])
  })
  it('protège les signes doubles sans changer ce qu’il faut taper', () => {
    const t = normalizeText('Vraiment ? « Oui »')
    expect(t).toBe('Vraiment\u00a0? «\u00a0Oui\u00a0»')
    const e = new TypingEngine(t, true)
    for (const c of 'Vraiment ? " Oui "') e.insert(c)
    expect(e.complete).toBe(true)
  })
  it('compte les mots français', () => {
    expect(countWords('L’été arrive, peut-être demain : 25 °C !')).toBe(6)
  })
  it('refuse un texte trop court, vide ou trop long', () => {
    expect(textSchema.safeParse('abc').success).toBe(false)
    expect(textSchema.safeParse(' \n '.repeat(20)).success).toBe(false)
    expect(textSchema.safeParse('a'.repeat(5001)).success).toBe(false)
    expect(textSchema.safeParse('a'.repeat(5000)).success).toBe(true)
  })
})

describe('pseudo et réglages', () => {
  it('nettoie et compare les pseudos sans tenir compte de la casse', () => {
    expect(nicknameSchema.parse('  Zoé \u202e  B ')).toBe('Zoé B')
    expect(nicknameKey('ZOÉ')).toBe(nicknameKey('zoé'))
    for (const bad of ['', '   ', '...', '\u200b', 'a'.repeat(21)]) expect(nicknameSchema.safeParse(bad).success).toBe(false)
  })
  it('valide les bornes des réglages', () => {
    expect(settingsSchema.safeParse(DEFAULT_SETTINGS).success).toBe(true)
    expect(settingsSchema.safeParse({ ...DEFAULT_SETTINGS, durationSec: 2 }).success).toBe(false)
    expect(settingsSchema.safeParse({ ...DEFAULT_SETTINGS, targetAccuracy: 101 }).success).toBe(false)
  })
})
