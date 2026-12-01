import test from 'node:test'
import assert from 'node:assert/strict'
import { nomLibre, titreDe } from './nomsDeNotes.js'

test('le nom vient de la première ligne écrite, sans Markdown', () => {
  assert.equal(titreDe('# Courses\n\n- lait'), 'Courses')
  assert.equal(titreDe('\n\n- [ ] Appeler **Paul** : 14h/15h'), 'Appeler Paul 14h 15h')
  assert.equal(titreDe('# \n\nÉté à [Gap](https://x.fr)'), 'Été à Gap')
  assert.equal(titreDe('# ...'), '')
  assert.equal(titreDe('# \n\n'), '')
  assert.equal([...titreDe('é'.repeat(200))].length, 60)
  assert.equal(titreDe('../../etc'), 'etc')
})

test('un nom pris reçoit un numéro, sans tenir compte de la casse', () => {
  assert.equal(nomLibre('Idée', new Set()), 'Idée.md')
  assert.equal(nomLibre('Idée', new Set(['idée.md', 'idée 2.md'])), 'Idée 3.md')
})
