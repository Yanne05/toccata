import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test'

export const TEXT = 'Le vent se lève, il faut tenter.'

export async function newPage(browser: Browser, options: BrowserContextOptions = {}) {
  return (await browser.newContext(options)).newPage()
}

export async function createGame(page: Page, text = TEXT, configure?: (page: Page) => Promise<void>) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Créer une partie' }).click()
  await page.getByLabel('Texte à taper').fill(text)
  if (configure) {
    await page.getByRole('button', { name: 'Réglages' }).click()
    await configure(page)
  }
  await page.getByRole('button', { name: 'Créer la partie' }).click()
  await expect(page.getByTestId('game-code')).toBeVisible()
  return page.url().split('/').at(-1)!
}

export const allowCorrection = (page: Page) => page.getByLabel('Autoriser la correction').click()

export async function joinByCode(page: Page, code: string, nickname: string) {
  await page.goto('/')
  await page.getByLabel('Code de la partie').fill(code)
  await page.getByLabel('Votre pseudo').fill(nickname)
  await page.getByRole('button', { name: 'Entrer dans la partie' }).click()
  await expect(page.getByRole('heading', { name: nickname })).toBeVisible()
}

export async function joinByLink(page: Page, code: string, nickname: string) {
  await page.goto(`/j/${code}`)
  await page.getByLabel('Votre pseudo').fill(nickname)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: nickname })).toBeVisible()
}

export const start = (host: Page) => host.getByRole('button', { name: 'Lancer la course' }).click()

export async function waitForRace(page: Page) {
  await expect(page.getByRole('progressbar', { name: 'Progression', exact: true })).toBeVisible()
  await expect(page.getByLabel('Tapez le texte affiché')).toBeFocused()
}

export const type = (page: Page, text: string, delay = 45) => page.keyboard.type(text, { delay })
