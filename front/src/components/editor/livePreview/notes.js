// Les douze notes, leurs deux noms et leur couleur, pour les grilles d'accords,
// les partitions et le manche. Couleurs de l'arc-en-ciel, dans l'ordre que Newton
// donnait aux notes (celui des Boomwhackers et des méthodes pour débuter) :
// Do (C) rouge, Ré (D) orange, Mi (E) jaune, Fa (F) vert, Sol (G) bleu,
// La (A) indigo, Si (B) violet ; un dièse prend la teinte entre ses deux voisines.
// Les teintes elles-mêmes sont dans les feuilles de style (classes lx-n0 à lx-n11).

export const NOMS_FR = ['Do', 'Do♯', 'Ré', 'Ré♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si']
export const NOMS_EN = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']

/** Classe de couleur d'une note (0 = Do, 11 = Si), quelle que soit l'octave. */
export const classeNote = (hauteur) => `lx-n${((hauteur % 12) + 12) % 12}`

export const estNaturelle = (hauteur) => [0, 2, 4, 5, 7, 9, 11].includes(((hauteur % 12) + 12) % 12)

/** Cordes à vide (hauteur 0-11) de la plus grave à la plus aiguë, et leurs noms. */
export const INSTRUMENTS = {
  ukulele: { cordes: [7, 0, 4, 9], noms: ['G', 'C', 'E', 'A'] },
  guitalele: { cordes: [9, 2, 7, 0, 4, 9], noms: ['A', 'D', 'G', 'C', 'E', 'A'] },
  guitare: { cordes: [4, 9, 2, 7, 11, 4], noms: ['E', 'A', 'D', 'G', 'B', 'E'] },
}
export const PAR_NOMBRE_DE_CORDES = { 4: 'ukulele', 6: 'guitare' }

const ALIAS = { guitar: 'guitare', 'guitalélé': 'guitalele', 'ukulélé': 'ukulele' }
/** « guitar », « Guitalélé »… → clé d'INSTRUMENTS, ou null. */
export function instrumentNomme(nom) {
  const n = String(nom || '').trim().toLowerCase()
  const cle = ALIAS[n] || n
  return Object.hasOwn(INSTRUMENTS, cle) ? cle : null
}
