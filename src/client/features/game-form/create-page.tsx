import { DEFAULT_SETTINGS } from '@shared/constants'
import { Header } from '@/components/header'
import { useTitle } from '@/lib/hooks'
import { navigate } from '@/lib/router'
import { draft } from '@/lib/storage'
import { host, hostStore } from '@/net/host-session'
import { GameForm } from './game-form'

export default function CreatePage() {
  useTitle('Créer une partie, Toccata')
  return (
    <div className="flex min-h-dvh flex-col bg-background lg:h-dvh">
      <Header />
      <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col bg-background px-4 sm:px-8">
        <h1 className="mb-5 mt-1 text-2xl sm:text-3xl">Créer une partie</h1>
        <GameForm
          text={draft.get()}
          settings={DEFAULT_SETTINGS}
          submitLabel="Créer la partie"
          onTextChange={draft.set}
          onSubmit={async (text, settings) => {
            const reply = await host.create(text, settings)
            if (!reply.ok) return reply
            draft.set('')
            navigate(`/hote/${hostStore.get().state!.code}`)
            return null
          }}
        />
      </main>
    </div>
  )
}
