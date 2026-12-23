import { io, type Socket } from 'socket.io-client'
import type { ClientEvents, Failure, Reply, ServerEvents } from '@shared/protocol'
import { createStore } from '@/lib/store'

export const socket: Socket<ServerEvents, ClientEvents> = io({
  // Sans repli HTTP : ses requêtes pourraient atteindre des instances différentes.
  transports: ['websocket'],
  reconnectionDelay: 400,
  reconnectionDelayMax: 4000,
  timeout: 8000,
})

export const connection = createStore<{ online: boolean; everOnline: boolean }>({ online: false, everOnline: false })

// --- Horloge ---------------------------------------------------------------

let offset = Date.now() - performance.now()
/** Heure du serveur estimée ; repose sur une horloge monotone, insensible aux réglages de l'appareil. */
export const serverNow = () => performance.now() + offset

async function syncClock() {
  let best = Infinity
  for (let i = 0; i < 5; i++) {
    const sent = performance.now()
    try {
      const now = await socket.timeout(2000).emitWithAck('time:sync')
      const received = performance.now()
      // L'aller-retour le plus court donne l'estimation la plus fiable.
      if (received - sent < best) {
        best = received - sent
        offset = now + best / 2 - received
      }
    } catch {
      return
    }
  }
}

// --- Reprise de session ------------------------------------------------------

let resume: (() => void) | null = null
/** Définit l'action à rejouer à chaque reconnexion (reprise de la partie en cours). */
export const onReconnect = (action: (() => void) | null) => void (resume = action)

socket.on('connect', () => {
  void syncClock()
  resume?.()
  connection.set({ online: true, everOnline: true })
})
socket.on('disconnect', (reason) => {
  connection.set({ online: false })
  if (reason === 'io server disconnect') socket.connect()
})

// Un téléphone qui sort de veille reprend sans attendre le prochain essai automatique.
const wake = () => {
  if (document.visibilityState !== 'visible') return
  if (!socket.connected) socket.connect()
  else void syncClock()
}
document.addEventListener('visibilitychange', wake)
window.addEventListener('online', wake)

// --- Requêtes ----------------------------------------------------------------

const NETWORK_FAILURE: Failure = {
  ok: false,
  error: 'NETWORK',
  message: 'Le serveur ne répond pas. Vérifiez votre connexion et réessayez.',
}

type Requests = Omit<ClientEvents, 'time:sync'>
type Payload<E extends keyof Requests> = Parameters<Requests[E]> extends [infer P, unknown] ? [P] : []
type Answer<E extends keyof Requests> =
  Parameters<Requests[E]> extends [...unknown[], (reply: infer R) => void] ? R : never

/** Envoie une demande et attend toujours une réponse exploitable, même hors ligne. */
export async function request<E extends keyof Requests>(event: E, ...payload: Payload<E>): Promise<Answer<E>> {
  try {
    const emitter = socket.timeout(8000) as unknown as { emitWithAck: (...a: unknown[]) => Promise<Reply> }
    return (await emitter.emitWithAck(event, ...payload)) as Answer<E>
  } catch {
    return NETWORK_FAILURE as Answer<E>
  }
}
