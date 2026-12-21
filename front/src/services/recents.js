// Notes ouvertes récemment, gardées sur cet appareil seulement : la liste ne
// part ni sur le relais ni ailleurs. Les plus récentes d'abord, 40 au plus.

const CLE = 'lector-recents'
const MAX = 40

export function lireRecents() {
  try {
    const liste = JSON.parse(localStorage.getItem(CLE) || '[]')
    return Array.isArray(liste) ? liste.filter((r) => r && typeof r.filePath === 'string') : []
  } catch {
    return []
  }
}

function ecrire(liste) {
  try { localStorage.setItem(CLE, JSON.stringify(liste)) } catch { /* stockage plein : la liste reste en mémoire */ }
  return liste
}

/** Note la note ouverte en tête de liste. Rend la nouvelle liste. */
export function noterOuverture(filePath, fileName) {
  if (!filePath) return lireRecents()
  const nom = fileName || filePath.split('/').pop()
  return ecrire([{ filePath, fileName: nom, ouvertLe: Date.now() }, ...lireRecents().filter((r) => r.filePath !== filePath)].slice(0, MAX))
}

/** Retire une note qui n'existe plus (déplacée, renommée, supprimée). */
export function retirerRecent(filePath) {
  return ecrire(lireRecents().filter((r) => r.filePath !== filePath))
}

/** Une note a changé de nom : elle garde sa place dans la liste. */
export function renommerRecent(de, vers) {
  const nom = vers.split('/').pop()
  return ecrire(lireRecents().filter((r) => r.filePath !== vers).map((r) => (r.filePath === de ? { ...r, filePath: vers, fileName: nom } : r)))
}

export function viderRecents() {
  try { localStorage.removeItem(CLE) } catch { /* rien à vider */ }
  return []
}
