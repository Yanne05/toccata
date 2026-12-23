import type { PlayerRow } from '@shared/protocol'
import { PlayerStatus } from '@/components/player-status'
import { duration, integer, percent, precisePercent } from '@/lib/format'
import { useFlip } from '@/lib/hooks'
import { cn } from '@/lib/utils'
import { TriangleAlert } from 'lucide-react'

interface LeaderboardProps {
  rows: PlayerRow[]
  meId?: string
  /** Course terminée : valeurs définitives. */
  over?: boolean
  /** Projection : deux colonnes au-delà de seize participants. */
  dense?: boolean
}

const GRID =
  'grid grid-cols-[2.2rem_minmax(0,1fr)_3.6rem_4.6rem] items-center gap-x-3 @3xl:grid-cols-[2.4rem_minmax(7rem,1.1fr)_minmax(6rem,1.3fr)_3.4rem_4.4rem_4.2rem_3.6rem_6.4rem_7.4rem]'

/** Tableau commun au suivi en direct et aux résultats : une ligne, un participant. */
export function Leaderboard({ rows, meId, over = false, dense = false }: LeaderboardProps) {
  const order = rows.map((r) => r.id).join()
  const split = dense && rows.length > 16
  const list = useFlip<HTMLDivElement>(`${order}:${split}`)
  const perColumn = Math.ceil(rows.length / 2)
  const header = (
    <>
      <span role="columnheader">Rang</span>
      <span role="columnheader">Participant</span>
      <span role="columnheader" className="hidden @3xl:block">
        Progression
      </span>
      <span role="columnheader" className="hidden text-right @3xl:block">
        <span className="sr-only">Texte reproduit</span>
        <span aria-hidden>%</span>
      </span>
      <span role="columnheader" className="text-right">
        mots/min
      </span>
      <span role="columnheader" className="hidden text-right @3xl:block">
        Précision
      </span>
      <span role="columnheader" className="hidden text-right @3xl:block">
        Fautes
      </span>
      <span role="columnheader" className="text-right">
        Temps
      </span>
      <span role="columnheader" className="hidden pl-2 @3xl:block">
        État
      </span>
    </>
  )
  const headerClass = cn(GRID, 'px-3 pb-2 text-xs text-muted-foreground')
  return (
    <div role="table" aria-label="Classement" aria-rowcount={rows.length + 1} className={cn(split && 'min-[1500px]:grid min-[1500px]:grid-cols-2 min-[1500px]:gap-x-8')}>
      <div role="rowgroup" className="@container">
        <div role="row" className={headerClass}>
          {header}
        </div>
      </div>
      {split && (
        <div className="@container hidden min-[1500px]:block" aria-hidden>
          <div className={headerClass}>{header}</div>
        </div>
      )}
      <div
        ref={list}
        role="rowgroup"
        className={cn('relative grid auto-rows-auto', split && 'min-[1500px]:col-span-2 min-[1500px]:grid-flow-col min-[1500px]:grid-cols-2 min-[1500px]:gap-x-8')}
        style={split ? ({ '--rows': perColumn } as React.CSSProperties) : undefined}
        data-split={split || undefined}
      >
        {rows.map((row) => (
          <div key={row.id} data-flip={row.id} role="presentation" className="@container bg-background">
            <Row row={row} me={row.id === meId} over={over} compact={split} large={dense && !split} />
          </div>
        ))}
      </div>
    </div>
  )
}

function Row({ row, me, over, compact, large }: { row: PlayerRow; me: boolean; over: boolean; compact: boolean; large: boolean }) {
  const finished = row.status === 'finished'
  const away = !over && !finished && !row.connected
  return (
    <div
      role="row"
      data-testid="board-row"
      className={cn(
        GRID,
        'tabular border-t px-3',
        compact ? 'min-h-9 py-1 text-[0.95rem] min-[1500px]:min-h-8 min-[1500px]:py-0' : large ? 'min-h-12 py-1.5 @5xl:min-h-15 @5xl:text-xl' : 'min-h-12 py-1.5',
        me && 'rounded-sm bg-primary text-primary-foreground [&_*]:text-primary-foreground',
      )}
    >
      <span role="cell" className="font-heading text-lg font-bold">
        {row.rank}
      </span>
      <span role="cell" className={cn('min-w-0', away && 'text-muted-foreground')}>
        <span className="flex items-center gap-2">
          <span className="truncate font-medium">{row.nickname}</span>
          {me && <span className="shrink-0 text-sm">(vous)</span>}
          {row.flagged && (
            <span
              className="shrink-0 text-warning"
              role="img"
              aria-label="Saisie anormale refusée"
              title="Le serveur a refusé une saisie trop rapide pour un clavier."
            >
              <TriangleAlert className="size-4" aria-hidden />
            </span>
          )}
        </span>
      </span>
      <span role="cell" className="hidden @3xl:block">
        <Track value={row.completion} finished={finished} name={row.nickname} me={me} />
      </span>
      <span role="cell" className="hidden text-right @3xl:block">
        {percent(row.completion)}
      </span>
      <span role="cell" className="text-right font-medium">
        {integer(row.wpm)}
      </span>
      <span role="cell" className="hidden text-right @3xl:block">
        {over ? precisePercent(row.accuracy) : percent(row.accuracy)}
      </span>
      <span role="cell" className="hidden text-right @3xl:block">
        {row.errors}
      </span>
      <span role="cell" className="text-right text-[0.92em]">
        {row.finishMs === null ? <span aria-label="non terminé">–</span> : duration(row.finishMs)}
      </span>
      <span role="cell" className="hidden pl-2 text-sm @3xl:block">
        <PlayerStatus row={row} over={over} />
      </span>
      {/* Écrans étroits : la piste et les mesures secondaires passent sous le pseudo. */}
      <span role="cell" className="col-span-3 col-start-2 pb-1 @3xl:hidden">
        <Track value={row.completion} finished={finished} name={row.nickname} me={me} />
        <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          <PlayerStatus row={row} over={over} />
          <span>{percent(row.completion)}</span>
          <span>{percent(row.accuracy)} juste</span>
          <span>{row.errors >= 2 ? `${row.errors} fautes` : `${row.errors} faute`}</span>
        </span>
      </span>
    </div>
  )
}

/** La piste : une ligne de texte dont le bloc curseur avance. */
function Track({ value, finished, name, me }: { value: number; finished: boolean; name: string; me: boolean }) {
  return (
    <span
      role="progressbar"
      aria-label={`Progression de ${name}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.floor(value)}
      className="relative block h-4 overflow-clip [overflow-clip-margin:2px]"
    >
      <span className={cn('absolute inset-x-0 top-1/2 h-px', me ? 'bg-primary-foreground/50' : 'bg-input')} />
      <span
        className="absolute inset-y-0 left-0 right-2 origin-left transition-transform duration-700 ease-linear"
        style={{ transform: `translateX(${value}%)` }}
      >
        <span className={cn('absolute inset-y-0 left-0 w-2 rounded-[2px]', finished ? 'bg-success' : me ? 'bg-primary-foreground' : 'bg-primary ring-1 ring-foreground/70')} />
      </span>
      <span
        className={cn('absolute left-0 right-2 top-1/2 h-[3px] -translate-y-1/2 origin-left transition-transform duration-700 ease-linear', finished ? 'bg-success' : me ? 'bg-primary-foreground' : 'bg-foreground')}
        style={{ transform: `translateY(-50%) scaleX(${value / 100})` }}
      />
    </span>
  )
}
