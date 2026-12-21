// Blocs rendus dans l'éditeur mis en forme : les tableaux, les diagrammes mermaid
// les diagrammes d'accords (```chords), les partitions (```abc) et le manche (```fretboard).
//
// Un bloc s'affiche rendu tant que le curseur n'y est pas ; un clic dessus y
// place le curseur et rend le Markdown éditable. Les décorations de bloc
// doivent venir d'un StateField (pas d'un ViewPlugin) : CodeMirror en a besoin
// pour calculer les hauteurs avant le dessin.

import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import { StateEffect, StateField } from '@codemirror/state'
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { rendre, rendu } from './diagramme.js'
import { accordsHtml, estBlocAccords } from './accords.js'
import { estBlocPartition, partitionHtml, rendrePartition } from './partition.js'
import { estBlocManche, mancheHtml } from './manche.js'
import { estBlocInstrument, instrumentHtml } from './instrument.js'
import { colorerNomsDansDom } from './notes.js'

// --- Focus de l'éditeur, connu de l'état (sans focus : tout est rendu) ---
const effetFocus = StateEffect.define()
export const champFocus = StateField.define({
  create: () => false,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(effetFocus)) v = e.value
    return v
  },
})
const suiviFocus = EditorView.focusChangeEffect.of((_state, focus) => effetFocus.of(focus))

// --- Repérage des blocs ---
/** Tableaux et diagrammes du document : [{ type, from, to, texte }]. */
export function trouverBlocs(state) {
  const arbre = ensureSyntaxTree(state, state.doc.length, 100) || syntaxTree(state)
  const doc = state.doc
  const blocs = []
  arbre.iterate({
    enter(n) {
      if (n.name === 'Table') {
        const from = doc.lineAt(n.from).from
        const to = doc.lineAt(n.to).to
        blocs.push({ type: 'table', from, to, texte: doc.sliceString(from, to) })
        return false
      }
      // Un bloc de code reste du code, sauf un diagramme ```mermaid ou ```chords.
      if (n.name === 'FencedCode') {
        const info = n.node.getChild('CodeInfo')
        const langue = info ? doc.sliceString(info.from, info.to).trim().toLowerCase() : ''
        const type = langue === 'mermaid' ? 'mermaid' : estBlocAccords(langue) ? 'accords' : estBlocPartition(langue) ? 'partition' : estBlocManche(langue) ? 'manche' : estBlocInstrument(langue) ? 'instrument' : null
        if (type) {
          const code = n.node.getChild('CodeText')
          const from = doc.lineAt(n.from).from
          const to = doc.lineAt(n.to).to
          blocs.push({ type, langue, from, to, texte: code ? doc.sliceString(code.from, code.to) : '' })
        }
        return false
      }
      return undefined
    },
  })
  return blocs
}

// --- Tableau GFM → HTML (texte échappé, mise en forme en ligne minimale) ---
const echapper = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function enLigne(s) {
  const codes = []
  let h = echapper(s).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000` })
  h = h
    .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a, b) => `<strong>${a ?? b}</strong>`)
    .replace(/(^|[^*\w])\*([^*]+)\*(?!\*)|(^|[^_\w])_([^_]+)_(?!\w)/g, (_, p1, a, p2, b) => `${p1 ?? p2}<em>${a ?? b}</em>`)
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  return h.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`)
}

function cellules(ligne) {
  let l = ligne.trim()
  if (l.startsWith('|')) l = l.slice(1)
  if (l.endsWith('|') && !l.endsWith('\\|')) l = l.slice(0, -1)
  const res = []
  let courant = ''
  for (let i = 0; i < l.length; i++) {
    if (l[i] === '\\' && l[i + 1] === '|') { courant += '|'; i++; continue }
    if (l[i] === '|') { res.push(courant.trim()); courant = ''; continue }
    courant += l[i]
  }
  res.push(courant.trim())
  return res
}

/** HTML d'un tableau GFM (en-tête, alignements, corps). */
export function tableauHtml(texte) {
  const lignes = texte.split('\n').filter((l) => l.trim())
  if (lignes.length < 2) return ''
  const entete = cellules(lignes[0])
  const aligns = cellules(lignes[1]).map((c) => {
    const g = c.startsWith(':'); const d = c.endsWith(':')
    return g && d ? 'center' : d ? 'right' : g ? 'left' : ''
  })
  const attr = (i) => (aligns[i] ? ` style="text-align:${aligns[i]}"` : '')
  const corps = lignes.slice(2).map((l) => {
    const c = cellules(l)
    return `<tr>${entete.map((_, i) => `<td${attr(i)}>${enLigne(c[i] ?? '')}</td>`).join('')}</tr>`
  }).join('')
  return `<table><thead><tr>${entete.map((c, i) => `<th${attr(i)}>${enLigne(c)}</th>`).join('')}</tr></thead><tbody>${corps}</tbody></table>`
}

class TableauWidget extends WidgetType {
  constructor(texte) { super(); this.texte = texte }
  eq(autre) { return autre.texte === this.texte }
  get estimatedHeight() { return 40 * Math.max(1, this.texte.split('\n').length - 1) }
  toDOM() {
    const el = document.createElement('div')
    el.className = 'cm-lp-bloc cm-lp-tableau'
    el.innerHTML = tableauHtml(this.texte)
    colorerNomsDansDom(el)
    return el
  }
  ignoreEvent() { return false }
}

// Accords : des grilles dessinées tout de suite (rien à charger).
class AccordsWidget extends WidgetType {
  constructor(texte, langue) { super(); this.texte = texte; this.langue = langue }
  eq(autre) { return autre.texte === this.texte && autre.langue === this.langue }
  get estimatedHeight() { return 130 * Math.max(1, Math.ceil(this.texte.split('\n').filter((l) => l.trim()).length / 5)) }
  toDOM() {
    const el = document.createElement('div')
    el.className = 'cm-lp-bloc cm-lp-accords'
    const html = accordsHtml(this.texte, this.langue)
    if (html) el.innerHTML = html
    else {
      const pre = document.createElement('pre')
      pre.textContent = this.texte
      el.append(pre)
    }
    return el
  }
  ignoreEvent() { return false }
}

// Manche : chaque case avec sa note, dessiné tout de suite.
class MancheWidget extends WidgetType {
  constructor(texte, langue) { super(); this.texte = texte; this.langue = langue }
  eq(autre) { return autre.texte === this.texte && autre.langue === this.langue }
  get estimatedHeight() { return 380 }
  toDOM() {
    const el = document.createElement('div')
    el.className = 'cm-lp-bloc cm-lp-manche'
    el.innerHTML = mancheHtml(this.texte, this.langue) || ''
    return el
  }
  ignoreEvent() { return false }
}

// Instrument : dessiné tout de suite, de face ou de dos.
class InstrumentWidget extends WidgetType {
  constructor(texte, langue) { super(); this.texte = texte; this.langue = langue }
  eq(autre) { return autre.texte === this.texte && autre.langue === this.langue }
  get estimatedHeight() { return /couch|lying|horizontal/i.test(this.texte) ? 160 : 450 }
  toDOM() {
    const el = document.createElement('div')
    el.className = 'cm-lp-bloc cm-lp-instrument'
    el.innerHTML = instrumentHtml(this.texte, this.langue) || ''
    return el
  }
  ignoreEvent() { return false }
}

// Partition : abcjs se charge à la première, puis les portées se dessinent
// sur place (largeur de mise en page fixe, la portée suit la largeur de la note).
class PartitionWidget extends WidgetType {
  constructor(texte, langue) { super(); this.texte = texte; this.langue = langue }
  eq(autre) { return autre.texte === this.texte && autre.langue === this.langue }
  get estimatedHeight() { return 150 * Math.max(1, this.texte.split('\n').filter((l) => /\|/.test(l)).length) }
  toDOM(view) {
    const el = document.createElement('div')
    el.className = 'cm-lp-bloc cm-lp-partition'
    const montrer = (r) => {
      el.replaceChildren()
      if (r?.html) { el.innerHTML = r.html; return }
      const pre = document.createElement('pre')
      pre.textContent = this.texte
      const note = document.createElement('div')
      note.className = 'cm-lp-diagramme-note'
      note.textContent = r?.erreur === 'hors-ligne'
        ? 'The sheet music shows once you are back online.'
        : `This sheet music has an error: ${r?.erreur}`
      el.append(note, pre)
    }
    const deja = partitionHtml(this.texte, this.langue, LARGEUR_PARTITION)
    if (deja) { montrer(deja); return el }
    el.classList.add('cm-lp-diagramme-attente')
    rendrePartition(this.texte, this.langue, LARGEUR_PARTITION).then((r) => {
      el.classList.remove('cm-lp-diagramme-attente')
      montrer(r)
      view.requestMeasure()
    })
    return el
  }
  ignoreEvent() { return false }
}
const LARGEUR_PARTITION = 620

// Diagramme : le SVG déjà rendu s'affiche tout de suite, sinon une place
// réservée le temps que mermaid se charge (une fois) et dessine.
class DiagrammeWidget extends WidgetType {
  constructor(texte) { super(); this.texte = texte }
  eq(autre) { return autre.texte === this.texte }
  get estimatedHeight() { return 220 }
  toDOM(view) {
    const el = document.createElement('div')
    el.className = 'cm-lp-bloc cm-lp-diagramme'
    const montrer = (r) => {
      el.replaceChildren()
      if (r.svg) {
        el.innerHTML = r.svg
        return
      }
      const pre = document.createElement('pre')
      pre.textContent = this.texte
      const note = document.createElement('div')
      note.className = 'cm-lp-diagramme-note'
      note.textContent = r.erreur === 'hors-ligne'
        ? 'The diagram shows once you are back online.'
        : `This diagram has an error: ${r.erreur}`
      el.append(note, pre)
    }
    const deja = rendu(this.texte)
    if (deja) { montrer(deja); return el }
    el.classList.add('cm-lp-diagramme-attente')
    rendre(this.texte).then((r) => {
      el.classList.remove('cm-lp-diagramme-attente')
      montrer(r)
      view.requestMeasure()
    })
    return el
  }
  ignoreEvent() { return false }
}

// --- Champ des décorations de bloc ---
function decorer(state, blocs) {
  const focus = state.field(champFocus)
  const deco = []
  for (const b of blocs) {
    const touche = focus && state.selection.ranges.some((r) => r.from <= b.to && r.to >= b.from)
    if (touche) continue
    const widget = b.type === 'mermaid' ? new DiagrammeWidget(b.texte)
      : b.type === 'accords' ? new AccordsWidget(b.texte, b.langue)
      : b.type === 'partition' ? new PartitionWidget(b.texte, b.langue)
      : b.type === 'manche' ? new MancheWidget(b.texte, b.langue)
      : b.type === 'instrument' ? new InstrumentWidget(b.texte, b.langue)
      : new TableauWidget(b.texte)
    deco.push(Decoration.replace({ widget, block: true }).range(b.from, b.to))
  }
  return Decoration.set(deco)
}

const champBlocs = StateField.define({
  create(state) {
    const blocs = trouverBlocs(state)
    return { blocs, deco: decorer(state, blocs) }
  },
  update(v, tr) {
    const focusChange = tr.effects.some((e) => e.is(effetFocus))
    if (!tr.docChanged && !tr.selection && !focusChange) return v
    const blocs = tr.docChanged ? trouverBlocs(tr.state) : v.blocs
    return { blocs, deco: decorer(tr.state, blocs) }
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
})

export const blocsRendus = () => [champFocus, suiviFocus, champBlocs]
