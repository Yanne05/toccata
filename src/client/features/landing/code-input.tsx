import { useId, useRef, useState } from 'react'
import { LIMITS } from '@shared/constants'
import { cn } from '@/lib/utils'

interface CodeInputProps {
  value: string
  onChange: (value: string) => void
  invalid: boolean
  describedBy: string
}

/** Un seul champ natif, présenté en six cases : collage, clavier mobile et lecteurs d'écran fonctionnent normalement. */
export function CodeInput({ value, onChange, invalid, describedBy }: CodeInputProps) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [focused, setFocused] = useState(false)
  const active = Math.min(value.length, LIMITS.codeLength - 1)
  return (
    <div>
      <label htmlFor={id} className="mb-3 block text-lg font-medium">
        Code de la partie
      </label>
      <div className="relative">
        <div className="grid grid-cols-6 gap-1.5 sm:gap-3" aria-hidden>
          {Array.from({ length: LIMITS.codeLength }, (_, i) => (
            <div
              key={i}
              className={cn(
                'tabular relative flex aspect-[4/5] max-h-44 w-full items-center justify-center rounded-md border-2 border-field-line bg-card font-heading text-[clamp(2rem,8vw,5.5rem)] font-bold leading-none text-foreground transition-shadow',
                i === 3 && 'ml-0',
                focused && i === active && 'shadow-[0_0_0_3px_var(--field-line)]',
                invalid && 'border-dashed',
              )}
            >
              {value[i] ?? (focused && i === active ? <span className="h-[0.8em] w-[0.38em] animate-pulse rounded-[3px] bg-primary" /> : null)}
            </div>
          ))}
        </div>
        <input
          ref={input}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, LIMITS.codeLength))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          // Le curseur reste en fin de saisie, comme l'indiquent les cases.
          onSelect={(e) => e.currentTarget.setSelectionRange(value.length, value.length)}
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="go"
          autoFocus={matchMedia('(pointer: fine)').matches}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          className="absolute inset-0 h-full w-full cursor-text rounded-md bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent"
        />
      </div>
    </div>
  )
}
