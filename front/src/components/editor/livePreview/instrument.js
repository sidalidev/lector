// L'instrument dessiné : un bloc ```instrument-guitalele (ou -guitar, -ukulele)
// trace l'instrument au trait, de face, ses cordes à la couleur de leur note.
// Contenu facultatif, des mots à la suite :
//   dos (back)        l'instrument vu de dos
//   couché (lying)    posé à l'horizontale, la tête à droite
//   parties (parts)   le nom de chaque partie, en français (en anglais)
// Peu d'encre : des traits fins, aucun aplat. Les mesures sont en millimètres,
// celles d'un instrument courant de chaque famille.

import { INSTRUMENTS, classeNote, instrumentNomme } from './notes.js'

const FORME = /^instrument(?:-(.+))?$/

// diapason : longueur de la corde vibrante ; corps : longueur, largeur des
// épaules, de la taille, des hanches ; tete : longueur, largeur ; sillet et
// fin : largeur de la touche au sillet et à sa dernière case.
const GABARITS = {
  guitalele: { diapason: 433, frettes: 17, corps: [322, 172, 146, 226], tete: [128, 60], sillet: 48, fin: 57, ajouree: true },
  guitare: { diapason: 650, frettes: 19, corps: [488, 282, 236, 368], tete: [176, 70], sillet: 52, fin: 62, ajouree: true },
  ukulele: { diapason: 380, frettes: 15, corps: [272, 150, 126, 198], tete: [108, 56], sillet: 36, fin: 44, ajouree: false },
}

const PARTIES = {
  fr: { tete: 'Tête', mecaniques: 'Mécaniques', sillet: 'Sillet', manche: 'Manche', case: 'Case', barrette: 'Barrette', cordes: 'Cordes', rosace: 'Rosace', chevalet: 'Chevalet', caisse: 'Caisse' },
  en: { tete: 'Headstock', mecaniques: 'Tuners', sillet: 'Nut', manche: 'Neck', case: 'Fret', barrette: 'Fret wire', cordes: 'Strings', rosace: 'Sound hole', chevalet: 'Bridge', caisse: 'Body' },
}

export function estBlocInstrument(langue) {
  const m = FORME.exec(String(langue || '').trim().toLowerCase())
  return !!m && (!m[1] || !!instrumentNomme(m[1]))
}

const n1 = (v) => Math.round(v * 10) / 10

/** Le SVG de l'instrument, ou null si le bloc ne se lit pas. */
export function instrumentHtml(texte, langue) {
  const m = FORME.exec(String(langue || '').trim().toLowerCase())
  if (!m) return null
  const instrument = (m[1] && instrumentNomme(m[1])) || 'guitare'
  const g = GABARITS[instrument]
  const options = String(texte || '').toLowerCase()
  const dos = /\b(dos|back)\b/.test(options)
  const couche = /couch|lying|horizontal/.test(options)
  // Les noms se lisent sur l'instrument debout, vu de face.
  const noms = dos || couche ? null : /\bparties\b/.test(options) ? PARTIES.fr : /\bparts\b/.test(options) ? PARTIES.en : null

  const [T, tw] = g.tete
  const [B, lu, lt, lb] = g.corps
  const wu = lu / 2, ww = lt / 2, wl = lb / 2
  const d = (k) => g.diapason * (1 - 2 ** (-k / 12)) // du sillet à la barrette k
  const y0 = T + d(12)                                // le manche rejoint la caisse à la case 12
  const yFin = T + d(g.frettes)
  const largeurTouche = (y) => g.sillet + (g.fin - g.sillet) * (y - T) / (yFin - T)
  const w12 = largeurTouche(y0)
  const L = y0 + B
  const e = []
  const trait = (cls, dd) => e.push(`<path class="${cls}" d="${dd}"/>`)

  // --- La caisse ---
  // Épaules rondes, taille marquée, hanches larges : la silhouette d'une guitare classique.
  const cote = (s) => `C${n1(s * wu * 0.78)} ${n1(y0)} ${n1(s * wu)} ${n1(y0 + 0.035 * B)} ${n1(s * wu)} ${n1(y0 + 0.17 * B)}`
    + `C${n1(s * wu)} ${n1(y0 + 0.285 * B)} ${n1(s * ww)} ${n1(y0 + 0.3 * B)} ${n1(s * ww)} ${n1(y0 + 0.4 * B)}`
    + `C${n1(s * ww)} ${n1(y0 + 0.51 * B)} ${n1(s * wl)} ${n1(y0 + 0.5 * B)} ${n1(s * wl)} ${n1(y0 + 0.7 * B)}`
    + `C${n1(s * wl)} ${n1(y0 + 0.885 * B)} ${n1(s * wl * 0.62)} ${n1(L)} 0 ${n1(L)}`
  // Elle part des bords du manche : la touche (ou le talon) cache le haut de la caisse.
  trait('lx-i-trait', `M${n1(w12 / 2)} ${n1(y0)}${cote(1)}M${n1(-w12 / 2)} ${n1(y0)}${cote(-1)}`)

  // --- La tête ---
  const yEp = T - 14 // l'épaule de la tête, au-dessus du sillet
  trait('lx-i-trait', `M${-g.sillet / 2} ${T}L${-tw / 2} ${yEp}L${-tw / 2} 16Q${-tw / 2} 5 ${-tw / 4} 6Q0 -2 ${tw / 4} 6Q${tw / 2} 5 ${tw / 2} 16L${tw / 2} ${yEp}L${g.sillet / 2} ${T}`)
  const paires = Math.ceil(INSTRUMENTS[instrument].cordes.length / 2) // mécaniques par côté
  const haut = 24, bas = T - 30
  const yMeca = (i) => haut + (bas - haut) * (i + 0.5) / paires // i = 0 : la plus loin du sillet
  const xFente = tw / 2 - 15 // milieu d'une fente (tête ajourée) ou d'un axe (tête pleine)
  for (const s of [-1, 1]) {
    if (g.ajouree) {
      e.push(`<rect class="lx-i-fin" x="${n1(s * xFente - 6)}" y="${haut}" width="12" height="${n1(bas - haut)}" rx="6"/>`)
      for (let i = 0; i < paires; i++) trait('lx-i-fin', `M${n1(s * xFente - 6)} ${n1(yMeca(i))}H${n1(s * xFente + 6)}`)
    } else if (!dos) {
      for (let i = 0; i < paires; i++) e.push(`<circle class="lx-i-fin" cx="${n1(s * xFente)}" cy="${n1(yMeca(i))}" r="3.4"/>`)
    }
    // Les boutons des mécaniques, de chaque côté
    for (let i = 0; i < paires; i++) {
      trait('lx-i-fin', `M${n1(s * tw / 2)} ${n1(yMeca(i))}H${n1(s * (tw / 2 + 5))}`)
      e.push(`<ellipse class="lx-i-trait" cx="${n1(s * (tw / 2 + 10))}" cy="${n1(yMeca(i))}" rx="5" ry="7.5"/>`)
    }
    if (dos) {
      // De dos : la platine des mécaniques et ses pignons
      e.push(`<rect class="lx-i-fin" x="${n1(s * (tw / 2 - 5) - 4)}" y="${haut - 6}" width="8" height="${n1(bas - haut + 12)}" rx="3"/>`)
      for (let i = 0; i < paires; i++) e.push(`<circle class="lx-i-fin" cx="${n1(s * (tw / 2 - 5))}" cy="${n1(yMeca(i))}" r="2.6"/>`)
    }
  }

  if (dos) {
    // --- De dos : le manche, son talon, le joint du fond ---
    trait('lx-i-trait', `M${-g.sillet / 2} ${T}L${n1(-w12 / 2)} ${n1(y0 - 4)}M${g.sillet / 2} ${T}L${n1(w12 / 2)} ${n1(y0 - 4)}`)
    trait('lx-i-trait', `M${n1(-w12 / 2)} ${n1(y0 - 4)}Q${n1(-w12 / 2)} ${n1(y0 + 24)} 0 ${n1(y0 + 28)}Q${n1(w12 / 2)} ${n1(y0 + 24)} ${n1(w12 / 2)} ${n1(y0 - 4)}`)
    trait('lx-i-leger', `M0 ${n1(y0 + 34)}V${n1(L - 6)}`)
    trait('lx-i-leger', `M${-g.sillet / 2} ${T}Q0 ${T + 12} ${g.sillet / 2} ${T}`)
  } else {
    // --- De face : la rosace, la touche et ses barrettes, le chevalet, les cordes ---
    const r = lb * 0.142
    const cy = yFin + r + 5
    e.push(`<circle class="lx-i-trait" cx="0" cy="${n1(cy)}" r="${n1(r)}"/>`)
    e.push(`<circle class="lx-i-rosace" cx="0" cy="${n1(cy)}" r="${n1(r + 5)}"/><circle class="lx-i-rosace" cx="0" cy="${n1(cy)}" r="${n1(r + 9)}"/>`)
    trait('lx-i-trait', `M${-g.sillet / 2} ${T}L${n1(-g.fin / 2)} ${n1(yFin)}H${n1(g.fin / 2)}L${g.sillet / 2} ${T}`)
    trait('lx-i-sillet', `M${-g.sillet / 2} ${T}H${g.sillet / 2}`)
    for (let k = 1; k < g.frettes; k++) {
      const y = T + d(k), w = largeurTouche(y) / 2
      trait('lx-i-barrette', `M${n1(-w)} ${n1(y)}H${n1(w)}`)
    }
    const ys = T + g.diapason // le sillet du chevalet
    const bw = lb * 0.5
    e.push(`<rect class="lx-i-trait" x="${n1(-bw / 2)}" y="${n1(ys - 7)}" width="${n1(bw)}" height="23" rx="2.5"/>`)
    e.push(`<rect class="lx-i-fin" x="${n1(-bw * 0.29)}" y="${n1(ys + 4)}" width="${n1(bw * 0.58)}" height="9" rx="1.5"/>`)
    trait('lx-i-sillet', `M${n1(-bw * 0.31)} ${n1(ys)}H${n1(bw * 0.31)}`)
    const cordes = INSTRUMENTS[instrument].cordes
    const nb = cordes.length
    const e0 = g.sillet - 9, e1 = g.sillet + 7 // écartement au sillet, au chevalet
    cordes.forEach((note, i) => {
      const x0 = -e0 / 2 + i * e0 / (nb - 1), x1 = -e1 / 2 + i * e1 / (nb - 1)
      // Au-dessus du sillet : les cordes du bord vont aux mécaniques les plus proches.
      const s = i < nb / 2 ? -1 : 1
      const rang = s < 0 ? i : nb - 1 - i // 0 : corde du bord
      const ym = yMeca(paires - 1 - rang)
      trait(`lx-i-corde ${classeNote(note)}`, `M${n1(s * xFente)} ${n1(ym)}L${n1(x0)} ${T}L${n1(x1)} ${n1(ys)}V${n1(ys + 8)}`)
    })

    if (noms) {
      // --- Le nom des parties : un trait fin vers chacune, le texte de part et d'autre ---
      const fs = L * 0.026
      const bord = wl + 22
      const yCase = T + (d(4) + d(5)) / 2
      const reperes = [
        ['tete', tw / 4, 12, 1], ['mecaniques', tw / 2 + 15, yMeca(Math.floor(paires / 2)), 1],
        ['sillet', -g.sillet / 2, T, -1], ['manche', -largeurTouche(T + d(2)) / 2, T + d(2) + 8, -1],
        ['case', 0, yCase, 1], ['barrette', largeurTouche(T + d(8)) / 2, T + d(8), 1],
        ['cordes', -e0 / 2 - 1, T + d(10), -1], ['rosace', -(r + 9) * 0.75, cy - (r + 9) * 0.66, -1],
        ['chevalet', bw / 2, ys + 4, 1], ['caisse', -wl * 0.86, y0 + 0.86 * B, -1],
      ]
      for (const [cle, x, y, s] of reperes) {
        trait('lx-i-renvoi', `M${n1(x)} ${n1(y)}H${n1(s * (bord - 5))}`)
        e.push(`<circle class="lx-i-point" cx="${n1(x)}" cy="${n1(y)}" r="1.8"/>`)
        e.push(`<text class="lx-i-nom" x="${n1(s * bord)}" y="${n1(y)}" font-size="${n1(fs)}" text-anchor="${s > 0 ? 'start' : 'end'}" dominant-baseline="central">${noms[cle]}</text>`)
      }
    }
  }

  // Cadre : la caisse, les boutons des mécaniques, et la place des noms.
  const demi = (noms ? wl + 22 + L * 0.026 * 6.2 : Math.max(wl, tw / 2 + 16)) + 4
  const W = n1(demi * 2), H = n1(L + 8)
  const [vw, vh] = couche ? [H, W] : [W, H]
  const pose = couche ? `translate(${H} 0) rotate(90) translate(${n1(demi)} 4)` : `translate(${n1(demi)} 4)`
  const vue = dos ? 'back' : 'front'
  return `<div class="lx-instrument${couche ? ' lx-i-couche' : ''}${noms ? ' lx-i-nomme' : ''}">`
    + `<svg viewBox="0 0 ${vw} ${vh}" role="img" aria-label="${instrument}, ${vue}"><g transform="${pose}">${e.join('')}</g></svg></div>`
}
