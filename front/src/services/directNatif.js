// Temps réel d'Android, app fermée (DirectPlugin, SyncService) : un service
// écoute le flux du casier et lance un passage de fond (fond.js) à chaque
// changement. Il n'a que l'identifiant et la preuve de la chaîne : les clés qui
// ouvrent les notes restent non exportables dans la vue web. Ailleurs : rien.

const android = () => typeof window !== 'undefined' && window.Capacitor?.getPlatform?.() === 'android'

let plugin = null
let chargement = null
function appeler(methode, args) {
  if (!android()) return Promise.resolve()
  if (!chargement) chargement = import('@capacitor/core').then(({ registerPlugin }) => { plugin = registerPlugin('Direct') })
  return chargement.then(() => plugin[methode](args)).then(() => {}).catch((err) => {
    console.warn('[Lector] Live sync:', err?.message || err)
  })
}

export function activerDirect({ chainId, preuve, serveur }) {
  return appeler('activer', { chainId, preuve, serveur })
}

export function arreterDirectNatif() {
  return appeler('arreter', {})
}

/** Des notes attendent le réseau : le service les enverra même app fermée. */
export function signalerEnAttente(n) {
  return appeler('enAttente', { n })
}

if (android()) window.addEventListener('lector-attente', (e) => signalerEnAttente(e.detail?.n || 0))
