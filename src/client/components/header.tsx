import { Moon, Sun } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { APP_NAME } from '@shared/constants'
import { Button } from '@/components/ui/button'
import { navigate } from '@/lib/router'
import { cn } from '@/lib/utils'

export function Wordmark({ link = true, className }: { link?: boolean; className?: string }) {
  const mark = (
    <span className={cn('inline-flex items-center gap-1 font-heading text-[1.45rem] font-bold leading-none tracking-[-0.03em]', className)}>
      {APP_NAME}
      <span className="h-[1.05em] w-[0.48em] rounded-[2px] bg-current" aria-hidden />
    </span>
  )
  if (!link) return mark
  return (
    <a
      href="/"
      aria-label={`${APP_NAME}, accueil`}
      className="flex min-h-11 items-center rounded-sm"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        navigate('/')
      }}
    >
      {mark}
    </a>
  )
}

export function ThemeToggle({ field = false }: { field?: boolean }) {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const toggle = () => {
    const next = !dark
    document.documentElement.classList.toggle('dark', next)
    try {
      localStorage.setItem('toccata:theme', next ? 'dark' : 'light')
    } catch {
      /* Le choix vaut alors pour cette visite seulement. */
    }
    setDark(next)
  }
  const label = dark ? 'Passer au thème clair' : 'Passer au thème sombre'
  return (
    <Button variant={field ? 'field-ghost' : 'ghost'} size="icon" onClick={toggle} aria-label={label} title={label}>
      {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
    </Button>
  )
}

export function Header({ field = false, link = true, children }: { field?: boolean; link?: boolean; children?: ReactNode }) {
  return (
    <header className="flex min-h-16 items-center justify-between gap-3 px-4 py-2 sm:px-8">
      <Wordmark link={link} />
      <div className="flex items-center gap-1">
        {children}
        <ThemeToggle field={field} />
      </div>
    </header>
  )
}
