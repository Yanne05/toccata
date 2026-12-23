const nf = (digits: number) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const zero = nf(0)
const one = nf(1)
const two = nf(2)

export const integer = (n: number) => zero.format(Math.round(n))
/** Pourcentage tronqué : 99,9 % ne doit pas devenir 100 %. */
export const percent = (n: number | null) => (n === null ? '–' : `${zero.format(Math.floor(n))} %`)
export const precisePercent = (n: number | null) =>
  n === null ? '–' : `${Number.isInteger(n) ? zero.format(n) : one.format(n)} %`

/** 1:05 */
export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** 27,48 s ou 1 min 05,30 s */
export function duration(ms: number) {
  if (ms < 60_000) return `${two.format(Math.floor(ms / 10) / 100)} s`
  const minutes = Math.floor(ms / 60_000)
  const seconds = Math.floor((ms % 60_000) / 10) / 100
  return `${minutes} min ${seconds < 10 ? '0' : ''}${two.format(seconds)} s`
}

/** Durée réglée ou estimée : 45 s, 2 min, 1 min 30 s */
export function roughDuration(seconds: number) {
  if (seconds < 60) return `${seconds} s`
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return s ? `${m} min ${s} s` : `${m} min`
}

export const plural = (n: number, one: string, many = `${one}s`) => `${zero.format(n)} ${n >= 2 ? many : one}`
export const ordinal = (n: number) => (n === 1 ? '1er' : `${n}e`)
export const codeGroups = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`
