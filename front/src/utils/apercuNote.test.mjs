import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apercuNote } from './apercuNote.js'

test('aperçu : sans le titre, ni les marques, ni les lignes vides', () => {
  const note = '# Courses\n\n**Lundi** au marché\n\n- [ ] lait\n- [x] œufs ✅ 2026-12-20\n- pain [complet](https://x.y)\n'
  assert.equal(apercuNote(note, 'Courses'), 'Lundi au marché ○ lait ✓ œufs ✅ 2026-12-20 pain complet')
  assert.equal(apercuNote('# Autre titre\nTexte', 'Courses'), 'Autre titre Texte', 'un titre différent du nom compte')
  assert.equal(apercuNote('', 'Vide'), '')
  assert.equal(apercuNote('# Vide\n', 'Vide'), '')
})

test("aperçu : en-tête YAML ignoré, filets et tableaux lisibles, longueur limitée", () => {
  assert.equal(apercuNote('---\ntags: x\n---\n# T\n\n---\nTexte\n', 'T'), 'Texte')
  assert.equal(apercuNote('| Mot | Sens |\n| --- | --- |\n| Ph | phase |\n', 'T'), 'Mot · Sens Ph · phase')
  assert.equal(apercuNote('```js\nconst a = 1\n```\nfin', 'T'), 'const a = 1 fin')
  const long = apercuNote(`${'mot '.repeat(100)}`, 'T', 40)
  assert.ok(long.length <= 41 && long.endsWith('…'))
})
