import { useEffect, useState, type FormEvent } from 'react'
import { LIMITS } from '@shared/constants'
import type { Failure } from '@shared/protocol'
import { FieldError } from '@/components/field-error'
import { Header, ThemeToggle, Wordmark } from '@/components/header'
import { LoadingScreen, MessageScreen } from '@/components/message-screen'
import { Button } from '@/components/ui/button'
import { Leaderboard } from '@/features/results/leaderboard'
import { PersonalResult } from '@/features/results/personal-result'
import { Podium } from '@/features/results/podium'
import { PlayScreen } from '@/features/typing/play-screen'
import { codeGroups, integer, plural, roughDuration } from '@/lib/format'
import { useTitle, useWakeLock } from '@/lib/hooks'
import { navigate } from '@/lib/router'
import { playerTicket } from '@/lib/storage'
import { request } from '@/net/connection'
import { player, playerStore, type PlayerExit } from '@/net/player-session'

const EXITS: Record<PlayerExit, { title: string; text: string }> = {
  host: { title: 'La partie est fermée', text: 'L’animateur a fermé la salle. Merci d’avoir participé.' },
  expired: { title: 'La partie a expiré', text: 'La salle est restée inactive trop longtemps et a été supprimée.' },
  'host-absent': { title: 'La partie est fermée', text: 'L’animateur n’est pas revenu, la salle a été supprimée.' },
  server: { title: 'Le serveur redémarre', text: 'Les parties ne sont pas enregistrées : celle-ci et ses résultats sont perdus. Demandez un nouveau code.' },
  lost: { title: 'Cette partie n’existe plus', text: 'Elle a été fermée, votre place a expiré ou le serveur a redémarré. Les parties et leurs résultats ne sont pas conservés.' },
  replaced: { title: 'Partie ouverte ailleurs', text: 'Vous avez repris cette partie dans un autre onglet. Continuez là-bas, ou reprenez ici.' },
  kicked: { title: 'Vous avez été retiré de la partie', text: 'L’animateur a libéré votre place. Vous pouvez revenir avec le même code.' },
}

export function PlayerPage({ code }: { code: string }) {
  const view = playerStore.use()
  useEffect(() => player.open(code), [code])
  useTitle(`Partie ${codeGroups(code)}, Toccata`)

  if (view.exit) {
    const { title, text } = EXITS[view.exit]
    return (
      <MessageScreen title={title} text={text}>
        {view.exit === 'replaced' && <Button onClick={() => player.open(code)}>Reprendre ici</Button>}
        {view.exit === 'kicked' && <Button onClick={() => playerStore.reset()}>Revenir dans la partie</Button>}
        <Button
          variant={view.exit === 'replaced' || view.exit === 'kicked' ? 'outline' : 'primary'}
          onClick={() => {
            playerStore.reset()
            navigate('/')
          }}
        >
          Saisir un autre code
        </Button>
      </MessageScreen>
    )
  }
  if (view.resuming) return <LoadingScreen label="Reprise de la partie" />
  if (!view.me || !view.state) return <JoinForm code={code} />
  const { state, me } = view
  if (state.status === 'waiting') return <PlayerLobby />
  if (state.status === 'finished' || view.result) return <PlayerResults meId={me.id} />
  return <PlayScreen key={state.round} state={state} typing={view.typing} rank={view.rank} />
}

/** Ces refus concernent la partie, pas le pseudo : le formulaire n'a plus lieu d'être. */
const BLOCKING = new Set(['NOT_FOUND', 'ALREADY_STARTED', 'GAME_OVER', 'ROOM_FULL'])
const BLOCKING_TITLES: Record<string, string> = {
  NOT_FOUND: 'Partie introuvable',
  ALREADY_STARTED: 'La course est lancée',
  GAME_OVER: 'La course est terminée',
  ROOM_FULL: 'La partie est complète',
}

function JoinForm({ code }: { code: string }) {
  const [previous] = useState(() => playerTicket.previous(code))
  const [nickname, setNickname] = useState(previous?.nickname ?? '')
  const [title, setTitle] = useState('')
  const [failure, setFailure] = useState<Failure | null>(null)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    void request('room:check', { code }).then((reply) => {
      if (!current) return
      if (reply.ok) {
        setTitle(reply.title)
        setFailure(null)
      } else setFailure(reply)
    })
    return () => void (current = false)
  }, [code, attempt])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const reply = await player.join(code, nickname)
    if (reply.ok) return
    setBusy(false)
    setFailure(reply)
  }

  async function back() {
    setBusy(true)
    const error = await player.resumePrevious(code, previous!.token)
    setBusy(false)
    if (error) setAttempt((n) => n + 1)
  }

  if (failure && BLOCKING.has(failure.error))
    return (
      <MessageScreen title={BLOCKING_TITLES[failure.error]!} text={failure.message}>
        {previous && failure.error !== 'NOT_FOUND' && (
          <Button onClick={back} loading={busy}>
            Reprendre en tant que {previous.nickname}
          </Button>
        )}
        {failure.error !== 'NOT_FOUND' && (
          <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
            Réessayer
          </Button>
        )}
        <Button variant={failure.error === 'NOT_FOUND' ? 'primary' : 'outline'} onClick={() => navigate('/')}>
          Saisir un autre code
        </Button>
      </MessageScreen>
    )

  return (
    <div className="on-field screen-height flex flex-col bg-field text-field-foreground">
      <Header field />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pb-10 pt-[8vh] sm:justify-center sm:pt-0">
        <h1 className="break-words text-3xl sm:text-5xl">{title || 'Rejoindre la partie'}</h1>
        <p className="tabular mt-3 text-lg">Code {codeGroups(code)}</p>
        <form onSubmit={submit} noValidate className="mt-8">
          <label htmlFor="nickname" className="mb-2 block text-lg font-medium">
            Votre pseudo
          </label>
          <input
            id="nickname"
            value={nickname}
            onChange={(e) => {
              setNickname(e.target.value)
              setFailure(null)
            }}
            maxLength={LIMITS.nicknameMax}
            autoFocus
            autoComplete="nickname"
            autoCapitalize="words"
            spellCheck={false}
            enterKeyHint="go"
            aria-invalid={failure !== null}
            aria-describedby="nickname-error"
            className="h-16 w-full rounded-md border-2 border-field-line bg-card px-4 font-heading text-2xl font-bold text-foreground"
          />
          <FieldError id="nickname-error" message={failure?.message ?? null} className="mt-3" />
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <Button type="submit" variant="field" size="lg" loading={busy} disabled={!nickname.trim()}>
              Entrer dans la partie
            </Button>
            {previous && (
              <Button variant="field-outline" size="lg" onClick={back} disabled={busy}>
                Reprendre ma place
              </Button>
            )}
          </div>
        </form>
      </main>
    </div>
  )
}

function PlayerLobby() {
  const { me, state } = playerStore.use()
  useWakeLock()
  if (!me || !state) return null
  const { settings } = state
  const facts = [
    settings.durationSec !== null && ['Durée maximale', roughDuration(settings.durationSec)],
    settings.targetWpm !== null && ['Vitesse à atteindre', `${integer(settings.targetWpm)} mots/min`],
    settings.targetAccuracy !== null && ['Précision à atteindre', `${settings.targetAccuracy} %`],
    ['Fautes', settings.allowCorrection ? 'à corriger avec Retour arrière' : 'le curseur attend le bon caractère'],
  ].filter((f) => f !== false)
  return (
    <div className="screen-height flex flex-col">
      <header className="flex min-h-16 items-center justify-between px-4 py-2 sm:px-8">
        <Wordmark link={false} />
        <ThemeToggle />
      </header>
      <main className="animate-appear mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 pb-10">
        {settings.title && <p className="break-words text-lg font-medium">{settings.title}</p>}
        <h1 className="mt-1 break-words text-5xl sm:text-7xl">{me.nickname}</h1>
        <p role="status" className="mt-6 flex items-center gap-3 text-xl">
          <span className="h-6 w-3 animate-pulse rounded-[2px] bg-primary ring-1 ring-foreground/60" aria-hidden />
          {state.hostConnected ? 'En attente du départ' : 'L’animateur est déconnecté, patientez'}
        </p>
        <dl className="mt-10 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 border-t pt-6">
          <dt className="text-muted-foreground">Code</dt>
          <dd className="tabular font-medium">{codeGroups(state.code)}</dd>
          <dt className="text-muted-foreground">Dans la salle</dt>
          <dd className="tabular font-medium">{plural(state.playerCount, 'participant')}</dd>
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <Button
          variant="outline"
          className="mt-10 self-start"
          onClick={() => {
            void player.leave()
            navigate('/')
          }}
        >
          Quitter la partie
        </Button>
      </main>
    </div>
  )
}

function PlayerResults({ meId }: { meId: string }) {
  const { result, state, rows } = playerStore.use()
  if (!result || !state) return <LoadingScreen label="Calcul du résultat" />
  const over = state.status === 'finished'
  return (
    <div className="screen-height flex flex-col">
      <header className="flex min-h-16 items-center justify-between px-4 py-2 sm:px-8">
        <Wordmark link={false} />
        <ThemeToggle />
      </header>
      <main className="animate-appear mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-4 sm:px-8 sm:pt-8">
        <PersonalResult result={result} settings={state.settings} />
        {rows.length > 0 && (
          <section className="mt-14" aria-labelledby="classement">
            <h2 id="classement" className="mb-6 text-2xl">
              {over ? 'Classement final' : 'Classement en direct'}
            </h2>
            {over && rows.length > 1 && (
              <div className="mb-10">
                <Podium rows={rows} />
              </div>
            )}
            <Leaderboard rows={rows} meId={meId} over={over} />
          </section>
        )}
        <div className="mt-12 flex flex-wrap items-center gap-4 border-t pt-6">
          <Button
            variant="outline"
            onClick={() => {
              void player.leave()
              navigate('/')
            }}
          >
            Quitter la partie
          </Button>
          {over && <p className="text-muted-foreground">Restez ici : la prochaine manche s’ouvrira sur cet écran.</p>}
        </div>
      </main>
    </div>
  )
}
