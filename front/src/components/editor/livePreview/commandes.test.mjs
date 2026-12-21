import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EditorState, EditorSelection } from '@codemirror/state'
import { basculerMarque, titreSuivant, basculerPuce, basculerACocher, insererLien } from './commandes.js'

const etat = (doc, ancre, tete = ancre) => EditorState.create({ doc, selection: EditorSelection.single(ancre, tete) })
const apres = (state, tr) => ({ doc: tr.state.doc.toString(), curseur: tr.state.selection.main.head })

test('titreSuivant : texte, #, ##, ###, texte, le curseur suit', () => {
  let s = etat('Bonjour', 7)
  const vus = []
  for (let i = 0; i < 5; i++) {
    const r = apres(s, titreSuivant(s))
    vus.push(r)
    s = etat(r.doc, r.curseur)
  }
  assert.deepEqual(vus.map((v) => v.doc), ['# Bonjour', '## Bonjour', '### Bonjour', 'Bonjour', '# Bonjour'])
  assert.deepEqual(vus.map((v) => v.curseur), [9, 10, 11, 7, 9])
  assert.equal(apres(null, titreSuivant(etat('- [ ] lait', 10))).doc, '# lait', "un titre remplace la marque de liste")
})

test('basculerPuce : ajoute, retire, et garde le retrait', () => {
  assert.deepEqual(apres(null, basculerPuce(etat('', 0))), { doc: '- ', curseur: 2 })
  assert.equal(apres(null, basculerPuce(etat('- lait', 6))).doc, 'lait')
  assert.equal(apres(null, basculerPuce(etat('- [ ] lait', 10))).doc, '- lait', 'une case devient une puce')
  assert.equal(apres(null, basculerPuce(etat('  - lait\n- riz', 2, 13))).doc, '  lait\nriz')
  assert.equal(apres(null, basculerPuce(etat('lait\n- riz', 0, 10))).doc, '- lait\n- riz', 'une seule ligne sans puce : toutes en prennent une')
})

test('basculerACocher : texte, puce et case', () => {
  assert.deepEqual(apres(null, basculerACocher(etat('', 0))), { doc: '- [ ] ', curseur: 6 })
  assert.equal(apres(null, basculerACocher(etat('- lait', 6))).doc, '- [ ] lait')
  assert.equal(apres(null, basculerACocher(etat('- [x] lait', 10))).doc, 'lait')
  assert.equal(apres(null, basculerACocher(etat('# Courses', 9))).doc, '- [ ] Courses')
})

test('basculerMarque : commence, sort à la fin, et retire une paire vide', () => {
  assert.deepEqual(apres(null, basculerMarque(etat('', 0), '**')), { doc: '****', curseur: 2 })
  assert.deepEqual(apres(null, basculerMarque(etat('**Nordmann**', 10), '**')), { doc: '**Nordmann**', curseur: 12 }, 'on sort du gras')
  assert.deepEqual(apres(null, basculerMarque(etat('****', 2), '**')), { doc: '', curseur: 0 })
  assert.deepEqual(apres(null, basculerMarque(etat('voir sapin', 5, 10), '**')), { doc: 'voir **sapin**', curseur: 12 })
  assert.deepEqual(apres(null, basculerMarque(etat('_a_ b', 5), '_')), { doc: '_a_ b__', curseur: 6 })
})

test('insererLien : le texte choisi, ou le curseur dans les crochets', () => {
  assert.deepEqual(apres(null, insererLien(etat('voir ici', 5, 8))), { doc: 'voir [ici]()', curseur: 11 })
  assert.deepEqual(apres(null, insererLien(etat('voir ', 5))), { doc: 'voir []()', curseur: 6 })
})
