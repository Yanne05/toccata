import { describe, expect, it } from 'vitest'
import { resultsToCsv } from '../../src/shared/csv'
import { canTransition, assertTransition } from '../../src/shared/lifecycle'
import { accuracy, completion, netWpm, rank, speedSeries, type Rankable } from '../../src/shared/scoring'

const p = (o: Partial<Rankable> & { id: string }) => ({
  finishMs: null, completion: 0, accuracy: null, wpm: 0, errors: 0, joinOrder: 0, ...o,
})

describe('calculs', () => {
  it('vitesse nette : 300 caractères corrects en une minute font 60 mots/min', () => {
    expect(netWpm(300, 60_000)).toBe(60)
    expect(netWpm(50, 30_000)).toBe(20)
    expect(netWpm(50, 0)).toBe(0)
  })
  it('précision sur les tentatives', () => {
    expect(accuracy(90, 100)).toBe(90)
    expect(accuracy(0, 0)).toBeNull()
  })
  it('progression', () => {
    expect(completion(25, 200)).toBe(12.5)
    expect(completion(0, 0)).toBe(0)
  })
  it('série de vitesse, vide si les données manquent', () => {
    expect(speedSeries([[0, 0], [1000, 5]])).toEqual([])
    const s = speedSeries(Array.from({ length: 11 }, (_, i) => [i * 1000, i * 5]))
    expect(s.at(-1)).toEqual({ t: 10_000, wpm: 60 })
    expect(s.every((x) => x.wpm === 60)).toBe(true)
    expect(speedSeries(Array.from({ length: 900 }, (_, i) => [i * 1000, i * 5])).length).toBeLessThanOrEqual(41)
  })
})

describe('classement', () => {
  it('applique les cinq critères dans l’ordre, puis le départage', () => {
    const rows = rank([
      p({ id: 'inacheve-90', completion: 90, accuracy: 80, wpm: 90, joinOrder: 0 }),
      p({ id: 'inacheve-95', completion: 95, accuracy: 60, wpm: 20, joinOrder: 1 }),
      p({ id: 'fini-lent', completion: 100, finishMs: 9000, accuracy: 100, joinOrder: 2 }),
      p({ id: 'fini-vite', completion: 100, finishMs: 8000, accuracy: 70, joinOrder: 3 }),
      p({ id: 'inacheve-90-precis', completion: 90, accuracy: 85, wpm: 10, joinOrder: 4 }),
      p({ id: 'inacheve-90-rapide', completion: 90, accuracy: 80, wpm: 95, joinOrder: 5 }),
      p({ id: 'inacheve-90-tard', completion: 90, accuracy: 80, wpm: 90, joinOrder: 6 }),
      p({ id: 'inacheve-90-fautes', completion: 90, accuracy: 80, wpm: 90, errors: 4, joinOrder: -1 }),
    ])
    expect(rows.map((r) => r.id)).toEqual([
      'fini-vite', 'fini-lent', 'inacheve-95', 'inacheve-90-precis', 'inacheve-90-rapide',
      'inacheve-90', 'inacheve-90-tard', 'inacheve-90-fautes',
    ])
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })
  it('ne dépend pas de l’ordre d’entrée', () => {
    const items = Array.from({ length: 20 }, (_, i) => p({ id: `${i}`, completion: i % 3, joinOrder: i }))
    expect(rank(items).map((r) => r.id)).toEqual(rank([...items].reverse()).map((r) => r.id))
  })
})

describe('cycle de vie', () => {
  it('n’autorise que les transitions prévues', () => {
    expect(canTransition('waiting', 'countdown')).toBe(true)
    expect(canTransition('countdown', 'running')).toBe(true)
    expect(canTransition('running', 'finished')).toBe(true)
    expect(canTransition('finished', 'waiting')).toBe(true)
    expect(canTransition('waiting', 'running')).toBe(false)
    expect(canTransition('running', 'waiting')).toBe(false)
    expect(canTransition('closed', 'waiting')).toBe(false)
    expect(() => assertTransition('finished', 'running')).toThrow()
  })
})

describe('export CSV', () => {
  it('protège les cellules et neutralise les formules', () => {
    const csv = resultsToCsv([{
      id: 'a', nickname: '=HYPERLINK("x");1', connected: true, rank: 1, status: 'finished', wpm: 52.4,
      accuracy: 98.5, errors: 2, correctChars: 120, completion: 100, finishMs: 27_480, flagged: false,
    }])
    expect(csv.startsWith('\ufeffRang;Participant;')).toBe(true)
    expect(csv).toContain(`1;"'=HYPERLINK(""x"");1";Terminé;27,48;52,4;98,5;2;120;100,0\r\n`)
  })
})
