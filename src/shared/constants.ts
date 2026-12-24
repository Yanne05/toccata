export const APP_NAME = 'Toccata'

export const LIMITS = {
  codeLength: 6,
  nicknameMax: 20,
  titleMax: 80,
  textMin: 10,
  textMax: 5000,
  durationMinSec: 10,
  durationMaxSec: 3600,
  wpmMin: 1,
  wpmMax: 300,
  /** Plafond absolu ; la configuration du serveur peut l'abaisser. */
  playersMax: 200,
  /** Nombre maximal d'opérations de saisie par message. */
  opsPerBatch: 300,
} as const

export const COUNTDOWN_MS = 3000

/** Vitesse utilisée pour estimer la durée de saisie d'un texte. */
export const ESTIMATE_WPM = 40

/**
 * Nombre de caractères qu'un participant peut saisir au-delà de sa première
 * erreur non corrigée. Évite d'avoir à effacer des paragraphes entiers et rend
 * inutile la frappe au hasard.
 */
export const MAX_AHEAD_OF_ERROR = 12

export const DEFAULT_SETTINGS = {
  title: '',
  durationSec: null,
  targetWpm: null,
  targetAccuracy: null,
  maxPlayers: null,
  allowCorrection: false,
  liveLeaderboard: true,
} as const
