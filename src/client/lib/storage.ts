/** Identifiants de session temporaires. Le stockage peut être indisponible (navigation privée). */
interface PlayerTicket {
  token: string
  nickname: string
}

function read<T>(area: () => Storage, key: string): T | null {
  try {
    return JSON.parse(area().getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}
function write(area: () => Storage, key: string, value: unknown) {
  try {
    if (value === null) area().removeItem(key)
    else area().setItem(key, JSON.stringify(value))
  } catch {
    /* La partie fonctionne sans stockage, seule la reprise est perdue. */
  }
}
const session = () => sessionStorage
const local = () => localStorage

const HOST = 'toccata:host'
const playerKey = (code: string) => `toccata:player:${code}`

export const hostTicket = {
  get: () => read<{ code: string; token: string }>(local, HOST),
  set: (code: string, token: string) => write(local, HOST, { code, token }),
  clear: (code: string) => {
    if (hostTicket.get()?.code === code) write(local, HOST, null)
  },
}

/**
 * Le billet du participant vit dans l'onglet. Une copie dans localStorage sert
 * à proposer la reprise si l'onglet a été fermé, sans l'imposer : deux onglets
 * du même navigateur peuvent être deux participants.
 */
export const playerTicket = {
  get: (code: string) => read<PlayerTicket>(session, playerKey(code)),
  previous: (code: string) => {
    const last = read<PlayerTicket & { code: string }>(local, 'toccata:last-player')
    return last?.code === code ? last : null
  },
  set: (code: string, ticket: PlayerTicket) => {
    write(session, playerKey(code), ticket)
    write(local, 'toccata:last-player', { code, ...ticket })
  },
  clear: (code: string) => {
    write(session, playerKey(code), null)
    if (playerTicket.previous(code)) write(local, 'toccata:last-player', null)
  },
}

export const draft = {
  get: () => read<string>(session, 'toccata:draft') ?? '',
  set: (text: string) => write(session, 'toccata:draft', text || null),
}
