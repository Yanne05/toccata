import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { allowCorrection, createGame, joinByCode, joinByLink, newPage, start, TEXT, type, waitForRace } from './helpers'

test('partie complète : quatre navigateurs, classement en direct, résultats, CSV et nouvelle manche', async ({ browser }) => {
  const host = await newPage(browser)
  const code = await createGame(host, TEXT, async (p) => {
    await p.getByLabel('Titre').fill('Finale du vendredi')
    await p.getByLabel('Objectif de vitesse').fill('20')
    await allowCorrection(p)
  })
  await expect(host.getByRole('button', { name: 'Lancer la course' })).toBeDisabled()

  const [ada, bob, cleo] = await Promise.all([1, 2, 3].map(() => newPage(browser)))
  await Promise.all([joinByCode(ada!, code, 'Ada'), joinByLink(bob!, code, 'Bob'), joinByLink(cleo!, code, 'Cléo')])
  await expect(host.getByRole('heading', { name: '3 participants' })).toBeVisible()
  await expect(ada!.getByText('20 mots/min')).toBeVisible()
  await expect(ada!.getByText(TEXT)).toHaveCount(0)

  // Doublon refusé
  const twin = await newPage(browser)
  await twin.goto(`/j/${code}`)
  await twin.getByLabel('Votre pseudo').fill('ADA')
  await twin.keyboard.press('Enter')
  await expect(twin.getByRole('alert')).toContainText('déjà pris')

  // Décompte synchronisé : l'écart entre appareils est mesuré sur l'apparition de la course.
  const appeared = (p: typeof host) =>
    p.evaluate(
      () =>
        new Promise<number>((done) => {
          const look = () => (document.querySelector('[data-testid=typing-surface]') && !document.querySelector('[data-testid=countdown]') ? done(Date.now()) : requestAnimationFrame(look))
          look()
        }),
    )
  const instants = Promise.all([ada!, bob!, cleo!].map(appeared))
  await start(host)
  await Promise.all([host, ada!, bob!, cleo!].map((p) => expect(p.getByTestId('countdown')).toBeVisible()))
  // Frappe anticipée : ignorée.
  await ada!.keyboard.type('zzz')
  const times = await instants
  expect(Math.max(...times) - Math.min(...times)).toBeLessThan(250)
  await twin.reload()
  await expect(twin.getByRole('heading', { name: 'La course est lancée' })).toBeVisible()

  await Promise.all([ada!, bob!, cleo!].map(waitForRace))
  await expect(ada!.locator('.ch[data-s=ko]')).toHaveCount(0)

  const racing = Promise.all([
    type(ada!, TEXT, 60),
    (async () => {
      await type(bob!, 'Le vant', 90)
      await expect(bob!.locator('.ch[data-s=ko]')).toHaveCount(1)
      await bob!.keyboard.press('Backspace')
      await bob!.keyboard.press('Backspace')
      await bob!.keyboard.press('Backspace')
      await type(bob!, TEXT.slice(4), 90)
    })(),
    type(cleo!, 'Le vent', 100),
  ])
  await expect(host.getByTestId('board-row').filter({ hasText: 'En frappe' })).not.toHaveCount(0)
  await racing

  await expect(ada!.getByTestId('final-rank')).toHaveText('1er')
  await expect(ada!.getByText('Votre rang sera confirmé à la fin.')).toBeVisible()
  await expect(bob!.getByTestId('final-rank')).toHaveText('2e')
  await expect(host.getByTestId('board-row').first()).toContainText('Ada')
  await expect(host.getByText('2/3')).toBeVisible()

  await host.getByRole('button', { name: 'Terminer la course' }).click()
  await host.getByRole('dialog').getByRole('button', { name: 'Terminer la course' }).click()
  await expect(host.getByRole('list', { name: 'Podium' })).toBeVisible()
  await expect(cleo!.getByTestId('final-rank')).toHaveText('3e')
  await expect(cleo!.getByText('Non terminé', { exact: true })).toBeVisible()
  await expect(ada!.getByText('Objectif 20 mots/min atteint')).toBeVisible()
  await expect(ada!.getByRole('heading', { name: 'Classement final' })).toBeVisible()

  const [download] = await Promise.all([host.waitForEvent('download'), host.getByRole('button', { name: 'Exporter en CSV' }).click()])
  expect(download.suggestedFilename()).toBe(`toccata-${code}-manche-1.csv`)
  const lines = (await readFile(await download.path(), 'utf8')).trim().split('\r\n')
  expect(lines).toHaveLength(4)
  expect(lines[1]).toMatch(/^1;Ada;Terminé;\d+,\d\d;[\d,]+;100,0;0;32;100,0$/)
  expect(lines[2]).toMatch(/^2;Bob;Terminé;.*;1;32;100,0$/)
  expect(lines[3]).toMatch(/^3;Cléo;Inachevé;;.*;0;7;21,8$/)

  // Nouvelle manche, texte modifié, mêmes participants.
  await host.getByRole('button', { name: 'Changer le texte' }).click()
  const dialog = host.getByRole('dialog', { name: 'Modifier la partie' })
  await dialog.getByLabel('Texte à taper').fill('Deuxième manche !')
  await dialog.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(host.getByRole('heading', { name: '3 participants' })).toBeVisible()
  await expect(ada!.getByText('En attente du départ')).toBeVisible()
  await start(host)
  await Promise.all([ada!, bob!, cleo!].map(waitForRace))
  await Promise.all([ada!, bob!, cleo!].map((p, i) => type(p, 'Deuxième manche !', 50 + i * 15)))
  // Tout le monde est arrivé : la course se termine seule.
  await expect(host.getByRole('button', { name: 'Rejouer' })).toBeVisible()

  await host.getByRole('button', { name: 'Fermer la salle' }).click()
  await host.getByRole('dialog').getByRole('button', { name: 'Fermer la salle' }).click()
  await expect(ada!.getByRole('heading', { name: 'La partie est fermée' })).toBeVisible()
})

test('limite de temps : la course s’arrête seule', async ({ browser }) => {
  const host = await newPage(browser)
  const code = await createGame(host, TEXT, async (p) => {
    await p.getByLabel('Durée maximale').selectOption({ label: 'Autre durée' })
    await p.getByLabel('Durée en secondes').fill('10')
  })
  const ada = await newPage(browser)
  await joinByLink(ada, code, 'Ada')
  await start(host)
  await waitForRace(ada)
  await expect(ada.getByText('restant')).toBeVisible()
  await type(ada, 'Le vent se')
  await expect(ada.getByTestId('final-rank')).toBeVisible({ timeout: 14_000 })
  await expect(host.getByRole('button', { name: 'Rejouer' })).toBeVisible()
  // 10 caractères en 10 secondes : 12 mots/min.
  await expect(ada.getByText('12mots/min')).toBeVisible()
})

test('par défaut, sans correction : le curseur attend le bon caractère', async ({ browser }) => {
  const host = await newPage(browser)
  const code = await createGame(host, 'Bonjour\nà tous')
  const ada = await newPage(browser)
  await joinByLink(ada, code, 'Ada')
  await start(host)
  await waitForRace(ada)
  await type(ada, 'Bonx')
  await ada.keyboard.press('Backspace')
  await expect(ada.getByText('Tapez le caractère surligné')).toBeVisible()
  await expect(ada.locator('.ch[data-s=ok]')).toHaveCount(3)
  await type(ada, 'jour ')
  await expect(ada.getByText('Appuyez sur Entrée')).toBeVisible()
  await ada.keyboard.press('Enter')
  await type(ada, 'à tous')
  await expect(ada.getByTestId('final-rank')).toHaveText('1er')
  await expect(ada.getByText('Fautes de frappe').locator('..')).toContainText('2')
})

test('collage bloqué, focus repris, mise en page stable', async ({ browser }) => {
  const host = await newPage(browser)
  const code = await createGame(host, 'Un texte assez long pour vérifier que rien ne bouge pendant la frappe. '.repeat(8), allowCorrection)
  const ada = await newPage(browser)
  // Le pseudo, copié au passage, est le début exact du texte à taper.
  await ada.goto(`/j/${code}`)
  await ada.getByLabel('Votre pseudo').fill('Un texte')
  await ada.keyboard.press('ControlOrMeta+A')
  await ada.keyboard.press('ControlOrMeta+C')
  await ada.keyboard.press('Enter')
  await start(host)
  await waitForRace(ada)
  const positions = () =>
    ada.locator('.ch').evaluateAll((els) => els.map((e) => `${(e as HTMLElement).offsetLeft},${(e as HTMLElement).offsetTop},${(e as HTMLElement).offsetWidth}`).join('|'))
  const before = await positions()
  await ada.keyboard.press('ControlOrMeta+V')
  await expect(ada.locator('.ch[data-s=ok]')).toHaveCount(0)
  await type(ada, 'Un texxe')
  await ada.keyboard.press('Tab')
  await expect(ada.getByLabel('Tapez le texte affiché')).toBeFocused()
  await ada.keyboard.press('Escape')
  await expect(ada.getByRole('button', { name: 'tapez une lettre pour reprendre' })).toBeVisible()
  await ada.keyboard.type(' ')
  await expect(ada.getByLabel('Tapez le texte affiché')).toBeFocused()
  await expect(ada.locator('.ch[data-s=ok]')).toHaveCount(8)
  expect(await positions()).toBe(before)
})

test('reprise du participant et de l’animateur, avec coupure réseau', async ({ browser }) => {
  const host = await newPage(browser)
  const code = await createGame(host)
  const ada = await newPage(browser)
  // Relais WebSocket interruptible : les connexions sont réellement fermées puis refusées.
  let down = false
  const links = new Set<{ close: () => unknown }>()
  await ada.routeWebSocket(/socket\.io/, (ws) => {
    if (down) return void ws.close()
    ws.connectToServer()
    links.add(ws)
  })
  const cut = async (value: boolean) => {
    down = value
    if (value) {
      await ada.route(/socket\.io/, (r) => r.abort())
      for (const link of links) await link.close()
      links.clear()
    } else await ada.unroute(/socket\.io/)
  }
  await joinByLink(ada, code, 'Ada')
  await host.reload()
  await expect(host.getByRole('heading', { name: '1 participant' })).toBeVisible()
  await start(host)
  await waitForRace(ada)
  await type(ada, 'Le vent')
  await ada.waitForTimeout(500)
  await ada.reload()
  await waitForRace(ada)
  await expect(ada.locator('.ch[data-s=ok]')).toHaveCount(7)

  // Coupure pendant la frappe : rien n'est perdu.
  await cut(true)
  await expect(ada.getByText('Connexion interrompue')).toBeVisible()
  await type(ada, TEXT.slice(7, 20), 100)
  await expect(ada.locator('.ch[data-s=ok]')).toHaveCount(20)
  await host.reload()
  await expect(host.getByRole('button', { name: 'Terminer la course' })).toBeVisible()
  await cut(false)
  await type(ada, TEXT.slice(20))
  await expect(ada.getByTestId('final-rank')).toHaveText('1er', { timeout: 20_000 })
  await expect(ada.getByText('100 %').first()).toBeVisible()
  await expect(host.getByRole('button', { name: 'Rejouer' })).toBeVisible()
})

test('exclusion, code inconnu et salle pleine', async ({ browser }) => {
  const host = await newPage(browser)
  const code = await createGame(host, TEXT, (p) => p.getByLabel('Nombre maximal de participants').fill('1'))
  const ada = await newPage(browser)
  await joinByLink(ada, code, 'Ada')
  const bob = await newPage(browser)
  await bob.goto(`/j/${code}`)
  await expect(bob.getByRole('heading', { name: 'La partie est complète' })).toBeVisible()
  await host.getByText('Ada').hover()
  await host.getByRole('button', { name: 'Retirer Ada' }).click()
  await expect(ada.getByRole('heading', { name: 'Vous avez été retiré de la partie' })).toBeVisible()
  await bob.getByRole('button', { name: 'Réessayer' }).click()
  await expect(bob.getByLabel('Votre pseudo')).toBeVisible()
  await bob.goto('/')
  await bob.getByLabel('Code de la partie').fill(code === '999999' ? '999998' : '999999')
  await expect(bob.getByRole('alert')).toContainText('Aucune partie ne correspond')
})

test('expiration de la salle sans animateur', async ({ browser }) => {
  const options = { baseURL: 'http://127.0.0.1:3101' }
  const host = await newPage(browser, options)
  const code = await createGame(host)
  const ada = await newPage(browser, options)
  await joinByLink(ada, code, 'Ada')
  await host.goto('about:blank')
  await expect(ada.getByText('L’animateur est déconnecté')).toBeVisible()
  await expect(ada.getByText('L’animateur n’est pas revenu')).toBeVisible({ timeout: 10_000 })
  await host.goto(`/hote/${code}`)
  await expect(host.getByRole('heading', { name: 'Cette partie n’existe plus' })).toBeVisible()
})
