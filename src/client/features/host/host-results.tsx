import { Download, Pencil, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { resultsToCsv } from '@shared/csv'
import type { HostState, PlayerRow, Reply } from '@shared/protocol'
import { Header } from '@/components/header'
import { Button } from '@/components/ui/button'
import { Leaderboard } from '@/features/results/leaderboard'
import { Podium } from '@/features/results/podium'
import { navigate } from '@/lib/router'
import { host } from '@/net/host-session'
import { ConfirmDialog } from './confirm-dialog'
import { FullscreenButton } from './fullscreen-button'

function download(state: HostState, rows: PlayerRow[]) {
  const url = URL.createObjectURL(new Blob([resultsToCsv(rows)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `toccata-${state.code}-manche-${state.round}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function HostResults({ state, rows }: { state: HostState; rows: PlayerRow[] }) {
  const [closing, setClosing] = useState<'close' | 'new' | null>(null)
  const [busy, setBusy] = useState<'replay' | 'edit' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const run = async (key: 'replay' | 'edit', action: () => Promise<Reply>) => {
    setBusy(key)
    setError(null)
    const reply = await action()
    setBusy(null)
    if (!reply.ok) setError(reply.message)
  }
  return (
    <div className="screen-height flex flex-col">
      <Header link={false}>
        <FullscreenButton />
      </Header>
      <main className="animate-appear mx-auto w-full max-w-[120rem] flex-1 px-4 pb-10 sm:px-8">
        <h1 className="mb-8 break-words text-center text-3xl sm:text-4xl">{state.settings.title || 'Classement final'}</h1>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-lg text-muted-foreground">Tous les participants ont quitté la course.</p>
        ) : (
          <>
            {rows.length > 1 && <Podium rows={rows} />}
            <div className="mx-auto mt-10 max-w-6xl">
              <Leaderboard rows={rows} over />
            </div>
          </>
        )}
      </main>
      <footer className="sticky bottom-0 z-10 border-t bg-background max-sm:static">
        <div className="mx-auto flex w-full max-w-[120rem] flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
          <Button size="lg" loading={busy === 'replay'} disabled={busy !== null} onClick={() => run('replay', () => host.replay())} className="max-sm:w-full">
            <RotateCcw aria-hidden />
            Rejouer
          </Button>
          <Button variant="outline" loading={busy === 'edit'} disabled={busy !== null} onClick={() => run('edit', () => host.replay(true))}>
            <Pencil aria-hidden />
            Changer le texte
          </Button>
          <Button variant="outline" disabled={rows.length === 0} onClick={() => download(state, rows)}>
            <Download aria-hidden />
            Exporter en CSV
          </Button>
          <p role="alert" className="font-medium text-destructive empty:hidden">
            {error}
          </p>
          <div className="flex flex-wrap gap-3 sm:ml-auto">
            <Button variant="ghost" onClick={() => setClosing('new')}>
              Nouvelle partie
            </Button>
            <Button variant="ghost" onClick={() => setClosing('close')}>
              Fermer la salle
            </Button>
          </div>
        </div>
      </footer>
      <ConfirmDialog
        open={closing !== null}
        onOpenChange={(open) => !open && setClosing(null)}
        title={closing === 'new' ? 'Créer une nouvelle partie ?' : 'Fermer la salle ?'}
        description="Les participants seront déconnectés et ces résultats effacés. Exportez-les d’abord si vous voulez les garder."
        confirm={closing === 'new' ? 'Fermer et créer' : 'Fermer la salle'}
        cancel="Rester ici"
        action={host.close}
        onDone={() => navigate(closing === 'new' ? '/creer' : '/')}
      />
    </div>
  )
}
