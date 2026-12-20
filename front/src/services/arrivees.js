// Notes arrivées d'ailleurs (un autre appareil, un autre programme qui écrit
// dans le dossier) et pas encore ouvertes ici : la section New de la vue Recent.
//
// Rien de plus ne part sur le relais : l'appareil compare la liste des notes,
// relue de toute façon pour les tâches (rappels.js), à celles qu'il connaît.
// Il garde sur lui (localStorage) les empreintes des notes connues et les
// chemins des arrivées. Seul le vault de la chaîne est suivi : c'est le seul
// où une note peut arriver pendant que l'app est ouverte ou fermée.

import { comparer, sansChemin, empreinte } from '../utils/arrivees.js'
import { abonner as abonnerTaches, etatTaches } from './rappels'

const CLE = 'lector-arrivees'
// Une note écrite ici reste « à moi » le temps que la liste du vault la montre.
const MIENNE_MS = 10 * 60 * 1000

let etat = { arrivees: [] }
const abonnes = new Set()
const ecrits = new Map() // chemin → instant de la dernière écriture d'ici
let chaine = null // début de l'identifiant de la chaîne suivie
let derniers = null // dernière liste de chemins comparée
let arreter = null
let tour = 0
let lireCles = null // clesWeb, chargé avec le suivi
let file = Promise.resolve()

export function etatArrivees() { return etat }
export function abonnerArrivees(fn) {
  abonnes.add(fn)
  return () => abonnes.delete(fn)
}

function publier(arrivees) {
  etat = { arrivees }
  for (const fn of abonnes) { try { fn() } catch { /* abonné défaillant */ } }
}

/** { chaine, connus, arrivees } gardé pour la chaîne suivie, ou null. */
function lire() {
  try {
    const v = JSON.parse(localStorage.getItem(CLE) || 'null')
    return v && v.chaine === chaine && Array.isArray(v.connus) ? { ...v, arrivees: Array.isArray(v.arrivees) ? v.arrivees : [] } : null
  } catch { return null }
}

function garder(connus, arrivees) {
  try { localStorage.setItem(CLE, JSON.stringify({ chaine, connus, arrivees })) } catch { /* stockage plein ou coupé */ }
}

/**
 * Compare la dernière liste des notes à celles que l'appareil connaît. Une
 * autre chaîne rejointe entre-temps repart de zéro : ses notes ne sont pas
 * des arrivées.
 */
function relever() {
  file = file.then(comparerMaintenant, comparerMaintenant)
}

async function comparerMaintenant() {
  const { root, chemins } = etatTaches()
  if (!lireCles || root !== 'cloud://' || !chemins || chemins === derniers) return
  derniers = chemins
  const cles = await lireCles().catch(() => null)
  const id = cles?.id ? String(cles.id).slice(0, 16) : null
  if (!id || !lireCles) return
  if (id !== chaine) {
    chaine = id
    ecrits.clear()
  }
  const garde = lire()
  const maintenant = Date.now()
  const r = comparer({ connus: garde ? garde.connus : null, chemins, ecrits: [...ecrits.keys()], arrivees: garde ? garde.arrivees : [], maintenant })
  for (const [chemin, le] of ecrits) if (maintenant - le > MIENNE_MS) ecrits.delete(chemin)
  garder(r.connus, r.arrivees)
  publier(r.arrivees)
}

/** Cet appareil vient d'écrire la note : elle ne comptera jamais comme arrivée. */
function noterEcriture(chemin) {
  const nouvelle = !ecrits.has(chemin)
  ecrits.set(chemin, Date.now())
  if (!nouvelle) return
  // Un autre onglet du même navigateur la connaît tout de suite aussi.
  const garde = lire()
  const e = empreinte(chemin)
  if (garde && !garde.connus.includes(e)) garder([...garde.connus, e], garde.arrivees)
}

/**
 * Suit les arrivées du vault `root` (le vault de la chaîne seulement) ; tout
 * autre dossier vide la liste. À rappeler quand le dossier des notes change.
 */
export async function suivreArrivees(root) {
  const moi = ++tour
  arreter?.()
  arreter = null
  lireCles = null
  chaine = null
  derniers = null
  ecrits.clear()
  if (root !== 'cloud://') { publier([]); return }
  const { clesWeb, EVENEMENT_ECRITURE } = await import('./chaineWeb')
  const cles = await clesWeb().catch(() => null)
  if (moi !== tour) return
  lireCles = clesWeb
  chaine = cles?.id ? String(cles.id).slice(0, 16) : null
  publier(lire()?.arrivees || [])
  const surEcriture = (e) => { if (e.detail?.chemin) noterEcriture(e.detail.chemin) }
  window.addEventListener(EVENEMENT_ECRITURE, surEcriture)
  const fin = abonnerTaches(relever)
  arreter = () => { window.removeEventListener(EVENEMENT_ECRITURE, surEcriture); fin() }
  relever()
}

/** La note vient d'être ouverte ici : elle n'est plus nouvelle. */
export function arriveeOuverte(chemin) {
  if (!chaine || !etat.arrivees.some((a) => a.chemin === chemin)) return
  const garde = lire()
  const arrivees = sansChemin(garde ? garde.arrivees : etat.arrivees, chemin)
  if (garde) garder(garde.connus, arrivees)
  publier(arrivees)
}

/** Vide la section New (Clear this list). */
export function viderArrivees() {
  const garde = lire()
  if (garde) garder(garde.connus, [])
  publier([])
}
