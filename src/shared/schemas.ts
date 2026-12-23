import { z } from 'zod'
import { LIMITS } from './constants'
import { cleanNickname, normalizeText, splitGraphemes } from './text'

const optionalInt = (min: number, max: number, message: string) =>
  z.number(message).int(message).min(min, message).max(max, message).nullable()

export const settingsSchema = z.object({
  title: z
    .string()
    .max(LIMITS.titleMax * 4)
    .transform((v) => cleanNickname(v))
    .refine((v) => splitGraphemes(v).length <= LIMITS.titleMax, `Le titre est limité à ${LIMITS.titleMax} caractères.`),
  durationSec: optionalInt(LIMITS.durationMinSec, LIMITS.durationMaxSec, 'Choisissez une durée entre 10 secondes et 60 minutes.'),
  targetWpm: optionalInt(LIMITS.wpmMin, LIMITS.wpmMax, `Indiquez une vitesse entre ${LIMITS.wpmMin} et ${LIMITS.wpmMax} mots par minute.`),
  targetAccuracy: optionalInt(1, 100, 'Indiquez une précision entre 1 et 100 %.'),
  maxPlayers: optionalInt(1, LIMITS.playersMax, `Indiquez un nombre entre 1 et ${LIMITS.playersMax}.`),
  allowCorrection: z.boolean(),
  liveLeaderboard: z.boolean(),
})

export const textSchema = z
  .string()
  .max(LIMITS.textMax * 6, `Le texte est limité à ${LIMITS.textMax} caractères.`)
  .transform(normalizeText)
  .superRefine((v, ctx) => {
    const n = splitGraphemes(v).length
    if (n < LIMITS.textMin) ctx.addIssue({ code: 'custom', message: `Saisissez au moins ${LIMITS.textMin} caractères.` })
    if (n > LIMITS.textMax)
      ctx.addIssue({ code: 'custom', message: `Le texte dépasse la limite de ${LIMITS.textMax} caractères.` })
  })

export const codeSchema = z.string().regex(/^\d{6}$/, 'Le code comporte six chiffres.')

export const nicknameSchema = z
  .string()
  .max(200)
  .transform(cleanNickname)
  .refine((v) => /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(v), 'Choisissez un pseudo.')
  .refine((v) => splitGraphemes(v).length <= LIMITS.nicknameMax, `Le pseudo est limité à ${LIMITS.nicknameMax} caractères.`)

const token = z.string().min(16).max(64)

export const gameSchema = z.object({ text: textSchema, settings: settingsSchema })
export const sessionSchema = z.object({ code: codeSchema, token })
export const codeOnlySchema = z.object({ code: codeSchema })
export const joinSchema = z.object({ code: codeSchema, nickname: nicknameSchema })
export const kickSchema = z.object({ playerId: z.string().min(1).max(32) })

export const inputSchema = z.object({
  round: z.number().int().nonnegative(),
  from: z.number().int().nonnegative(),
  ops: z
    .array(
      z.tuple([
        z.number().finite(),
        z.union([z.string().min(1).max(32), z.number().int().min(1).max(LIMITS.textMax)]),
      ]),
    )
    .max(LIMITS.opsPerBatch),
})
