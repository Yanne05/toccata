import { LIMITS } from '../shared/constants'

function int(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw === '') return fallback
  const n = Number(raw)
  if (!Number.isInteger(n) || n < min || n > max)
    throw new Error(`${name} doit être un entier entre ${min} et ${max} (valeur reçue : « ${raw} »).`)
  return n
}

const SECOND = 1000
const MINUTE = 60 * SECOND

export function loadConfig() {
  const playerGraceMs = int('PLAYER_GRACE_SECONDS', 120, 1, 3600) * SECOND
  const hostGraceMs = int('HOST_GRACE_SECONDS', 600, 1, 86_400) * SECOND
  return {
    port: int('PORT', 3000, 0, 65535),
    host: process.env.HOST || '0.0.0.0',
    /** Origines supplémentaires autorisées à ouvrir une connexion (front hébergé ailleurs). */
    allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter(Boolean),
    /** Nombre de proxys de confiance devant l'application (en-tête X-Forwarded-For). */
    trustProxy: int('TRUST_PROXY', 0, 0, 10),
    /**
     * En-tête contenant l'adresse du visiteur, écrit par l'hébergeur et non falsifiable.
     * Prioritaire sur TRUST_PROXY. Render passe par Cloudflare et définit la variable RENDER.
     */
    clientIpHeader: (process.env.CLIENT_IP_HEADER ?? (process.env.RENDER ? 'cf-connecting-ip' : '')).toLowerCase(),
    maxRooms: int('MAX_ROOMS', 500, 1, 100_000),
    maxPlayers: int('MAX_PLAYERS_PER_ROOM', 100, 1, LIMITS.playersMax),
    playerGraceMs,
    hostGraceMs,
    roomTtlMs: int('ROOM_TTL_MINUTES', 120, 1, 1440) * MINUTE,
    createPerIp: int('CREATE_LIMIT_PER_10_MIN', 30, 1, 10_000),
    // Valeurs internes, modifiées seulement par les tests.
    countdownMs: 3000,
    boardIntervalMs: 700,
    stateDebounceMs: 80,
    sweepIntervalMs: Math.min(5000, playerGraceMs / 2, hostGraceMs / 2),
    /** Délai laissé aux dernières frappes en transit une fois le temps écoulé. */
    endGraceMs: 700,
    /** Durée maximale d'une partie sans limite de temps. */
    maxRunMs: 60 * MINUTE,
  }
}

export type Config = ReturnType<typeof loadConfig>
