// Sons d'interface : cocher, décocher, nouvelle note. Courts (moins de 250 ms),
// doux, joués en même temps que le retour haptique.
//
// - Réglage « Sounds » (Tools, palette de commandes), activé par défaut.
// - Android : seulement en mode sonnerie, jamais en vibreur ni en silencieux.
// - Web Audio : décodés une fois, joués sans délai, hauteur variée de ± 3 %,
//   un son toutes les 60 ms au plus.
import urlCoche from '../assets/sons/coche.mp3'
import urlDecoche from '../assets/sons/decoche.mp3'
import urlNote from '../assets/sons/note.mp3'

const URLS = { coche: urlCoche, decoche: urlDecoche, note: urlNote }
const CLE = 'lector.sons'
const VOLUME = 0.55

let contexte = null
const tampons = new Map()
let dernier = 0

export function sonsActifs() {
  try { return localStorage.getItem(CLE) !== 'off' } catch { return true }
}

export function reglerSons(actifs) {
  try { localStorage.setItem(CLE, actifs ? 'on' : 'off') } catch { /* stockage indisponible */ }
  window.dispatchEvent(new CustomEvent('lector-reglages'))
}

function ctx() {
  if (contexte) return contexte
  const C = window.AudioContext || window.webkitAudioContext
  if (!C) return null
  contexte = new C()
  return contexte
}

async function tampon(nom) {
  if (tampons.has(nom)) return tampons.get(nom)
  const c = ctx()
  if (!c) return null
  // Petits sons : Vite les met dans le code en data: ; décodés ici, sans
  // requête (la CSP n'autorise pas fetch sur data:).
  const url = URLS[nom]
  const octets = url.startsWith('data:')
    ? Promise.resolve(Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (ch) => ch.charCodeAt(0)).buffer)
    : fetch(url).then((r) => r.arrayBuffer())
  const p = octets
    .then((b) => c.decodeAudioData(b))
    .catch(() => null)
  tampons.set(nom, p)
  return p
}

// Android : le téléphone est-il en mode sonnerie ? (sinon on se tait)
let plugin = null
let chargementPlugin = null
async function sonnerieAndroid() {
  if (!(window.Capacitor?.isNativePlatform?.() && window.Capacitor.getPlatform?.() === 'android')) return true
  try {
    if (!chargementPlugin) chargementPlugin = import('@capacitor/core').then(({ registerPlugin }) => { plugin = registerPlugin('Haptique') })
    await chargementPlugin
    const r = await plugin.sonnerie()
    return !!r?.active
  } catch { return false }
}

/** Joue un son d'interface : 'coche', 'decoche' ou 'note'. Ne lève jamais. */
export async function jouer(nom) {
  try {
    if (!URLS[nom] || !sonsActifs()) return
    const t = performance.now()
    if (t - dernier < 60) return
    dernier = t
    const c = ctx()
    if (!c) return
    const [b, sonnerie] = await Promise.all([tampon(nom), sonnerieAndroid()])
    if (!b || !sonnerie) return
    if (c.state === 'suspended') await c.resume()
    const source = c.createBufferSource()
    source.buffer = b
    source.playbackRate.value = 0.97 + Math.random() * 0.06
    const gain = c.createGain()
    gain.gain.value = VOLUME
    source.connect(gain).connect(c.destination)
    source.start()
  } catch { /* pas de son ici */ }
}

/** Précharge les sons (au premier geste), pour qu'ils partent sans délai. */
export function prechargerSons() {
  if (!sonsActifs()) return
  for (const nom of Object.keys(URLS)) tampon(nom)
}
