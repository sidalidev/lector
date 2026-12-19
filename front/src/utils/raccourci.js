// Raccourci clavier lisible : « ⌘⇧B » sur le Mac, « Ctrl+Shift+B » ailleurs.
// raccourci('mod', 'shift', 'B') ; 'mod' = ⌘ sur le Mac, Ctrl ailleurs.

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '')

const SYMBOLES_MAC = { mod: '⌘', shift: '⇧', alt: '⌥' }
const NOMS = { mod: 'Ctrl', shift: 'Shift', alt: 'Alt' }

export function raccourci(...touches) {
  return MAC
    ? touches.map((k) => SYMBOLES_MAC[k] || k).join('')
    : touches.map((k) => NOMS[k] || k).join('+')
}
