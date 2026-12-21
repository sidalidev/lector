// Les propriétés de la note (en-tête YAML, utils/entete.js) dans l'éditeur mis
// en forme. Hors du curseur, elles se replient : rien à l'écran pour une
// simple épingle, une ligne « Properties » s'il y en a d'autres. Le curseur y
// entre (toucher la ligne, remonter tout en haut) : elles se montrent en gris,
// comme du texte, pour les modifier.

import { Decoration, EditorView, WidgetType, keymap } from '@codemirror/view'
import { Prec, StateField } from '@codemirror/state'
import { champFocus } from './blocs.js'
import { plageEntete } from '../../../utils/entete.js'
import { t } from '../../../services/i18n'

class LigneProprietes extends WidgetType {
  constructor(simple) {
    super()
    this.simple = simple
  }

  eq(autre) { return autre.simple === this.simple }

  toDOM(view) {
    const bloc = document.createElement('div')
    bloc.className = `cm-lp-proprietes${this.simple ? ' vide' : ''}`
    if (this.simple) return bloc
    const bouton = document.createElement('button')
    bouton.type = 'button'
    bouton.textContent = t('editor.properties')
    bouton.addEventListener('mousedown', (e) => {
      e.preventDefault()
      const ligne = view.state.doc.line(Math.min(2, view.state.doc.lines))
      view.dispatch({ selection: { anchor: ligne.to } })
      view.focus()
    })
    bloc.append(bouton)
    return bloc
  }

  ignoreEvent() { return true }
}

const GRISEE = Decoration.line({ class: 'cm-lp-entete-ligne' })

function calculer(state) {
  const plage = plageEntete(state)
  if (!plage) return { plage: null, repliee: false, deco: Decoration.none }
  const dedans = state.field(champFocus, false) && state.selection.ranges.some((r) => r.from < plage.fin)
  if (!dedans) {
    const deco = Decoration.replace({ widget: new LigneProprietes(plage.simple), block: true }).range(0, plage.to)
    return { plage, repliee: true, deco: Decoration.set([deco]) }
  }
  const lignes = []
  for (let n = 1; n <= state.doc.lineAt(plage.to).number; n++) lignes.push(GRISEE.range(state.doc.line(n).from))
  return { plage, repliee: false, deco: Decoration.set(lignes) }
}

const champEntete = StateField.define({
  create: calculer,
  update(v, tr) {
    const focus = tr.state.field(champFocus, false) !== tr.startState.field(champFocus, false)
    return tr.docChanged || tr.selection || focus ? calculer(tr.state) : v
  },
  provide: (champ) => EditorView.decorations.from(champ, (v) => v.deco),
})

// Effacer au tout début du texte n'entame pas les propriétés repliées juste au-dessus.
const auBord = (view) => {
  const { plage, repliee } = view.state.field(champEntete)
  const { empty, head } = view.state.selection.main
  return !!plage && repliee && empty && head === plage.fin
}
const garde = Prec.highest(keymap.of(
  ['Backspace', 'Mod-Backspace', 'Alt-Backspace', 'Ctrl-Backspace', 'Ctrl-h'].map((key) => ({ key, run: auBord })),
))

export const enteteRepliee = () => [champEntete, garde]
