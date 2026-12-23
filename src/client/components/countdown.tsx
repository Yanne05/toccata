import { usePolled } from '@/lib/hooks'
import { serverNow } from '@/net/connection'

/** Le chiffre découle de l'heure de départ du serveur, relue en continu. */
export function Countdown({ startAt, note }: { startAt: number; note?: string }) {
  const left = usePolled(() => Math.min(3, Math.max(0, Math.ceil((startAt - serverNow()) / 1000))), 30)
  return (
    <div className="on-field flex h-full w-full flex-col items-center justify-center bg-field text-field-foreground">
      <p className="sr-only" role="status">
        La course commence
      </p>
      <div
        key={left}
        data-testid="countdown"
        className="animate-count tabular font-heading text-[min(62vh,58vw)] font-extrabold leading-[0.95] tracking-[-0.05em]"
      >
        {left > 0 ? left : <span className="block h-[0.7em] w-[0.34em] rounded-[0.03em] bg-current" aria-label="Partez" />}
      </div>
      {note && <p className="px-6 text-center text-lg font-medium">{note}</p>}
    </div>
  )
}
