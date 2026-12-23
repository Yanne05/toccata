import { expect, test } from '@playwright/test'
import { io } from 'socket.io-client'
import { createGame, newPage, start } from './helpers'

test('projection : cinquante participants tiennent sur un écran 1920 × 1080', async ({ browser }) => {
  const host = await newPage(browser, { viewport: { width: 1920, height: 1080 } })
  const text = 'Cinquante personnes tapent ensemble la même phrase, chacune à son rythme.'
  const code = await createGame(host, text)
  const players = await Promise.all(
    Array.from({ length: 50 }, async (_, i) => {
      const socket = io('http://127.0.0.1:3100', { transports: ['websocket'], forceNew: true })
      await socket.emitWithAck('player:join', { code, nickname: `Participant ${i + 1}` })
      return socket
    }),
  )
  await expect(host.getByRole('heading', { name: '50 participants' })).toBeVisible()
  await host.waitForTimeout(500)
  await host.screenshot({ path: 'test-results/captures/projection-salon.png' })
  const running = Promise.all(players.map((s) => new Promise<void>((r) => s.on('room:state', (x) => x.status === 'running' && r()))))
  await start(host)
  await running
  await host.waitForTimeout(4000)
  players.forEach((s, i) => {
    const n = 10 + ((i * 7) % 50)
    s.emit('player:input', { round: 1, from: 0, ops: Array.from(i % 9 === 0 ? text : text.slice(0, n), (c, k) => [k * 45 + i * 9, c]) }, () => {})
    if (i % 13 === 5) setTimeout(() => s.disconnect(), 300)
  })
  await host.waitForTimeout(2200)
  await host.screenshot({ path: 'test-results/captures/projection-suivi.png' })
  const rows = host.getByTestId('board-row')
  await expect(rows).toHaveCount(50)
  expect(await host.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(1080)
  await expect(rows.filter({ hasText: 'Déconnecté' })).not.toHaveCount(0)
  await host.getByRole('button', { name: 'Terminer la course' }).click()
  await host.getByRole('dialog').getByRole('button', { name: 'Terminer la course' }).click()
  await expect(host.getByRole('list', { name: 'Podium' })).toBeVisible()
  players.forEach((s) => s.disconnect())
})
