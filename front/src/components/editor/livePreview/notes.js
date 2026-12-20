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

// --- Les notes nommées dans le texte ---
// « Do (C) », « fa♯ (F♯) », « Ré♭ (D♭) », « La (A2) », et les accords écrits de
// même, « La m (Am) », « Sol 7 (G7) », « Do majeur (C) » : chacun prend la
// couleur de sa note, partout où il est écrit. Le nom français seul est un mot
// courant (la, si, sol) : sans la lettre entre parenthèses, qui doit dire la même
// note, rien n'est coloré. Pour le nom seul, on l'écrit entre accents graves,
// avec sa majuscule : `Do`, `Fa♯`, `La m`, `Sol 7`.
const FR = { do: 0, re: 2, 'ré': 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 }
const LETTRES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const ALT = { '♯': 1, '#': 1, '♭': -1, b: -1, 'dièse': 1, 'bémol': -1 }
// Majuscules ou minuscules pour le nom (do, Do, DO), jamais pour la lettre ni
// pour le bémol : « siB » n'est pas un si bémol.
const NOM = '([Dd][Oo]|[Rr][ÉéEe]|[Mm][Ii]|[Ff][Aa]|[Ss][Oo][Ll]|[Ll][Aa]|[Ss][Ii])'
const QUALITES = 'mineur|majeur|maj7|min|maj|m7|m6|7M|M7|sus2|sus4|add9|dim|aug|m|M|7|6|9|°|\\+'
const MOTIF_NOM = new RegExp(`${NOM}(?:\\s?(♯|#|♭|dièse|bémol|b))?(?:\\s?(?:${QUALITES}))?\\s?\\(([A-G])(♯|#|♭|b)?([^()\\s]{0,6})\\)`, 'gu')
const NOM_SEUL = new RegExp(`^${NOM}(♯|#|♭|b)?$`, 'u')
const ACCORD_FR = new RegExp(`^${NOM}(♯|#|♭|b)?\\s?(?:${QUALITES})?$`, 'u')
const LETTRE = /^([A-G])(♯|#|♭|b)?/u
const JETON = new RegExp(`^(Do|Ré|Re|Mi|Fa|Sol|La|Si)(♯|#|♭|b)?(?:\\s?(?:${QUALITES}))?$`, 'u')
const MOTIF_JETON = /`([^`\n]+)`/gu

const mod12 = (h) => ((h % 12) + 12) % 12
const altDe = (a) => (a ? ALT[a.toLowerCase()] ?? 0 : 0)
const fr = (nom, alt) => mod12(FR[nom.toLowerCase()] + altDe(alt))

/** Les notes (et accords) nommées dans un texte : [{ debut, fin, hauteur }]. */
export function notesNommees(texte) {
  const s = String(texte || '')
  const res = []
  MOTIF_NOM.lastIndex = 0
  for (let m = MOTIF_NOM.exec(s); m; m = MOTIF_NOM.exec(s)) {
    const avant = s[m.index - 1]
    const lettre = mod12(LETTRES[m[3]] + altDe(m[4]))
    // Pas au milieu d'un mot (« Hola (A) »), et la lettre dit la même note.
    if ((avant && /[\p{L}\p{N}_]/u.test(avant)) || fr(m[1], m[2]) !== lettre) {
      MOTIF_NOM.lastIndex = m.index + 1
      continue
    }
    res.push({ debut: m.index, fin: m.index + m[0].length, hauteur: lettre })
  }
  return res
}

/** Une note écrite seule entre accents graves, « Do », « Fa♯ », « La m » → 0-11, sinon null. */
export function hauteurDuJeton(texte) {
  const m = JETON.exec(String(texte || '').trim())
  return m ? fr(m[1], m[2]) : null
}

/**
 * Le texte en morceaux : [{ texte, hauteur }], hauteur null hors des notes
 * nommées. Une note entre accents graves (`Do`) perd ses accents.
 */
export function decouperNoms(texte) {
  const s = String(texte || '')
  const trouvees = notesNommees(s).map((n) => ({ ...n, texte: s.slice(n.debut, n.fin) }))
  MOTIF_JETON.lastIndex = 0
  for (let m = MOTIF_JETON.exec(s); m; m = MOTIF_JETON.exec(s)) {
    const hauteur = hauteurDuJeton(m[1])
    if (hauteur !== null) trouvees.push({ debut: m.index, fin: m.index + m[0].length, hauteur, texte: m[1] })
  }
  trouvees.sort((a, b) => a.debut - b.debut)
  const morceaux = []
  let i = 0
  for (const { debut, fin, hauteur, texte: nom } of trouvees) {
    if (debut < i) continue
    if (debut > i) morceaux.push({ texte: s.slice(i, debut), hauteur: null })
    morceaux.push({ texte: nom, hauteur })
    i = fin
  }
  if (i < s.length || !morceaux.length) morceaux.push({ texte: s.slice(i), hauteur: null })
  return morceaux
}

/** Un mot qui est un nom de note, « sol♯ », « Ré », « G♯ », « (C) », « do(C) » → 0-11, sinon null (paroles d'une partition). */
export function hauteurDuNom(mot) {
  const s = String(mot || '').trim()
  const dit = notesNommees(s)
  if (dit.length === 1 && dit[0].debut === 0 && dit[0].fin === s.length) return dit[0].hauteur
  const m = NOM_SEUL.exec(s)
  if (m) return fr(m[1], m[2])
  const l = /^\(?([A-G])(♯|#|♭|b)?\)?$/u.exec(s)
  return l ? mod12(LETTRES[l[1]] + altDe(l[2])) : null
}

/** La note d'un accord : « La m (Am) », « Am », « F♯m7 », « Sol7 » → 0-11, sinon null. */
export function racineAccord(nom) {
  const s = String(nom || '').trim()
  const dit = notesNommees(s)[0]
  if (dit?.debut === 0) return dit.hauteur
  const f = ACCORD_FR.exec(s)
  if (f) return fr(f[1], f[2])
  const l = LETTRE.exec(s)
  return l ? mod12(LETTRES[l[1]] + altDe(l[2])) : null
}

/** Colore les notes nommées dans les textes d'un bloc HTML, hors code et dessins. */
export function colorerNomsDansDom(racine) {
  // `Do` : un code en ligne qui n'est qu'une note devient cette note, en couleur.
  for (const code of racine.querySelectorAll('code')) {
    if (code.closest('pre')) continue
    const hauteur = hauteurDuJeton(code.textContent)
    if (hauteur === null) continue
    const s = document.createElement('span')
    s.className = `lx-nommee lx-jeton ${classeNote(hauteur)}`
    s.textContent = code.textContent.trim()
    code.replaceWith(s)
  }
  const textes = []
  const marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT)
  for (let n = marcheur.nextNode(); n; n = marcheur.nextNode()) {
    if (n.parentElement?.closest('pre, code, svg, .lx-nommee, .lx-accords, .lx-partition, .lx-manche')) continue
    if (notesNommees(n.nodeValue).length) textes.push(n)
  }
  for (const n of textes) {
    const frag = document.createDocumentFragment()
    for (const { texte, hauteur } of decouperNoms(n.nodeValue)) {
      if (hauteur === null) { frag.append(texte); continue }
      const s = document.createElement('span')
      s.className = `lx-nommee ${classeNote(hauteur)}`
      s.textContent = texte
      frag.append(s)
    }
    n.replaceWith(frag)
  }
}
