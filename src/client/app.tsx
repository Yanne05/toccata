import { lazy, Suspense } from 'react'
import { ConnectionBanner } from '@/components/connection-banner'
import { LoadingScreen } from '@/components/message-screen'
import { LandingPage } from '@/features/landing/landing-page'
import { PlayerPage } from '@/features/player/player-page'
import { usePath } from '@/lib/router'

// L'espace animateur est chargé à part : les participants téléchargent le minimum.
const CreatePage = lazy(() => import('@/features/game-form/create-page'))
const HostPage = lazy(() => import('@/features/host/host-page'))

export function App() {
  const path = usePath()
  const [, section, code] = path.split('/')
  let screen = <LandingPage />
  let detail: string | undefined
  if (section === 'creer') screen = <CreatePage />
  else if (section === 'hote' && /^\d{6}$/.test(code ?? '')) screen = <HostPage key={code} code={code!} />
  else if (section === 'j' && /^\d{6}$/.test(code ?? '')) {
    screen = <PlayerPage key={code} code={code!} />
    detail = 'Votre progression est conservée.'
  }
  return (
    <>
      <ConnectionBanner detail={detail} />
      <Suspense fallback={<LoadingScreen label="Chargement" />}>{screen}</Suspense>
    </>
  )
}
