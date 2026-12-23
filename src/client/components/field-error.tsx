import { CircleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'

/** L'espace est réservé : l'apparition du message ne déplace pas le formulaire. */
export function FieldError({ id, message, className }: { id?: string; message: string | null; className?: string }) {
  return (
    <p id={id} role="alert" className={cn('flex min-h-6 items-start gap-2 text-[0.95rem] font-medium', className)}>
      {message && (
        <>
          <CircleAlert className="mt-[0.2em] size-[1.1em] shrink-0" aria-hidden />
          <span>{message}</span>
        </>
      )}
    </p>
  )
}
