// Ce qui bouge pendant le geste retour (services/retour.js). Tout passe par
// des styles posés à la main, sans rendu : un par image, au rythme du doigt.

/** Un geste arrive vite au bout de sa course : l'écran suit de moins en moins. */
const course = (p) => 1 - (1 - Math.min(1, Math.max(0, p))) ** 2

const nettoyer = (el, proprietes) => proprietes.forEach((p) => { el.style[p] = '' })

/** La note glisse vers la droite et découvre la liste, qui revient à sa place. */
export function apercuPage(page, liste) {
  return {
    avancer(p) {
      const l = page()
      const f = liste()
      if (!l) return
      const x = course(p) * 0.42
      l.style.transition = 'none'
      l.style.transform = `translate3d(${x * 100}%, 0, 0)`
      if (f) {
        f.style.transition = 'none'
        f.style.visibility = 'visible'
        f.style.transform = `translate3d(${-22 * (1 - x)}%, 0, 0)`
      }
    },
    annuler() {
      // Sans `transition: none`, la règle normale ramène chacun à sa place.
      for (const el of [page(), liste()]) if (el) nettoyer(el, ['transition', 'transform', 'visibility'])
    },
  }
}

/** Après la fermeture : la suite de l'animation part de la position laissée par le geste. */
export function finirApercu(...elements) {
  for (const el of elements) if (el) nettoyer(el, ['transition', 'transform', 'visibility'])
}

/** Une feuille du bas descend avec le doigt. */
export function apercuFeuille(feuille) {
  return {
    avancer(p) {
      const el = feuille()
      if (!el) return
      const y = course(p) * 34
      el.style.animation = 'none'
      el.style.transform = `translateY(${y}%)`
      // Refermée, elle repart d'ici (feuilleDescend).
      el.style.setProperty('--debut-feuille', `${y}%`)
    },
    annuler() {
      const el = feuille()
      if (!el) return
      el.style.transition = 'transform 220ms cubic-bezier(0.32, 0.72, 0, 1)'
      el.style.transform = ''
      el.style.removeProperty('--debut-feuille')
      setTimeout(() => nettoyer(el, ['transition']), 240)
    },
  }
}

/** Le dossier ouvert s'efface vers la droite. */
export function apercuDossier(corps) {
  return {
    avancer(p) {
      const el = corps()
      if (!el) return
      const x = course(p)
      el.style.animation = 'none'
      el.style.transform = `translate3d(${x * 64}px, 0, 0)`
      el.style.opacity = String(1 - 0.5 * x)
    },
    annuler() {
      const el = corps()
      if (!el) return
      el.style.transition = 'transform 200ms ease, opacity 200ms ease'
      el.style.transform = ''
      el.style.opacity = ''
      setTimeout(() => nettoyer(el, ['transition']), 220)
    },
  }
}
