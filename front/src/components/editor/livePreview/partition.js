// Partitions ```abc : la notation ABC dessinée en portée, dans la note, à
// l'impression et dans le livret. abcjs n'est chargé qu'à la première partition
// (jamais au démarrage) et ne télécharge rien : pas de son, pas de police.
//
// ```abc-guitalele, ```abc-guitar et ```abc-ukulele ajoutent sous la portée la
// tablature de l'instrument. Guitalélé (La Ré Sol Do Mi La) : notes écrites à la
// hauteur entendue, A = corde 1 à vide. Guitare : à l'octave au-dessus, comme
// dans les méthodes de guitare.

const TABLATURES = {
  guitalele: ['A,,', 'D,', 'G,', 'C', 'E', 'A'],
  guitar: ['E,', 'A,', 'D', 'G', 'B', 'e'],
  ukulele: ['G', 'C', 'E', 'A'],
}
const ALIAS = { guitare: 'guitar', 'guitalélé': 'guitalele', 'ukulélé': 'ukulele' }

const langueNette = (langue) => String(langue || '').trim().toLowerCase()

/** Instrument de la tablature (ou null pour la portée seule) ; undefined si ce n'est pas une partition. */
function instrumentDe(langue) {
  const m = /^abc(?:-(.+))?$/.exec(langueNette(langue))
  if (!m) return undefined
  if (!m[1]) return null
  const nom = ALIAS[m[1]] || m[1]
  return TABLATURES[nom] ? nom : undefined
}

export const estBlocPartition = (langue) => instrumentDe(langue) !== undefined

let chargement = null
let abcjs = null
const cache = new Map() // `${langue}\n${largeur}\n${source}` → { html } ou { erreur }

/** Charge abcjs une fois ; rend true quand il est prêt. */
export async function chargerPartitions() {
  if (abcjs) return true
  try {
    chargement ||= import('abcjs').then((m) => m.default || m)
    abcjs = await chargement
    return true
  } catch {
    chargement = null // hors ligne avant le premier chargement : on réessaiera
    return false
  }
}

export const partitionsPretes = () => !!abcjs

/**
 * Dessine une partition, abcjs déjà chargé : { html } ou { erreur }. Synchrone,
 * pour la mise en pages du livret. largeur : largeur de mise en page de la portée.
 */
export function partitionHtml(source, langue, largeur = 560) {
  const cle = `${langueNette(langue)}\n${largeur}\n${source}`
  if (cache.has(cle)) return cache.get(cle)
  if (!abcjs) return null
  const instrument = instrumentDe(langue)
  // abcjs mesure le texte : il dessine dans un bloc présent dans la page, caché.
  const boite = document.createElement('div')
  boite.style.cssText = `position:fixed;left:-99999px;top:0;width:${largeur}px;visibility:hidden`
  // abcjs règle la mise à l'échelle sur l'élément qu'on lui donne : on garde cet élément.
  const cible = document.createElement('div')
  boite.appendChild(cible)
  document.body.appendChild(boite)
  let r
  try {
    const [tune] = abcjs.renderAbc(cible, source, {
      responsive: 'resize',
      staffwidth: largeur,
      add_classes: true,
      paddingtop: 0, paddingbottom: 4, paddingleft: 0, paddingright: 0,
      foregroundColor: 'currentColor',
      ...(instrument ? { tablature: [{ instrument: 'guitar', label: '', tuning: TABLATURES[instrument], highestNote: "a'" }] } : {}),
    })
    // Une partition dessinée l'emporte sur les avertissements d'abcjs (souvent bénins).
    const erreurs = (tune?.warnings || []).map((w) => String(w).replace(/<[^>]*>/g, ''))
    r = cible.querySelector('svg') && tune?.lines?.length
      ? { html: `<div class="lx-partition">${cible.outerHTML}</div>` }
      : { erreur: erreurs[0] || 'notation illisible' }
  } catch (err) {
    r = { erreur: String(err?.message || err).split('\n')[0] }
  } finally {
    boite.remove()
  }
  cache.set(cle, r)
  return r
}

/** Version de l'éditeur : charge abcjs si besoin. Jamais d'exception. */
export async function rendrePartition(source, langue, largeur) {
  if (!(await chargerPartitions())) return { erreur: 'hors-ligne' }
  return partitionHtml(source, langue, largeur)
}
