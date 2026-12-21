// Aperçu d'une note dans la liste du téléphone : ses premières lignes de
// texte, sans son titre ni les marques Markdown. Module pur, testé par
// apercuNote.test.mjs.
import { texteLisible } from '../services/taches/taches.js'

const LISTE = /^\s*(?:[-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/

/** Texte sur une ligne (`max` caractères au plus), ou '' pour une note vide. */
export function apercuNote(texte, nom = '', max = 160) {
  const lignes = String(texte || '').replace(/^﻿/, '').split('\n')
  let i = 0
  // En-tête YAML : ses propriétés ne sont pas le texte de la note.
  if (lignes[0]?.trim() === '---') {
    const fin = lignes.findIndex((l, k) => k > 0 && l.trim() === '---')
    if (fin > 0) i = fin + 1
  }
  const morceaux = []
  let longueur = 0
  let code = false
  for (; i < lignes.length && longueur < max; i++) {
    const brut = lignes[i].trim()
    if (/^(```|~~~)/.test(brut)) { code = !code; continue }
    if (!brut || /^([-*_])(\s*\1){2,}$/.test(brut) || /^\|?[\s:|-]+\|?$/.test(brut)) continue
    let ligne = brut
    if (!code) {
      const titre = /^#{1,6}(?:\s+(.*))?$/.exec(brut)
      if (titre && !titre[1]) continue
      if (titre) {
        ligne = titre[1].replace(/\s+#+$/, '')
        if (ligne === nom) continue
      }
      const m = LISTE.exec(lignes[i])
      if (m) ligne = `${m[1] ? (/[xX]/.test(m[1]) ? '✓ ' : '○ ') : ''}${lignes[i].slice(m[0].length)}`
      ligne = texteLisible(ligne).trim()
      if (/^\|.*\|$/.test(ligne)) ligne = ligne.slice(1, -1).split('|').map((c) => c.trim()).filter(Boolean).join(' · ')
    }
    if (!ligne) continue
    morceaux.push(ligne)
    longueur += ligne.length + 1
  }
  const texte1 = morceaux.join(' ')
  return texte1.length > max ? `${texte1.slice(0, max).trimEnd()}…` : texte1
}
