// Nouvelle note en un geste (vault « cloud:// ») : elle s'ouvre tout de suite
// sous un nom provisoire, puis prend celui de sa première ligne quand on la
// quitte. Restée vide, elle disparaît.
//
// Jamais de perte : la note renommée est déposée avant que l'ancienne soit
// retirée, et rien ne se fait hors ligne (on réessaie au prochain passage).

import { vaultWebChaine } from './chaineWeb'
import { partageDuFichier } from './collab/stockage.js'
import { nomLibre, titreDe } from '../utils/nomsDeNotes.js'
import { sansEntete } from '../utils/entete.js'
import { lireBrouillons, ecrireBrouillons, noterRenommage } from '../utils/brouillonsLocaux.js'
import { attendreEnvois } from './etatSynchro'

const PREFIXE = 'cloud://'

const lire = lireBrouillons
const ecrire = ecrireBrouillons
const retirer = (c) => ecrire(lire().filter((x) => x !== c))

const vide = (texte) => !sansEntete(texte).replace(/^#+\s*/, '').trim()

/** « 2026-12-21 14.32.05 » : un nom provisoire que rien d'autre ne porte. */
const horodatage = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`
}

/**
 * Prépare une note, à la racine ou dans `dossier` (cloud://…), et renvoie son
 * chemin. Rien ne part : elle est créée dans le casier par son premier
 * enregistrement, et une note restée vide n'existe jamais.
 */
export async function nouveauBrouillon(nom, dossier = null) {
  const vault = await vaultWebChaine()
  const relatif = dossier?.startsWith(PREFIXE) ? dossier.slice(PREFIXE.length).replace(/^\/+|\/+$/g, '') : ''
  const chemin = `${relatif ? `${relatif}/` : ''}${nom} ${horodatage()}.md`
  // Nom que rien ne porte : inutile de demander au relais s'il existe.
  vault.connus.set(await vault.docIdDe(chemin), '')
  ecrire([...lire(), PREFIXE + chemin])
  return PREFIXE + chemin
}

/**
 * Range les notes provisoires, sauf celle qui est ouverte.
 * Renvoie [{ de, vers }] (vers = null : note vide retirée).
 * `texteDe(chemin)` : le texte montré par l'éditeur, s'il en montre un : une
 * note encore absente du casier mais écrite ici n'est jamais prise pour vide.
 * `estOuverte(chemin)` : rouverte entre-temps, elle attend qu'on la quitte.
 */
let enCours = Promise.resolve()
export function rangerBrouillons(ouverte, { texteDe = () => null, estOuverte = () => false } = {}) {
  const passage = enCours.catch(() => {}).then(() => ranger(ouverte, texteDe, estOuverte))
  enCours = passage
  return passage
}

async function ranger(ouverte, texteDe, estOuverte) {
  const faits = []
  await attendreEnvois()
  const aFaire = lire().filter((c) => c !== ouverte)
  if (!aFaire.length || navigator.onLine === false) return faits
  const vault = await vaultWebChaine()
  const pris = new Set((await vault.lister()).map((d) => d.chemin.toLowerCase()))
  if (vault.depuisCopie) return faits
  for (const de of aFaire) {
    if (estOuverte(de)) continue
    const chemin = de.slice(PREFIXE.length)
    // Jamais écrite (quittée vide), ou supprimée ailleurs : rien à ranger.
    if (!pris.has(chemin.toLowerCase())) {
      if (vide(texteDe(de) || '')) { retirer(de); faits.push({ de, vers: null }) }
      continue
    }
    // Partagée : le partage suit son chemin, elle garde son nom.
    if (await partageDuFichier(de).catch(() => null)) { retirer(de); continue }
    if (await vault.attente.lire(await vault.docIdDe(chemin))) continue // pas encore envoyée
    const texte = await vault.lireTexte(chemin)
    if (vide(texte)) {
      await vault.supprimer(chemin)
      retirer(de)
      faits.push({ de, vers: null })
      continue
    }
    const titre = titreDe(texte)
    if (!titre) { retirer(de); continue }
    // Elle reste dans le dossier où elle est née.
    const dossier = chemin.includes('/') ? chemin.slice(0, chemin.lastIndexOf('/') + 1) : ''
    const vers = nomLibre(dossier + titre, pris)
    const docId = await vault.docIdDe(vers)
    vault.connus.set(docId, '')
    const r = await vault.ecrire(vers, texte)
    if (r?.enAttente) { await vault.attente.oublier(docId); vault.connus.delete(docId); vault.clairs.delete(docId); return faits }
    noterRenommage(de, PREFIXE + vers)
    retirer(de)
    pris.add(vers.toLowerCase())
    // Modifiée ailleurs pendant ce temps (412) : les deux restent.
    try { await vault.supprimer(chemin) } catch (err) { if (err?.status !== 412) throw err }
    faits.push({ de, vers: PREFIXE + vers })
  }
  return faits
}
