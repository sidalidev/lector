// Le manche dessiné : un bloc ```fretboard-guitalele (ou -ukulele, -guitar)
// montre chaque case avec sa note, ses deux noms (Do C) et sa couleur ; sur un
// dessin, la lettre sans parenthèses (« Do (C) » reste l'écriture du texte).
// Contenu facultatif : les cases à montrer, « 0-12 » par défaut, et un seul nom
// par note pour un dessin plus léger : « do » (Do Ré Mi) ou « abc » (C D E).
// Peu d'encre : des traits fins et du texte en couleur, aucun aplat.

import { INSTRUMENTS, NOMS_EN, NOMS_FR, classeNote, estNaturelle, instrumentNomme } from './notes.js'

const FORME = /^(?:fretboard|manche)(?:-(.+))?$/

export function estBlocManche(langue) {
  const m = FORME.exec(String(langue || '').trim().toLowerCase())
  return !!m && (!m[1] || !!instrumentNomme(m[1]))
}

const REPERES = { 3: 1, 5: 1, 7: 1, 9: 1, 12: 2 }

/** Le SVG du manche, ou null si le bloc ne se lit pas. */
export function mancheHtml(texte, langue) {
  const m = FORME.exec(String(langue || '').trim().toLowerCase())
  if (!m) return null
  const instrument = (m[1] && instrumentNomme(m[1])) || 'guitare'
  const { cordes, noms } = INSTRUMENTS[instrument]
  let de = 0, a = 12
  const plage = /(\d{1,2})\s*[-–]\s*(\d{1,2})/.exec(String(texte || ''))
  if (plage) {
    de = Math.min(Number(plage[1]), 24)
    a = Math.min(Math.max(Number(plage[2]), de), de + 15, 24)
  }
  // Un seul nom par note : « do » pour Do Ré Mi, « abc » pour C D E ; sinon les deux.
  const mode = /\b(do|solf[eè]ge)\b/i.test(String(texte || '')) ? 'fr' : /\b(abc|letters)\b/i.test(String(texte || '')) ? 'en' : 'deux'
  const noms2 = (fr, en) => (mode === 'fr' ? `<tspan class="lx-m-fr">${fr}</tspan>`
    : mode === 'en' ? `<tspan class="lx-m-fr">${en}</tspan>`
    : `<tspan class="lx-m-fr">${fr}</tspan><tspan class="lx-m-en" dx="3">${en}</tspan>`)
  const n = cordes.length
  const cw = n > 4 ? 62 : 84, rh = 23, gauche = 34, haut = 20
  const largeur = gauche + n * cw + 6
  const hauteur = haut + (a - de + 1) * rh + 4
  const x = (c) => gauche + cw / 2 + c * cw
  const yLigne = (k) => haut + (k - de) * rh
  const e = []

  // Cordes, cases, sillet
  const yDebut = de === 0 ? yLigne(1) : yLigne(de)
  for (let c = 0; c < n; c++) e.push(`<line class="lx-m-corde" x1="${x(c)}" y1="${yDebut}" x2="${x(c)}" y2="${yLigne(a + 1)}"/>`)
  for (let k = Math.max(de, 1); k <= a; k++) {
    e.push(`<line class="lx-m-case" x1="${x(0) - cw / 2 + 6}" y1="${yLigne(k + 1)}" x2="${x(n - 1) + cw / 2 - 6}" y2="${yLigne(k + 1)}"/>`)
  }
  if (de === 0) e.push(`<line class="lx-m-sillet" x1="${x(0) - cw / 2 + 6}" y1="${yLigne(1)}" x2="${x(n - 1) + cw / 2 - 6}" y2="${yLigne(1)}"/>`)

  // Noms des cordes, en haut, à la couleur de la note à vide : La A
  noms.forEach((s, c) => e.push(`<text class="lx-m-entete ${classeNote(cordes[c])}" x="${x(c)}" y="${haut - 8}" text-anchor="middle">${noms2(NOMS_FR[cordes[c]], s)}</text>`))

  for (let k = de; k <= a; k++) {
    const yc = yLigne(k) + rh / 2
    // Numéro de case et repères du manche
    e.push(`<text class="lx-m-numero" x="${gauche - 12}" y="${yc}" text-anchor="end" dominant-baseline="central">${k}</text>`)
    const points = REPERES[k] || 0
    for (let r = 0; r < points; r++) e.push(`<circle class="lx-m-repere" cx="${gauche - 5}" cy="${points === 1 ? yc : yc - 3 + r * 6}" r="1.6"/>`)
    // Chaque corde : la note, en couleur
    for (let c = 0; c < n; c++) {
      const h = cordes[c] + k
      const nat = estNaturelle(h)
      const fr = nat ? NOMS_FR[h % 12] : NOMS_FR[h % 12].toLowerCase()
      e.push(`<text class="lx-m-note ${nat ? 'naturelle' : 'alteree'} ${classeNote(h)}" x="${x(c)}" y="${yc}" text-anchor="middle" dominant-baseline="central">${noms2(fr, NOMS_EN[h % 12])}</text>`)
    }
  }
  return `<div class="lx-manche"><svg viewBox="0 0 ${largeur} ${hauteur}" width="${largeur}" height="${hauteur}" role="img" aria-label="Fretboard ${de}-${a}">${e.join('')}</svg></div>`
}
