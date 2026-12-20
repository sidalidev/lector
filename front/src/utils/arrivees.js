// Notes arrivées d'ailleurs : créées par un autre appareil ou un autre
// programme, pas encore ouvertes ici. Module pur, testé par arrivees.test.mjs.

/** Une arrivée reste affichée 7 jours, et la liste en garde 50 au plus. */
export const DUREE_MS = 7 * 24 * 3600 * 1000
export const MAX = 50

/**
 * Empreinte courte d'un chemin (deux hachages 32 bits). L'appareil retient les
 * notes qu'il connaît par leur empreinte, sans garder leurs noms.
 */
export function empreinte(chemin) {
  let a = 0x811c9dc5
  let b = 0x9e3779b9
  for (let i = 0; i < chemin.length; i++) {
    const c = chemin.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193)
    b = Math.imul(b ^ c, 0x85ebca6b)
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}

/**
 * Compare les notes du vault à celles que cet appareil connaît.
 * - connus : empreintes connues, ou null la première fois (tout devient connu,
 *   rien n'est « arrivé ») ;
 * - chemins : toutes les notes du vault, maintenant ;
 * - ecrits : notes écrites par cet appareil lui-même depuis peu (jamais des arrivées) ;
 * - arrivees : [{ chemin, le }] déjà retenues, les plus récentes d'abord.
 * Rend { connus, arrivees }. Une arrivée part quand sa note disparaît ou après
 * 7 jours. Les empreintes connues ne se retirent pas (une note renommée puis
 * remise n'arrive pas deux fois) ; la liste est refaite quand elle a trop grossi.
 */
export function comparer({ connus, chemins, ecrits = [], arrivees = [], maintenant = Date.now() }) {
  const presents = new Set(chemins)
  let liste = arrivees.filter((a) => a && presents.has(a.chemin) && maintenant - a.le < DUREE_MS)
  const suivants = new Set(connus || [])
  if (connus) {
    const miens = new Set(ecrits)
    const retenus = new Set(liste.map((a) => a.chemin))
    const nouvelles = chemins.filter((c) => !suivants.has(empreinte(c)) && !miens.has(c) && !retenus.has(c))
    liste = [...nouvelles.map((chemin) => ({ chemin, le: maintenant })), ...liste]
  }
  for (const c of chemins) suivants.add(empreinte(c))
  for (const c of ecrits) suivants.add(empreinte(c))
  const trop = suivants.size > Math.max(2 * chemins.length, chemins.length + 500)
  return {
    connus: trop ? [...new Set([...chemins, ...ecrits].map(empreinte))] : [...suivants],
    arrivees: liste.slice(0, MAX),
  }
}

/** La liste sans la note `chemin` (elle vient d'être ouverte). */
export function sansChemin(arrivees, chemin) {
  return arrivees.filter((a) => a.chemin !== chemin)
}
