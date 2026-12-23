import { Pencil, Play, QrCode as QrIcon, X } from 'lucide-react'
import { useState } from 'react'
import type { HostState, LobbyPlayer } from '@shared/protocol'
import { CopyButton } from '@/components/copy-button'
import { Header } from '@/components/header'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { GameForm } from '@/features/game-form/game-form'
import { codeGroups, plural } from '@/lib/format'
import { navigate } from '@/lib/router'
import { cn } from '@/lib/utils'
import { host, hostStore } from '@/net/host-session'
import { ConfirmDialog } from './confirm-dialog'
import { FullscreenButton } from './fullscreen-button'
import { QrCode } from './qr-code'

export function HostLobby({ state, lanHost }: { state: HostState; lanHost: string | null }) {
  const { editOnLobby } = hostStore.use()
  const [qrOpen, setQrOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const address = lanHost ? `${lanHost}${location.port ? `:${location.port}` : ''}` : location.host
  const link = `${location.protocol}//${address}/j/${state.code}`
  const connected = state.players.filter((p) => p.connected).length

  return (
    <div className="screen-height flex flex-col">
      <section aria-label="Rejoindre la partie" className="on-field bg-field text-field-foreground">
        <Header field link={false}>
          <FullscreenButton field />
        </Header>
        <div className="mx-auto flex w-full max-w-[120rem] flex-col gap-x-10 gap-y-6 px-4 pb-8 sm:px-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="@container min-w-0 flex-1">
            {state.settings.title && <h1 className="mb-3 break-words text-2xl sm:text-3xl">{state.settings.title}</h1>}
            <p className="text-lg sm:text-2xl">
              Ouvrez <strong className="font-semibold">{address}</strong> et entrez ce code
            </p>
            <p
              className="tabular -ml-[0.04em] mt-2 whitespace-nowrap font-heading text-[min(25cqw,38vh)] font-extrabold leading-[0.92] tracking-[-0.045em]"
              aria-label={`Code ${state.code.split('').join(' ')}`}
              data-testid="game-code"
            >
              {state.code.slice(0, 3)}
              <span className="inline-block w-[0.2em]" />
              {state.code.slice(3)}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <CopyButton value={state.code} label="Copier le code" done="Code copié" />
              <CopyButton value={link} label="Copier le lien" done="Lien copié" />
              <Button variant="field-outline" className="sm:hidden" onClick={() => setQrOpen(true)}>
                <QrIcon aria-hidden />
                QR code
              </Button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            aria-label="Agrandir le QR code"
            title="Agrandir le QR code"
            className="hidden size-44 shrink-0 self-start overflow-hidden rounded-md transition-transform hover:scale-[1.02] sm:block lg:size-[min(18rem,34vh)] lg:self-end"
          >
            <QrCode value={link} className="size-full" />
          </button>
        </div>
      </section>

      <main className="mx-auto w-full max-w-[120rem] flex-1 px-4 py-6 sm:px-8">
        <div role="status">
          <h2 className="tabular text-2xl">
            {state.players.length === 0 ? 'En attente des participants' : plural(state.players.length, 'participant')}
          </h2>
        </div>
        {state.players.length === 0 ? (
          <p className="mt-2 max-w-[60ch] text-muted-foreground">
            Les pseudos s’afficheront ici. Scanner le QR code mène directement à la salle, sans saisir le code.
          </p>
        ) : (
          <PlayerNames players={state.players} />
        )}
      </main>

      <footer className="sticky bottom-0 border-t bg-background">
        <div className="mx-auto flex w-full max-w-[120rem] flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
          <Button variant="outline" onClick={() => hostStore.set({ editOnLobby: true })}>
            <Pencil aria-hidden />
            Modifier
          </Button>
          <Button variant="ghost" onClick={() => setCancelOpen(true)}>
            Annuler la partie
          </Button>
          <p role="alert" className="order-last w-full font-medium text-destructive empty:hidden sm:order-none sm:w-auto">
            {error}
          </p>
          <Button
            size="lg"
            className="ml-auto max-sm:w-full"
            disabled={connected === 0}
            loading={starting}
            onClick={async () => {
              setStarting(true)
              setError(null)
              const reply = await host.start()
              setStarting(false)
              if (!reply.ok) setError(reply.message)
            }}
          >
            <Play aria-hidden />
            Lancer la course
          </Button>
        </div>
      </footer>

      <Dialog open={qrOpen} onOpenChange={setQrOpen} title={`Code ${codeGroups(state.code)}`} className="max-w-[min(90vw,85vh)]">
        <QrCode value={link} className="mx-auto aspect-square min-h-0 w-full max-w-[68vh] rounded-md" />
        <p className="mt-4 break-all text-center font-medium">{link}</p>
      </Dialog>
      <Dialog
        open={editOnLobby}
        onOpenChange={(open) => hostStore.set({ editOnLobby: open })}
        title="Modifier la partie"
        className="h-[min(53rem,calc(100dvh-1.5rem))] max-w-5xl overflow-y-auto bg-background pb-0 sm:pb-2"
      >
        <GameForm
          text={state.text}
          settings={state.settings}
          settingsOpen
          submitLabel="Enregistrer"
          className="bg-background"
          onSubmit={async (text, settings) => {
            const reply = await host.update(text, settings)
            if (!reply.ok) return reply
            hostStore.set({ editOnLobby: false })
            return null
          }}
        />
      </Dialog>
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Annuler la partie ?"
        description="La salle sera fermée et le code ne fonctionnera plus."
        confirm="Annuler la partie"
        cancel="Garder la salle"
        action={host.close}
        onDone={() => navigate('/')}
      />
    </div>
  )
}

function PlayerNames({ players }: { players: LobbyPlayer[] }) {
  const many = players.length > 24
  return (
    <ul
      className={cn(
        'mt-4 grid gap-2',
        many
          ? 'grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]'
          : 'grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] sm:gap-3',
      )}
    >
      {players.map((p) => (
        <li
          key={p.id}
          className={cn(
            'animate-name group relative flex min-w-0 items-center justify-between rounded-md border bg-card pl-3 pointer-fine:pr-3',
            many ? 'h-11' : 'h-14 text-lg',
            !p.connected && 'border-dashed text-muted-foreground',
          )}
        >
          <span className="truncate font-medium" title={p.nickname}>
            {p.nickname}
            {!p.connected && <span className="sr-only"> (déconnecté)</span>}
          </span>
          <button
            type="button"
            onClick={() => void host.kick(p.id)}
            aria-label={`Retirer ${p.nickname}`}
            title="Retirer"
            className="flex h-full w-11 shrink-0 items-center justify-center rounded-md bg-card text-muted-foreground hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100 pointer-fine:absolute pointer-fine:inset-y-0 pointer-fine:right-0 pointer-fine:opacity-0"
          >
            <X className="size-5" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  )
}
