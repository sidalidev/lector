// Passage de fond d'Android, app fermée (Fond.java) : envoie les notes qui
// attendaient le réseau, met à jour la copie hors ligne, relit les tâches et
// rend les rappels au moteur natif. Sans interface.
import { vaultDeFond } from './services/chaineWeb'
import { estErreurReseau } from './services/chaine/attente.js'
import { resumerNote, rappelsNatifs, tachesWidget, listesWidget, basculerTache, jourLocal } from './services/taches/taches.js'

const fini = (r) => window.LectorFond.fini(JSON.stringify(r))

// Cases cochées sur le widget : écrites dans leurs notes avant la relecture.
// Renvoie celles qui quittent la file : écrites, ou plus rien à cocher.
async function ecrireCoches(vault) {
  let coches = []
  try { coches = JSON.parse(window.LectorFond.coches?.() || '[]') } catch { /* file illisible : rien à écrire */ }
  const faites = []
  for (const t of coches) {
    if (typeof t?.chemin !== 'string' || !t.chemin.startsWith('cloud://')) continue
    const relatif = t.chemin.slice('cloud://'.length)
    try {
      const r = basculerTache(await vault.lireTexte(relatif), t.ligne, jourLocal(Date.now()), t.brut)
      if (r?.fait) await vault.ecrire(relatif, r.contenu)
      faites.push(t)
    } catch (err) {
      // Note supprimée : plus rien à cocher. Réseau, conflit : au prochain passage.
      if (err?.status === 404 || err?.status === 410) faites.push(t)
    }
  }
  return faites
}

async function passage() {
  const vault = await vaultDeFond()
  if (!vault) return { code: 'NO_CHAIN' }
  await vault.envoyerEnAttente({ refus: true })
  const liste = await vault.lister()
  if (vault.depuisCopie) return { code: 'OFFLINE' }
  await vault.remplissage?.catch(() => {}) // stockage plein : les rappels passent quand même
  const coches = await ecrireCoches(vault)
  const taches = []
  const autres = {}
  const dates = {}
  const file = [...liste]
  const lecteur = async () => {
    for (let d; (d = file.shift());) {
      try {
        const chemin = `cloud://${d.chemin}`
        const r = resumerNote(await vault.lireTexte(d.chemin), chemin)
        if (!r.taches.length) continue
        taches.push(...r.taches)
        autres[chemin] = r.autres
        const date = Date.parse(d.mtime)
        if (Number.isFinite(date)) dates[chemin] = date
      } catch (err) {
        // Supprimée entre-temps ou illisible : les autres comptent quand même.
        if (estErreurReseau(err) || err?.status === 429 || err?.status >= 500) throw err
      }
    }
  }
  await Promise.all([lecteur(), lecteur(), lecteur(), lecteur()])
  const attente = (await vault.attente.toutes()).filter((e) => !e.refus).length
  return {
    code: 'OK',
    attente,
    rappels: rappelsNatifs(taches),
    widget: tachesWidget(taches),
    listes: listesWidget(taches, { autres, dates, inbox: 'cloud://Inbox.md' }),
    coches,
  }
}

passage().then(fini, (err) => fini({ code: estErreurReseau(err) ? 'OFFLINE' : err?.code || 'ERROR', detail: String(err?.message || err) }))
