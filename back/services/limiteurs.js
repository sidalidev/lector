// Anti-abus en mémoire. Sans compte, ce sont les seules défenses hors quota :
//
// - creations : casiers créés par IP (CHAIN_CREATE_PER_HOUR, 5 par heure) ;
// - creationsReseau : casiers créés par /48 IPv6 (CHAIN_CREATE_PER_HOUR_48,
//   20 par heure) : un abonné reçoit souvent un /48, soit 65 536 /64 ;
// - creationsGlobales : casiers créés en tout (CHAIN_CREATE_GLOBAL_PER_HOUR,
//   100 par heure), pour qu'aucun lot d'adresses ne remplisse le plafond
//   CHAIN_MAX_CHAINS en quelques minutes ;
// - preuves : preuves fausses par couple (IP, chaîne), 10 par 15 minutes.
//
// Une adresse IPv6 compte pour son /64 (cleIp) et son /48 (cleIp48). Les
// adresses ne vivent qu'en mémoire, jamais sur le disque ni dans le journal.
//
// Jamais de blocage par chaîne seule : sinon n'importe qui connaissant un id
// gèlerait la synchro de son propriétaire en envoyant de fausses preuves. La
// bonne preuve passe toujours (P fait 256 bits, la force brute est exclue).
// CHAIN_RATE_LIMITS=off les désactive (tests).

const MAX_CLES = 10000

function creerLimiteur(max, fenetreMs) {
  const actif = process.env.CHAIN_RATE_LIMITS !== 'off'
  const coups = new Map() // clé → [horodatages]
  const recents = (cle) => {
    const maintenant = Date.now()
    const liste = (coups.get(cle) || []).filter((t) => maintenant - t < fenetreMs)
    if (liste.length) coups.set(cle, liste)
    else coups.delete(cle)
    return liste
  }
  return {
    estLimite: (cle) => actif && recents(cle).length >= max,
    compter: (cle) => {
      if (!actif) return
      const liste = recents(cle)
      liste.push(Date.now())
      coups.delete(cle)
      coups.set(cle, liste)
      // Mémoire bornée : on oublie les clés les moins récentes.
      while (coups.size > MAX_CLES) coups.delete(coups.keys().next().value)
    },
  }
}

const HEURE_MS = 60 * 60 * 1000
const QUINZE_MINUTES_MS = 15 * 60 * 1000

function limiteEnv(nom, defaut) {
  const valeur = Number(process.env[nom])
  return Number.isInteger(valeur) && valeur > 0 ? valeur : defaut
}

const creations = creerLimiteur(limiteEnv('CHAIN_CREATE_PER_HOUR', 5), HEURE_MS)
const creationsReseau = creerLimiteur(limiteEnv('CHAIN_CREATE_PER_HOUR_48', 20), HEURE_MS)
const creationsGlobales = creerLimiteur(limiteEnv('CHAIN_CREATE_GLOBAL_PER_HOUR', 100), HEURE_MS)
const CLE_GLOBALE = '*'
const preuves = creerLimiteur(10, QUINZE_MINUTES_MS)

/**
 * Préfixe d'une adresse : les `groupes` premiers groupes d'une IPv6, suivis de
 * `::/<groupes * 16>`. Une IPv4 (ou IPv4 dans IPv6, ::ffff:198.51.100.7) reste telle quelle.
 */
function prefixeIp(ip, groupes) {
  const adresse = String(ip || '').split('%')[0]
  if (!adresse.includes(':') || adresse.includes('.')) return adresse
  const [gauche, droite] = adresse.split('::')
  const debut = gauche ? gauche.split(':') : []
  const fin = droite ? droite.split(':') : []
  const tous = droite === undefined ? debut : [...debut, ...Array(Math.max(0, 8 - debut.length - fin.length)).fill('0'), ...fin]
  return `${tous.slice(0, groupes).map((g) => (parseInt(g, 16) || 0).toString(16)).join(':')}::/${groupes * 16}`
}

/**
 * Clé d'une adresse pour les limites par IP. Une adresse IPv6 compte pour son
 * /64 : un seul abonné en a souvent des milliards.
 */
function cleIp(ip) {
  return prefixeIp(ip, 4)
}

/** Clé du /48 d'une adresse IPv6 (une IPv4 reste telle quelle). */
function cleIp48(ip) {
  return prefixeIp(ip, 3)
}

/**
 * Création d'un casier ou d'un salon : null si elle passe, sinon 'ip' (limite
 * du /64 ou de l'adresse IPv4), 'reseau' (limite du /48) ou 'global'.
 * `limiteurs` : { ip, reseau, global }, trois limiteurs creerLimiteur.
 */
function refusCreation(limiteurs, ip) {
  if (limiteurs.ip.estLimite(cleIp(ip))) return 'ip'
  if (limiteurs.reseau.estLimite(cleIp48(ip))) return 'reseau'
  if (limiteurs.global.estLimite(CLE_GLOBALE)) return 'global'
  return null
}

/** Compte une création acceptée dans les trois limiteurs. */
function compterCreation(limiteurs, ip) {
  limiteurs.ip.compter(cleIp(ip))
  limiteurs.reseau.compter(cleIp48(ip))
  limiteurs.global.compter(CLE_GLOBALE)
}

const limitesCasiers = { ip: creations, reseau: creationsReseau, global: creationsGlobales }

/** Clé du limiteur de preuves : le couple (IP, chaîne). */
function clePreuve(ip, chainId) {
  return `${cleIp(ip)}|${chainId}`
}

module.exports = { creerLimiteur, limitesCasiers, refusCreation, compterCreation, preuves, cleIp, cleIp48, clePreuve, HEURE_MS }
