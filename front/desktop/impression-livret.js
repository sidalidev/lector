// Livret imprimé d'un clic, sans la fenêtre d'impression du système.
//
// L'imprimante par défaut du Mac reçoit les feuilles déjà réglées : A4 paysage,
// couleur, recto verso sur le bord long (les versos sont tournés pour lui), sans
// marge. C'est proposé seulement si la file annonce le recto verso ; sinon, et
// pour une autre imprimante, la fenêtre du système reste là.
//
// Ensuite on suit le travail dans la file : terminé, ou arrêté par l'imprimante
// (plus de papier, bourrage, capot ouvert, encre, injoignable), pour le dire à
// l'endroit où l'utilisateur vient de cliquer. Il peut aussi l'annuler.
//
// Rien ici ne dépend d'Electron : les commandes du système (lpstat, lpoptions,
// cancel) et la page à imprimer sont passées en paramètres, pour les tests.

const { execFile } = require('node:child_process')
const fs = require('node:fs')

const LPSTAT = '/usr/bin/lpstat'
const LPOPTIONS = '/usr/bin/lpoptions'
const CANCEL = '/usr/bin/cancel'

/** Sortie d'une commande du système, en anglais quelle que soit la langue du Mac ; null si elle échoue. */
function commandeSysteme(commande, args) {
  return new Promise((resolve) => {
    execFile(commande, args, { env: { ...process.env, LC_ALL: 'C', LANG: 'C' }, timeout: 5000, maxBuffer: 1 << 20 },
      (err, sortie) => resolve(err ? null : String(sortie)))
  })
}

/** Un nom de file d'impression : ni espace, ni « / », ni « # », et jamais pris pour une option. */
const nomValide = (nom) => typeof nom === 'string' && /^[^\s/#-][^\s/#]{0,126}$/.test(nom)

/** « system default destination: Nom » (lpstat -d) : Nom, sinon null. */
function imprimanteParDefaut(sortie) {
  const m = /^system default destination: (\S+)\s*$/m.exec(String(sortie || ''))
  return m && nomValide(m[1]) ? m[1] : null
}

/** La file propose le recto verso sur le bord long (lpoptions -l). */
function rectoVersoPossible(sortie) {
  return String(sortie || '').split('\n')
    .some((l) => /^(Duplex|JCLDuplex|EFDuplex|EFDuplexing|KD03Duplex)\//.test(l) && /(^|[\s*])DuplexNoTumble(\s|$)/.test(l))
}

/** Nom affiché, état (3 au repos, 4 en cours, 5 arrêtée) et raisons d'état d'une file (lpoptions -p). */
function lireFile(sortie) {
  const s = String(sortie || '')
  const valeur = (cle) => {
    const m = new RegExp(`(?:^|\\s)${cle}=(?:'((?:\\\\.|[^'\\\\])*)'|"((?:\\\\.|[^"\\\\])*)"|((?:\\\\.|\\S)+))`).exec(s)
    return m ? (m[1] ?? m[2] ?? m[3]).replace(/\\(.)/g, '$1') : null
  }
  return {
    affichage: valeur('printer-info'),
    etat: Number(valeur('printer-state')) || 0,
    raisons: (valeur('printer-state-reasons') || '').split(',').map((r) => r.trim()).filter((r) => r && r !== 'none'),
  }
}

/**
 * Ce qui arrête l'impression, d'après les raisons d'état de la file (mots-clés IPP,
 * avec ou sans suffixe -warning, -error, -report) : 'jam', 'paper', 'cover', 'ink',
 * 'paused', 'offline', ou null. Un niveau bas (papier, encre) n'arrête rien, et
 * « connecting-to-device » non plus : c'est aussi une imprimante qui se réveille.
 */
function souci(raisons, etat) {
  const r = (raisons || []).map((x) => String(x).replace(/-(warning|error|report)$/, ''))
  const a = (...mots) => r.some((x) => mots.includes(x))
  if (a('media-jam')) return 'jam'
  if (a('media-empty', 'media-needed', 'input-tray-missing')) return 'paper'
  if (a('cover-open', 'door-open', 'interlock-open')) return 'cover'
  if (a('marker-supply-empty', 'toner-empty', 'marker-waste-full')) return 'ink'
  if (etat === 5 || a('paused', 'stopped', 'hold-new-jobs')) return 'paused'
  if (a('offline', 'shutdown', 'timed-out')) return 'offline'
  return null
}

/** Numéros des travaux encore dans la file (lpstat -o Nom). */
function travauxEnAttente(sortie, imprimante) {
  const numeros = []
  for (const ligne of String(sortie || '').split('\n')) {
    if (!ligne.startsWith(`${imprimante}-`)) continue
    const m = /^(\d+)\s/.exec(ligne.slice(imprimante.length + 1))
    if (m) numeros.push(Number(m[1]))
  }
  return numeros
}

/** Résolution par défaut de l'imprimante, telle que son PPD la donne (« *DefaultResolution: 300x300dpi »). */
function resolutionDuPpd(texte) {
  const m = /^\*DefaultResolution:\s*"?(\d+)(?:x(\d+))?dpi/m.exec(String(texte || ''))
  if (!m) return null
  const horizontal = Number(m[1])
  const vertical = Number(m[2] || m[1])
  const correcte = (n) => n >= 72 && n <= 2400
  return correcte(horizontal) && correcte(vertical) ? { horizontal, vertical } : null
}

const lirePpdDuSysteme = (nom) => fs.promises.readFile(`/etc/cups/ppd/${nom}.ppd`, 'latin1').catch(() => null)
const attendre = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * @param {object} [deps]
 * @param {(commande: string, args: string[]) => Promise<string|null>} [deps.systeme]
 * @param {(nom: string) => Promise<string|null>} [deps.lirePpd]
 * @param {string} [deps.plateforme]
 * @param {(ms: number) => Promise<void>} [deps.pause]
 */
function creerImpressionLivret({ systeme = commandeSysteme, lirePpd = lirePpdDuSysteme, plateforme = process.platform, pause = attendre } = {}) {
  // Travaux envoyés par cette app : les seuls qu'elle suit et qu'elle peut annuler.
  const envoyes = new Set()
  const cle = (imprimante, travail) => `${imprimante}-${travail}`

  /** L'imprimante par défaut, si elle sait sortir le livret seule : { nom, affichage }, sinon null. */
  async function imprimante() {
    if (plateforme !== 'darwin') return null
    const nom = imprimanteParDefaut(await systeme(LPSTAT, ['-d']))
    if (!nom) return null
    if (!rectoVersoPossible(await systeme(LPOPTIONS, ['-p', nom, '-l']))) return null
    const file = lireFile(await systeme(LPOPTIONS, ['-p', nom]))
    return { nom, affichage: file.affichage || nom.replace(/_/g, ' ') }
  }

  /**
   * Imprime tout de suite, sur l'imprimante par défaut, ce que montre `contenu`
   * (le webContents de la fenêtre, feuilles du livret déjà dessinées) :
   * { ok, imprimante, travail } ou { ok: false, code }.
   * `travail` est le numéro du travail dans la file, null s'il n'a pas été retrouvé.
   */
  async function imprimer(contenu, nom) {
    if (plateforme !== 'darwin' || !nomValide(nom)) return { ok: false, code: 'NO_PRINTER' }
    // Seulement l'imprimante que l'interface vient d'annoncer : celle par défaut,
    // revérifiée ici. Une page ne choisit pas seule où partent des feuilles.
    if ((await imprimante())?.nom !== nom) return { ok: false, code: 'NO_PRINTER' }
    const avant = travauxEnAttente(await systeme(LPSTAT, ['-o', nom]), nom)
    // La même résolution que celle que la fenêtre d'impression aurait prise.
    const dpi = resolutionDuPpd(await lirePpd(nom)) || { horizontal: 300, vertical: 300 }
    const r = await new Promise((resolve) => {
      try {
        contenu.print(
          { silent: true, deviceName: nom, color: true, printBackground: true, landscape: true, pageSize: 'A4', duplexMode: 'longEdge', margins: { marginType: 'none' }, dpi },
          (ok, raison) => resolve({ ok: !!ok, raison: String(raison || '') }),
        )
      } catch (err) {
        resolve({ ok: false, raison: err.message })
      }
    })
    if (!r.ok) return { ok: false, code: r.raison || 'FAILED' }
    // Le travail arrive dans la file un instant après la fin du dessin.
    let travail = null
    for (let essai = 0; essai < 8 && travail === null; essai++) {
      if (essai) await pause(400)
      const nouveaux = travauxEnAttente(await systeme(LPSTAT, ['-o', nom]), nom).filter((n) => !avant.includes(n))
      if (nouveaux.length) travail = Math.max(...nouveaux)
    }
    if (travail !== null) envoyes.add(cle(nom, travail))
    return { ok: true, imprimante: nom, travail }
  }

  const connu = (s) => !!s && nomValide(s.imprimante) && Number.isInteger(s.travail) && envoyes.has(cle(s.imprimante, s.travail))

  /** Où en est un travail envoyé d'ici : { ok, fini, souci }. */
  async function suivre(s) {
    if (!connu(s)) return { ok: false, code: 'UNKNOWN_JOB' }
    const attente = await systeme(LPSTAT, ['-o', s.imprimante])
    if (attente === null) return { ok: false, code: 'UNAVAILABLE' }
    if (!travauxEnAttente(attente, s.imprimante).includes(s.travail)) {
      envoyes.delete(cle(s.imprimante, s.travail))
      return { ok: true, fini: true, souci: null }
    }
    const file = lireFile(await systeme(LPOPTIONS, ['-p', s.imprimante]))
    return { ok: true, fini: false, souci: souci(file.raisons, file.etat) }
  }

  /** Annule un travail envoyé d'ici (les feuilles déjà sorties restent sorties). */
  async function annuler(s) {
    if (!connu(s)) return { ok: false, code: 'UNKNOWN_JOB' }
    const r = await systeme(CANCEL, [cle(s.imprimante, s.travail)])
    if (r === null) return { ok: false, code: 'FAILED' }
    envoyes.delete(cle(s.imprimante, s.travail))
    return { ok: true }
  }

  return { imprimante, imprimer, suivre, annuler }
}

module.exports = {
  creerImpressionLivret,
  imprimanteParDefaut,
  rectoVersoPossible,
  lireFile,
  souci,
  travauxEnAttente,
  resolutionDuPpd,
  nomValide,
}
