import { useEffect } from 'react'
import { Countdown } from '@/components/countdown'
import { LoadingScreen, MessageScreen } from '@/components/message-screen'
import { Button } from '@/components/ui/button'
import { codeGroups } from '@/lib/format'
import { useTitle, useWakeLock } from '@/lib/hooks'
import { navigate } from '@/lib/router'
import { host, hostStore, type HostExit } from '@/net/host-session'
import { HostLobby } from './host-lobby'
import { HostMonitor } from './host-monitor'
import { HostResults } from './host-results'

const LOST = 'Les parties vivent dans la mémoire du serveur, sans base de données : cette salle et ses résultats ne peuvent pas être récupérés.'
const EXITS: Record<HostExit, { title: string; text: string }> = {
  host: { title: 'La salle est fermée', text: 'Le code ne fonctionne plus.' },
  expired: { title: 'La salle a expiré', text: 'Elle est restée inactive trop longtemps et a été supprimée.' },
  'host-absent': { title: 'La salle est fermée', text: 'Vous êtes resté déconnecté trop longtemps, elle a été supprimée.' },
  server: { title: 'Le serveur redémarre', text: LOST },
  lost: { title: 'Cette partie n’existe plus', text: `La salle a expiré ou le serveur a redémarré. ${LOST}` },
  replaced: { title: 'Partie ouverte ailleurs', text: 'Vous animez cette partie dans un autre onglet. Continuez là-bas, ou reprenez la main ici.' },
  forbidden: { title: 'Vous n’animez pas cette partie', text: 'Seul le navigateur qui a créé la partie peut la piloter. Pour y participer, entrez avec le code.' },
}

export default function HostPage({ code }: { code: string }) {
  const { state, rows, lanHost, exit } = hostStore.use()
  useEffect(() => host.open(code), [code])
  useTitle(`Partie ${codeGroups(code)}, animateur`)
  useWakeLock()

  if (exit)
    return (
      <MessageScreen {...EXITS[exit]}>
        {exit === 'replaced' && <Button onClick={() => host.open(code)}>Reprendre la main</Button>}
        {exit === 'forbidden' && <Button onClick={() => navigate(`/j/${code}`)}>Participer</Button>}
        <Button
          variant={exit === 'replaced' || exit === 'forbidden' ? 'outline' : 'primary'}
          onClick={() => {
            hostStore.reset()
            navigate('/creer')
          }}
        >
          Créer une partie
        </Button>
      </MessageScreen>
    )
  if (!state) return <LoadingScreen label="Reprise de la partie" />
  if (state.status === 'countdown')
    return (
      <div className="h-dvh">
        <Countdown startAt={state.startAt!} />
      </div>
    )
  if (state.status === 'running') return <HostMonitor state={state} rows={rows} />
  if (state.status === 'finished') return <HostResults state={state} rows={rows} />
  return <HostLobby state={state} lanHost={lanHost} />
}
