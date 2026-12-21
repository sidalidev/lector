import { test } from 'node:test'
import assert from 'node:assert/strict'
import { epingler, estEpinglee, longueurEntete, sansEntete } from './entete.js'

test('épingler puis retirer rend la note telle quelle', () => {
  const note = '# Courses\n\n- [ ] lait\n'
  const epinglee = epingler(note, true)
  assert.equal(epinglee, '---\npinned: true\n---\n# Courses\n\n- [ ] lait\n')
  assert.ok(estEpinglee(epinglee))
  assert.equal(sansEntete(epinglee), note)
  assert.equal(epingler(epinglee, false), note)
  assert.equal(epingler(note, false), note)
  assert.equal(epingler(epinglee, true), epinglee)
})

test('les autres propriétés restent', () => {
  const note = '---\ntags: [jardin]\n---\nTexte\n'
  const epinglee = epingler(note, true)
  assert.equal(epinglee, '---\npinned: true\ntags: [jardin]\n---\nTexte\n')
  assert.equal(epingler(epinglee, false), note)
  assert.equal(epingler('---\npinned: false\ntags: a\n---\nx', true), '---\npinned: true\ntags: a\n---\nx')
  assert.ok(!estEpinglee('---\npinned: false\n---\nx'))
})

test("une note qui commence par un filet n'a pas d'en-tête sans clôture ; les fins de ligne sont gardées", () => {
  assert.equal(longueurEntete('---\nTexte sans clôture'), 0)
  assert.ok(!estEpinglee('Texte\n---\npinned: true\n---\n'))
  const crlf = '# T\r\nx\r\n'
  assert.equal(epingler(crlf, true), '---\r\npinned: true\r\n---\r\n# T\r\nx\r\n')
  assert.equal(epingler(epingler(crlf, true), false), crlf)
})
