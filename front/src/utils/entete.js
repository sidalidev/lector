// En-tête YAML d'une note (entre deux lignes « --- », tout en haut) : les
// propriétés de la note, dont `pinned: true`. Épingler vit dans la note :
// l'épingle suit la note sur tous les appareils, par la chaîne ou dans un
// autre éditeur. Module pur, testé par entete.test.mjs.

/** { fin, corps } : fin = position juste après la ligne de clôture ; null sans en-tête. */
function trouver(texte) {
  const debut = /^﻿?---[ \t]*\r?\n/.exec(texte)
  if (!debut) return null
  const re = /^(---|\.\.\.)[ \t]*(\r?\n|$)/gm
  re.lastIndex = debut[0].length
  const fin = re.exec(texte)
  if (!fin) return null
  return { ouverture: debut[0].length, cloture: fin.index, fin: fin.index + fin[0].length }
}

/** Longueur de l'en-tête (0 sans en-tête) : ses lignes ne sont pas le texte de la note. */
export function longueurEntete(texte) {
  return trouver(String(texte ?? ''))?.fin ?? 0
}

/** Le texte de la note, sans ses propriétés. */
export const sansEntete = (texte) => String(texte ?? '').slice(longueurEntete(texte))

const EPINGLE = /^pinned[ \t]*:[ \t]*(.*?)[ \t]*\r?$/m
const VRAI = /^(true|yes|1)$/i

export function estEpinglee(texte) {
  const t = String(texte ?? '')
  const e = trouver(t)
  if (!e) return false
  const m = EPINGLE.exec(t.slice(e.ouverture, e.cloture))
  return !!m && VRAI.test(m[1].replace(/^["']|["']$/g, ''))
}

/**
 * Épingle ou retire l'épingle, sans toucher au reste : une seule ligne
 * change. Un en-tête qui ne contenait que l'épingle disparaît avec elle.
 */
export function epingler(texte, oui) {
  const t = String(texte ?? '')
  if (estEpinglee(t) === !!oui) return t
  const nl = t.includes('\r\n') ? '\r\n' : '\n'
  const e = trouver(t)
  if (!e) return `---${nl}pinned: true${nl}---${nl}${t.replace(/^﻿/, '')}`
  const corps = t.slice(e.ouverture, e.cloture)
  if (oui) {
    const nouveau = EPINGLE.test(corps) ? corps.replace(EPINGLE, (l) => `pinned: true${l.endsWith('\r') ? '\r' : ''}`) : `pinned: true${nl}${corps}`
    return t.slice(0, e.ouverture) + nouveau + t.slice(e.cloture)
  }
  const reste = corps.split('\n').filter((l) => !/^pinned[ \t]*:/.test(l)).join('\n')
  if (!reste.trim()) return t.slice(e.fin)
  return t.slice(0, e.ouverture) + reste + t.slice(e.cloture)
}

const MAX = 20000 // un en-tête tient bien avant ; inutile de lire toute la note

/**
 * L'en-tête dans un état d'éditeur (CodeMirror) : { fin, to, simple }, ou null.
 * fin : première position du texte ; to : fin de la ligne de clôture ;
 * simple : il ne contient que l'épingle.
 */
export function plageEntete(state) {
  if (state.doc.sliceString(0, 3) !== '---') return null
  const tete = state.doc.sliceString(0, Math.min(state.doc.length, MAX))
  const fin = longueurEntete(tete)
  if (!fin) return null
  const cloture = state.doc.lineAt(fin - 1)
  const corps = tete.slice(tete.indexOf('\n') + 1, cloture.from)
  return { fin, to: cloture.to, simple: corps.split('\n').every((l) => !l.trim() || /^pinned[ \t]*:/.test(l)) }
}
