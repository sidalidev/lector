// La clé (12 mots) d'une chaîne créée sur cet appareil : gardée ou pas encore.
// Les mots eux-mêmes vivent chiffrés dans chaineWeb.js (motsAGarder).

// Chaîne dont l'utilisateur a confirmé avoir gardé les 12 mots.
export const CLE_SAUVEGARDE = 'lector-sync-saved'
const CLE_RAPPEL = 'lector-cle-rappel' // date (ms) du prochain rappel

export function noterSauvegarde(chainId) {
  try {
    if (chainId) localStorage.setItem(CLE_SAUVEGARDE, chainId)
    else localStorage.removeItem(CLE_SAUVEGARDE)
  } catch { /* stockage indisponible */ }
}

/** Les mots sont gardés ailleurs : cet appareil n'en garde plus de copie. */
export async function cleGardee(chainId) {
  noterSauvegarde(chainId)
  await (await import('./chaineWeb')).motsGardes()
}

/** Le bandeau attend encore ce délai avant de (re)demander de garder la clé. */
export function reporterRappelCle(ms) {
  try { localStorage.setItem(CLE_RAPPEL, String(Date.now() + ms)) } catch { /* redemandé au prochain lancement */ }
}

/** Temps restant avant le rappel (0 = maintenant). */
export function delaiRappelCle() {
  try { return Math.max(0, Number(localStorage.getItem(CLE_RAPPEL) || 0) - Date.now()) } catch { return 0 }
}
