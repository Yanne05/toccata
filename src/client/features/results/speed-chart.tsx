import type { SpeedPoint } from '@shared/scoring'
import { clock, integer } from '@/lib/format'

const W = 600
const H = 150

/** Vitesse nette par intervalle, d'après les relevés du serveur. */
export function SpeedChart({ series, average, target }: { series: SpeedPoint[]; average: number; target: number | null }) {
  const end = series.at(-1)!.t
  const top = Math.max(...series.map((p) => p.wpm), average, target ?? 0) * 1.12 || 1
  const x = (t: number) => (t / end) * W
  const y = (v: number) => H - (v / top) * H
  // Chaque point vaut pour l'intervalle qui le précède : le premier est donc prolongé jusqu'au départ.
  const line = [{ t: 0, wpm: series[0]!.wpm }, ...series].map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.wpm).toFixed(1)}`).join('')
  const best = series.reduce((a, b) => (b.wpm > a.wpm ? b : a))
  const low = series.reduce((a, b) => (b.wpm < a.wpm ? b : a))
  return (
    <figure>
      <figcaption className="mb-3 font-medium">Vitesse pendant la course</figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-36 w-full overflow-visible border-b border-input"
        role="img"
        aria-label={`Vitesse entre ${integer(low.wpm)} et ${integer(best.wpm)} mots par minute, moyenne ${integer(average)}.`}
      >
        <line x1="0" x2={W} y1={y(average)} y2={y(average)} stroke="var(--input)" strokeDasharray="2 6" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        {target !== null && (
          <line x1="0" x2={W} y1={y(target)} y2={y(target)} stroke="var(--success)" strokeWidth="1.5" strokeDasharray="10 5" vectorEffect="non-scaling-stroke" />
        )}
        <path d={line} fill="none" stroke="var(--foreground)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="tabular mt-1.5 flex justify-between text-sm text-muted-foreground">
        <span>0:00</span>
        <span>{clock(end)}</span>
      </div>
      <ul className="tabular mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <li className="flex items-center gap-2">
          <span className="w-6 border-t-[2.5px] border-foreground" aria-hidden /> Pointe à {integer(best.wpm)} mots/min
        </li>
        <li className="flex items-center gap-2">
          <span className="w-6 border-t-2 border-dotted border-input" aria-hidden /> Moyenne {integer(average)}
        </li>
        {target !== null && (
          <li className="flex items-center gap-2">
            <span className="w-6 border-t-2 border-dashed border-success" aria-hidden /> Objectif {integer(target)}
          </li>
        )}
      </ul>
    </figure>
  )
}
