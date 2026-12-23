import type { ReactNode } from 'react'
import { Header } from '@/components/header'

/** Écran d'explication : ce qui s'est passé, puis ce que l'on peut faire. */
export function MessageScreen({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="screen-height flex flex-col">
      <Header />
      <main className="animate-appear mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 pb-24">
        <h1 className="text-3xl sm:text-4xl">{title}</h1>
        <p className="mt-4 text-lg text-muted-foreground">{text}</p>
        <div className="mt-8 flex flex-wrap gap-3">{children}</div>
      </main>
    </div>
  )
}

export function LoadingScreen({ label }: { label: string }) {
  return (
    <main className="screen-height flex items-center justify-center" aria-busy="true">
      <p role="status" className="flex items-center gap-2 text-lg text-muted-foreground [animation:appear_300ms_400ms_both]">
        {label}
        <span className="h-5 w-2.5 animate-pulse rounded-[2px] bg-primary" aria-hidden />
      </p>
    </main>
  )
}
