// Chaîne de sync dans le navigateur et dans la vue web mobile (docs/CHAINE.md § 6.5, 9 et 10).
//
// Le web peut créer une chaîne ou en rejoindre une. Après preparer(S), des clés
// WebCrypto NON EXPORTABLES sont rangées dans IndexedDB (base « lector-chaine »),
// avec l'identifiant et la preuve. Un script qui tournerait sur la page pourrait
// utiliser les clés sur place, pas emporter S.
//
// Exception, et seulement pour une chaîne créée ici : tant que l'utilisateur n'a
// pas gardé ses 12 mots, ils restent dans la même base, chiffrés par une clé AES
// non exportable (motsAGarder). Gardés, ils sont effacés (motsGardes).
//
// La création ne demande pas de réseau : le casier est créé sur le relais au
// premier appel qui aboutit (champ aCreer, assurerCasier).
//
// Un seul VaultWebChaine par session, pour que l'empreinte du bloc lu serve de
// base à l'écriture (412 si le document a changé ailleurs entre-temps).

import { ErreurChaine, estChaineInconnue, estLectureLimitee } from './chaine/client.js'
import { clientDe, lireSaisie, nouvelleChaine, preparer } from './chaine/service.js'
import { VaultWebChaine, construireArbre } from './chaine/web-vault.js'
import { effacerDonneesLocales } from './effacementLocal.js'
import { fileDAttente } from './chaine/attente.js'
import { activerDirect, arreterDirectNatif } from './directNatif'
import { copieHorsLigne, oublierCopies } from './chaine/copie.js'

// Même origine dans un navigateur ; l'app mobile sert ses pages en local et parle au serveur public.
const NATIF = typeof window !== 'undefined' && (!!window.Capacitor?.isNativePlatform?.() || !!window.LectorFond)
export const SERVER = !NATIF && typeof location !== 'undefined' && /^https?:$/.test(location.protocol)
  ? `${location.protocol}//${location.host}`
  : (typeof __RELAIS__ === 'string' ? __RELAIS__ : 'https://lector.dockerbop.fr')

// Notes gardées hors ligne : envoyées au retour du réseau, au démarrage, et
// toutes les 30 s tant qu'il en reste (navigator.onLine se trompe parfois).
let surveillance = null
function surveillerReseau(vault) {
  if (typeof window === 'undefined') return
  if (surveillance) { window.removeEventListener('online', surveillance.envoyer); clearInterval(surveillance.minuteur) }
  const envoyer = () => { vault.envoyerEnAttente().catch(() => {}) }
  surveillance = { envoyer, minuteur: setInterval(envoyer, 30_000) }
  window.addEventListener('online', envoyer)
  // Au démarrage, on retente aussi les notes refusées faute de place (place libérée ailleurs ?).
  vault.envoyerEnAttente({ refus: true }).catch(() => {})
}

/**
 * Événement window : un autre appareil a écrit ou supprimé un document
 * (detail.docId). La note ouverte, la barre latérale et Today se relisent.
 */
export const EVENEMENT_CHANGEMENT = 'lector-chaine-change'

/** Événement window : cette page vient d'écrire une note du casier (detail.chemin, « cloud://… »). */
export const EVENEMENT_ECRITURE = 'lector-chaine-ecrite'

function annoncer(docId) {
  window.dispatchEvent(new CustomEvent(EVENEMENT_CHANGEMENT, { detail: { docId } }))
}

// Direct : le flux du casier (docs/CHAINE.md § 7), comme sur l'ordinateur. Le
// téléphone en veille ou une coupure font manquer des événements : au retour
// au premier plan et du réseau, le manifeste est comparé au précédent.
let direct = null
function arreterDirect() {
  if (!direct) return
  direct.arret.abort()
  window.removeEventListener('online', direct.rattraper)
  document.removeEventListener('visibilitychange', direct.auPremierPlan)
  direct = null
}

function suivreLeDirect(vault) {
  if (typeof window === 'undefined') return
  arreterDirect()
  const arret = new AbortController()
  const rattraper = () => {
    vault.changementsManques().then((ids) => ids.forEach(annoncer)).catch(() => {})
  }
  const auPremierPlan = () => { if (document.visibilityState === 'visible') rattraper() }
  direct = { arret, rattraper, auPremierPlan }
  window.addEventListener('online', rattraper)
  document.addEventListener('visibilitychange', auPremierPlan)
  vault.client.flux((evt) => {
    if (!evt?.docId) return
    vault.oublierVersion(evt.docId)
    annoncer(evt.docId)
  }, { signal: arret.signal, onErreur: (err) => { traiterErreurChaine(err) } }).catch(() => {})
}

// Identifiant de cette page, pour ne pas recevoir l'écho de ses propres écritures.
// Le passage de fond d'Android porte celui du service qui écoute le flux.
const APPAREIL = globalThis.LectorFond?.appareil?.() || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : null)

const BASE = 'lector-chaine'
const MAGASIN = 'cles'
const ENTREE = 'courante'
const VERSION_ENTREE = 2

/** Événement window : les 12 mots viennent d'être gardés. */
export const EVENEMENT_CLE = 'lector-cle-gardee'

/** Événement window : l'interface doit ouvrir l'écran de la chaîne (detail.code : CHAIN_UNKNOWN, NO_CHAIN, CHAIN_READ_LIMITED). */
export const EVENEMENT_CHAINE = 'lector-chaine-requise'

// --- IndexedDB ---

function ouvrir() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(BASE, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(MAGASIN)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function transaction(mode, fn) {
  const db = await ouvrir()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(MAGASIN, mode)
      const req = fn(tx.objectStore(MAGASIN))
      tx.oncomplete = () => resolve(req?.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

let cache // undefined = pas encore lu, null = aucune clé
let session = null // { chainId, vault }

/**
 * { id, preuve, cleEnc, cleMac } ou null. Une entrée d'une version précédente
 * (liée à un compte) est effacée : elle ne correspond à aucun casier actuel.
 */
export async function clesWeb() {
  if (cache !== undefined) return cache
  let entree = null
  try {
    entree = await transaction('readonly', (s) => s.get(ENTREE))
  } catch {
    entree = null
  }
  if (entree && entree.version !== VERSION_ENTREE) {
    await oublierCles()
    entree = null
  }
  cache = entree?.chainId && entree.cleEnc && entree.cleMac
    ? { id: entree.chainId, preuve: entree.preuve, cleEnc: entree.cleEnc, cleMac: entree.cleMac, aCreer: entree.aCreer === true }
    : null
  return cache
}

/** Vrai si ce navigateur a une chaîne. */
export async function aUneChaine() {
  return !!(await clesWeb())
}

const entreeDe = (cles, aCreer) => ({
  version: VERSION_ENTREE,
  chainId: cles.id,
  preuve: cles.preuve,
  cleEnc: cles.cleEnc,
  cleMac: cles.cleMac,
  ...(aCreer ? { aCreer: true } : {}),
})

async function enregistrer(cles, { aCreer = false, mots = null } = {}) {
  // CryptoKey est clonable dans IndexedDB ; elle reste non exportable.
  // Une seule transaction : jamais une chaîne créée ici sans ses mots à garder.
  await transaction('readwrite', (s) => {
    if (mots) s.put(mots, MOTS)
    else s.delete(MOTS)
    return s.put(entreeDe(cles, aCreer), ENTREE)
  })
  cache = { id: cles.id, preuve: cles.preuve, cleEnc: cles.cleEnc, cleMac: cles.cleMac, aCreer }
  session = null
}

// --- Les 12 mots d'une chaîne créée ici, jusqu'à ce qu'ils soient gardés ---

const MOTS = 'mots'

async function chiffrerMots(mots, chainId) {
  const cle = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const bloc = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cle, new TextEncoder().encode(mots.join(' ')))
  return { chainId, cle, iv, bloc }
}

/** Les 12 mots pas encore gardés de la chaîne courante (tableau), ou null. */
export async function motsAGarder() {
  const cles = await clesWeb()
  if (!cles) return null
  try {
    const e = await transaction('readonly', (s) => s.get(MOTS))
    if (!e || e.chainId !== cles.id) return null
    const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: e.iv }, e.cle, e.bloc)
    return new TextDecoder().decode(clair).split(' ')
  } catch {
    return null
  }
}

/** Les mots sont dans le gestionnaire, copiés ou écrits : cet appareil les oublie. */
export async function motsGardes() {
  try { await transaction('readwrite', (s) => s.delete(MOTS)) } catch { /* rien à oublier */ }
  try { window.dispatchEvent(new CustomEvent(EVENEMENT_CLE)) } catch { /* hors navigateur */ }
}

async function oublierCles() {
  cache = null
  if (session) session.vault.copie = null // un remplissage en cours s'arrête là
  session = null
  arreterDirect()
  arreterDirectNatif()
  try { await transaction('readwrite', (s) => { s.delete(MOTS); return s.delete(ENTREE) }) } catch { /* rien à effacer */ }
  try { await oublierCopies() } catch { /* rien à effacer */ }
}

// Chaîne créée sans réseau : le casier doit exister avant tout autre appel,
// sinon le relais répondrait CHAIN_UNKNOWN et les clés seraient oubliées.
// Idempotent côté relais (même identifiant, même preuve).
let creation = null
function assurerCasier(cles) {
  if (!cles.aCreer) return Promise.resolve()
  if (!creation) {
    creation = (async () => {
      try {
        await clientDe(cles, { serverUrl: SERVER, deviceId: APPAREIL }).creer()
      } catch (err) {
        // Refus du relais (limite de créations, plein) : comme hors ligne, les
        // notes attendent sur l'appareil et l'on réessaie.
        throw err instanceof TypeError ? err : new TypeError(err?.code || 'CHAIN_CREATE_FAILED')
      }
      cles.aCreer = false
      if (cache?.id === cles.id) {
        cache.aCreer = false
        await transaction('readwrite', (s) => s.put(entreeDe(cles, false), ENTREE)).catch(() => {})
        activerDirect({ chainId: cles.id, preuve: cles.preuve, serveur: SERVER })
      }
    })().finally(() => { creation = null })
  }
  return creation
}

const client = (cles) => clientDe(cles, {
  serverUrl: SERVER,
  deviceId: APPAREIL,
  fetch: async (...a) => {
    await assurerCasier(cles)
    return globalThis.fetch(...a)
  },
})

/** Signale à l'application qu'il faut ouvrir l'écran de la chaîne. */
export function signalerChaine(code) {
  try { window.dispatchEvent(new CustomEvent(EVENEMENT_CHAINE, { detail: { code } })) } catch { /* hors navigateur */ }
}

const echec = (err) => ({
  ok: false,
  code: err?.code || (err?.status ? `HTTP_${err.status}` : (err instanceof TypeError ? 'NETWORK' : 'UNKNOWN')),
  error: err?.message || String(err),
  detail: err?.detail || null,
})

/**
 * État pour l'interface, même forme que sur Electron :
 * { ok, hasChain, chainId, serveur: { bytesUsed, quotaBytes, maxDocBytes, maxDocs, docCount } }.
 * Casier inconnu (renouvelé ou effacé ailleurs) : les clés sont oubliées, { ok: false, code: 'CHAIN_UNKNOWN' }.
 */
export async function etatChaineWeb() {
  const cles = await clesWeb()
  if (!cles) return { ok: true, web: true, hasChain: false, chainId: null }
  try {
    const e = await client(cles).etat()
    return {
      ok: true,
      web: true,
      hasChain: true,
      chainId: cles.id,
      serveur: { bytesUsed: e.bytesUsed, quotaBytes: e.quotaBytes, maxDocBytes: e.maxDocBytes, maxDocs: e.maxDocs, docCount: e.docCount },
    }
  } catch (err) {
    if (estChaineInconnue(err)) {
      await oublierCles()
      return { ok: false, web: true, hasChain: false, code: 'CHAIN_UNKNOWN' }
    }
    return { ...echec(err), web: true, hasChain: true, chainId: cles.id }
  }
}

/**
 * Crée une chaîne sur cet appareil : nouveau S, clés gardées, les 12 mots
 * chiffrés en attendant d'être gardés ailleurs. Sans réseau, le casier sera
 * créé plus tard ; `attendreRelais` l'exige tout de suite (app Mac, dont le
 * dossier rejoint la chaîne dans la foulée).
 */
export async function creerWeb({ attendreRelais = false } = {}) {
  const n = await nouvelleChaine()
  try {
    const cles = await preparer(n.S)
    if (attendreRelais) await clientDe(cles, { serverUrl: SERVER, deviceId: APPAREIL }).creer()
    await enregistrer(cles, { aCreer: !attendreRelais, mots: await chiffrerMots(n.mots, cles.id) })
    // Casier vide connu d'avance : la liste s'affiche même sans réseau.
    try { await copieHorsLigne(cles.id).garderManifeste({ docs: [] }) } catch { /* sans copie */ }
    return { ok: true, chainId: cles.id, mots: n.mots, code: n.code }
  } catch (err) {
    return echec(err)
  } finally {
    n.S.fill(0)
  }
}

/**
 * Rejoint une chaîne avec les 12 mots ou le code. Rien n'est gardé si la saisie
 * est invalide (codes EMPTY, UNKNOWN_WORD, CHECKSUM, WORD_COUNT, INVALID_CODE)
 * ou si aucune chaîne ne correspond (CHAIN_UNKNOWN). Ne crée jamais de casier.
 */
export async function rejoindreWeb(saisie) {
  let S
  try {
    ({ S } = await lireSaisie(saisie))
    const cles = await preparer(S)
    await client(cles).etat()
    await enregistrer(cles)
    return { ok: true, chainId: cles.id }
  } catch (err) {
    return echec(err)
  } finally {
    S?.fill(0)
  }
}

/**
 * Rejoint une autre chaîne en emportant les notes de celle-ci (on a commencé à
 * écrire ici, et l'on avait déjà des notes ailleurs). Tout est déposé, ou mis
 * en file, dans l'autre chaîne avant de changer de clés : rien ne peut se
 * perdre en route. Un nom déjà pris devient « nom 2.md », un texte identique
 * n'est pas copié, pas plus que `ignorer` (la note d'accueil intacte).
 * Une chaîne que personne d'autre ne peut avoir (ses mots n'ont jamais été
 * gardés) est ensuite effacée du relais.
 */
export async function rejoindreEnEmportant(saisie, { ignorer = null } = {}) {
  const ici = await clesWeb()
  if (!ici) return rejoindreWeb(saisie)
  let S
  try {
    ({ S } = await lireSaisie(saisie))
    const cles = await preparer(S)
    if (cles.id === ici.id) return { ok: true, chainId: cles.id, copies: 0 }
    const clientAutre = clientDe(cles, { serverUrl: SERVER, deviceId: APPAREIL })
    await clientAutre.etat()
    const vaultIci = await vaultWebChaine()
    const autre = new VaultWebChaine({ client: clientAutre, cles, attente: fileDAttente(cles.id), copie: copieHorsLigne(cles.id) })
    const deja = new Set((await autre.lister()).map((d) => d.chemin))
    let copies = 0
    for (const { chemin } of await vaultIci.lister()) {
      const texte = await vaultIci.lireTexte(chemin)
      if (ignorer !== null && texte === ignorer) continue
      let cible = chemin
      const tige = chemin.replace(/\.(md|markdown)$/i, '')
      let pareil = false
      for (let i = 2; deja.has(cible); i++) {
        if ((await autre.lireTexte(cible)) === texte) { pareil = true; break }
        cible = `${tige} ${i}.md`
      }
      if (pareil) continue
      await autre.ecrire(cible, texte)
      deja.add(cible)
      copies++
    }
    const jamaisGardee = !!(await motsAGarder())
    const clientIci = client(ici)
    arreterDirect()
    await enregistrer(cles)
    if (jamaisGardee && !ici.aCreer) clientIci.effacerTout().catch(() => {})
    return { ok: true, chainId: cles.id, copies }
  } catch (err) {
    return echec(err)
  } finally {
    S?.fill(0)
  }
}

/** Quitte la chaîne sur ce navigateur (efface les clés). Le casier et les autres appareils ne changent pas. */
export async function quitterWeb() {
  await oublierCles()
  return { ok: true }
}

/**
 * Efface tout le casier sur le serveur, puis les clés de la chaîne, puis tout
 * le stockage local de l'app (clés API de « lector-keys », localStorage,
 * sessionStorage, autres bases IndexedDB, caches) : voir effacementLocal.js.
 * Renvoie { ok: true, local: [ce qui a été effacé] }.
 */
export async function effacerToutWeb() {
  const cles = await clesWeb()
  if (!cles) return { ok: false, code: 'NO_CHAIN' }
  try {
    await client(cles).effacerTout()
  } catch (err) {
    if (!estChaineInconnue(err)) return echec(err)
  }
  await oublierCles()
  const local = await effacerDonneesLocales()
  return { ok: true, local }
}

/**
 * Vault « cloud:// » de cette session. Lève ErreurChaine 409 NO_CHAIN quand ce
 * navigateur n'a pas de chaîne.
 */
export async function vaultWebChaine() {
  const cles = await clesWeb()
  if (!cles) throw new ErreurChaine(409, 'NO_CHAIN', '')
  if (session?.chainId !== cles.id) {
    const vault = new VaultWebChaine({ client: client(cles), cles, attente: fileDAttente(cles.id), copie: copieHorsLigne(cles.id) })
    vault.surEcriture = (chemin) => {
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENEMENT_ECRITURE, { detail: { chemin: `cloud://${chemin}` } }))
    }
    session = { chainId: cles.id, vault }
    surveillerReseau(vault)
    suivreLeDirect(vault)
    if (!cles.aCreer) activerDirect({ chainId: cles.id, preuve: cles.preuve, serveur: SERVER })
  }
  return session.vault
}

/**
 * Vault d'un passage de fond (Android, app fermée) : ni flux, ni surveillance
 * du réseau, ni interface. null sans chaîne.
 */
export async function vaultDeFond() {
  const cles = await clesWeb()
  return cles ? new VaultWebChaine({ client: client(cles), cles, attente: fileDAttente(cles.id), copie: copieHorsLigne(cles.id) }) : null
}

/**
 * Erreur de la chaîne qui demande une action de l'utilisateur : on agit et on
 * la signale à l'application. Renvoie true si traitée. Les refus de place et
 * de format (413, NOT_MARKDOWN) restent à l'appelant, qui affiche un message.
 */
export async function traiterErreurChaine(err) {
  if (estChaineInconnue(err)) {
    // Sans le casier, les clés ne servent plus à rien : on les oublie.
    await oublierCles()
    signalerChaine('CHAIN_UNKNOWN')
    return true
  }
  if (err?.code === 'NO_CHAIN') {
    signalerChaine('NO_CHAIN')
    return true
  }
  if (estLectureLimitee(err)) {
    // Limite anti-partage : rien n'est oublié, l'écran de la chaîne dit
    // pourquoi les documents ne s'affichent pas. Une fois par 10 minutes au
    // plus : la liste et les lectures échouent ensemble.
    if (Date.now() - dernierSignalLimite > 10 * 60 * 1000) {
      dernierSignalLimite = Date.now()
      signalerChaine('CHAIN_READ_LIMITED')
    }
    return true
  }
  return false
}

let dernierSignalLimite = 0

/**
 * Note cloud:// ouverte : renvoie la dernière version du casier si le
 * changement annoncé la concerne, sinon null. Ne touche pas à la base des
 * écritures : l'appelant fait adopterCloud() s'il affiche ce texte.
 */
export async function relireSiConcerne(filePath, docId) {
  if (!filePath?.startsWith('cloud://')) return null
  const vault = await vaultWebChaine()
  const chemin = filePath.slice('cloud://'.length)
  if ((await vault.docIdDe(chemin)) !== docId) return null
  return vault.relire(chemin)
}

export async function adopterCloud(filePath, sha256) {
  const vault = await vaultWebChaine()
  return vault.adopter(filePath.slice('cloud://'.length), sha256)
}

export { construireArbre }
