export type RoomStatus = 'waiting' | 'countdown' | 'running' | 'finished' | 'closed'

const TRANSITIONS: Record<RoomStatus, readonly RoomStatus[]> = {
  waiting: ['countdown', 'closed'],
  // Retour en attente si tous les participants quittent la salle pendant le décompte.
  countdown: ['running', 'waiting', 'closed'],
  running: ['finished', 'closed'],
  finished: ['waiting', 'closed'],
  closed: [],
}

export const canTransition = (from: RoomStatus, to: RoomStatus) => TRANSITIONS[from].includes(to)

export function assertTransition(from: RoomStatus, to: RoomStatus) {
  if (!canTransition(from, to)) throw new Error(`Transition de salle interdite : ${from} vers ${to}`)
}
