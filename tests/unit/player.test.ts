import { describe, expect, it } from 'vitest'
import type { TypingOp } from '../../src/shared/engine'
import { Player } from '../../src/server/player'
import { Room } from '../../src/server/room'
import { TokenBucket } from '../../src/server/rate-limit'
import { DEFAULT_SETTINGS } from '../../src/shared/constants'

const player = (text: string) => {
  const p = new Player('id', 'token', 'Ada', 0)
  p.prepare(text, true)
  return p
}
const ops = (s: string, start = 0, gap = 100): TypingOp[] => s.split('').map((c, i) => [start + i * gap, c])

describe('validation serveur des frappes', () => {
  it('ignore les opérations déjà reçues après un renvoi', () => {
    const p = player('bonjour')
    expect(p.applyOps(0, ops('bon'), 400, Infinity)).toBe(true)
    expect(p.applyOps(0, ops('bonjour'), 900, Infinity)).toBe(true)
    expect(p.engine!.typed.join('')).toBe('bonjour')
    expect(p.engine!.attempts).toBe(7)
    expect(p.finishMs).toBe(600)
  })
  it('demande un réalignement si des opérations manquent', () => {
    expect(player('bonjour').applyOps(3, ops('jour'), 900, Infinity)).toBe(false)
  })
  it('refuse un temps antidaté par rapport au dernier message', () => {
    const p = player('abcdef')
    p.applyOps(0, ops('abc'), 10_000, Infinity)
    p.applyOps(3, ops('def', 300), 20_000, Infinity)
    expect(p.finishMs).toBe(8500)
  })
  it('refuse un instant situé dans le futur', () => {
    const p = player('ab')
    p.applyOps(0, [[99_999, 'a'], [99_999, 'b']], 1200, Infinity)
    expect(p.finishMs).toBe(1200)
  })
  it('refuse un débit impossible et le signale', () => {
    const p = player('a'.repeat(200))
    expect(p.applyOps(0, ops('a'.repeat(200), 0, 1), 5000, Infinity)).toBe(false)
    expect(p.engine!.cursor).toBe(40)
    expect(p.flagged).toBe(true)
  })
  it('refuse plusieurs caractères présentés comme une seule frappe', () => {
    const p = player('bonjour')
    expect(p.applyOps(0, [[10, 'bonjour']], 5000, Infinity)).toBe(false)
    expect(p.engine!.cursor).toBe(0)
  })
  it('ignore les frappes postérieures à la limite de temps', () => {
    const p = player('abcd')
    p.applyOps(0, [[900, 'a'], [1100, 'b']], 1500, 1000)
    expect(p.engine!.cursor).toBe(1)
  })
  it('conserve les horodatages d’un long vidage hors ligne en plusieurs lots', () => {
    const p = player('ab '.repeat(200).trim())
    const all = ops('ab '.repeat(200).trim())
    p.applyOps(0, all.slice(0, 300), 100_000, Infinity)
    p.applyOps(300, all.slice(300), 100_050, Infinity)
    expect(p.finishMs).toBe(59_800)
  })
})

describe('salle', () => {
  it('fige la durée à la limite et classe les participants', () => {
    const room = new Room('123456', 'bonjour à tous', { ...DEFAULT_SETTINGS, durationSec: 10 }, 100, 0)
    const a = room.addPlayer('A')
    const b = room.addPlayer('B')
    room.beginCountdown(3000)
    room.begin()
    b.applyOps(0, ops('bon'), 1000, 10_000)
    room.finish(13_700)
    expect(room.elapsed(99_999)).toBe(10_000)
    expect(room.rows(99_999).map((r) => r.id)).toEqual([b.id, a.id])
    room.reopen()
    expect(room.status).toBe('waiting')
    expect(room.round).toBe(2)
    expect(room.rows(0).every((r) => r.correctChars === 0)).toBe(true)
  })
})

describe('limiteur', () => {
  it('épuise puis reconstitue ses jetons', () => {
    const b = new TokenBucket(2, 1, 0)
    expect([b.take(0), b.take(0), b.take(0), b.take(1000), b.take(1000)]).toEqual([true, true, false, true, false])
  })
})
