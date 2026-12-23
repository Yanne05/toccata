import { ESTIMATE_WPM } from './constants'

const segmenter = new Intl.Segmenter('fr', { granularity: 'grapheme' })

/** Découpe en caractères perçus : « é », un émoji composé ou une lettre comptent pour un. */
export function splitGraphemes(value: string): string[] {
  // Voie rapide : sans diacritique combinant ni caractère hors latin courant.
  if (/^[\n\x20-\x7e\xa0-\u02ff\u2010-\u2027\u202f\u20ac]*$/.test(value)) return value.split('')
  return Array.from(segmenter.segment(value), (s) => s.segment)
}

// Contrôles, marques d'ordre bidirectionnel et caractères de largeur nulle
// (le liant U+200D est conservé : il compose les émojis).
const INVISIBLE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g

/** Normalise le texte fourni par l'animateur pour qu'il soit saisissable au clavier. */
export function normalizeText(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/\r\n?|\u2028|\u2029/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/…/g, '...')
    .replace(INVISIBLE, '')
    .replace(/[^\S\n]+/g, (spaces) => (/[\u00a0\u202f]/.test(spaces) ? '\u00a0' : ' '))
    .replace(/[^\S\n]*\n[^\S\n]*/g, '\n')
    // Typographie française : un signe double ne se retrouve jamais seul en début ou fin de ligne.
    .replace(/« /g, '«\u00a0')
    .replace(/ ([»?!:;])/g, '\u00a0$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const EQUIVALENTS: Record<string, string> = {
  '\u00a0': ' ',
  '\u202f': ' ',
  '\u2009': ' ',
  '’': "'",
  '‘': "'",
  'ʼ': "'",
  '“': '"',
  '”': '"',
  '„': '"',
  '«': '"',
  '»': '"',
  '–': '-',
  '—': '-',
  '‑': '-',
}

const canonical = (g: string) => EQUIVALENTS[g] ?? g

/**
 * Compare le caractère attendu et le caractère saisi. Les variantes
 * typographiques absentes des claviers (apostrophe courbe, guillemets
 * français, espace insécable, tirets longs) acceptent leur équivalent direct.
 */
export function sameCharacter(expected: string, typed: string): boolean {
  return expected === typed || canonical(expected) === canonical(typed)
}

export function countWords(text: string): number {
  return text.match(/[\p{L}\p{N}]+(?:['’\-‑][\p{L}\p{N}]+)*/gu)?.length ?? 0
}

export function textStats(raw: string) {
  const text = normalizeText(raw)
  const characters = splitGraphemes(text).length
  return {
    characters,
    words: countWords(text),
    estimatedSeconds: Math.round((characters / 5 / ESTIMATE_WPM) * 60),
  }
}

export function cleanNickname(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/\s/g, ' ')
    .replace(INVISIBLE, '')
    .replace(/ +/g, ' ')
    .trim()
}

/** Clé de comparaison : « Zoé », « zoé » et « ZOÉ » désignent le même pseudo. */
export const nicknameKey = (nickname: string) => cleanNickname(nickname).normalize('NFKC').toLocaleLowerCase('fr')
