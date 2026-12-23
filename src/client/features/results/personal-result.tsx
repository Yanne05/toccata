import { Check, X } from 'lucide-react'
import type { GameSettings, PlayerResult } from '@shared/protocol'
import { duration, integer, ordinal, precisePercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import { feedback } from './feedback'
import { SpeedChart } from './speed-chart'

export function PersonalResult({ result, settings }: { result: PlayerResult; settings: GameSettings }) {
  const { row, total, totalChars, series, final } = result
  const goals = [
    settings.targetWpm !== null && {
      label: `${integer(settings.targetWpm)} mots/min`,
      met: row.wpm >= settings.targetWpm,
    },
    settings.targetAccuracy !== null && {
      label: `${settings.targetAccuracy} % de précision`,
      met: (row.accuracy ?? 0) >= settings.targetAccuracy,
    },
  ].filter((g) => g !== false)

  return (
    <section aria-labelledby="mon-resultat">
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[auto_minmax(0,1fr)]">
        <div>
          <h1 id="mon-resultat" className="text-xl font-medium tracking-normal">
            {row.nickname}, vous êtes
          </h1>
          <p className="tabular mt-1 flex items-baseline gap-3 font-heading font-extrabold leading-none tracking-[-0.04em]">
            <span className="rounded-md bg-primary px-4 pb-2 pt-1 text-[clamp(4.5rem,14vw,7.5rem)] text-primary-foreground" data-testid="final-rank">
              {ordinal(row.rank)}
            </span>
            <span className="text-2xl font-medium tracking-normal text-muted-foreground">sur {total}</span>
          </p>
        </div>
        <dl className="grid grid-cols-2 content-end gap-x-6 gap-y-5 sm:grid-cols-3">
          <Figure label="Vitesse moyenne" value={integer(row.wpm)} unit="mots/min" strong />
          <Figure label="Précision" value={precisePercent(row.accuracy)} strong />
          <Figure
            label={row.finishMs === null ? 'Temps' : 'Temps de course'}
            value={row.finishMs === null ? 'Non terminé' : duration(row.finishMs)}
            strong
          />
          <Figure label="Fautes de frappe" value={integer(row.errors)} />
          <Figure label="Caractères corrects" value={`${integer(row.correctChars)} sur ${integer(totalChars)}`} />
          <Figure label="Texte reproduit" value={precisePercent(row.completion)} />
        </dl>
      </div>
      <p className="mt-8 max-w-[60ch] text-lg">{feedback(result)}</p>
      {!final && (
        <p role="status" className="mt-2 text-muted-foreground">
          La course continue. Votre rang sera confirmé à la fin.
        </p>
      )}
      {goals.length > 0 && (
        <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-2" aria-label="Objectifs">
          {goals.map((g) => (
            <li key={g.label} className={cn('flex items-center gap-2 font-medium', g.met ? 'text-success' : 'text-muted-foreground')}>
              {g.met ? <Check className="size-5" aria-hidden /> : <X className="size-5" aria-hidden />}
              Objectif {g.label} {g.met ? 'atteint' : 'non atteint'}
            </li>
          ))}
        </ul>
      )}
      {series.length > 0 && (
        <div className="mt-10 max-w-3xl">
          <SpeedChart series={series} average={row.wpm} target={settings.targetWpm} />
        </div>
      )}
    </section>
  )
}

function Figure({ label, value, unit, strong }: { label: string; value: string; unit?: string; strong?: boolean }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dd className={cn('tabular font-heading font-bold leading-tight', strong ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl')}>
        {value}
        {unit && <span className="ml-1.5 font-sans text-base font-normal text-muted-foreground">{unit}</span>}
      </dd>
      <dt className="text-sm text-muted-foreground">{label}</dt>
    </div>
  )
}
