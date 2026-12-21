// Notes provisoires de cet appareil : ouvertes sous un nom d'attente, elles
// prennent celui de leur première ligne quand on les quitte (services/brouillons.js).
const CLE = 'lector-brouillons' // chemins provisoires (cloud://…)

export const lireBrouillons = () => { try { return JSON.parse(localStorage.getItem(CLE)) || [] } catch { return [] } }

// Notes renommées pendant cette session : ancien chemin → nouveau. La vue qui
// quitte l'ancien nom avec des mots pas encore enregistrés les range au nouveau.
const renommages = new Map()
export const noterRenommage = (de, vers) => { renommages.set(de, vers) }
export const cheminActuel = (chemin) => renommages.get(chemin) || chemin

export const ecrireBrouillons = (l) => { try { localStorage.setItem(CLE, JSON.stringify(l)) } catch { /* stockage indisponible */ } }

/**
 * L'arbre des notes avec les notes provisoires : une nouvelle note s'y montre
 * tout de suite sous `nom`, avant d'exister dans le casier (`ouverte`) et tant
 * qu'elle n'a pas pris le nom de sa première ligne.
 */
export function avecBrouillons(arbre, ouverte, nom, brouillons = lireBrouillons(), mtime = undefined) {
  if (!brouillons.length) return arbre
  const provisoires = new Set(brouillons)
  let trouvee = false
  const marcher = (noeuds) => noeuds.map((n) => {
    if (n.isDirectory) return { ...n, children: marcher(n.children || []) }
    if (n.path === ouverte) trouvee = true
    return provisoires.has(n.path) ? { ...n, name: `${nom}.md` } : n
  })
  const sortie = marcher(arbre)
  if (!ouverte || trouvee || !provisoires.has(ouverte)) return sortie
  const nouvelle = { name: `${nom}.md`, path: ouverte, isDirectory: false, ...(mtime !== undefined ? { mtime } : {}) }
  const dossier = ouverte.slice(0, ouverte.lastIndexOf('/'))
  const poser = (noeuds) => noeuds.map((n) => {
    if (!n.isDirectory) return n
    if (n.path === dossier) return { ...n, children: [...(n.children || []), nouvelle] }
    return dossier.startsWith(`${n.path}/`) ? { ...n, children: poser(n.children || []) } : n
  })
  // Son dossier est dans l'arbre, ou elle est à la racine.
  const placee = poser(sortie)
  return JSON.stringify(placee) === JSON.stringify(sortie) ? [...sortie, nouvelle] : placee
}
