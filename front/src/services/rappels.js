// Tâches et rappels de toutes les notes du vault.
//
// Chaque appareil lit ses notes, trouve les tâches datées (taches/taches.js) et
// programme lui-même ses notifications LOCALES. Aucun serveur ne connaît un
// rappel : sur le relais, les notes restent des blocs chiffrés.
//   - Android : moteur natif de Lector (Rappels.java), alarmes à l'heure exacte,
//     aucun service Google. App fermée, SyncService relit les notes (fond.js).
//   - iOS : @capacitor/local-notifications.
//   - Ordinateur : le processus principal d'Electron tient les minuteurs et
//     affiche les notifications tant que l'app tourne, fenêtre fermée comprise.
//   - Web : API Notification, tant que l'onglet est ouvert.
// Aucun polling : on relit les notes à l'ouverture, au retour au premier plan,
// à la fin d'une synchro et après une écriture de Lector.

import fileSystem from './fileSystem'
import { resumerNote, rappelsAProgrammer, rappelsNatifs, tachesWidget, listesWidget, basculerTache, jourLocal, ligneTache, ajouterAInbox, ajouterALaListe, fichierDeListe, nomDeNote } from './taches/taches.js'
import { cheminDans } from '../utils/chemins'
import { epingler } from '../utils/entete.js'

const NOM_INBOX = 'Inbox.md'
// Dossier des listes créées depuis la page Tasks (vault de la chaîne).
const DOSSIER_LISTES = 'Lists'
const CLE_LISTES_VIDES = 'lector-listes-vides'
const MAX_DELAI_WEB = 24 * 60 * 60 * 1000 // un minuteur par jour au plus, réarmé à la relecture suivante
const PARALLELE = 4

const natif = () => typeof window !== 'undefined' && !!window.Capacitor?.isNativePlatform?.()
const android = () => natif() && window.Capacitor?.getPlatform?.() === 'android'
const electron = () => typeof window !== 'undefined' && !!window.electron?.rappels
const estMarkdown = (nom) => /\.(md|markdown)$/i.test(nom || '')

// Le plugin est rendu dans un objet : une promesse résolue avec un plugin
// Capacitor (un Proxy) le prend pour un « thenable » et ne se résout jamais.
let pluginNotif = null
let pluginRappels = null
/** Même forme que le plugin d'iOS pour les permissions (objet simple, jamais le Proxy). */
async function moteurAndroid() {
  if (!pluginRappels) pluginRappels = (await import('@capacitor/core')).registerPlugin('Rappels')
  return {
    checkPermissions: () => pluginRappels.checkPermissions(),
    requestPermissions: () => pluginRappels.requestPermissions(),
    programmer: (o) => pluginRappels.programmer(o),
    lancement: () => pluginRappels.lancement(),
    coches: () => pluginRappels.coches(),
    clavier: () => pluginRappels.clavier(),
    cochesEcrites: (o) => pluginRappels.cochesEcrites(o),
    addListener: (nom, fn) => pluginRappels.addListener(nom, fn),
  }
}
async function notifications() {
  if (android()) return { LN: await moteurAndroid() }
  if (!pluginNotif) pluginNotif = (await import('@capacitor/local-notifications')).LocalNotifications
  return { LN: pluginNotif }
}

// --- État partagé (page Tasks, barre latérale) ---
// autres : pour chaque note qui a des tâches, son nombre de lignes de texte
// (une note surtout faite de cases est une liste). dates : son dernier
// changement (ms), quand le vault le donne. chemins : toutes les notes du
// vault, ou null si la liste n'est pas connue. epingles : les notes épinglées
// (propriété `pinned` de leur en-tête), que la liste des notes montre en tête.

let etat = { root: null, taches: [], autres: {}, dates: {}, chemins: null, epingles: [], pret: false, complet: true, maj: 0 }
const abonnes = new Set()

export function etatTaches() { return etat }
export function abonner(fn) {
  abonnes.add(fn)
  return () => abonnes.delete(fn)
}
function publier(partiel) {
  etat = { ...etat, ...partiel, maj: Date.now() }
  for (const fn of abonnes) { try { fn() } catch { /* abonné défaillant */ } }
  if (partiel.epingles && etat.root) {
    try { localStorage.setItem(CLE_EPINGLES, JSON.stringify({ root: etat.root, chemins: etat.epingles })) } catch { /* stockage plein */ }
  }
}

// Les épinglées connues au dernier passage : la liste s'ouvre avec elles en
// tête, sans attendre la relecture du vault.
const CLE_EPINGLES = 'lector-epingles'
function epinglesGardees(root) {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_EPINGLES) || 'null')
    return v?.root === root && Array.isArray(v.chemins) ? v.chemins : []
  } catch { return [] }
}

// --- Lecture des notes ---

/** Contenu d'une note, ou null. Sur ordinateur, lecture sans ouvrir le document. */
export async function lireNote(chemin) {
  if (fileSystem.isElectron() && !chemin?.startsWith('cloud://') && !chemin?.startsWith('browser://')) {
    return window.electron.readFileSilent(chemin)
  }
  return fileSystem.readFile(chemin)
}

function aplatir(noeuds, sortie = []) {
  for (const n of noeuds || []) {
    if (n.isDirectory) aplatir(n.children, sortie)
    else if (estMarkdown(n.name)) sortie.push(n.path)
  }
  return sortie
}

async function enParallele(elements, fn) {
  let i = 0
  const travailleur = async () => {
    while (i < elements.length) {
      const e = elements[i++]
      await fn(e)
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLELE, elements.length) }, travailleur))
}

const RIEN = { taches: [], autres: {}, dates: {}, chemins: null, epingles: [], complet: false }

/** Tâches et lignes de texte des notes lues, note après note. */
function releve() {
  const taches = []
  const autres = {}
  const dates = {}
  const epingles = []
  const lire = (contenu, chemin, date = null) => {
    const r = resumerNote(contenu, chemin)
    if (r.epinglee) epingles.push(chemin)
    if (!r.taches.length) return
    taches.push(...r.taches)
    autres[chemin] = r.autres
    if (Number.isFinite(date)) dates[chemin] = date
  }
  return { taches, autres, dates, epingles, lire }
}

/**
 * Toutes les tâches du vault : { taches, autres, chemins, complet }. `complet`
 * est faux si une note n'a pas pu être lue : on ne retire alors aucun rappel
 * déjà programmé.
 */
export async function collecterTaches(root) {
  if (!root) return RIEN

  if (fileSystem.isElectron() && window.electron?.taches && !root.includes('://')) {
    const r = await window.electron.taches.collecter(root)
    if (!r?.ok) return RIEN
    const { taches, autres, dates, epingles, lire } = releve()
    for (const n of r.notes) lire(n.content, n.path)
    return { taches, autres, dates, epingles, chemins: null, complet: r.complet !== false }
  }

  // Vault de la chaîne (navigateur, téléphone) : lu sur le relais, déchiffré ici.
  // Une note inchangée depuis la dernière lecture sort du cache de la session.
  if (root.startsWith('cloud://')) {
    const chaine = await import('./chaineWeb')
    try {
      const vault = await chaine.vaultWebChaine()
      const liste = (await vault.lister()).filter((d) => estMarkdown(d.chemin))
      const { taches, autres, dates, epingles, lire } = releve()
      let complet = true
      await enParallele(liste, async (d) => {
        try {
          lire(await vault.lireTexte(d.chemin, { base: false }), `cloud://${d.chemin}`, Date.parse(d.mtime))
        } catch {
          complet = false
        }
      })
      return { taches, autres, dates, epingles, chemins: liste.map((d) => `cloud://${d.chemin}`), complet }
    } catch (err) {
      await chaine.traiterErreurChaine(err)
      return RIEN
    }
  }

  const chemins = aplatir(await fileSystem.listDirectoryFiles(root))
  const { taches, autres, dates, epingles, lire } = releve()
  let complet = chemins.length > 0
  await enParallele(chemins, async (chemin) => {
    const contenu = await lireNote(chemin)
    if (typeof contenu !== 'string') { complet = false; return }
    lire(contenu, chemin)
  })
  return { taches, autres, dates, epingles, chemins, complet }
}

// --- Relecture (une à la fois) ---

let enCours = null
let encore = false
let minuteurDiffere = null

/** Relit le vault, publie les tâches et reprogramme les rappels. */
export function actualiser(root) {
  if (!root) return Promise.resolve()
  if (enCours) {
    encore = root
    return enCours
  }
  enCours = (async () => {
    if (etat.root !== root) publier({ root, taches: [], autres: {}, dates: {}, chemins: null, epingles: epinglesGardees(root), pret: false })
    try {
      // Cases cochées sur le widget que le passage de fond n'a pas encore écrites.
      const cochees = android() ? await ecrireCochesDuWidget(root) : []
      const { taches, autres, dates, epingles, chemins, complet } = await collecterTaches(root)
      if (etat.root !== root) return
      publier({ taches, autres, dates, chemins, epingles, pret: true, complet })
      if (complet) await (android() ? programmerAndroid(root, { taches, autres, dates }) : programmer(rappelsAProgrammer(taches, Date.now())))
      // Après les nouvelles listes du widget, où ces lignes ne sont déjà plus.
      if (complet && cochees.length) await (await moteurAndroid()).cochesEcrites({ coches: JSON.stringify(cochees) })
    } catch (err) {
      console.warn('[Lector] Reminders not refreshed:', err?.message || err)
      if (etat.root === root) publier({ pret: true })
    }
  })().finally(() => {
    enCours = null
    if (encore) {
      const r = encore
      encore = false
      actualiser(r)
    }
  })
  return enCours
}

/** Relecture regroupée après des écritures rapprochées (frappe, synchro). */
export function actualiserBientot(root, delai = 1500) {
  clearTimeout(minuteurDiffere)
  minuteurDiffere = setTimeout(() => actualiser(root), delai)
}

/** Oublie les tâches d'un vault fermé. */
export function oublier() {
  publier({ root: null, taches: [], autres: {}, dates: {}, chemins: null, epingles: [], pret: false, complet: true })
}

// --- Permissions ---

/** 'granted' | 'denied' | 'prompt' | 'unsupported' */
export async function etatPermission() {
  if (electron()) return 'granted'
  if (natif()) {
    try {
      const p = await (await notifications()).LN.checkPermissions()
      return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'prompt'
    } catch { return 'unsupported' }
  }
  if (typeof Notification === 'undefined') return 'unsupported'
  return Notification.permission === 'default' ? 'prompt' : Notification.permission
}

/** Demande l'autorisation (le texte qui dit pourquoi est affiché avant par l'appelant). */
export async function demanderPermission() {
  if (electron()) return 'granted'
  if (natif()) {
    try {
      const p = await (await notifications()).LN.requestPermissions()
      return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'prompt'
    } catch { return 'unsupported' }
  }
  if (typeof Notification === 'undefined') return 'unsupported'
  const r = await Notification.requestPermission()
  return r === 'default' ? 'prompt' : r
}

// --- Programmation ---

const minuteursWeb = new Map() // id → { minuteur, quand }

async function programmer(liste) {
  if (electron()) {
    await window.electron.rappels.programmer(liste)
    return
  }
  if (natif()) return programmerNatif(liste)
  programmerWeb(liste)
}

/** Chemin de l'Inbox du vault de la chaîne (ailleurs, c'est la note nommée Inbox). */
export const inboxDe = (root) => (root === 'cloud://' ? cheminDans(root, NOM_INBOX) : null)

async function programmerAndroid(root, { taches, autres, dates }) {
  const { LN } = await notifications()
  await LN.programmer({
    source: root,
    rappels: JSON.stringify(rappelsNatifs(taches)),
    widget: JSON.stringify(tachesWidget(taches)),
    listes: JSON.stringify(listesWidget(taches, { autres, dates, inbox: inboxDe(root) })),
  })
}

async function programmerNatif(liste) {
  const { LN } = await notifications()
  // Jamais de demande ici : sans permission, rien n'est programmé.
  if ((await LN.checkPermissions()).display !== 'granted') return
  const attendus = new Map(liste.map((r) => [r.id, r]))
  const { notifications: enAttente = [] } = await LN.getPending()
  const presents = new Set(enAttente.map((n) => n.id))
  // Lector ne programme que des rappels : tout ce qui n'est plus attendu part.
  const aRetirer = enAttente.filter((n) => !attendus.has(n.id)).map((n) => ({ id: n.id }))
  if (aRetirer.length) await LN.cancel({ notifications: aRetirer })
  const aAjouter = liste.filter((r) => !presents.has(r.id))
  if (!aAjouter.length) return
  await LN.schedule({
    notifications: aAjouter.map((r) => ({
      id: r.id,
      title: r.titre,
      body: r.note,
      schedule: { at: new Date(r.quand), allowWhileIdle: true },
      autoCancel: true,
      extra: { chemin: r.chemin, ligne: r.ligne, brut: r.brut },
    })),
  })
}

function programmerWeb(liste) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  const attendus = new Map(liste.map((r) => [r.id, r]))
  for (const [id, m] of minuteursWeb) {
    if (!attendus.has(id)) { clearTimeout(m.minuteur); minuteursWeb.delete(id) }
  }
  for (const r of liste) {
    const delai = r.quand - Date.now()
    if (minuteursWeb.has(r.id) || delai <= 0 || delai > MAX_DELAI_WEB) continue
    const minuteur = setTimeout(() => {
      minuteursWeb.delete(r.id)
      try {
        const n = new Notification(r.titre, { body: r.note, tag: `lector-${r.id}` })
        n.onclick = () => {
          try { window.focus() } catch { /* fenêtre déjà au premier plan */ }
          signalerOuverture({ chemin: r.chemin, ligne: r.ligne, brut: r.brut })
          n.close()
        }
      } catch { /* notification refusée par le navigateur */ }
    }, delai)
    minuteursWeb.set(r.id, { minuteur, quand: r.quand })
  }
}

// --- Toucher une notification : ouvrir la note à la bonne ligne ---

const ecouteursOuverture = new Set()
let ouvertureEnAttente = null
let ecouteNatifPosee = false
let ecouteElectronPosee = false

function signalerOuverture(o) {
  if (!o?.chemin) return
  if (!ecouteursOuverture.size) { ouvertureEnAttente = o; return }
  for (const fn of ecouteursOuverture) fn(o)
}

/** Android : montre le clavier pour le champ que la page vient de prendre (sans toucher l'écran, il ne vient pas). */
export function montrerClavier() {
  if (!android()) return
  moteurAndroid().then((LN) => LN.clavier()).catch(() => {})
}

/** Android : l'app vient d'être lancée en touchant un rappel ou le widget Tasks (pas de dernière note rouverte). */
export async function lanceParRappel() {
  if (!android()) return false
  try { return (await (await notifications()).LN.lancement()).rappel === true } catch { return false }
}

/** Appelle fn({ chemin, ligne, brut }) quand l'utilisateur touche un rappel. */
export function ecouterOuverture(fn) {
  ecouteursOuverture.add(fn)
  if (natif() && !ecouteNatifPosee) {
    ecouteNatifPosee = true
    if (android()) {
      notifications().then(({ LN }) => LN.addListener('ouvert', (x) => {
        signalerOuverture({ chemin: x.chemin, ligne: Number(x.ligne) || 1, brut: x.brut })
      })).catch(() => {})
    } else notifications().then(({ LN }) => LN.addListener('localNotificationActionPerformed', (e) => {
      const x = e?.notification?.extra || {}
      signalerOuverture({ chemin: x.chemin, ligne: Number(x.ligne) || 1, brut: x.brut })
    })).catch(() => { /* plugin absent (web) */ })
  }
  if (electron() && !ecouteElectronPosee) {
    ecouteElectronPosee = true
    window.electron.rappels.onOuvrir((o) => signalerOuverture(o))
    window.electron.rappels.enAttente().then((o) => { if (o) signalerOuverture(o) }).catch(() => {})
  }
  if (ouvertureEnAttente) {
    const o = ouvertureEnAttente
    ouvertureEnAttente = null
    setTimeout(() => fn(o), 0)
  }
  return () => ecouteursOuverture.delete(fn)
}

/**
 * Android : le widget Tasks demande « nouvelle tâche », « vue Tasks », de
 * montrer la liste qu'il affiche ou d'y ajouter une ligne.
 * fn('nouvelle' | 'taches' | 'carte' | 'liste', chemin de la liste).
 * Gardé par le plugin jusqu'à la première écoute.
 */
export function ecouterWidget(fn) {
  if (!android()) return () => {}
  let poignee = null
  let fini = false
  moteurAndroid().then((LN) => LN.addListener('widget', (x) => fn(x?.action, x?.chemin || null))).then((p) => {
    if (fini) p.remove(); else poignee = p
  }).catch(() => {})
  return () => { fini = true; poignee?.remove() }
}

// --- Écritures : cocher depuis Tasks, ajout rapide ---

// Deux écritures rapprochées dans la même note (cocher, ajouter) passent l'une
// après l'autre : chacune relit la note que la précédente vient d'écrire.
const ecrituresEnCours = new Map()
function chacunSonTour(chemin, fn) {
  const suite = (ecrituresEnCours.get(chemin) || Promise.resolve()).catch(() => {}).then(fn)
  ecrituresEnCours.set(chemin, suite)
  suite.catch(() => {}).finally(() => { if (ecrituresEnCours.get(chemin) === suite) ecrituresEnCours.delete(chemin) })
  return suite
}

/** Écrit une note par le même chemin que l'éditeur ; lève si l'écriture échoue. */
async function ecrireNote(chemin, contenu) {
  const r = await fileSystem.writeFile(chemin, contenu)
  // Ordinateur : false ; Android (SAF) : null. Le vault de la chaîne lève lui-même.
  if (r === false || (r === null && chemin.startsWith('content://'))) throw new Error('write failed')
}

/**
 * Coche ou décoche une tâche dans sa note (relue juste avant) et l'écrit par
 * le même chemin que l'éditeur. Renvoie { contenu, fait } ou null si la ligne
 * a changé entre-temps. Lève l'erreur d'écriture (casier plein, conflit...).
 */
/** Épingle la note ou retire l'épingle ; renvoie son nouveau texte, ou null si elle est illisible. */
export function epinglerNote(chemin, oui) {
  return chacunSonTour(chemin, async () => {
    const contenu = await lireNote(chemin)
    if (typeof contenu !== 'string') return null
    const nouveau = epingler(contenu, oui)
    if (nouveau !== contenu) await ecrireNote(chemin, nouveau)
    noteEcrite(chemin, nouveau)
    return nouveau
  })
}

export function basculerDansNote(tache) {
  return chacunSonTour(tache.chemin, async () => {
    const contenu = await lireNote(tache.chemin)
    if (typeof contenu !== 'string') return null
    const r = basculerTache(contenu, tache.ligne, jourLocal(Date.now()), tache.brut)
    if (!r) return null
    await ecrireNote(tache.chemin, r.contenu)
    return r
  })
}

// --- Cases cochées sur le widget Android ---
// Le widget coche tout de suite et garde la case en attente ; le passage de
// fond l'écrit dans la note. L'app ouverte avant lui (hors ligne, sans le
// direct) l'écrit elle-même : la page Tasks et la note ouverte suivent.

const ecouteursCoches = new Set()

/** fn(chemin, contenu) : une note vient de changer par une case cochée sur le widget. */
export function ecouterCochesEcrites(fn) {
  ecouteursCoches.add(fn)
  return () => { ecouteursCoches.delete(fn) }
}

/** Coche la tâche si elle est encore ouverte. null si elle n'y est plus ou l'est déjà. */
function cocherDansNote(tache) {
  return chacunSonTour(tache.chemin, async () => {
    const contenu = await lireNote(tache.chemin)
    if (typeof contenu !== 'string') return null
    const r = basculerTache(contenu, tache.ligne, jourLocal(Date.now()), tache.brut)
    if (!r?.fait) return null
    await ecrireNote(tache.chemin, r.contenu)
    return r
  })
}

/** Écrit les cases cochées sur le widget pour ce vault ; renvoie celles qui quittent la file. */
async function ecrireCochesDuWidget(root) {
  let coches
  try {
    coches = JSON.parse((await (await moteurAndroid()).coches())?.coches || '[]')
  } catch {
    return []
  }
  const faites = []
  for (const t of Array.isArray(coches) ? coches : []) {
    if (typeof t?.chemin !== 'string' || !t.chemin.startsWith(root)) continue
    try {
      const r = await cocherDansNote(t)
      faites.push(t)
      if (!r) continue
      noteEcrite(t.chemin, r.contenu)
      ecouteursCoches.forEach((fn) => fn(t.chemin, r.contenu))
    } catch {
      // Note illisible, conflit : retentée à la prochaine relecture.
    }
  }
  return faites
}

/**
 * Une note vient d'être écrite par Lector : ses tâches sont à jour tout de
 * suite dans la page Tasks, sans attendre la relecture du vault (qui suit,
 * pour reprogrammer les rappels).
 */
export function noteEcrite(chemin, contenu) {
  if (!etat.root || !chemin || typeof contenu !== 'string') return
  const r = resumerNote(contenu, chemin)
  const autres = { ...etat.autres }
  const dates = { ...etat.dates }
  if (r.taches.length) {
    autres[chemin] = r.autres
    dates[chemin] = Date.now()
  } else {
    delete autres[chemin]
    delete dates[chemin]
  }
  const chemins = etat.chemins && !etat.chemins.includes(chemin) ? [...etat.chemins, chemin] : etat.chemins
  const autresEpingles = etat.epingles.filter((c) => c !== chemin)
  const epingles = r.epinglee ? [...autresEpingles, chemin] : autresEpingles
  publier({ taches: [...etat.taches.filter((x) => x.chemin !== chemin), ...r.taches], autres, dates, chemins, epingles })
}

/**
 * Inbox.md à la racine : { chemin, avant } (avant = null s'il n'existe pas),
 * ou { chemin: null } s'il faut le créer dans le dossier.
 * Une lecture qui échoue pour une autre raison que l'absence lève : on
 * n'écrase jamais une Inbox qu'on n'a pas pu lire.
 */
async function lireInbox(root) {
  if (root === 'cloud://') {
    const chaine = await import('./chaineWeb')
    const vault = await chaine.vaultWebChaine()
    try {
      return { chemin: cheminDans(root, NOM_INBOX), avant: await vault.lireTexte(NOM_INBOX) }
    } catch (err) {
      if ((err?.status === 404 && err.code === 'DOC_UNKNOWN') || err?.status === 410) return { chemin: cheminDans(root, NOM_INBOX), avant: null }
      await chaine.traiterErreurChaine(err)
      throw err
    }
  }
  if (fileSystem.isElectron() && !root.includes('://')) {
    const chemin = cheminDans(root, NOM_INBOX)
    return { chemin, avant: await window.electron.readFileSilent(chemin) }
  }
  // Navigateur, Android (SAF), iCloud : l'adresse d'un fichier vient de la liste du dossier.
  const liste = await fileSystem.listDirectoryFiles(root)
  // Liste illisible (réseau) : ne pas créer une seconde boîte de réception.
  if (liste === null) throw new Error('offline')
  const trouve = (liste || []).find((n) => !n.isDirectory && n.name === NOM_INBOX)
  if (!trouve) return { chemin: null, avant: null }
  const avant = await lireNote(trouve.path)
  if (typeof avant !== 'string') throw new Error('read failed')
  return { chemin: trouve.path, avant }
}

/**
 * Ajoute « - [ ] texte » (avec ⏰ ou 📅) à Inbox.md à la racine du vault,
 * créé s'il n'existe pas. Renvoie { chemin, contenu }.
 */
export async function ajouterTache(root, texte, quand = {}) {
  const ligne = ligneTache(texte, quand)
  if (!ligne || !root) return null
  const { chemin, avant } = await lireInbox(root)
  const contenu = ajouterAInbox(avant, ligne)
  if (chemin) {
    await ecrireNote(chemin, contenu)
    return { chemin, contenu }
  }
  const r = await fileSystem.createNewFile(root, NOM_INBOX, contenu)
  if (!r?.uri) throw new Error('create failed')
  return { chemin: r.uri, contenu }
}

// --- Listes de la page Tasks ---

/**
 * Ajoute « - [ ] texte » à la fin de la note `chemin` (une liste, l'Inbox).
 * Renvoie { chemin, contenu }. Lève si la note ne se lit pas ou ne s'écrit pas.
 */
export function ajouterALaNote(chemin, texte, quand = {}) {
  const ligne = ligneTache(texte, quand)
  if (!ligne || !chemin) return Promise.resolve(null)
  return chacunSonTour(chemin, async () => {
    const avant = await lireNote(chemin)
    if (typeof avant !== 'string') throw new Error('read failed')
    const contenu = ajouterALaListe(avant, ligne, nomDeNote(chemin))
    await ecrireNote(chemin, contenu)
    return { chemin, contenu }
  })
}

/**
 * Crée la note d'une nouvelle liste, avec son titre : dans le dossier Lists du
 * vault de la chaîne, sinon à la racine du dossier. Une note du même nom déjà
 * là n'est jamais écrasée : c'est elle qui devient la liste.
 * Renvoie { chemin, contenu, creee }, ou null si le nom est vide.
 */
export async function creerListe(root, nom) {
  const fichier = fichierDeListe(nom)
  if (!fichier || !root) return null
  const contenu = `# ${fichier.replace(/\.md$/, '')}\n\n`
  if (root === 'cloud://') {
    const relatif = `${DOSSIER_LISTES}/${fichier}`
    const chemin = cheminDans(root, relatif)
    const chaine = await import('./chaineWeb')
    const vault = await chaine.vaultWebChaine()
    try {
      return { chemin, contenu: await vault.lireTexte(relatif), creee: false }
    } catch (err) {
      if (!((err?.status === 404 && err.code === 'DOC_UNKNOWN') || err?.status === 410)) {
        await chaine.traiterErreurChaine(err)
        throw err
      }
    }
    await ecrireNote(chemin, contenu)
    return { chemin, contenu, creee: true }
  }
  const liste = await fileSystem.listDirectoryFiles(root)
  if (liste === null) throw new Error('offline')
  const trouve = (liste || []).find((n) => !n.isDirectory && n.name === fichier)
  if (trouve) {
    const avant = await lireNote(trouve.path)
    return { chemin: trouve.path, contenu: typeof avant === 'string' ? avant : '', creee: false }
  }
  const r = await fileSystem.createNewFile(root, fichier, contenu)
  if (!r?.uri) throw new Error('create failed')
  return { chemin: r.uri, contenu, creee: true }
}

// Une liste sans tâche ne se reconnaît pas à son contenu : celles créées sur
// cet appareil sont retenues ici, le temps de recevoir leur première ligne.

/** Chemins des listes créées ici qui attendent leur première tâche. */
export function listesVides() {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_LISTES_VIDES) || '[]')
    return Array.isArray(v) ? v.filter((c) => typeof c === 'string') : []
  } catch { return [] }
}

function garderListesVides(liste) {
  try { localStorage.setItem(CLE_LISTES_VIDES, JSON.stringify(liste.slice(-30))) } catch { /* stockage plein ou coupé */ }
  return liste
}

export function retenirListeVide(chemin) {
  return garderListesVides([...listesVides().filter((c) => c !== chemin), chemin])
}

export function oublierListesVides(chemins) {
  const retirer = new Set(chemins)
  return garderListesVides(listesVides().filter((c) => !retirer.has(c)))
}
