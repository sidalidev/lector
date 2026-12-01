// Importer ses anciennes notes .md : un dossier entier (ses sous-dossiers
// suivent), ou des fichiers là où le navigateur ne sait pas ouvrir un dossier.
// Rien n'est jamais écrasé : un nom déjà pris devient « nom 2.md », un texte
// identique n'est pas copié. L'original n'est ni modifié ni effacé.

import fileSystem from './fileSystem'
import { vaultWebChaine } from './chaineWeb'
import { SURCOUT_ENVELOPPE } from './chaine/crypto.js'

const estMarkdown = (nom) => /\.(md|markdown)$/i.test(nom || '')
// .obsidian, .trash, .git… : pas des notes.
const cache = (rel) => rel.split('/').some((p) => p.startsWith('.'))

/** Sélecteur du navigateur. Renvoie [{ rel, taille, lire }] ou null si l'on renonce. */
function choisirNavigateur() {
  return new Promise((resolve) => {
    const champ = document.createElement('input')
    champ.type = 'file'
    champ.multiple = true
    const tactile = matchMedia('(pointer: coarse)').matches
    if ('webkitdirectory' in champ && !tactile) champ.webkitdirectory = true
    champ.style.display = 'none'
    champ.dataset.testid = 'import-fichiers'
    document.body.append(champ)
    const finir = (v) => { champ.remove(); resolve(v) }
    champ.addEventListener('cancel', () => finir(null))
    champ.addEventListener('change', () => finir([...champ.files].map((f) => ({
      // Le dossier choisi lui-même ne devient pas un dossier de plus.
      rel: f.webkitRelativePath ? f.webkitRelativePath.split('/').slice(1).join('/') : f.name,
      taille: f.size,
      lire: () => f.text(),
    }))))
    champ.click()
  })
}

/** Dossier choisi dans le sélecteur d'Android ; l'accès est rendu ensuite. */
async function choisirAndroid() {
  const { choisirPourImport, rendreDossier } = await import('./vaultSetup')
  const uri = await choisirPourImport()
  if (!uri) return null
  const aplatir = (arbre, prefixe = '') => (arbre || []).flatMap((e) =>
    e.isDirectory ? aplatir(e.children, `${prefixe}${e.name}/`) : [{ rel: prefixe + e.name, path: e.path, taille: e.size || 0 }])
  const liste = aplatir(await fileSystem.listDirectoryFiles(uri))
  return Object.assign(liste.map((f) => ({ rel: f.rel, taille: f.taille, lire: () => fileSystem.readFile(f.path) })), { fin: () => rendreDossier(uri) })
}

/** Renvoie null (renoncé) ou { copies, pareils, echecs }. */
export async function importerNotes({ surProgres } = {}) {
  const choix = fileSystem.isCapacitor() ? await choisirAndroid() : await choisirNavigateur()
  if (!choix) return null
  try {
    return await copier(choix.filter((f) => estMarkdown(f.rel) && !cache(f.rel)), surProgres)
  } finally {
    await choix.fin?.()
  }
}

async function copier(fichiers, surProgres) {
  const vault = await vaultWebChaine()
  const liste = await vault.lister()
  const { quotaBytes, bytesUsed, maxDocs } = vault.serveur || {}
  const besoin = fichiers.reduce((n, f) => n + f.taille + SURCOUT_ENVELOPPE, 0)
  if ((quotaBytes && besoin > quotaBytes - (bytesUsed || 0)) || (maxDocs && liste.length + fichiers.length > maxDocs)) {
    throw Object.assign(new Error('IMPORT_TOO_BIG'), { code: 'IMPORT_TOO_BIG' })
  }
  const pris = new Map(liste.map((d) => [d.chemin.toLowerCase(), d.chemin]))
  const bilan = { copies: 0, pareils: 0, echecs: 0 }
  let faits = 0
  // L'un après l'autre : le nom libre de chacun dépend des précédents.
  for (const f of fichiers) {
    try {
      const texte = await f.lire()
      if (typeof texte !== 'string') throw new Error('unreadable')
      const tige = f.rel.replace(/\.(md|markdown)$/i, '')
      let cible = f.rel
      let pareil = false
      for (let n = 2; pris.has(cible.toLowerCase()); n++) {
        if ((await vault.lireTexte(pris.get(cible.toLowerCase()))) === texte) { pareil = true; break }
        cible = `${tige} ${n}.md`
      }
      if (pareil) bilan.pareils++
      else {
        // Absente de la liste : inutile de la redemander au relais.
        vault.connus.set(await vault.docIdDe(cible), '')
        await vault.ecrire(cible, texte)
        pris.set(cible.toLowerCase(), cible)
        bilan.copies++
      }
    } catch {
      bilan.echecs++
    }
    surProgres?.(++faits, fichiers.length)
  }
  await vault.lister().catch(() => {})
  return bilan
}

