import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avecBrouillons } from './brouillonsLocaux.js'

const arbre = [
  { name: 'Jardin', path: 'cloud://Jardin', isDirectory: true, children: [{ name: 'Tomates.md', path: 'cloud://Jardin/Tomates.md', isDirectory: false }] },
  { name: 'New note 2026-12-21 08.16.59.md', path: 'cloud://New note 2026-12-21 08.16.59.md', isDirectory: false },
]

test('une note provisoire se montre sous son nom d’attente, dans son dossier, avant même d’exister', () => {
  const d1 = 'cloud://New note 2026-12-21 08.16.59.md'
  assert.equal(avecBrouillons(arbre, d1, 'New note', [d1])[1].name, 'New note.md', 'déjà écrite, pas encore renommée')
  const d2 = 'cloud://Jardin/New note 2026-12-21 09.00.00.md'
  const a = avecBrouillons(arbre, d2, 'New note', [d2])
  assert.deepEqual(a[0].children.map((n) => n.name), ['Tomates.md', 'New note.md'])
  const d3 = 'cloud://New note 2026-12-21 10.00.00.md'
  assert.equal(avecBrouillons(arbre, d3, 'New note', [d3]).at(-1).path, d3, 'à la racine')
  assert.equal(avecBrouillons(arbre, null, 'New note', [d3]).length, 2, 'quittée vide : elle ne se montre plus')
  assert.equal(avecBrouillons(arbre, d2, 'New note', []), arbre)
})
