// Place libre sur le disque des données (blocs de la chaîne et base SQLite).
//
// Sous un seuil, le relais refuse ce qui ferait grossir le disque (nouveau
// casier, dépôt, nouveau salon, message de co-écriture) avec une erreur
// claire, au lieu d'échouer au milieu d'une écriture quand le disque est plein.
// Seuil : DATA_MIN_FREE_BYTES (2 Go par défaut) ou DATA_MIN_FREE_PERCENT (10 %
// par défaut) de la taille du disque, le premier atteint. La mesure est gardée
// 10 secondes. Si elle échoue (dossier absent, système sans statfs), rien n'est refusé.

const fs = require('fs')
const path = require('path')
const { entierEnv } = require('./chaine')

const GO = 1024 * 1024 * 1024
const DUREE_CACHE_MS = 10_000

function lireSeuils() {
  return {
    octets: entierEnv('DATA_MIN_FREE_BYTES', 2 * GO),
    pourcent: Math.min(entierEnv('DATA_MIN_FREE_PERCENT', 10), 100),
  }
}

/** Dossier mesuré : CHAIN_FILES_ROOT, ou son premier parent existant. */
function dossierMesure() {
  let dossier = path.resolve(process.env.CHAIN_FILES_ROOT || path.join(__dirname, '..', 'dev-chain'))
  while (!fs.existsSync(dossier)) {
    const parent = path.dirname(dossier)
    if (parent === dossier) break
    dossier = parent
  }
  return dossier
}

let cache = { t: 0, plein: false }

/** Vrai si le disque des données passe sous le seuil de place libre. */
async function disquePresquePlein(maintenant = Date.now()) {
  if (process.env.DATA_DISK_CHECK === 'off') return false
  if (maintenant - cache.t < DUREE_CACHE_MS) return cache.plein
  let plein = false
  try {
    const s = await fs.promises.statfs(dossierMesure())
    const libres = Number(s.bavail) * Number(s.bsize)
    const total = Number(s.blocks) * Number(s.bsize)
    const { octets, pourcent } = lireSeuils()
    plein = libres < octets || (total > 0 && (libres * 100) / total < pourcent)
    if (plein && !cache.plein) console.warn('[disk] free space below the threshold, writes that grow the data are refused')
  } catch {
    plein = false
  }
  cache = { t: maintenant, plein }
  return plein
}

/** Tests : oublie la dernière mesure. */
function oublierMesure() {
  cache = { t: 0, plein: false }
}

module.exports = { disquePresquePlein, oublierMesure }
