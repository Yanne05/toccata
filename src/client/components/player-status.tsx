import { CircleCheck, DoorOpen, Hourglass, Keyboard, WifiOff } from 'lucide-react'
import type { PlayerRow } from '@shared/protocol'
import { cn } from '@/lib/utils'

const STATES = {
  waiting: { label: 'En attente', icon: Hourglass, tone: 'text-muted-foreground' },
  typing: { label: 'En frappe', icon: Keyboard, tone: 'text-foreground' },
  finished: { label: 'Arrivé', icon: CircleCheck, tone: 'text-success' },
  offline: { label: 'Déconnecté', icon: WifiOff, tone: 'text-warning' },
  left: { label: 'Parti', icon: DoorOpen, tone: 'text-muted-foreground' },
  // Une fois la course terminée, « en frappe » n'a plus de sens.
  unfinished: { label: 'Inachevé', icon: Hourglass, tone: 'text-muted-foreground' },
}

export function PlayerStatus({ row, over = false }: { row: Pick<PlayerRow, 'status' | 'connected'>; over?: boolean }) {
  const key =
    row.status === 'finished' || row.status === 'left' ? row.status : over ? 'unfinished' : row.connected ? row.status : 'offline'
  const { label, icon: Icon, tone } = STATES[key]
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', tone)}>
      <Icon className="size-4 shrink-0" aria-hidden />
      {label}
    </span>
  )
}
