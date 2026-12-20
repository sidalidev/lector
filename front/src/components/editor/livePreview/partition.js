// Partitions ```abc : la notation ABC dessinée en portée, dans la note, à
// l'impression et dans le livret. abcjs n'est chargé qu'à la première partition
// (jamais au démarrage) et ne télécharge rien : pas de son, pas de police.
//
// ```abc-guitalele, ```abc-guitar et ```abc-ukulele ajoutent sous la portée la
// tablature de l'instrument. Guitalélé (La Ré Sol Do Mi La) : notes écrites à la
// hauteur entendue, A = corde 1 à vide. Guitare : à l'octave au-dessus, comme
// dans les méthodes de guitare.

import { classeNote, hauteurDuNom, racineAccord } from './notes.js'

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

// Chaque note prend sa couleur (notes.js) : sa tête sur la portée, son nom
// dessous et son chiffre dans la tablature. La hauteur vient de la partition
// lue par abcjs : degré, armure de la clé, altérations de la mesure.
const DEGRES = [0, 2, 4, 5, 7, 9, 11]
const ALTERATIONS = { sharp: 1, flat: -1, natural: 0, dblsharp: 2, dblflat: -2 }

// Le chiffre de la tablature sur une pastille de la couleur de sa note, comme le
// doigt d'une grille d'accord : la couleur se voit de loin, le chiffre reste net.
function poserPastille(chiffre, hauteur) {
  const b = chiffre.getBBox?.()
  if (!b?.width) return
  const h = b.height * 0.86
  const l = Math.max(h, b.width + h * 0.45)
  const fond = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
  fond.setAttribute('class', `lx-pastille ${classeNote(hauteur)}`)
  fond.setAttribute('x', (b.x + b.width / 2 - l / 2).toFixed(2))
  fond.setAttribute('y', (b.y + b.height / 2 - h / 2).toFixed(2))
  fond.setAttribute('width', l.toFixed(2))
  fond.setAttribute('height', h.toFixed(2))
  fond.setAttribute('rx', (h / 2).toFixed(2))
  chiffre.parentNode.insertBefore(fond, chiffre)
}

function colorerNotes(tune) {
  for (const ligne of tune?.lines || []) {
    const portees = ligne.staff || []
    portees.forEach((portee, s) => {
      if (portee.clef?.type === 'TAB') return
      const armure = {}
      for (const a of portee.key?.accidentals || []) armure['cdefgab'.indexOf(String(a.note).toLowerCase())] = ALTERATIONS[a.acc] ?? 0
      const tab = portees[s + 1]?.clef?.type === 'TAB' ? portees[s + 1] : null
      ;(portee.voices || []).forEach((voix, v) => {
        const voixTab = tab?.voices?.[v] || []
        let mesure = new Map() // altérations écrites, valables jusqu'à la barre
        voix.forEach((el, i) => {
          if (el.el_type === 'bar') { mesure = new Map(); return }
          if (el.el_type !== 'note' || el.rest || !el.pitches?.length) return
          const hauteurs = el.pitches.map((p) => {
            const degre = ((p.pitch % 7) + 7) % 7
            let alt = armure[degre] || 0
            if (p.accidental in ALTERATIONS) { alt = ALTERATIONS[p.accidental]; mesure.set(p.pitch, alt) }
            else if (mesure.has(p.pitch)) alt = mesure.get(p.pitch)
            return DEGRES[degre] + alt
          })
          if (hauteurs.length === 1) {
            for (const g of el.abselem?.elemset || []) g.classList?.add('lx-note', classeNote(hauteurs[0]))
          }
          const t = voixTab[i]
          if (t?.el_type !== 'note') return
          const chiffres = (t.abselem?.elemset || []).flatMap((g) => [...(g.querySelectorAll?.('.abcjs-tab-number') || [])])
          chiffres.forEach((c, k) => {
            if (hauteurs[k] === undefined) return
            c.classList.add(classeNote(hauteurs[k]))
            poserPastille(c, hauteurs[k])
          })
        })
      })
    })
  }
}

/** Vrai si les paroles (lignes w:) ne font que nommer des notes : « do(C) ré(D) | mi(E) ». */
export function parolesDeNotes(source) {
  const mots = String(source || '').split('\n').filter((l) => /^\s*w:/.test(l))
    .flatMap((l) => l.replace(/^\s*w:/, '').split(/[\s|]+/))
    .map((m) => m.replace(/[-_]+$/, '')).filter((m) => m && m !== '*')
  return mots.length > 0 && mots.every((m) => hauteurDuNom(m) !== null)
}

// Les paroles qui nomment une note (do, sol♯, C) prennent sa couleur, les autres
// mots restent à l'encre ; un accord au-dessus de la portée prend celle de sa note.
function colorerTextes(cible) {
  // Une ligne de paroles par tspan (« do » puis « C » sous la même note).
  for (const t of cible.querySelectorAll('.abcjs-lyric')) {
    const lignes = t.querySelectorAll('tspan')
    for (const l of lignes.length ? lignes : [t]) {
      const h = hauteurDuNom(l.textContent.replace(/-$/, ''))
      l.classList.add(...(h === null ? ['lx-encre'] : ['lx-parole', classeNote(h)]))
    }
  }
  for (const t of cible.querySelectorAll('.abcjs-chord')) {
    const h = racineAccord(t.textContent)
    if (h !== null) t.classList.add(classeNote(h))
  }
}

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
      // Paroles dans la police de Lector ; des noms de notes, « do(C) », en petit.
      format: { vocalfont: `Figtree ${parolesDeNotes(source) ? 10 : 12}` },
      paddingtop: 0, paddingbottom: 4, paddingleft: 0, paddingright: 0,
      foregroundColor: 'currentColor',
      ...(instrument ? { tablature: [{ instrument: 'guitar', label: '', tuning: TABLATURES[instrument], highestNote: "a'" }] } : {}),
    })
    try { colorerNotes(tune); colorerTextes(cible) } catch { /* une partition non coloriée reste lisible */ }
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
