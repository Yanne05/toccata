import { Maximize, Minimize } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useFullscreen } from '@/lib/hooks'

export function FullscreenButton({ field = false }: { field?: boolean }) {
  const { active, toggle, supported } = useFullscreen()
  if (!supported) return null
  const label = active ? 'Quitter le plein écran' : 'Plein écran'
  return (
    <Button variant={field ? 'field-ghost' : 'ghost'} size="icon" onClick={toggle} aria-label={label} title={label}>
      {active ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
    </Button>
  )
}
