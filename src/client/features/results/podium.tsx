import type { PlayerRow } from '@shared/protocol'
import { duration, integer, ordinal, percent } from '@/lib/format'
import { cn } from '@/lib/utils'

const STEPS = {
  1: { height: 'h-36 sm:h-48', order: 'order-2', delay: '360ms', tone: 'bg-primary text-primary-foreground' },
  2: { height: 'h-24 sm:h-32', order: 'order-1', delay: '180ms', tone: 'bg-foreground text-background' },
  3: { height: 'h-16 sm:h-20', order: 'order-3', delay: '0ms', tone: 'bg-muted text-foreground' },
} as const

/** Les trois premiers. Le classement complet, juste en dessous, reste la référence. */
export function Podium({ rows }: { rows: PlayerRow[] }) {
  const top = rows.slice(0, 3)
  return (
    <ol className="mx-auto flex w-full max-w-2xl items-end justify-center gap-2 sm:gap-3" aria-label="Podium">
      {top.map((row) => {
        const step = STEPS[row.rank as 1 | 2 | 3]
        return (
          <li key={row.id} className={cn('min-w-0 max-w-56 flex-1', step.order)}>
            <div className="px-1 pb-3 text-center">
              <p className="truncate font-heading text-lg font-bold sm:text-2xl">{row.nickname}</p>
              <p className="tabular text-sm text-muted-foreground sm:text-base">
                {row.finishMs !== null ? duration(row.finishMs) : `${percent(row.completion)} du texte`}
              </p>
              <p className="tabular text-sm text-muted-foreground sm:text-base">{integer(row.wpm)} mots/min</p>
            </div>
            <div
              className={cn('animate-rise flex justify-center rounded-t-md pt-2 font-heading text-3xl font-extrabold sm:pt-3 sm:text-5xl', step.height, step.tone)}
              style={{ animationDelay: step.delay }}
            >
              {ordinal(row.rank)}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
