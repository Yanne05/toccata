import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { RoomState } from '@shared/protocol'
import { accuracy, completion, netWpm } from '@shared/scoring'
import { Countdown } from '@/components/countdown'
import { clock, integer, ordinal, percent } from '@/lib/format'
import { usePolled } from '@/lib/hooks'
import { cn } from '@/lib/utils'
import { serverNow } from '@/net/connection'
import { attachKeyboard } from './keyboard-input'
import { TypingSurface } from './typing-surface'
import type { TypingClient } from './typing-client'

const touch = matchMedia('(pointer: coarse)').matches

interface PlayScreenProps {
  state: RoomState
  typing: TypingClient | null
  rank: { rank: number; total: number } | null
}

/**
 * Décompte puis frappe, sur un même écran : le champ natif reste monté, si bien
 * qu'un clavier mobile ouvert pendant le décompte le reste au départ.
 */
export function PlayScreen({ state, typing, rank }: PlayScreenProps) {
  const area = useRef<HTMLTextAreaElement>(null)
  const current = useRef(typing)
  current.current = typing
  const [focused, setFocused] = useState(false)
  const started = usePolled(() => state.startAt !== null && serverNow() >= state.startAt, 20)
  const height = useVisualHeight()

  useEffect(() => {
    const node = area.current!
    const detach = attachKeyboard(node, {
      insert: (g) => current.current?.insert(g),
      backspace: (n) => current.current?.backspace(n),
      replace: (n, g) => current.current?.replace(n, g),
      deleteWord: () => current.current?.deleteWord(),
    })
    node.focus({ preventScroll: true })
    // Une frappe hors du champ y ramène, sans perdre le caractère.
    const recover = (e: KeyboardEvent) => {
      if (document.activeElement === node || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter' || e.key === 'Dead') node.focus({ preventScroll: true })
    }
    window.addEventListener('keydown', recover)
    return () => {
      window.removeEventListener('keydown', recover)
      detach()
    }
  }, [])

  const focus = () => area.current?.focus({ preventScroll: true })

  return (
    <main
      className="fixed inset-x-0 top-0 flex flex-col overflow-hidden bg-background"
      style={{ height }}
      // Un clic n'importe où garde le clavier actif.
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') e.preventDefault()
      }}
      onClick={focus}
    >
      <h1 className="sr-only">Course de frappe</h1>
      <textarea
        ref={area}
        aria-label="Tapez le texte affiché"
        aria-describedby="reference-text typing-help"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        data-gramm="false"
        data-lpignore="true"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="absolute left-0 top-1/3 h-8 w-px resize-none border-0 bg-transparent p-0 text-base text-transparent caret-transparent opacity-0 outline-none"
      />
      <p id="typing-help" className="sr-only">
        Échap libère le clavier. Tapez une lettre pour reprendre.
      </p>
      {started ? (
        <>
          {typing ? <Race typing={typing} state={state} rank={rank} /> : null}
          {!focused && typing && !typing.engine.complete && (
            <button
              type="button"
              onClick={focus}
              className="animate-appear absolute inset-x-0 bottom-0 top-24 z-10 flex items-center justify-center bg-background/85 px-6 text-center font-heading text-2xl font-bold sm:text-3xl"
            >
              {touch ? 'Touchez ici pour ouvrir le clavier' : 'Cliquez ou tapez une lettre pour reprendre'}
            </button>
          )}
        </>
      ) : (
        state.startAt !== null && (
          <Countdown startAt={state.startAt} note={touch && !focused ? 'Touchez l’écran pour préparer le clavier' : undefined} />
        )
      )}
    </main>
  )
}

function Race({ typing, state, rank }: { typing: TypingClient; state: RoomState; rank: PlayScreenProps['rank'] }) {
  const { engine } = typing
  const total = engine.target.length
  // Quatre lectures par seconde : les chiffres vivent sans attirer l'œil.
  const wpm = usePolled(() => Math.round(netWpm(engine.correctChars, Math.max(1500, typing.elapsed()))), 250)
  const precision = usePolled(() => percent(accuracy(engine.correctAttempts, engine.attempts)), 250)
  const done = usePolled(() => Math.floor(completion(engine.correctChars, total)), 250)
  const time = usePolled(
    () =>
      state.endsAt === null
        ? clock(typing.elapsed())
        : clock(Math.ceil(Math.max(0, state.endsAt - serverNow()) / 1000) * 1000),
    200,
  )
  const hurry = usePolled(() => state.endsAt !== null && state.endsAt - serverNow() < 10_000, 200)
  const notice = useNotice(typing, state.endsAt)

  return (
    <>
      <div className="relative shrink-0">
        <dl className="mx-auto flex w-full max-w-6xl items-end justify-between gap-2 px-4 py-3 sm:px-8 sm:py-5">
          <Stat label="mots/min" value={integer(wpm)} />
          <Stat label="précision" value={precision} />
          <Stat
            label={state.endsAt === null ? 'temps' : 'restant'}
            value={time}
            className={cn(hurry && 'text-warning')}
          />
          <Stat label="du texte" value={`${done} %`} />
          {state.settings.liveLeaderboard && (
            <Stat label={rank ? `sur ${rank.total}` : 'rang'} value={rank ? ordinal(rank.rank) : '–'} />
          )}
        </dl>
        <div
          role="progressbar"
          aria-label="Progression"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={done}
          className="h-[3px] bg-border"
        >
          <div className="h-full origin-left bg-foreground transition-transform duration-300" style={{ transform: `scaleX(${done / 100})` }} />
        </div>
      </div>
      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col px-4 pt-4 sm:justify-center sm:px-8 sm:pt-8">
        <div className="min-h-0 flex-1 sm:max-h-[min(26rem,60vh)]">
          <TypingSurface client={typing} />
        </div>
        <p role="status" className="flex h-12 shrink-0 items-center text-[0.95rem] font-medium sm:h-16 sm:text-lg">
          {notice}
        </p>
      </div>
    </>
  )
}

function Stat({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex min-w-[3.4rem] flex-col-reverse sm:min-w-28">
      <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
      <dd className={cn('tabular font-heading text-xl font-bold leading-tight sm:text-3xl', className)}>{value}</dd>
    </div>
  )
}

/** Une seule ligne d'aide, vide tant que tout va bien. */
function useNotice(typing: TypingClient, endsAt: number | null): string {
  const { engine } = typing
  const key = useSyncExternalStore(
    (l) => typing.subscribe(l),
    () =>
      engine.complete ? 'done' : engine.mustCorrect ? 'fix' : engine.blockedError ? (engine.target[engine.cursor] === '\n' ? 'enter' : 'wait') : '',
  )
  const timeUp = usePolled(() => endsAt !== null && serverNow() > endsAt, 100)
  if (key === 'done') return 'Texte terminé, calcul du résultat.'
  if (timeUp) return 'Temps écoulé, calcul du résultat.'
  if (key === 'fix') return 'Effacez jusqu’à la première faute soulignée pour continuer.'
  if (key === 'enter') return 'Appuyez sur Entrée pour passer à la ligne.'
  if (key === 'wait') return 'Tapez le caractère surligné pour continuer.'
  return ''
}

/** Hauteur réellement visible : iOS ne réduit pas la page quand le clavier s'ouvre. */
function useVisualHeight() {
  const height = useSyncExternalStore(
    (l) => {
      visualViewport?.addEventListener('resize', l)
      return () => visualViewport?.removeEventListener('resize', l)
    },
    () => Math.round(visualViewport?.height ?? innerHeight),
  )
  return `${height}px`
}
