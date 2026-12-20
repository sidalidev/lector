// Diagrammes d'accords : un bloc ```chords dessine des grilles, comme dans une
// méthode de ukulélé, de guitalélé ou de guitare. Une ligne par accord :
//
//   Do (C)  0003  0003      nom, frettes (une par corde, x = corde muette),
//   Sol (G) 0232  0132      puis les doigts, facultatifs (0 = aucun)
//
// Le nom du bloc dit l'instrument, donc le nom des cordes sous la grille :
// ```ukulele (Sol Do Mi La), ```guitalele (La Ré Sol Do Mi La), ```guitar
// (Mi La Ré Sol Si Mi). ```chords : 4 cordes = ukulélé, 6 = guitare.
// Frettes au-delà de 9 : séparées par des virgules (x,10,12,12). Le dessin est un
// SVG à traits fins (peu d'encre), ses couleurs viennent de la feuille de style.

// Chaque doigt posé prend la couleur de la note qu'il fait sonner (notes.js) :
// on apprend la position et la note en même temps.

import { INSTRUMENTS, NOMS_FR, PAR_NOMBRE_DE_CORDES, classeNote, hauteurDuJeton, instrumentNomme, racineAccord } from './notes.js'

const langueNette = (langue) => String(langue || '').trim().toLowerCase()
export const estBlocAccords = (langue) => ['chords', 'accords'].includes(langueNette(langue)) || !!instrumentNomme(langue)

const echapper = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// « 0232 » ou « x,10,12,12 » : une valeur par corde (null = muette).
function lireFrettes(jeton) {
  const parts = jeton.includes(',') ? jeton.split(',') : [...jeton]
  if (parts.length < 3 || parts.length > 8) return null
  const frettes = []
  for (const p of parts) {
    if (/^[xX]$/.test(p)) frettes.push(null)
    else if (/^\d{1,2}$/.test(p)) frettes.push(Number(p))
    else return null
  }
  return frettes
}

/** Une ligne « nom frettes [doigts] » : { nom, frettes, doigts } ou null. */
export function lireAccord(ligne) {
  const mots = ligne.trim().split(/\s+/)
  const i = mots.findIndex((m, k) => k > 0 && lireFrettes(m))
  if (i < 1) return null
  const frettes = lireFrettes(mots[i])
  let doigts = null
  const suivant = mots[i + 1]
  if (suivant && suivant.length === frettes.length && /^[0-4xX-]+$/.test(suivant)) {
    doigts = [...suivant].map((c) => (/[1-4]/.test(c) ? Number(c) : 0))
  }
  return { nom: mots.slice(0, i).join(' '), frettes, doigts }
}

/** Le SVG d'un accord. */
export function accordSvg({ nom, frettes, doigts }, instrument = null, francais = false) {
  const n = frettes.length
  const appuis = frettes.filter((f) => f > 0)
  const haut = appuis.length ? Math.max(...appuis) : 0
  // Au-delà de la 4e case, la grille commence à la plus basse case jouée.
  const base = haut > 4 ? Math.min(...appuis) : 1
  const cases = Math.max(4, haut - base + 1)
  const jeu = INSTRUMENTS[instrument || PAR_NOMBRE_DE_CORDES[n]]
  const accordage = jeu && jeu.cordes.length === n ? jeu : null
  const couleur = (c, f) => (accordage ? ` ${classeNote(accordage.cordes[c] + f)}` : '')
  const sx = 14, sy = 17, ml = 16, mr = 8, mh = 15, mb = 15
  const largeur = ml + (n - 1) * sx + mr
  const hauteur = mh + cases * sy + mb
  const x = (c) => ml + c * sx
  const y0 = mh
  const yMilieu = (f) => y0 + (f - base + 0.5) * sy
  const e = []

  // Cases (horizontales) puis cordes (verticales)
  for (let k = base === 1 ? 1 : 0; k <= cases; k++) {
    e.push(`<line class="lx-frette" x1="${x(0)}" y1="${y0 + k * sy}" x2="${x(n - 1)}" y2="${y0 + k * sy}"/>`)
  }
  for (let c = 0; c < n; c++) {
    e.push(`<line class="lx-corde" x1="${x(c)}" y1="${y0}" x2="${x(c)}" y2="${y0 + cases * sy}"/>`)
  }
  // Sillet en haut, ou numéro de la première case
  if (base === 1) e.push(`<line class="lx-sillet" x1="${x(0) - 0.6}" y1="${y0}" x2="${x(n - 1) + 0.6}" y2="${y0}"/>`)
  else e.push(`<text class="lx-case" x="${x(0) - 6}" y="${yMilieu(base)}" text-anchor="end" dominant-baseline="central">${base}</text>`)

  // Cordes à vide et muettes, au-dessus de la grille
  frettes.forEach((f, c) => {
    if (f === 0) e.push(`<circle class="lx-vide${couleur(c, 0)}" cx="${x(c)}" cy="${y0 - 7.5}" r="3.2"/>`)
    if (f === null) {
      const a = 3
      e.push(`<path class="lx-muette" d="M${x(c) - a} ${y0 - 7.5 - a}L${x(c) + a} ${y0 - 7.5 + a}M${x(c) + a} ${y0 - 7.5 - a}L${x(c) - a} ${y0 - 7.5 + a}"/>`)
    }
  })

  // Barré : un même doigt sur plusieurs cordes à la même case
  const barres = new Map()
  frettes.forEach((f, c) => {
    const d = doigts?.[c]
    if (f > 0 && d) {
      const cle = `${f}:${d}`
      const b = barres.get(cle) || { f, d, cordes: [] }
      b.cordes.push(c)
      barres.set(cle, b)
    }
  })
  const dansBarre = new Set()
  for (const b of barres.values()) {
    if (b.cordes.length < 2) continue
    const a = Math.min(...b.cordes), z = Math.max(...b.cordes)
    e.push(`<rect class="lx-point" x="${x(a) - 5.6}" y="${yMilieu(b.f) - 5.6}" width="${x(z) - x(a) + 11.2}" height="11.2" rx="5.6"/>`)
    e.push(`<text class="lx-doigt" x="${(x(a) + x(z)) / 2}" y="${yMilieu(b.f) + 0.4}" text-anchor="middle" dominant-baseline="central">${b.d}</text>`)
    for (let c = a; c <= z; c++) if (frettes[c] === b.f) dansBarre.add(c)
  }

  // Doigts posés
  frettes.forEach((f, c) => {
    if (!(f > 0) || dansBarre.has(c)) return
    e.push(`<circle class="lx-point${couleur(c, f)}" cx="${x(c)}" cy="${yMilieu(f)}" r="5.6"/>`)
    const d = doigts?.[c]
    if (d) e.push(`<text class="lx-doigt${couleur(c, f)}" x="${x(c)}" y="${yMilieu(f) + 0.4}" text-anchor="middle" dominant-baseline="central">${d}</text>`)
  })

  // Nom des cordes, sous la grille, chacune à la couleur de sa note à vide ;
  // en français (La Ré Sol…) quand les accords du bloc sont nommés en français.
  if (accordage) accordage.noms.forEach((s, c) => e.push(`<text class="lx-nom-corde${francais ? ' lx-fr' : ''} ${classeNote(accordage.cordes[c])}" x="${x(c)}" y="${hauteur - 4}" text-anchor="middle">${francais ? NOMS_FR[accordage.cordes[c]] : s}</text>`))

  // Le nom de l'accord à la couleur de sa note : La m (Am) en indigo, comme La (A).
  const racine = racineAccord(nom)
  const titre = racine === null ? '<figcaption>' : `<figcaption class="lx-nommee ${classeNote(racine)}">`
  const valeurs = frettes.map((f) => (f === null ? 'x' : f)).join(frettes.some((f) => f > 9) ? ',' : '')
  return `<figure class="lx-accord">${titre}${echapper(nom)}</figcaption>`
    + `<svg viewBox="0 0 ${largeur} ${hauteur}" width="${largeur}" height="${hauteur}" role="img" aria-label="${echapper(`${nom}: ${valeurs}`)}">${e.join('')}</svg></figure>`
}

/** Le HTML d'un bloc ```chords (ou ```ukulele, ```guitalele…), ou null si aucune ligne n'est un accord. */
export function accordsHtml(texte, langue = 'chords') {
  const instrument = instrumentNomme(langue)
  const accords = String(texte || '').split('\n').map(lireAccord).filter(Boolean)
  if (!accords.length) return null
  // « La m », « Sol 7 » : des noms français, les cordes aussi (La Ré Sol Do Mi La).
  const francais = accords.some((a) => hauteurDuJeton(a.nom) !== null)
  return `<div class="lx-accords">${accords.map((a) => accordSvg(a, instrument, francais)).join('')}</div>`
}
