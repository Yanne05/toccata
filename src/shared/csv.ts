import type { PlayerRow, PlayerStatus } from './protocol'

const STATUS: Record<PlayerStatus, string> = {
  waiting: 'Sans saisie',
  typing: 'Inachevé',
  finished: 'Terminé',
  left: 'Abandon',
}

const decimal = (n: number, digits = 1) => n.toFixed(digits).replace('.', ',')

function cell(value: string | number): string {
  let text = String(value)
  // Un tableur exécuterait un pseudo commençant par ces caractères comme une formule.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** CSV lisible directement par Excel en français : UTF-8 avec BOM, point-virgule, virgule décimale. */
export function resultsToCsv(rows: PlayerRow[]): string {
  const header = [
    'Rang',
    'Participant',
    'Statut',
    'Temps (s)',
    'Vitesse (mots/min)',
    'Précision (%)',
    'Erreurs',
    'Caractères corrects',
    'Progression (%)',
  ]
  const lines = rows.map((r) => [
    r.rank,
    r.nickname,
    STATUS[r.status],
    r.finishMs === null ? '' : decimal(r.finishMs / 1000, 2),
    decimal(r.wpm),
    r.accuracy === null ? '' : decimal(r.accuracy),
    r.errors,
    r.correctChars,
    decimal(r.completion),
  ])
  return '\ufeff' + [header, ...lines].map((l) => l.map(cell).join(';')).join('\r\n') + '\r\n'
}
