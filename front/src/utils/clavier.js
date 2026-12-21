// Clavier virtuel ouvert ? Android rétrécit la fenêtre, iOS et certains
// navigateurs gardent la fenêtre et ne réduisent que la zone visible.
// La hauteur pleine est la plus grande vue à cette largeur (rotation : on repart).

const SEUIL = 120
let largeur = typeof window === 'undefined' ? 0 : window.innerWidth
let pleine = typeof window === 'undefined' ? 0 : window.innerHeight

/** { ouvert, recouvre } : recouvre = pixels de la fenêtre cachés par le clavier (0 si elle a rétréci). */
export function etatClavier() {
  const vue = window.visualViewport
  if (window.innerWidth !== largeur) {
    largeur = window.innerWidth
    pleine = window.innerHeight
  }
  pleine = Math.max(pleine, window.innerHeight)
  const recouvre = vue ? Math.max(0, Math.round(window.innerHeight - vue.height - vue.offsetTop)) : 0
  const ouvert = pleine - window.innerHeight > SEUIL || recouvre > SEUIL
  return { ouvert, recouvre: ouvert ? recouvre : 0 }
}

/** Appelle fn à chaque changement possible du clavier. Renvoie de quoi arrêter. */
export function suivreClavier(fn) {
  const vue = window.visualViewport
  window.addEventListener('resize', fn)
  vue?.addEventListener('resize', fn)
  vue?.addEventListener('scroll', fn)
  return () => {
    window.removeEventListener('resize', fn)
    vue?.removeEventListener('resize', fn)
    vue?.removeEventListener('scroll', fn)
  }
}
