// Aperçus des notes pour la liste du téléphone : lus quand leur ligne approche
// de l'écran, trois à la fois, gardés tant que la note ne change pas. Lecture
// pour l'affichage : elle ne devient jamais la base des écritures de la note.
import fileSystem from './fileSystem'
import { apercuNote } from '../utils/apercuNote'
import { titreDe } from '../utils/nomsDeNotes.js'

const PARALLELES = 3
const MAX_GARDES = 1500
const gardes = new Map() // chemin → { mtime, texte, titre, le }
const file = []
let actifs = 0

function suivant() {
  while (actifs < PARALLELES && file.length) {
    const demande = file.shift()
    if (demande.annulee) continue
    actifs++
    fileSystem.readFile(demande.chemin, { base: false })
      .then((contenu) => {
        if (typeof contenu !== 'string') return
        // Le titre écrit dans la note : une note provisoire se montre sous ce nom.
        const titre = titreDe(contenu)
        const garde = { mtime: demande.mtime, texte: apercuNote(contenu, demande.provisoire ? titre : demande.nom), titre, le: Date.now() }
        if (gardes.size >= MAX_GARDES) gardes.delete(gardes.keys().next().value)
        gardes.set(demande.chemin, garde)
        if (!demande.annulee) demande.fait(garde)
      })
      .catch(() => { /* illisible (hors ligne, supprimée) : pas d'aperçu */ })
      .finally(() => { actifs--; suivant() })
  }
}

/** L'aperçu d'une note qu'on vient d'écrire, connu avant qu'elle soit relue. */
export function poserApercu(chemin, contenu) {
  const titre = titreDe(contenu)
  gardes.set(chemin, { mtime: null, texte: apercuNote(contenu, titre), titre, le: Date.now() })
}

/** fait({ texte, titre }) dès que l'aperçu est prêt. Renvoie de quoi abandonner la demande. */
export function lireApercu({ chemin, mtime, nom, provisoire = false }, fait) {
  const garde = gardes.get(chemin)
  if (garde) fait(garde)
  // Sans date de modification (dossier choisi à la main), l'aperçu se relit après une minute.
  if (garde && garde.mtime === mtime && (mtime !== undefined || Date.now() - garde.le < 60_000)) return () => {}
  const demande = { chemin, mtime, nom, provisoire, fait, annulee: false }
  file.push(demande)
  suivant()
  return () => { demande.annulee = true }
}
