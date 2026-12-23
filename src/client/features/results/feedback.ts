import type { PlayerResult } from '@shared/protocol'
import { integer, plural } from '@/lib/format'

/** Une ou deux phrases, tirées uniquement des mesures de la course. */
export function feedback({ row, series, totalChars }: PlayerResult): string {
  if (row.accuracy === null) return 'Aucun caractère saisi pendant cette course.'
  const parts: string[] = []
  const missing = totalChars - row.correctChars
  if (row.finishMs === null) parts.push(`Il restait ${plural(missing, 'caractère')} à reproduire.`)

  if (row.errors === 0) parts.push('Aucune faute de frappe.')
  else if (row.accuracy < 90)
    parts.push(`Une frappe sur ${integer(100 / (100 - row.accuracy))} était fausse : ralentir légèrement vous ferait gagner du temps.`)
  else if (row.accuracy >= 97) parts.push(`Frappe très sûre, avec seulement ${plural(row.errors, 'faute')}.`)

  if (series.length >= 4 && parts.length < 2) {
    const half = Math.floor(series.length / 2)
    const mean = (points: typeof series) => points.reduce((sum, p) => sum + p.wpm, 0) / points.length
    const start = mean(series.slice(0, half))
    const change = start > 0 ? (mean(series.slice(-half)) / start - 1) * 100 : 0
    if (change <= -15) parts.push(`Votre vitesse a baissé de ${integer(-change)} % dans la seconde moitié.`)
    else if (change >= 15) parts.push(`Vous avez accéléré de ${integer(change)} % dans la seconde moitié.`)
    else parts.push('Votre rythme est resté régulier du début à la fin.')
  }
  return parts.slice(0, 2).join(' ')
}
