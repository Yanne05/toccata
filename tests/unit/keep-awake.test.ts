import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, it } from 'vitest'
import { keepAwake } from '../../src/server/keep-awake'

it('visite régulièrement l’adresse publique, survit aux erreurs et s’arrête', async () => {
  const visits: string[] = []
  const site = createServer((req, res) => {
    visits.push(req.url!)
    if (visits.length === 1) return void req.socket.destroy()
    res.end('ok')
  })
  await new Promise<void>((r) => site.listen(0, '127.0.0.1', r))
  const stop = keepAwake(`http://127.0.0.1:${(site.address() as AddressInfo).port}`, 30)
  await expect.poll(() => visits.length).toBeGreaterThan(2)
  stop()
  await new Promise((r) => setTimeout(r, 50))
  const total = visits.length
  await new Promise((r) => setTimeout(r, 120))
  expect(visits.length).toBe(total)
  expect(new Set(visits)).toEqual(new Set(['/healthz']))
  site.close()
})
