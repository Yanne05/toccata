/** Vitesse nette : (caractères corrects / 5) / minutes écoulées. */
export function netWpm(correctChars: number, elapsedMs: number): number {
  if (elapsedMs <= 0 || correctChars <= 0) return 0
  return correctChars / 5 / (elapsedMs / 60_000)
}

/** Précision en %, ou null tant qu'aucun caractère n'a été saisi. */
export function accuracy(correctAttempts: number, attempts: number): number | null {
  return attempts === 0 ? null : (correctAttempts / attempts) * 100
}

/** Progression en % : caractères correctement reproduits / caractères requis. */
export function completion(correctChars: number, totalChars: number): number {
  return totalChars === 0 ? 0 : (correctChars / totalChars) * 100
}

export interface Rankable {
  finishMs: number | null
  completion: number
  accuracy: number | null
  wpm: number
  errors: number
  /** Ordre d'arrivée dans la salle, unique. */
  joinOrder: number
}

/**
 * Ordre du classement, entièrement déterministe :
 *  1. texte terminé avant texte inachevé ;
 *  2. entre participants ayant terminé : temps le plus court ;
 *  3. entre participants n'ayant pas terminé : progression la plus élevée ;
 *  4. précision la plus élevée ;
 *  5. vitesse nette la plus élevée ;
 *  6. départage : moins d'erreurs, puis ordre d'arrivée dans la salle.
 */
export function compareRank(a: Rankable, b: Rankable): number {
  const aDone = a.finishMs !== null
  const bDone = b.finishMs !== null
  if (aDone !== bDone) return aDone ? -1 : 1
  if (aDone && bDone && a.finishMs !== b.finishMs) return a.finishMs! - b.finishMs!
  if (!aDone && a.completion !== b.completion) return b.completion - a.completion
  return (
    (b.accuracy ?? 0) - (a.accuracy ?? 0) || b.wpm - a.wpm || a.errors - b.errors || a.joinOrder - b.joinOrder
  )
}

export function rank<T extends Rankable>(items: T[]): (T & { rank: number })[] {
  return [...items].sort(compareRank).map((item, i) => ({ ...item, rank: i + 1 }))
}

export interface SpeedPoint {
  t: number
  wpm: number
}

/**
 * Transforme des relevés [instant, caractères corrects cumulés] en vitesse par
 * intervalle. Retourne une série vide si les données sont insuffisantes.
 */
export function speedSeries(samples: [number, number][], maxPoints = 40): SpeedPoint[] {
  if (samples.length < 6) return []
  const step = Math.max(2, Math.ceil((samples.length - 1) / maxPoints))
  const points: SpeedPoint[] = []
  for (let i = step; i < samples.length + step - 1; i += step) {
    const to = samples[Math.min(i, samples.length - 1)]!
    const from = samples[Math.min(i, samples.length - 1) - step] ?? samples[0]!
    if (to[0] > from[0]) points.push({ t: to[0], wpm: netWpm(Math.max(0, to[1] - from[1]), to[0] - from[0]) })
  }
  return points.length >= 3 ? points : []
}
