// Commandes d'écriture du mode mis en forme : case à cocher, gras, italique.
// Pures (EditorState → spec de transaction) : testées sous Node.

import { EditorSelection } from '@codemirror/state'
import { basculerTache, jourLocal } from '../../../services/taches/taches.js'

/** Remplacement d'un caractère (la case) puis un seul bloc inséré ou retiré (la date). */
function differences(avant, apres, decalage) {
  let debut = 0
  while (debut < avant.length && debut < apres.length && avant[debut] === apres[debut]) debut++
  if (debut === avant.length && debut === apres.length) return []
  const changes = []
  if (debut < avant.length && debut < apres.length) {
    changes.push({ from: decalage + debut, to: decalage + debut + 1, insert: apres[debut] })
    avant = avant.slice(debut + 1)
    apres = apres.slice(debut + 1)
    decalage += debut + 1
    debut = 0
    while (debut < avant.length && debut < apres.length && avant[debut] === apres[debut]) debut++
  }
  let fin = 0
  while (
    fin < avant.length - debut && fin < apres.length - debut
    && avant[avant.length - 1 - fin] === apres[apres.length - 1 - fin]
  ) fin++
  if (avant.length - fin > debut || apres.length - fin > debut) {
    changes.push({ from: decalage + debut, to: decalage + avant.length - fin, insert: apres.slice(debut, apres.length - fin) })
  }
  return changes
}

/**
 * Coche ou décoche la tâche de la ligne qui contient `pos`, avec la logique des
 * tâches Lector : cocher ajoute « ✅ AAAA-MM-JJ », décocher le retire.
 * Renvoie une spec de transaction minimale (seuls les caractères qui changent),
 * ou null si la ligne n'est pas une tâche. `aujourdhui` : pour les tests.
 */
export function basculerCase(state, pos, aujourdhui = jourLocal(new Date())) {
  const ligne = state.doc.lineAt(pos)
  const r = basculerTache(ligne.text, 1, aujourdhui)
  if (!r) return null
  // Plus petite différence : la co-écriture (Yjs) ne voit passer que « x » et la date.
  return { changes: differences(ligne.text, r.contenu, ligne.from), userEvent: 'input.toggle' }
}

/**
 * Entoure chaque sélection de `marque` (« ** », « _ »), ou la retire si elle y
 * est déjà (autour ou dedans). Curseur seul : insère la paire et se place au milieu.
 */
export function entourer(state, marque) {
  const n = marque.length
  return state.update(state.changeByRange((r) => {
    const texte = state.sliceDoc(r.from, r.to)
    const avant = state.sliceDoc(r.from - n, r.from)
    const apres = state.sliceDoc(r.to, r.to + n)
    if (avant === marque && apres === marque) {
      return {
        changes: [{ from: r.from - n, to: r.from }, { from: r.to, to: r.to + n }],
        range: EditorSelection.range(r.from - n, r.to - n),
      }
    }
    if (!r.empty && texte.length >= 2 * n && texte.startsWith(marque) && texte.endsWith(marque)) {
      return {
        changes: { from: r.from, to: r.to, insert: texte.slice(n, -n) },
        range: EditorSelection.range(r.from, r.to - 2 * n),
      }
    }
    return {
      changes: [{ from: r.from, insert: marque }, { from: r.to, insert: marque }],
      range: EditorSelection.range(r.from + n, r.to + n),
    }
  }), { userEvent: 'input.format', scrollIntoView: true })
}

// --- Barre d'écriture du téléphone (au-dessus du clavier) ---

/**
 * Gras ou italique depuis la barre. Comme `entourer`, sauf à la fin d'un
 * passage déjà marqué (**mot|**) : le curseur en sort, et la suite s'écrit
 * normalement.
 */
export function basculerMarque(state, marque) {
  const { from, empty } = state.selection.main
  const n = marque.length
  if (empty && state.sliceDoc(from, from + n) === marque && state.sliceDoc(from - n, from) !== marque) {
    const debut = state.sliceDoc(state.doc.lineAt(from).from, from)
    if (debut.split(marque).length % 2 === 0) {
      return state.update({ selection: EditorSelection.cursor(from + n), scrollIntoView: true, userEvent: 'select' })
    }
  }
  return entourer(state, marque)
}

const TITRE = /^(\s{0,3})(#{1,6})\s+/
const LISTE = /^(\s*)(?:[-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/

/** Les lignes touchées par la sélection. */
function lignesSelection(state) {
  const { from, to } = state.selection.main
  const lignes = []
  for (let n = state.doc.lineAt(from).number; n <= state.doc.lineAt(to).number; n++) lignes.push(state.doc.line(n))
  return lignes
}

/** Remplace le début de chaque ligne ; le curseur reste derrière ce qui est ajouté. */
function remplacerDebuts(state, prefixes) {
  const changes = state.changes(prefixes.map(({ ligne, retirer, mettre }) => ({ from: ligne.from, to: ligne.from + retirer, insert: mettre })))
  return state.update({ changes, selection: state.selection.map(changes, 1), userEvent: 'input.format', scrollIntoView: true })
}

/** Titre suivant sur les lignes de la sélection : texte, #, ##, ###, puis texte. */
export function titreSuivant(state) {
  const lignes = lignesSelection(state)
  const m = TITRE.exec(lignes[0].text)
  const niveau = m ? m[2].length : 0
  const suivant = niveau >= 3 ? 0 : niveau + 1
  return remplacerDebuts(state, lignes.map((ligne) => {
    const titre = TITRE.exec(ligne.text)
    const liste = titre ? null : LISTE.exec(ligne.text)
    const retirer = titre ? titre[0].length : liste ? liste[0].length : 0
    return { ligne, retirer, mettre: suivant ? `${'#'.repeat(suivant)} ` : '' }
  }))
}

/** Liste à puces : ajoutée, ou retirée si toutes les lignes en ont déjà une. */
export function basculerPuce(state) {
  const lignes = lignesSelection(state)
  const toutes = lignes.every((l) => { const m = LISTE.exec(l.text); return m && !m[2] })
  return remplacerDebuts(state, lignes.map((ligne) => debutDeLigne(ligne, toutes ? '' : '- ')))
}

/** Cases à cocher : ajoutées, ou retirées si toutes les lignes en ont déjà une. */
export function basculerACocher(state) {
  const lignes = lignesSelection(state)
  const toutes = lignes.every((l) => LISTE.exec(l.text)?.[2])
  return remplacerDebuts(state, lignes.map((ligne) => debutDeLigne(ligne, toutes ? '' : '- [ ] ')))
}

/** Remplace la marque de titre ou de liste d'une ligne par `marque`, en gardant le retrait des listes. */
function debutDeLigne(ligne, marque) {
  const titre = TITRE.exec(ligne.text)
  const liste = titre ? null : LISTE.exec(ligne.text)
  const retrait = liste ? liste[1] : ''
  return { ligne, retirer: titre ? titre[0].length : liste ? liste[0].length : 0, mettre: retrait + marque }
}

/** Lien : la sélection devient son texte et le curseur attend l'adresse ; sans sélection, il attend le texte. */
export function insererLien(state) {
  return state.update(state.changeByRange((r) => {
    const texte = state.sliceDoc(r.from, r.to)
    const insert = `[${texte}]()`
    const curseur = r.from + (texte ? texte.length + 3 : 1)
    return { changes: { from: r.from, to: r.to, insert }, range: EditorSelection.cursor(curseur) }
  }), { userEvent: 'input.format', scrollIntoView: true })
}
