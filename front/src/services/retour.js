// Pile des écrans ouverts sur le téléphone : une feuille, une note, un dossier.
// Le geste « retour » d'Android (RetourPlugin.java), comme le bouton « ‹ » des
// écrans, ferme le dernier. Pile vide : le système reprend la main (accueil).

import { useEffect, useRef } from 'react'

const pile = []
let plugin = null

const natif = () => typeof window !== 'undefined' && window.Capacitor?.getPlatform?.() === 'android'

// Le plugin est gardé ici, jamais rendu par une promesse : elle prendrait ce
// Proxy de Capacitor pour un « thenable » et ne se résoudrait jamais.
let pret = null
function brancher() {
  if (!natif()) return Promise.resolve(false)
  if (!pret) {
    pret = import('@capacitor/core').then(({ registerPlugin }) => {
      plugin = registerPlugin('Retour')
      plugin.addListener('retour', () => retourArriere())
      return true
    })
  }
  return pret
}

function signaler() {
  brancher().then((ok) => { if (ok) plugin.profondeur({ n: pile.length }) }).catch(() => {})
}

/** Un écran s'ouvre ; `fermer` le ferme au retour. Renvoie la fonction à appeler quand il se ferme autrement. */
export function empiler(fermer) {
  const ecran = { fermer }
  pile.push(ecran)
  signaler()
  return () => {
    const i = pile.indexOf(ecran)
    if (i < 0) return
    pile.splice(i, 1)
    signaler()
  }
}

/** Ferme le dernier écran ouvert. false s'il n'y en a pas. */
export function retourArriere() {
  const ecran = pile.pop()
  if (!ecran) return false
  signaler()
  ecran.fermer()
  return true
}

/** Tant que `ouvert` est vrai, cet écran est dans la pile et `fermer` le ferme au retour. */
export function useRetour(ouvert, fermer) {
  const dernier = useRef(fermer)
  dernier.current = fermer
  useEffect(() => {
    if (!ouvert) return undefined
    return empiler(() => dernier.current())
  }, [ouvert])
}
