import { Square } from 'lucide-react'
import { useState } from 'react'
import type { HostState, PlayerRow } from '@shared/protocol'
import { Header } from '@/components/header'
import { Button } from '@/components/ui/button'
import { Leaderboard } from '@/features/results/leaderboard'
import { clock } from '@/lib/format'
import { usePolled } from '@/lib/hooks'
import { cn } from '@/lib/utils'
import { serverNow } from '@/net/connection'
import { host } from '@/net/host-session'
import { ConfirmDialog } from './confirm-dialog'
import { FullscreenButton } from './fullscreen-button'

export function HostMonitor({ state, rows }: { state: HostState; rows: PlayerRow[] }) {
  const [ending, setEnding] = useState(false)
  const { startAt, endsAt } = state
  const time = usePolled(
    () => (endsAt === null ? clock(serverNow() - startAt!) : clock(Math.ceil(Math.max(0, endsAt - serverNow()) / 1000) * 1000)),
    200,
  )
  const hurry = usePolled(() => endsAt !== null && endsAt - serverNow() < 10_000, 200)
  const finished = rows.filter((r) => r.status === 'finished').length
  return (
    <div className="screen-height flex flex-col">
      <Header link={false}>
        <FullscreenButton />
      </Header>
      <main className="mx-auto w-full max-w-[120rem] flex-1 px-4 pb-4 sm:px-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <div className="flex items-end gap-8">
            <div>
              <p className={cn('tabular font-heading text-6xl font-extrabold leading-none tracking-[-0.04em] sm:text-7xl', hurry && 'text-warning')}>
                {time}
              </p>
              <p className="mt-1 text-muted-foreground">{endsAt === null ? 'écoulées' : 'restantes'}</p>
            </div>
            <div>
              <p className="tabular font-heading text-3xl font-bold leading-none sm:text-4xl">
                {finished}/{state.playerCount}
              </p>
              <p className="mt-1 text-muted-foreground">{finished >= 2 ? 'arrivés' : 'arrivé'}</p>
            </div>
          </div>
          <h1 className="order-first w-full break-words text-2xl lg:order-none lg:w-auto lg:flex-1 lg:text-right">
            {state.settings.title || <span className="sr-only">Suivi de la course</span>}
          </h1>
          <Button variant="outline" onClick={() => setEnding(true)}>
            <Square aria-hidden />
            Terminer la course
          </Button>
        </div>
        {rows.length > 0 ? <Leaderboard rows={rows} dense /> : <p className="py-10 text-center text-muted-foreground">Premières frappes en cours.</p>}
      </main>
      <ConfirmDialog
        open={ending}
        onOpenChange={setEnding}
        title="Terminer la course ?"
        description="La saisie s’arrête pour tout le monde et le classement devient définitif."
        confirm="Terminer la course"
        cancel="Continuer"
        action={host.end}
      />
    </div>
  )
}
