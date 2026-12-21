// Tâches et rappels écrits dans les notes, en Markdown lisible sans Lector.
//
// Syntaxe (compatible Obsidian, plugins Tasks et Reminder) :
//   - [ ] Call the bank ⏰ 2026-11-03 14:30     rappel à 14 h 30
//   - [ ] Pay rent 📅 2026-11-05                échéance, rappel à 9 h ce jour-là
//   - [x] Send the form ✅ 2026-11-02           faite le 2 novembre
//
// Les dates sont des heures « murales » : 14:30 veut dire 14 h 30 là où se
// trouve l'appareil, comme dans Obsidian. Aucun fuseau n'est écrit dans le
// fichier, et chaque appareil programme ses notifications lui-même.
//
// Module pur : ni DOM, ni réseau, ni fichier. Testé par taches.test.mjs.

import { estEpinglee } from '../../utils/entete.js'

/** Heure du rappel d'une échéance sans heure (📅). */
export const HEURE_ECHEANCE = 9

// Préfixe de liste (citation et callout compris), case, puis au moins un caractère.
const LIGNE_TACHE = /^((?:[ \t]*>[ \t]?)*[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[)([ xX])(\][ \t]+)(\S.*)$/
// L'heure est prise large (« 25:00 », « 9:5 ») pour qu'une heure fausse annule le rappel au lieu de tomber sur 9 h.
const RAPPEL = /⏰️?[ \t]*(\d{4})-(\d{2})-(\d{2})(?:[ \tT]+(\d+):(\d+))?(?![\d:])/u
const ECHEANCE = /📅️?[ \t]*(\d{4})-(\d{2})-(\d{2})(?!\d)/u
const FAITE = /✅️?[ \t]*(\d{4})-(\d{2})-(\d{2})(?!\d)/u
const FAITE_PARTOUT = /[ \t]*✅️?[ \t]*\d{4}-\d{2}-\d{2}(?!\d)/gu
// Champs retirés du titre affiché (les autres emojis de Tasks restent visibles).
const CHAMPS = /[ \t]*(?:⏰️?[ \t]*\d{4}-\d{2}-\d{2}(?:[ \tT]+\d+:\d+)?|📅️?[ \t]*\d{4}-\d{2}-\d{2}|✅️?[ \t]*\d{4}-\d{2}-\d{2})(?![\d:])/gu
// Identifiant de bloc d'Obsidian en fin de ligne : la date de fin se place avant.
const ID_BLOC = /([ \t]+\^[A-Za-z0-9-]+)$/

const DEBUT_GENERE = '<!-- lector-generated -->'
const FIN_GENERE = '<!-- /lector-generated -->'

const deux = (n) => String(n).padStart(2, '0')

/** 'AAAA-MM-JJ' du jour local de `date`. */
export function jourLocal(date) {
  const d = date instanceof Date ? date : new Date(date)
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
}

/** 'AAAA-MM-JJ' n jours après `jour` (calendrier local, sans souci d'heure d'été). */
export function ajouterJours(jour, n) {
  const [a, m, j] = jour.split('-').map(Number)
  return jourLocal(new Date(a, m - 1, j + n, 12))
}

function dateValide(a, m, j) {
  if (m < 1 || m > 12 || j < 1 || j > 31) return false
  const d = new Date(a, m - 1, j, 12)
  return d.getFullYear() === a && d.getMonth() === m - 1 && d.getDate() === j
}

/**
 * Instant (ms) de l'heure murale a-m-j h:min dans le fuseau de l'appareil, ou
 * null si la date n'existe pas. Une heure sautée au passage à l'heure d'été
 * (2:30 un dimanche de mars) tombe juste après le saut, comme le fait Date.
 */
export function instantLocal(a, m, j, h = 0, min = 0) {
  if (!dateValide(a, m, j) || h < 0 || h > 23 || min < 0 || min > 59) return null
  return new Date(a, m - 1, j, h, min, 0, 0).getTime()
}

function lireJour(match) {
  if (!match) return null
  const [a, m, j] = [Number(match[1]), Number(match[2]), Number(match[3])]
  return dateValide(a, m, j) ? `${match[1]}-${match[2]}-${match[3]}` : null
}

/**
 * Le texte d'une tâche sans sa syntaxe Markdown en ligne : gras, italique,
 * barré, code, liens et liens entre notes. C'est ce texte qu'on affiche sur
 * une carte, dans une notification ou dans le widget.
 */
export function texteLisible(texte) {
  return String(texte ?? '')
    .replace(/!?\[([^\]]*)\]\((?:[^()]|\([^)]*\))*\)/g, '$1')
    .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, '$2')
    .replace(/(?<![\w*])\*(?=\S)([^*]+?)(?<=\S)\*(?![\w*])/g, '$1')
    .replace(/(?<![\w_])_(?=\S)([^_]+?)(?<=\S)_(?![\w_])/g, '$1')
    .replace(/~~(?=\S)(.+?)(?<=\S)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Analyse une ligne ; null si ce n'est pas une tâche. */
export function analyserLigne(ligne) {
  const brut = ligne.endsWith('\r') ? ligne.slice(0, -1) : ligne
  const m = LIGNE_TACHE.exec(brut)
  if (!m) return null
  const reste = m[4]
  const fait = m[2] !== ' '

  let rappel = null
  let heure = null
  let jourRappel = null
  const r = RAPPEL.exec(reste)
  if (r) {
    const [a, mo, j] = [Number(r[1]), Number(r[2]), Number(r[3])]
    const avecHeure = r[4] !== undefined
    const heureLisible = !avecHeure || (r[4].length <= 2 && r[5].length === 2)
    const h = avecHeure ? Number(r[4]) : HEURE_ECHEANCE
    const mi = avecHeure ? Number(r[5]) : 0
    rappel = heureLisible ? instantLocal(a, mo, j, h, mi) : null
    if (rappel !== null) {
      heure = `${deux(h)}:${deux(mi)}`
      jourRappel = lireJour(r)
    }
  }
  const echeance = lireJour(ECHEANCE.exec(reste))
  if (rappel === null && echeance) {
    const [a, mo, j] = echeance.split('-').map(Number)
    rappel = instantLocal(a, mo, j, HEURE_ECHEANCE, 0)
  }
  const texte = reste.replace(CHAMPS, '').replace(ID_BLOC, '').trim()

  return {
    brut,
    fait,
    texte: texteLisible(texte) || texte || reste.trim(),
    rappel,                         // ms, ou null
    heure,                          // 'HH:mm' si ⏰ valide, sinon null
    jour: jourRappel || echeance,   // jour qui classe la tâche dans Today
    echeance,
    faitLe: lireJour(FAITE.exec(reste)),
  }
}

// Lignes qui ne pèsent pas contre une liste : titres et filets de séparation.
const TITRE_OU_FILET = /^[ \t]*(?:#{1,6}(?:[ \t]|$)|(?:[-*_][ \t]*){3,}$)/

/**
 * Une note vue par la page Tasks : { taches, autres, epinglee }. `taches` :
 * voir analyserNote. `autres` : le nombre de lignes de texte qui ne sont pas
 * des tâches (lignes vides, titres, filets, en-tête YAML et bloc
 * lector-generated non comptés ; une ligne de code compte). `epinglee` : la
 * propriété `pinned` de son en-tête (utils/entete.js).
 */
export function resumerNote(contenu, chemin = '') {
  const lignes = String(contenu ?? '').split('\n')
  const taches = []
  let autres = 0
  let clotureCode = null
  let dansGenere = false
  let enTete = lignes[0]?.replace(/\r$/, '') === '---'
  for (let i = 0; i < lignes.length; i++) {
    const ligne = lignes[i].replace(/\r$/, '')
    if (enTete) {
      if (i > 0 && (ligne === '---' || ligne === '...')) enTete = false
      continue
    }
    if (dansGenere) {
      if (ligne.includes(FIN_GENERE)) dansGenere = false
      continue
    }
    if (clotureCode === null && ligne.includes(DEBUT_GENERE)) {
      dansGenere = !ligne.includes(FIN_GENERE)
      continue
    }
    const cloture = /^[ \t]*(?:>[ \t]?)*[ \t]*(`{3,}|~{3,})/.exec(ligne)
    if (cloture) {
      const marque = cloture[1]
      if (clotureCode === null) clotureCode = marque
      else if (marque[0] === clotureCode[0] && marque.length >= clotureCode.length) clotureCode = null
      continue
    }
    if (clotureCode !== null) {
      if (ligne.trim()) autres++
      continue
    }
    const t = analyserLigne(ligne)
    if (t) taches.push({ chemin, ligne: i + 1, ...t })
    else if (ligne.trim() && !TITRE_OU_FILET.test(ligne)) autres++
  }
  return { taches, autres, epinglee: estEpinglee(contenu) }
}

/**
 * Toutes les tâches d'une note : [{ chemin, ligne (1 = première ligne du fichier), ... }].
 * Ignore le bloc de code (``` et ~~~), l'en-tête YAML et le bloc lector-generated.
 */
export function analyserNote(contenu, chemin = '') {
  return resumerNote(contenu, chemin).taches
}

/**
 * Vrai pour une note faite surtout de cases à cocher (au moins une tâche, et
 * pas plus de lignes de texte que de tâches) : la page Tasks en fait une liste.
 */
export function estListe(nbTaches, autres) {
  return nbTaches > 0 && nbTaches >= autres
}

/** Sans changement depuis 60 jours, une liste passe sous « Older lists ». */
export const LISTE_ANCIENNE_MS = 60 * 24 * 3600 * 1000

/**
 * Les listes de la page Tasks, une carte par note :
 * [{ chemin, nom, inbox, ouvertes, faites, total, date, ancienne }].
 * - une note surtout faite de cases (estListe), où qu'elle soit rangée, tant
 *   qu'il lui reste une tâche ouverte ou une tâche cochée aujourd'hui ;
 * - la note Inbox, toujours, en premier (chemin null tant qu'elle n'a pas de
 *   tâche) : celle du chemin `inbox` s'il est donné (racine du vault), sinon
 *   la note nommée Inbox la plus proche de la racine ;
 * - `vides` : les listes créées sur cet appareil qui n'ont pas encore de tâche ;
 * - `garder` : les listes qui gardent leur carte même finies (celle qu'on vient
 *   de demander pour y ajouter une ligne).
 * `ouvertes` et `faites` (cochées aujourd'hui, pour pouvoir les décocher) sont
 * dans l'ordre de la note. `dates` : dernier changement de chaque note (ms),
 * quand il est connu ; `ancienne` marque une liste qui n'a pas bougé depuis
 * 60 jours. Tri : Inbox, les listes vivantes de la plus récente à la plus
 * vieille (par nom sans date), puis les anciennes.
 */
export function vueListes(taches, { autres = {}, vides = [], garder = [], inbox: cheminInbox = null, dates = {}, maintenant = Date.now() } = {}) {
  const aujourdhui = jourLocal(maintenant)
  const parNote = new Map()
  for (const t of taches) {
    if (!parNote.has(t.chemin)) parNote.set(t.chemin, [])
    parNote.get(t.chemin).push(t)
  }
  const estInbox = cheminInbox
    ? (chemin) => chemin === cheminInbox
    : (chemin) => nomDeNote(chemin).toLowerCase() === 'inbox'
  const profondeur = (chemin) => chemin.split('/').length
  const avant = (a, b) => profondeur(a) - profondeur(b) || (a < b ? -1 : 1)
  const cartes = []
  let inbox = null
  for (const [chemin, liste] of parNote) {
    const boite = estInbox(chemin)
    if (!boite && !estListe(liste.length, autres[chemin] ?? Infinity)) continue
    liste.sort((a, b) => a.ligne - b.ligne)
    const ouvertes = liste.filter((t) => !t.fait)
    const faites = liste.filter((t) => t.fait && t.faitLe === aujourdhui)
    // Une liste finie (tout coché avant aujourd'hui) n'a plus rien à montrer,
    // sauf celle qu'on vient de demander pour y ajouter une ligne.
    if (!boite && !ouvertes.length && !faites.length && !garder.includes(chemin)) continue
    const date = typeof dates[chemin] === 'number' && Number.isFinite(dates[chemin]) ? dates[chemin] : null
    const carte = {
      chemin,
      nom: nomDeNote(chemin),
      inbox: false,
      ouvertes,
      faites,
      total: liste.length,
      date,
      ancienne: !boite && date !== null && !faites.length && maintenant - date > LISTE_ANCIENNE_MS,
    }
    // Une seule Inbox : la plus proche de la racine, les autres restent des listes.
    if (boite && (!inbox || avant(chemin, inbox.chemin) < 0)) inbox = carte
    cartes.push(carte)
  }
  for (const chemin of vides) {
    if (parNote.has(chemin) || cartes.some((c) => c.chemin === chemin)) continue
    const carte = { chemin, nom: nomDeNote(chemin), inbox: false, ouvertes: [], faites: [], total: 0, date: null, ancienne: false }
    if (estInbox(chemin) && !inbox) inbox = carte
    cartes.push(carte)
  }
  if (inbox) {
    inbox.inbox = true
    inbox.ancienne = false
  } else cartes.push({ chemin: null, nom: 'Inbox', inbox: true, ouvertes: [], faites: [], total: 0, date: null, ancienne: false })
  const noms = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
  const recence = (a, b) => (a.date !== null && b.date !== null ? b.date - a.date : 0)
  return cartes.sort((a, b) => (b.inbox - a.inbox) || (a.ancienne - b.ancienne) || recence(a, b)
    || noms.compare(a.nom, b.nom) || ((a.chemin || '') < (b.chemin || '') ? -1 : 1))
}

/**
 * Coche ou décoche la tâche de la ligne `ligne` (1 = première ligne).
 * Cocher ajoute « ✅ AAAA-MM-JJ » (comme le plugin Tasks), décocher le retire.
 * `attendu` : texte de la ligne vu par l'interface. Si le fichier a bougé entre
 * temps, la ligne est cherchée ailleurs ; introuvable ou en double, rien n'est
 * changé (null). Le reste du fichier, fins de ligne comprises, ne bouge pas.
 * Renvoie { contenu, fait, ligne } ou null.
 */
export function basculerTache(contenu, ligne, aujourdhui, attendu) {
  const lignes = String(contenu ?? '').split('\n')
  let i = ligne - 1
  const propre = (k) => lignes[k]?.replace(/\r$/, '')
  if (attendu !== undefined && propre(i) !== attendu) {
    const trouves = []
    lignes.forEach((_, k) => { if (propre(k) === attendu) trouves.push(k) })
    if (trouves.length !== 1) return null
    i = trouves[0]
  }
  if (i < 0 || i >= lignes.length) return null
  const fin = lignes[i].endsWith('\r') ? '\r' : ''
  const brut = propre(i)
  const m = LIGNE_TACHE.exec(brut)
  if (!m) return null
  // Une tâche dans un bloc de code n'est pas une tâche.
  if (!analyserNote(contenu).some((t) => t.ligne === i + 1)) return null

  let nouvelle
  const fait = m[2] === ' '
  if (fait) {
    let reste = m[4].replace(FAITE_PARTOUT, '')
    const id = ID_BLOC.exec(reste)
    const date = `✅ ${aujourdhui}`
    reste = id ? `${reste.slice(0, id.index).trimEnd()} ${date}${id[1]}` : `${reste.trimEnd()} ${date}`
    nouvelle = `${m[1]}x${m[3]}${reste}`
  } else {
    nouvelle = `${m[1]} ${m[3]}${m[4].replace(FAITE_PARTOUT, '').trimEnd()}`
  }
  lignes[i] = nouvelle + fin
  return { contenu: lignes.join('\n'), fait, ligne: i + 1 }
}

/**
 * Vue Today : tâches ouvertes en retard, du jour et des 7 jours suivants,
 * plus celles cochées aujourd'hui (pour pouvoir les décocher).
 * Tri : instant du rappel, puis note, puis ligne.
 */
export function vueAujourdhui(taches, maintenant = Date.now()) {
  const aujourdhui = jourLocal(maintenant)
  const limite = ajouterJours(aujourdhui, 7)
  const enRetard = []
  const duJour = []
  const aVenir = []
  for (const t of taches) {
    if (!t.jour) continue
    if (t.fait) {
      if (t.faitLe === aujourdhui && t.jour <= limite) duJour.push(t)
      continue
    }
    if (t.jour < aujourdhui) enRetard.push(t)
    else if (t.jour === aujourdhui) duJour.push(t)
    else if (t.jour <= limite) aVenir.push(t)
  }
  const ordre = (a, b) => (a.fait - b.fait)
    || ((a.rappel ?? 0) - (b.rappel ?? 0))
    || (a.chemin < b.chemin ? -1 : a.chemin > b.chemin ? 1 : 0)
    || (a.ligne - b.ligne)
  return { enRetard: enRetard.sort(ordre), aujourdhui: duJour.sort(ordre), aVenir: aVenir.sort(ordre) }
}

/** Entier positif 31 bits stable (FNV-1a), pour l'identifiant d'une notification. */
export function empreinte31(texte) {
  let h = 0x811c9dc5
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 1) || 1
}

/**
 * Rappels à confier au système : tâches ouvertes dont l'heure est à venir,
 * les `max` plus proches (iOS en garde 64 au plus).
 * [{ id, quand (ms), titre, note, chemin, ligne, brut }]
 */
export function rappelsAProgrammer(taches, maintenant = Date.now(), max = 50) {
  const vus = new Set()
  return taches
    .filter((t) => !t.fait && t.rappel !== null && t.rappel > maintenant)
    .sort((a, b) => a.rappel - b.rappel || (a.chemin < b.chemin ? -1 : 1) || a.ligne - b.ligne)
    .map((t) => {
      let id = empreinte31(`${t.chemin}\n${t.brut}\n${t.rappel}`)
      while (vus.has(id)) id = (id % 0x7ffffffe) + 1
      vus.add(id)
      return { id, quand: t.rappel, titre: t.texte, note: nomDeNote(t.chemin), chemin: t.chemin, ligne: t.ligne, brut: t.brut }
    })
    .slice(0, max)
}

/**
 * Rappels confiés au moteur natif d'Android (Rappels.java) : toutes les tâches
 * ouvertes à venir, et celles des dernières 24 h (arrivées en retard, ou dont
 * la notification affichée doit rester). `local` : l'heure murale, pour que le
 * téléphone suive un changement de fuseau sans relire les notes.
 */
export function rappelsNatifs(taches, maintenant = Date.now(), max = 400) {
  const liste = rappelsAProgrammer(taches, maintenant - 24 * 3600 * 1000, max)
  return liste.map((r) => {
    const d = new Date(r.quand)
    return { ...r, local: `${jourLocal(d)}T${deux(d.getHours())}:${deux(d.getMinutes())}` }
  })
}

/**
 * Tâches du widget Android (TachesWidget.java) : ouvertes, en retard ou dans
 * les 14 jours. Le widget classe lui-même par jour, pour rester juste après
 * minuit sans relire les notes. [{ titre, note, chemin, ligne, brut, jour, heure }]
 */
export function tachesWidget(taches, maintenant = Date.now(), max = 60) {
  const limite = ajouterJours(jourLocal(maintenant), 14)
  return taches
    .filter((t) => !t.fait && t.jour && t.jour <= limite)
    .sort((a, b) => (a.jour < b.jour ? -1 : a.jour > b.jour ? 1 : 0)
      || ((a.rappel ?? 0) - (b.rappel ?? 0))
      || (a.chemin < b.chemin ? -1 : a.chemin > b.chemin ? 1 : 0)
      || (a.ligne - b.ligne))
    .slice(0, max)
    .map((t) => ({ titre: t.texte, note: nomDeNote(t.chemin), chemin: t.chemin, ligne: t.ligne, brut: t.brut, jour: t.jour, heure: t.heure }))
}

/**
 * Listes proposées au widget Android (TachesWidget.java), qui en affiche une
 * au choix : l'Inbox puis chaque liste de la page Tasks, avec ses tâches
 * ouvertes dans l'ordre de la note.
 * [{ cle, nom, taches: [{ titre, chemin, ligne, brut, jour, heure }] }]
 * `cle` : le chemin de la note (celui de l'Inbox même avant sa création).
 */
export function listesWidget(taches, { autres = {}, dates = {}, inbox = null, maintenant = Date.now(), maxListes = 30, maxTaches = 40 } = {}) {
  return vueListes(taches, { autres, dates, inbox, maintenant })
    .slice(0, maxListes)
    .map((c) => ({
      cle: c.chemin || inbox || 'inbox',
      nom: c.nom,
      taches: c.ouvertes.slice(0, maxTaches)
        .map((t) => ({ titre: t.texte, chemin: t.chemin, ligne: t.ligne, brut: t.brut, jour: t.jour, heure: t.heure })),
    }))
}

/** Nom affiché d'une note : dernier segment du chemin, sans .md. */
export function nomDeNote(chemin) {
  let c = String(chemin || '')
  try { c = decodeURIComponent(c) } catch { /* chemin déjà lisible */ }
  return (c.split(/[/\\:]/).pop() || '').replace(/\.(md|markdown)$/i, '')
}

/**
 * Ligne d'une nouvelle tâche. Date et heure : ⏰ ; date seule : 📅 (rappel à 9 h).
 * Le texte tient sur une ligne.
 */
export function ligneTache(texte, { date, heure } = {}) {
  const propre = String(texte || '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!propre) return null
  let ligne = `- [ ] ${propre}`
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    ligne += heure && /^\d{2}:\d{2}$/.test(heure) ? ` ⏰ ${date} ${heure}` : ` 📅 ${date}`
  }
  return ligne
}

/**
 * Contenu d'une liste après ajout de `ligne` : créée avec son titre si elle
 * n'existe pas, sinon la ligne s'ajoute à la fin du texte (avant un bloc
 * lector-generated).
 */
export function ajouterALaListe(existant, ligne, titre = 'Inbox') {
  if (existant == null || existant === '') return `# ${titre}\n\n${ligne}\n`
  const crlf = existant.includes('\r\n')
  const nl = crlf ? '\r\n' : '\n'
  const debut = existant.indexOf(DEBUT_GENERE)
  const avant = debut === -1 ? existant : existant.slice(0, debut)
  const apres = debut === -1 ? '' : existant.slice(debut)
  const corps = avant.replace(/[\r\n]+$/, '')
  // Sous un titre, une ligne vide avant la première tâche.
  const saut = /(?:^|\n)[ \t]*#{1,6}[ \t][^\n]*$/.test(corps) ? nl + nl : nl
  return `${corps}${saut}${ligne}${nl}${apres ? nl + apres : ''}`
}

/** Contenu de Inbox.md après ajout de `ligne` (voir ajouterALaListe). */
export function ajouterAInbox(existant, ligne) {
  return ajouterALaListe(existant, ligne, 'Inbox')
}

/**
 * Nom de fichier d'une nouvelle liste, ou null si le nom est vide : une ligne,
 * sans caractère interdit dans un nom de fichier, « .md » au bout.
 */
export function fichierDeListe(nom) {
  const propre = String(nom || '').replace(/[\r\n]+/g, ' ').replace(/[/\\?%*:|"<>#^[\]]/g, '-').replace(/\s+/g, ' ').trim().replace(/^\.+/, '')
  const sans = propre.replace(/\.(md|markdown)$/i, '').trim()
  return sans ? `${sans}.md` : null
}
