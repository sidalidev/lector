import { test, expect } from '@playwright/test'
import { relierApi, navigateurVierge, nouvelleCle, garderCle, seConnecter } from './entree.js'

// Entrée de l'app web : « Start » (la synchro est active, la clé se garde après)
// ou ses 12 mots. Jamais de notes sans clé, jamais de prénom demandé.

test.use({ locale: 'en-US' })

test.beforeEach(async ({ page }) => { await relierApi(page) })

// Second appareil : fermé à la fin du test, sinon son flux reste ouvert et retient la suite.
let autreContexte = null
async function autreAppareil(browser) {
  autreContexte = await browser.newContext({ locale: 'en-US' })
  return autreContexte.newPage()
}
test.afterEach(async () => {
  await autreContexte?.close()
  autreContexte = null
})

test('premier passage : un bouton, la note s\'ouvre, la synchro est active, la clé se garde ensuite', async ({ page }) => {
  await navigateurVierge(page)
  await expect(page.getByRole('heading', { name: 'Lector' })).toBeVisible()
  await expect(page.getByTestId('entree-connexion')).toHaveText('I already use Lector')
  await page.getByTestId('entree-commencer').click()
  await expect(page.locator('.cm-lp-h1').first()).toContainText('Welcome to Lector')
  // Rien ne barre la route : pas de mots, pas encore de bandeau.
  await expect(page.getByTestId('entree-mots')).toHaveCount(0)
  await expect(page.getByTestId('bandeau-cle')).toHaveCount(0)

  // Plus tard : le bandeau. « Later » le repousse.
  await page.evaluate(() => localStorage.removeItem('lector-cle-rappel'))
  await page.reload()
  await page.getByTestId('bandeau-cle').getByRole('button', { name: 'Later' }).click()
  await page.reload()
  await expect(page.locator('.titlebar')).toBeVisible()
  await expect(page.getByTestId('bandeau-cle')).toHaveCount(0)
  await page.evaluate(() => localStorage.removeItem('lector-cle-rappel'))
  await page.reload()
  await page.getByTestId('bandeau-cle').getByRole('button', { name: 'Save my key' }).click()

  await expect(page.getByTestId('entree-mots').locator('.chaine-mot')).toHaveCount(12)
  // Formulaire repris par les gestionnaires de mots de passe (Proton Pass, Bitwarden…).
  const mots = await page.getByTestId('entree-mots').locator('.chaine-mot').allTextContents()
  await expect(page.locator('input[autocomplete="username"]')).toHaveValue('lector-sync-chain')
  await expect(page.locator('input[autocomplete="new-password"]')).toHaveValue(mots.join(' '))
  await expect(page.getByTestId('entree-continuer')).toBeDisabled()
  await page.getByRole('button', { name: 'I wrote them down' }).click()
  await page.getByTestId('entree-continuer').click()
  await expect(page.getByTestId('garder-cle')).toHaveCount(0)

  // Gardés : l'appareil ne les a plus, le bandeau ne revient pas.
  await page.evaluate(() => localStorage.removeItem('lector-cle-rappel'))
  await page.reload()
  await expect(page.locator('.file-tree-item', { hasText: 'Welcome to Lector' })).toBeVisible()
  await expect(page.getByTestId('bandeau-cle')).toHaveCount(0)
  expect(await page.evaluate(() => new Promise((ok) => {
    const o = indexedDB.open('lector-chaine')
    o.onsuccess = () => {
      const q = o.result.transaction('cles').objectStore('cles').getAllKeys()
      q.onsuccess = () => { o.result.close(); ok(q.result) }
    }
  }))).toEqual(['courante'])
})

test('premier passage sans réseau : on écrit, tout part au retour du réseau', async ({ page, browser }) => {
  await navigateurVierge(page)
  let coupe = true
  await page.route('**/v1/**', (route) => (coupe ? route.abort('internetdisconnected') : route.fallback()))
  await page.getByTestId('entree-commencer').click()
  await expect(page.locator('.cm-lp-h1').first()).toContainText('Welcome to Lector')
  // Rechargée sans réseau, la note est toujours là.
  await page.reload()
  await expect(page.locator('.file-tree-item', { hasText: 'Welcome to Lector' })).toBeVisible()
  coupe = false
  const mots = await garderCle(page)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))

  const autre = await autreAppareil(browser)
  await relierApi(autre)
  await autre.goto('/')
  await expect(async () => {
    await autre.reload()
    await expect(autre.getByTestId('entree-connexion').or(autre.locator('.titlebar')).first()).toBeVisible()
    if (await autre.getByTestId('entree-connexion').isVisible()) await seConnecter(autre, mots)
    await expect(autre.locator('.file-tree-item', { hasText: 'Welcome to Lector' })).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 20_000 })
})

test('commencé par erreur sur un second appareil : « I have other 12 words » emporte les notes', async ({ page, browser }) => {
  const mots = await nouvelleCle(page)
  const autre = await autreAppareil(browser)
  await relierApi(autre)
  await autre.goto('/')
  await autre.getByTestId('entree-commencer').click()
  await expect(autre.locator('.cm-lp-h1').first()).toContainText('Welcome to Lector')
  await nouvelleNote(autre, 'Second device')

  await autre.keyboard.press('Meta+Shift+p')
  await autre.locator('.command-palette-input').fill('sync')
  await autre.locator('.command-palette-item').first().click()
  await autre.getByRole('button', { name: 'I have other 12 words' }).click()
  await autre.locator('input[autocomplete="current-password"]').fill(mots.join(' '))
  await autre.locator('.chaine-saisie button[type="submit"]').click()

  // La note suit, la note d'accueil n'est pas doublée, et le premier appareil la reçoit.
  await expect(autre.locator('.file-tree-item.file', { hasText: 'Second device' })).toBeVisible()
  await expect(autre.locator('.file-tree-item.file', { hasText: 'Welcome' })).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.file-tree-item.file', { hasText: 'Second device' })).toBeVisible()
})

async function nouvelleNote(page, nom) {
  await page.keyboard.press('Meta+Shift+p')
  await page.locator('.command-palette-input').fill('new file')
  await page.locator('.command-palette-item').first().click()
  await page.locator('.new-file-input').fill(nom)
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.locator('.file-tree-item.file', { hasText: nom })).toBeVisible()
}

test('des notes locales sans clé ne suffisent pas : l\'écran d\'entrée s\'affiche', async ({ page }) => {
  await navigateurVierge(page)
  await page.evaluate(() => localStorage.setItem('lector-source-type', 'browser'))
  await page.reload()
  await expect(page.getByTestId('entree-connexion')).toBeVisible()
  await expect(page.locator('.titlebar')).toHaveCount(0)
})

test('un autre navigateur se connecte avec les 12 mots et retrouve les notes', async ({ page, browser }) => {
  const mots = await nouvelleCle(page)
  await expect(page.locator('.file-tree-item', { hasText: 'Welcome to Lector' })).toBeVisible()

  const autre = await autreAppareil(browser)
  await relierApi(autre)
  await autre.goto('/')
  await seConnecter(autre, mots)
  await expect(autre.locator('.titlebar')).toBeVisible()
  await expect(autre.locator('.file-tree-item', { hasText: 'Welcome to Lector' })).toBeVisible()
})
