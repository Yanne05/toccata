import { Wifi, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { connection } from '@/net/connection'
import { cn } from '@/lib/utils'

/** Bandeau superposé : il n'est affiché qu'après 1,2 s de coupure et ne décale rien. */
export function ConnectionBanner({ detail }: { detail?: string }) {
  const { online, everOnline } = connection.use()
  const [visible, setVisible] = useState<'lost' | 'back' | null>(null)
  const wasLost = useRef(false)
  useEffect(() => {
    if (online) {
      if (!wasLost.current) return
      wasLost.current = false
      setVisible('back')
      const timer = setTimeout(() => setVisible(null), 2200)
      return () => clearTimeout(timer)
    }
    const timer = setTimeout(() => {
      wasLost.current = true
      setVisible('lost')
    }, everOnline ? 1200 : 3000)
    return () => clearTimeout(timer)
  }, [online, everOnline])

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-0 z-60 flex justify-center px-3 pt-3">
      {visible && (
        <p
          className={cn(
            'animate-appear flex items-center gap-3 rounded-md px-4 py-2.5 text-sm font-medium shadow-dialog',
            visible === 'lost' ? 'bg-[#14161f] text-white ring-1 ring-white/25' : 'bg-[#0a7341] text-white',
          )}
        >
          {visible === 'lost' ? <WifiOff className="size-4 shrink-0" aria-hidden /> : <Wifi className="size-4 shrink-0" aria-hidden />}
          {visible === 'lost'
            ? `${everOnline ? 'Connexion interrompue, nouvelle tentative en cours.' : 'Le serveur est injoignable, nouvelle tentative en cours.'}${detail ? ` ${detail}` : ''}`
            : 'Connexion rétablie.'}
        </p>
      )}
    </div>
  )
}
