// État de la synchro par la chaîne, pour le point de la barre de titre :
// en ligne ou non, notes qui attendent le réseau, envoi en cours, dernier refus.
// Rien n'est demandé au serveur : on observe les écritures qui passent déjà.

import { messageChaine } from '../utils/messagesErreur'

const abonnes = new Set()
let etat = {
  enLigne: typeof navigator === 'undefined' || navigator.onLine !== false,
  enAttente: 0,
  envois: 0,
  erreur: null,
}

function publier(maj) {
  etat = { ...etat, ...maj }
  abonnes.forEach((f) => f())
}

export function abonner(f) {
  abonnes.add(f)
  return () => abonnes.delete(f)
}

export function lireEtat() {
  return etat
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => publier({ enLigne: true }))
  window.addEventListener('offline', () => publier({ enLigne: false }))
  // web-vault.js : nombre de notes gardées ici faute de réseau.
  window.addEventListener('lector-attente', (e) => publier({ enAttente: e.detail?.n || 0 }))
}

// Refus qui demandent un geste (place, taille) ; le reste passe par l'écran Synchronisation.
const REFUS = new Set(['QUOTA_EXCEEDED', 'TOO_MANY_DOCS', 'DOC_TOO_LARGE'])

/** Une écriture vers la chaîne : le point passe à « envoi » le temps qu'elle dure. */
const enVol = new Set()

export async function suivreEnvoi(promesse) {
  enVol.add(promesse)
  publier({ envois: etat.envois + 1 })
  try {
    const r = await promesse
    publier({ envois: Math.max(0, etat.envois - 1), erreur: r?.enAttente ? etat.erreur : null })
    return r
  } catch (err) {
    publier({ envois: Math.max(0, etat.envois - 1), erreur: REFUS.has(err?.code) ? messageChaine(err) : etat.erreur })
    throw err
  } finally {
    enVol.delete(promesse)
  }
}

/** Les envois commencés sont finis (ou `max` ms ont passé). */
export function attendreEnvois(max = 5000) {
  if (!enVol.size) return Promise.resolve()
  return Promise.race([Promise.allSettled([...enVol]), new Promise((fini) => setTimeout(fini, max))])
}
