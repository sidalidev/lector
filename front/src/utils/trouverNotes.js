// Trouver une note depuis le champ de la liste des notes. Module pur, testé
// par trouverNotes.test.mjs.
import normalizeSearch from './normalizeSearch.js'

/**
 * Les notes qui portent tous les mots cherchés, dans leur nom ou dans celui de
 * leurs dossiers (sans tenir compte des accents ni des majuscules). Celles
 * trouvées par leur nom viennent d'abord, puis celles trouvées par un dossier.
 * notes : [{ name, dossier }] ; rend null sans rien de cherché.
 */
export function trouverNotes(notes, requete, max = 20) {
  const mots = normalizeSearch(String(requete || '')).split(/\s+/).filter(Boolean)
  if (!mots.length) return null
  const parNom = []
  const parDossier = []
  for (const note of notes) {
    const nom = normalizeSearch(note.name || '')
    if (mots.every((m) => nom.includes(m))) parNom.push(note)
    else {
      const tout = `${nom} ${normalizeSearch(note.dossier || '')}`
      if (mots.every((m) => tout.includes(m))) parDossier.push(note)
    }
  }
  return [...parNom, ...parDossier].slice(0, max)
}
