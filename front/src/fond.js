// Passage de fond d'Android, app fermée (Fond.java) : envoie les notes qui
// attendaient le réseau, met à jour la copie hors ligne, relit les tâches et
// rend les rappels au moteur natif. Sans interface.
import { vaultDeFond } from './services/chaineWeb'
import { estErreurReseau } from './services/chaine/attente.js'
import { analyserNote, rappelsNatifs, tachesWidget } from './services/taches/taches.js'

const fini = (r) => window.LectorFond.fini(JSON.stringify(r))

async function passage() {
  const vault = await vaultDeFond()
  if (!vault) return { code: 'NO_CHAIN' }
  await vault.envoyerEnAttente({ refus: true })
  const liste = await vault.lister()
  if (vault.depuisCopie) return { code: 'OFFLINE' }
  await vault.remplissage?.catch(() => {}) // stockage plein : les rappels passent quand même
  const taches = []
  const file = [...liste]
  const lecteur = async () => {
    for (let d; (d = file.shift());) {
      try {
        taches.push(...analyserNote(await vault.lireTexte(d.chemin), `cloud://${d.chemin}`))
      } catch (err) {
        // Supprimée entre-temps ou illisible : les autres comptent quand même.
        if (estErreurReseau(err) || err?.status === 429 || err?.status >= 500) throw err
      }
    }
  }
  await Promise.all([lecteur(), lecteur(), lecteur(), lecteur()])
  const attente = (await vault.attente.toutes()).filter((e) => !e.refus).length
  return { code: 'OK', attente, rappels: rappelsNatifs(taches), widget: tachesWidget(taches) }
}

passage().then(fini, (err) => fini({ code: estErreurReseau(err) ? 'OFFLINE' : err?.code || 'ERROR', detail: String(err?.message || err) }))
