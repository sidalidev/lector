// Pile des écrans ouverts sur le téléphone : une feuille, une note, un dossier.
// Le geste « retour » d'Android (RetourPlugin.java), comme le bouton « ‹ » des
// écrans, ferme le dernier. Pile vide : le système reprend la main (accueil).
//
// Pendant le geste (Android 14 et plus), l'écran du dessus suit le doigt et
// laisse voir ce qu'il y a dessous : son `apercu` reçoit avancer(progres, 0 à
// 1), puis annuler() si le doigt revient. Sinon le retour le ferme, et sa
// fermeture part de la position laissée par l'aperçu.

import { useEffect, useRef } from 'react'

const pile = []
let plugin = null
let enApercu = null // l'écran dont l'aperçu est en cours

const natif = () => typeof window !== 'undefined' && window.Capacitor?.getPlatform?.() === 'android'

// Le plugin est gardé ici, jamais rendu par une promesse : elle prendrait ce
// Proxy de Capacitor pour un « thenable » et ne se résoudrait jamais.
let pret = null
function brancher() {
  if (!natif()) return Promise.resolve(false)
  if (!pret) {
    pret = import('@capacitor/core').then(({ registerPlugin }) => {
      plugin = registerPlugin('Retour')
      plugin.addListener('avance', ({ progres }) => avancer(Number(progres) || 0))
      plugin.addListener('annule', annuler)
      plugin.addListener('retour', () => { enApercu = null; retourArriere() })
      return true
    })
  }
  return pret
}

function avancer(progres) {
  const haut = pile[pile.length - 1]
  if (enApercu && enApercu !== haut) annuler()
  if (!haut?.apercu) return
  enApercu = haut
  haut.apercu.avancer(progres)
}

function annuler() {
  const ecran = enApercu
  enApercu = null
  ecran?.apercu?.annuler()
}

function signaler() {
  brancher().then((ok) => { if (ok) plugin.profondeur({ n: pile.length }) }).catch(() => {})
}

/**
 * Un écran s'ouvre ; `fermer` le ferme au retour, `apercu` { avancer, annuler }
 * (facultatif) le montre partir pendant le geste. Renvoie la fonction à
 * appeler quand il se ferme autrement.
 */
export function empiler(fermer, apercu = null) {
  const ecran = { fermer, apercu }
  pile.push(ecran)
  signaler()
  return () => {
    const i = pile.indexOf(ecran)
    if (i < 0) return
    if (enApercu === ecran) annuler()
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

/** Tant que `ouvert` est vrai, cet écran est dans la pile ; `fermer` et `apercu` peuvent changer. */
export function useRetour(ouvert, fermer, apercu = null) {
  const dernier = useRef({ fermer, apercu })
  dernier.current = { fermer, apercu }
  useEffect(() => {
    if (!ouvert) return undefined
    return empiler(() => dernier.current.fermer(), dernier.current.apercu && {
      avancer: (p) => dernier.current.apercu?.avancer(p),
      annuler: () => dernier.current.apercu?.annuler(),
    })
  }, [ouvert])
}
