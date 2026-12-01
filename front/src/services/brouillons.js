// Nouvelle note en un geste (vault « cloud:// ») : elle s'ouvre tout de suite
// sous un nom provisoire, puis prend celui de sa première ligne quand on la
// quitte. Restée vide, elle disparaît.
//
// Jamais de perte : la note renommée est déposée avant que l'ancienne soit
// retirée, et rien ne se fait hors ligne (on réessaie au prochain passage).

import { vaultWebChaine } from './chaineWeb'
import { partageDuFichier } from './collab/stockage.js'
import { nomLibre, titreDe } from '../utils/nomsDeNotes.js'

const CLE = 'lector-brouillons' // chemins provisoires (cloud://…)
const PREFIXE = 'cloud://'

const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)) || [] } catch { return [] } }
const ecrire = (l) => { try { localStorage.setItem(CLE, JSON.stringify(l)) } catch { /* stockage indisponible */ } }
const retirer = (c) => ecrire(lire().filter((x) => x !== c))

/** Crée la note et renvoie son chemin. */
export async function nouveauBrouillon(nom) {
  const vault = await vaultWebChaine()
  const pris = new Set((await vault.lister()).map((d) => d.chemin.toLowerCase()))
  const chemin = nomLibre(nom, pris)
  // Absente de la liste toute fraîche : inutile de la redemander au relais.
  vault.connus.set(await vault.docIdDe(chemin), '')
  await vault.ecrire(chemin, '# ')
  ecrire([...lire(), PREFIXE + chemin])
  return PREFIXE + chemin
}

/**
 * Range les notes provisoires, sauf celle qui est ouverte.
 * Renvoie [{ de, vers }] (vers = null : note vide retirée).
 */
let enCours = Promise.resolve()
export function rangerBrouillons(ouverte) {
  const passage = enCours.catch(() => {}).then(() => ranger(ouverte))
  enCours = passage
  return passage
}

async function ranger(ouverte) {
  const faits = []
  const aFaire = lire().filter((c) => c !== ouverte)
  if (!aFaire.length || navigator.onLine === false) return faits
  const vault = await vaultWebChaine()
  const pris = new Set((await vault.lister()).map((d) => d.chemin.toLowerCase()))
  if (vault.depuisCopie) return faits
  for (const de of aFaire) {
    const chemin = de.slice(PREFIXE.length)
    // Supprimée ailleurs, ou partagée (le partage suit son chemin) : elle garde son nom.
    if (!pris.has(chemin.toLowerCase()) || await partageDuFichier(de).catch(() => null)) { retirer(de); continue }
    if (await vault.attente.lire(await vault.docIdDe(chemin))) continue // pas encore envoyée
    const texte = await vault.lireTexte(chemin)
    if (!texte.replace(/^#+\s*/, '').trim()) {
      await vault.supprimer(chemin)
      retirer(de)
      faits.push({ de, vers: null })
      continue
    }
    const titre = titreDe(texte)
    if (!titre) { retirer(de); continue }
    const vers = nomLibre(titre, pris)
    const docId = await vault.docIdDe(vers)
    vault.connus.set(docId, '')
    const r = await vault.ecrire(vers, texte)
    if (r?.enAttente) { await vault.attente.oublier(docId); vault.connus.delete(docId); vault.clairs.delete(docId); return faits }
    retirer(de)
    pris.add(vers.toLowerCase())
    // Modifiée ailleurs pendant ce temps (412) : les deux restent.
    try { await vault.supprimer(chemin) } catch (err) { if (err?.status !== 412) throw err }
    faits.push({ de, vers: PREFIXE + vers })
  }
  return faits
}
