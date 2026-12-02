// Budget de poids de l'app web : échoue si le premier affichage de /app/
// télécharge plus de JS que prévu, ou si mermaid, d3 ou KaTeX (diagrammes)
// arrivent au démarrage ou dans le précache du service worker : ils ne se
// chargent qu'à la première note qui contient un diagramme. Mesuré sur front/dist (npm run build d'abord),
// dans Chrome sans fenêtre, comme servi par nginx en prod.
// Lancer : npm run test:poids
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { readdir, readFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { servir, mesurer } from './mesure.mjs'

// Ko gzip de JS au premier affichage.
const BUDGET_APP = 150
const BUDGET_PARTAGE = 200

// Signatures dans le code construit (chaînes que la minification garde).
const INTERDITS = {
  mermaid: /mermaidAPI/,
  katex: /KaTeX parse error/,
  d3: /Invalid format: /,
}

let serveur, base, navigateur
before(async () => {
  ;({ serveur, base } = await servir())
  navigateur = await chromium.launch({ channel: 'chrome' })
})
after(async () => {
  await navigateur?.close()
  serveur?.close()
})

const ko = (o) => Math.round(o / 102.4) / 10

test(`/app/ : moins de ${BUDGET_APP} Ko de JS au premier affichage, sans mermaid, KaTeX ni d3`, async () => {
  const r = await mesurer(navigateur, `${base}/app/`, '.onboarding-title')
  assert.ok(ko(r.js) < BUDGET_APP, `JS initial ${ko(r.js)} Ko gzip > ${BUDGET_APP} Ko : ${r.fichiers.filter((f) => f.type === '.js').map((f) => `${f.chemin} ${ko(f.gzip)}`).join(', ')}`)
  for (const [nom, signe] of Object.entries(INTERDITS)) {
    const coupable = r.fichiers.find((f) => f.type === '.js' && signe.test(f.texte))
    assert.equal(coupable, undefined, `${nom} téléchargé au démarrage (${coupable?.chemin})`)
  }
})

// Une note ouverte demande une clé et le serveur : on vérifie plutôt ce que
// le service worker précharge à l'installation (aucun de ces fichiers ne doit
// les contenir), et la page /d/, qui charge l'éditeur.
test("sw.js : le précache ne contient ni mermaid, ni KaTeX, ni d3", async () => {
  const dist = join(dirname(fileURLToPath(import.meta.url)), '../../front/dist')
  const sw = await readFile(join(dist, 'sw.js'), 'utf8')
  const fichiers = JSON.parse(sw.match(/const FICHIERS = (\[.*?\]);/)[1]).filter((f) => f.endsWith('.js'))
  assert.ok(fichiers.length > 0, 'front/dist vide : npm run build d\'abord')
  const tous = (await readdir(join(dist, 'assets'))).filter((f) => f.endsWith('.js'))
  assert.ok(tous.some((f) => /^mermaid/.test(f)), 'mermaid absent du build : les diagrammes ne s\'afficheraient plus')
  for (const f of fichiers) {
    const texte = await readFile(join(dist, f), 'utf8')
    for (const [nom, signe] of Object.entries(INTERDITS)) assert.doesNotMatch(texte, signe, `${nom} préchargé dans ${f}`)
  }
})

test(`/d/ : moins de ${BUDGET_PARTAGE} Ko de JS pour l'éditeur partagé, sans mermaid, KaTeX ni d3`, async () => {
  const r = await mesurer(navigateur, `${base}/d/0123456789abcdef0123456789abcdef`, '#root > *')
  assert.ok(ko(r.js) < BUDGET_PARTAGE, `JS de /d/ ${ko(r.js)} Ko gzip > ${BUDGET_PARTAGE} Ko`)
  for (const [nom, signe] of Object.entries(INTERDITS)) {
    const coupable = r.fichiers.find((f) => f.type === '.js' && signe.test(f.texte))
    assert.equal(coupable, undefined, `${nom} téléchargé pour l'éditeur partagé (${coupable?.chemin})`)
  }
})
