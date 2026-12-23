import { useId, useState, type ReactNode } from 'react'
import { LIMITS } from '@shared/constants'
import type { GameSettings } from '@shared/protocol'
import { controlClass, Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { roughDuration } from '@/lib/format'

export type FieldErrors = Partial<Record<keyof GameSettings | 'text', string>>

const PRESETS = [60, 120, 180, 300, 600]

interface Props {
  value: GameSettings
  onChange: (value: GameSettings) => void
  errors: FieldErrors
}

function Row({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
      </label>
      {children}
      {(error ?? hint) && (
        <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? 'font-medium text-destructive' : 'text-muted-foreground'}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  )
}

function NumberField(props: {
  label: string
  unit: string
  value: number | null
  onChange: (v: number | null) => void
  error?: string
  placeholder: string
}) {
  const id = useId()
  return (
    <Row id={id} label={props.label} error={props.error}>
      <div className="relative">
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          value={props.value ?? ''}
          placeholder={props.placeholder}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '').slice(0, 5)
            props.onChange(digits ? Number(digits) : null)
          }}
          aria-invalid={!!props.error}
          aria-describedby={props.error ? `${id}-note` : undefined}
          className="tabular pr-28"
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">{props.unit}</span>
      </div>
    </Row>
  )
}

function SwitchField(props: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="font-medium">
          {props.label}
        </label>
        <p id={`${id}-hint`} className="mt-0.5 text-sm text-muted-foreground">
          {props.hint}
        </p>
      </div>
      <Switch id={id} checked={props.checked} onCheckedChange={props.onChange} aria-describedby={`${id}-hint`} />
    </div>
  )
}

export function SettingsFields({ value, onChange, errors }: Props) {
  const ids = { title: useId(), duration: useId() }
  const [custom, setCustom] = useState(value.durationSec !== null && !PRESETS.includes(value.durationSec))
  const set = <K extends keyof GameSettings>(key: K, v: GameSettings[K]) => onChange({ ...value, [key]: v })
  return (
    <div className="grid gap-5">
      <Row id={ids.title} label="Titre" error={errors.title}>
        <Input
          id={ids.title}
          value={value.title}
          maxLength={LIMITS.titleMax}
          autoComplete="off"
          onChange={(e) => set('title', e.target.value)}
          aria-invalid={!!errors.title}
        />
      </Row>
      <Row id={ids.duration} label="Durée maximale">
        <select
          id={ids.duration}
          className={controlClass}
          value={custom ? 'custom' : (value.durationSec ?? 'none')}
          onChange={(e) => {
            const v = e.target.value
            setCustom(v === 'custom')
            set('durationSec', v === 'none' ? null : v === 'custom' ? (value.durationSec ?? 90) : Number(v))
          }}
        >
          <option value="none">Sans limite</option>
          {PRESETS.map((s) => (
            <option key={s} value={s}>
              {roughDuration(s)}
            </option>
          ))}
          <option value="custom">Autre durée</option>
        </select>
      </Row>
      {custom && (
        <NumberField
          label="Durée en secondes"
          unit="secondes"
          placeholder="90"
          value={value.durationSec}
          onChange={(v) => set('durationSec', v)}
          error={errors.durationSec}
        />
      )}
      <NumberField
        label="Objectif de vitesse"
        unit="mots/min"
        placeholder="Aucun"
        value={value.targetWpm}
        onChange={(v) => set('targetWpm', v)}
        error={errors.targetWpm}
      />
      <NumberField
        label="Objectif de précision"
        unit="%"
        placeholder="Aucun"
        value={value.targetAccuracy}
        onChange={(v) => set('targetAccuracy', v)}
        error={errors.targetAccuracy}
      />
      <NumberField
        label="Nombre maximal de participants"
        unit="participants"
        placeholder="Sans limite"
        value={value.maxPlayers}
        onChange={(v) => set('maxPlayers', v)}
        error={errors.maxPlayers}
      />
      <SwitchField
        label="Autoriser la correction"
        hint={
          value.allowCorrection
            ? 'Les fautes se corrigent avec Retour arrière.'
            : 'Le curseur attend le bon caractère, Retour arrière est inactif.'
        }
        checked={value.allowCorrection}
        onChange={(v) => set('allowCorrection', v)}
      />
      <SwitchField
        label="Montrer le classement en direct"
        hint={
          value.liveLeaderboard
            ? 'Chaque participant voit son rang pendant la course.'
            : 'Seul votre écran affiche le classement pendant la course.'
        }
        checked={value.liveLeaderboard}
        onChange={(v) => set('liveLeaderboard', v)}
      />
    </div>
  )
}
