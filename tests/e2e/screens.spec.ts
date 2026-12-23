import AxeBuilder from '@axe-core/playwright'
import { devices, expect, test, type BrowserContextOptions, type Page } from '@playwright/test'
import { createGame, joinByLink, newPage, start, type, waitForRace } from './helpers'

const LONG =
  'La vitesse de frappe se construit avec la régularité. Gardez les poignets détendus, regardez l’écran plutôt que vos mains et laissez chaque doigt revenir à sa place.\nUne erreur ? Corrigez-la tout de suite : en 2026, « aller vite » veut d’abord dire « frapper juste ».\nLe reste vient avec le temps, à force d’y revenir un peu chaque jour.'

const VIEWS: Record<string, BrowserContextOptions> = {
  bureau: { viewport: { width: 1440, height: 900 } },
  'bureau-sombre': { viewport: { width: 1280, height: 720 }, colorScheme: 'dark' },
  tablette: { viewport: { width: 820, height: 1180 }, hasTouch: true },
  mobile: { ...devices['Pixel 7'], viewport: { width: 375, height: 700 } },
}

/** Accessibilité WCAG 2.2 AA et absence de débordement horizontal, sur chaque écran. */
async function inspect(page: Page, view: string, name: string) {
  await page.waitForTimeout(700)
  await page.screenshot({ path: `test-results/captures/${view}-${name}.png` })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect.soft(overflow, `débordement horizontal : ${name}`).toBeLessThanOrEqual(0)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  expect
    .soft(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).slice(0, 3)}`))
    .toEqual([])
}

for (const [view, options] of Object.entries(VIEWS))
  test(`écrans, ${view}`, async ({ browser }) => {
    const host = await newPage(browser, options)
    const ada = await newPage(browser, options)
    await ada.goto('/')
    await inspect(ada, view, '01-accueil')
    await ada.getByLabel('Code de la partie').fill('000000')
    await ada.getByRole('alert').filter({ hasText: 'Aucune partie' }).waitFor()
    await inspect(ada, view, '02-code-inconnu')

    await host.goto('/creer')
    await inspect(host, view, '03-creation-vide')
    const code = await createGame(host, LONG, async (p) => {
      await p.getByLabel('Titre').fill('Atelier dactylographie, groupe B')
      await p.getByLabel('Objectif de vitesse').fill('45')
      await p.getByLabel('Objectif de précision').fill('95')
      await inspect(p, view, '04-creation-reglages')
    })
    await inspect(host, view, '05-salon-vide')

    await ada.goto(`/j/${code}`)
    await inspect(ada, view, '06-pseudo')
    await joinByLink(ada, code, 'Ada')
    const others = await Promise.all(['Boubacar', 'Cléo', 'Marie-Hélène D.'].map(async (n) => {
      const p = await newPage(browser)
      await joinByLink(p, code, n)
      return p
    }))
    await inspect(ada, view, '07-attente')
    await inspect(host, view, '08-salon')
    await host.getByRole('button', { name: view === 'mobile' ? 'QR code' : 'Agrandir le QR code' }).first().click()
    await inspect(host, view, '09-qr')
    await host.keyboard.press('Escape')
    await host.getByRole('button', { name: 'Modifier' }).click()
    await inspect(host, view, '10-modifier')
    await host.keyboard.press('Escape')

    await start(host)
    await host.waitForTimeout(700)
    await Promise.all([host, ada].map((p, i) => p.screenshot({ path: `test-results/captures/${view}-11-decompte-${i}.png` })))
    await waitForRace(ada)
    const racing = Promise.all(others.map((p, i) => type(p, LONG.slice(0, 200 - i * 60), 50 + i * 20)))
    await type(ada, LONG.slice(0, 118), 40)
    await type(ada, 'xq', 40)
    await inspect(ada, view, '12-frappe')
    await inspect(host, view, '13-suivi')
    await racing
    await host.getByRole('button', { name: 'Terminer la course' }).click()
    await inspect(host, view, '14-confirmation')
    await host.getByRole('dialog').getByRole('button', { name: 'Terminer la course' }).click()
    await inspect(host, view, '15-resultats')
    await expect(ada.getByTestId('final-rank')).toBeVisible()
    await ada.waitForTimeout(400)
    await inspect(ada, view, '16-resultat-individuel')
    await ada.screenshot({ path: `test-results/captures/${view}-17-resultat-complet.png`, fullPage: true })
  })
