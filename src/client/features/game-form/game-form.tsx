import { SlidersHorizontal } from 'lucide-react'
import { useDeferredValue, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { ESTIMATE_WPM, LIMITS } from '@shared/constants'
import type { Failure, GameSettings } from '@shared/protocol'
import { gameSchema } from '@shared/schemas'
import { splitGraphemes, textStats } from '@shared/text'
import { FieldError } from '@/components/field-error'
import { Button } from '@/components/ui/button'
import { integer, plural, roughDuration } from '@/lib/format'
import { cn } from '@/lib/utils'
import { SettingsFields, type FieldErrors } from './settings-fields'

interface GameFormProps {
  text: string
  settings: GameSettings
  submitLabel: string
  onSubmit: (text: string, settings: GameSettings) => Promise<Failure | null>
  onTextChange?: (text: string) => void
  settingsOpen?: boolean
  className?: string
}

/** Accessibles directement ou par une touche morte sur AZERTY, QWERTY international et mobiles. */
const EASY = /[\s\x20-\x7eéèçàùâêîôûäëïöüÿñãõ€£§µ°²’‘“”«»–—…‑]/

function hardCharacters(text: string) {
  return [...new Set(splitGraphemes(text))].filter((g) => !EASY.test(g)).slice(0, 8)
}

export function GameForm({ onSubmit, submitLabel, onTextChange, className, ...initial }: GameFormProps) {
  const [text, setText] = useState(initial.text)
  const [settings, setSettings] = useState(initial.settings)
  const [showSettings, setShowSettings] = useState(initial.settingsOpen ?? false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  const id = useId()

  const deferred = useDeferredValue(text)
  const stats = useMemo(() => textStats(deferred), [deferred])
  const hard = useMemo(() => hardCharacters(deferred), [deferred])
  const tooLong = stats.characters > LIMITS.textMax

  async function submit(e: FormEvent) {
    e.preventDefault()
    setFailure(null)
    const parsed = gameSchema.safeParse({ text, settings })
    if (!parsed.success) {
      const found: FieldErrors = {}
      for (const issue of parsed.error.issues) {
        const key = (issue.path[0] === 'settings' ? issue.path[1] : 'text') as keyof FieldErrors
        found[key] ??= issue.message
      }
      setErrors(found)
      if (found.text) area.current?.focus()
      else setShowSettings(true)
      return
    }
    setErrors({})
    setBusy(true)
    const failed = await onSubmit(parsed.data.text, parsed.data.settings)
    if (failed) {
      setFailure(failed.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className={cn('flex min-h-0 flex-1 flex-col', className)}>
      <div className="flex min-h-0 flex-1 flex-col gap-6 lg:flex-row">
        <div className="flex min-h-72 min-w-0 flex-1 flex-col">
          <label htmlFor={`${id}-text`} className="mb-2 font-medium">
            Texte à taper
          </label>
          <textarea
            ref={area}
            id={`${id}-text`}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              onTextChange?.(e.target.value)
              if (errors.text) setErrors({ ...errors, text: undefined })
            }}
            placeholder="Collez ou écrivez votre texte"
            spellCheck
            autoFocus={matchMedia('(pointer: fine)').matches}
            aria-invalid={!!errors.text || tooLong}
            aria-describedby={`${id}-stats ${id}-text-error`}
            className="min-h-0 w-full flex-1 resize-none rounded-lg border border-input bg-card p-4 font-mono text-lg leading-[1.8] transition-colors placeholder:text-muted-foreground hover:border-foreground aria-invalid:border-2 aria-invalid:border-destructive sm:p-6 sm:text-xl sm:leading-[1.8]"
          />
          <div id={`${id}-stats`} className="tabular mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[0.95rem] text-muted-foreground">
            <span className={tooLong ? 'font-medium text-destructive' : undefined}>
              {stats.characters > LIMITS.textMax * 0.8
                ? `${integer(stats.characters)} sur ${integer(LIMITS.textMax)} caractères`
                : plural(stats.characters, 'caractère')}
            </span>
            <span>{plural(stats.words, 'mot')}</span>
            {stats.characters >= LIMITS.textMin && (
              <span>
                Environ {roughDuration(Math.max(5, stats.estimatedSeconds))} à {ESTIMATE_WPM} mots/min
              </span>
            )}
          </div>
          {hard.length > 0 && (
            <p className="mt-2 text-[0.95rem] text-warning">
              Difficiles à saisir sur certains claviers : <span className="font-mono">{hard.join(' ')}</span>
            </p>
          )}
          <FieldError id={`${id}-text-error`} message={errors.text ?? null} className="mt-1 text-destructive" />
        </div>
        {showSettings && (
          <section id={`${id}-settings`} aria-label="Réglages" className="animate-appear shrink-0 lg:w-80 lg:overflow-y-auto lg:px-1 lg:pb-1">
            <SettingsFields value={settings} onChange={setSettings} errors={errors} />
          </section>
        )}
      </div>
      <div className="sticky bottom-0 mt-2 flex flex-wrap items-center gap-3 border-t bg-background py-3">
        <Button
          variant="outline"
          className="aria-expanded:border-foreground aria-expanded:bg-muted"
          onClick={() => setShowSettings(!showSettings)}
          aria-expanded={showSettings}
          aria-controls={showSettings ? `${id}-settings` : undefined}
        >
          <SlidersHorizontal aria-hidden />
          Réglages
        </Button>
        {failure && <FieldError message={failure} className="order-last w-full text-destructive sm:order-none sm:w-auto" />}
        <Button type="submit" size="lg" loading={busy} className="ml-auto max-sm:px-5 max-sm:text-base">
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
