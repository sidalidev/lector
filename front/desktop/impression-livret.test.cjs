// Livret imprimé d'un clic : choix de l'imprimante, réglages envoyés, suivi et
// annulation du travail. Les commandes du système sont simulées : rien ne
// s'imprime. Lancer : npm run test:chaine

const assert = require('node:assert/strict')
const { test } = require('node:test')
const {
  creerImpressionLivret, imprimanteParDefaut, rectoVersoPossible, lireFile, souci, travauxEnAttente, resolutionDuPpd, nomValide,
} = require('./impression-livret')

const OPTIONS_JET = [
  'ColorModel/Color Mode: Gray *RGB',
  'cupsPrintQuality/Quality: *Normal High',
  'Duplex/2-Sided Printing: None *DuplexNoTumble DuplexTumble',
  'PageSize/Media Size: *A4 A5 Letter',
].join('\n')
const OPTIONS_SANS_VERSO = 'ColorModel/Color Mode: *Gray\nPageSize/Media Size: *A4 Letter\n'
const FILE_REPOS = "copies=1 device-uri=dnssd://Jet%20500._ipps._tcp.local./ printer-info='Jet 500 Series' printer-is-accepting-jobs=true printer-state=3 printer-state-reasons=none printer-type=2134108\n"
const fileOccupee = (raisons) => `copies=1 printer-info='Jet 500 Series' printer-state=4 printer-state-reasons=${raisons} printer-type=2134108\n`
const PPD = '*PPD-Adobe: "4.3"\n*DefaultColorModel: RGB\n*DefaultResolution: 300x300dpi\n*DefaultDuplex: DuplexNoTumble\n'

/** Un Mac simulé : une imprimante par défaut, sa file de travaux, son état. */
function mac({ defaut = 'Jet_500', options = OPTIONS_JET, raisons = 'none', ppd = PPD } = {}) {
  const etat = { travaux: [12], suivant: 40, raisons, annules: [], imprimes: [], commandes: [] }
  const systeme = async (commande, args) => {
    etat.commandes.push([commande.split('/').pop(), ...args].join(' '))
    if (commande.endsWith('lpstat') && args[0] === '-d') return defaut ? `system default destination: ${defaut}\n` : 'no system default destination\n'
    if (commande.endsWith('lpstat') && args[0] === '-o') return etat.travaux.map((n) => `${args[1]}-${n}  sam  1024   Fri Dec 25 18:55:08 2026\n`).join('')
    if (commande.endsWith('lpoptions') && args.includes('-l')) return options
    if (commande.endsWith('lpoptions')) return etat.raisons === 'none' ? FILE_REPOS : fileOccupee(etat.raisons)
    if (commande.endsWith('cancel')) {
      const n = Number(args[0].split('-').pop())
      if (!etat.travaux.includes(n)) return null
      etat.travaux = etat.travaux.filter((x) => x !== n)
      etat.annules.push(args[0])
      return ''
    }
    return null
  }
  const contenu = {
    print(reglages, fin) {
      etat.imprimes.push(reglages)
      etat.travaux.push(etat.suivant++)
      fin(true, '')
    },
  }
  const impression = creerImpressionLivret({ systeme, lirePpd: async () => ppd, plateforme: 'darwin', pause: async () => {} })
  return { etat, contenu, impression }
}

test('imprimante par défaut lue dans la réponse de lpstat', () => {
  assert.equal(imprimanteParDefaut('system default destination: Jet_500\n'), 'Jet_500')
  assert.equal(imprimanteParDefaut('no system default destination\n'), null)
  assert.equal(imprimanteParDefaut(null), null)
  // Un nom qui se ferait passer pour une option n'est jamais repris.
  assert.equal(imprimanteParDefaut('system default destination: -o\n'), null)
  assert.equal(nomValide('Jet_500'), true)
  assert.equal(nomValide('Jet 500'), false)
  assert.equal(nomValide('a/b'), false)
  assert.equal(nomValide(''), false)
})

test('recto verso : seulement si la file propose le bord long', () => {
  assert.equal(rectoVersoPossible(OPTIONS_JET), true)
  assert.equal(rectoVersoPossible('Duplex/Two-Sided: *None DuplexNoTumble DuplexTumble\n'), true)
  assert.equal(rectoVersoPossible('JCLDuplex/Duplex: DuplexNoTumble *None\n'), true)
  assert.equal(rectoVersoPossible(OPTIONS_SANS_VERSO), false)
  assert.equal(rectoVersoPossible('Duplex/Two-Sided: *None\n'), false)
  assert.equal(rectoVersoPossible(null), false)
})

test('nom affiché et état de la file', () => {
  assert.deepEqual(lireFile(FILE_REPOS), { affichage: 'Jet 500 Series', etat: 3, raisons: [] })
  assert.deepEqual(lireFile(fileOccupee('media-empty-warning,media-needed-warning')), { affichage: 'Jet 500 Series', etat: 4, raisons: ['media-empty-warning', 'media-needed-warning'] })
  assert.equal(lireFile("printer-info='Sam\\'s printer' printer-state=3").affichage, "Sam's printer")
  assert.equal(lireFile('printer-info=Bureau printer-state=3').affichage, 'Bureau')
  assert.deepEqual(lireFile(null), { affichage: null, etat: 0, raisons: [] })
})

test('ce qui arrête l\'impression, dit simplement', () => {
  assert.equal(souci(['media-jam-warning'], 4), 'jam')
  assert.equal(souci(['media-needed-warning', 'media-empty-warning'], 4), 'paper')
  assert.equal(souci(['media-empty-error'], 4), 'paper')
  assert.equal(souci(['cover-open-error'], 4), 'cover')
  assert.equal(souci(['marker-supply-empty-error'], 4), 'ink')
  assert.equal(souci(['paused'], 5), 'paused')
  assert.equal(souci([], 5), 'paused')
  assert.equal(souci(['marker-supply-low-warning', 'shutdown-error', 'connecting-to-device', 'offline-report'], 4), 'offline')
  // Le bourrage passe avant le reste : c'est lui qu'il faut régler d'abord.
  assert.equal(souci(['media-empty-warning', 'media-jam-warning'], 4), 'jam')
  // Rien qui arrête : encre ou papier bas, imprimante qui se réveille, attente normale.
  assert.equal(souci(['marker-supply-low-warning', 'media-low-warning'], 4), null)
  assert.equal(souci(['connecting-to-device'], 4), null)
  assert.equal(souci(['cups-waiting-for-job-completed'], 4), null)
  assert.equal(souci([], 3), null)
})

test('travaux encore dans la file', () => {
  const sortie = 'Jet_500-94  sam  3171328   Fri Dec 25 18:55:08 2026\nJet_500-95  sam  4966400   Fri Dec 25 19:03:54 2026\n'
  assert.deepEqual(travauxEnAttente(sortie, 'Jet_500'), [94, 95])
  assert.deepEqual(travauxEnAttente('', 'Jet_500'), [])
  // Une autre file dont le nom commence pareil n'est pas confondue.
  assert.deepEqual(travauxEnAttente('Jet_500_2-7  sam  1024   Fri Dec 25 18:55:08 2026\n', 'Jet_500'), [])
})

test('résolution par défaut lue dans le PPD', () => {
  assert.deepEqual(resolutionDuPpd(PPD), { horizontal: 300, vertical: 300 })
  assert.deepEqual(resolutionDuPpd('*DefaultResolution: 600dpi\n'), { horizontal: 600, vertical: 600 })
  assert.deepEqual(resolutionDuPpd('*DefaultResolution: 1200x600dpi\n'), { horizontal: 1200, vertical: 600 })
  assert.equal(resolutionDuPpd('*DefaultResolution: Unknown\n'), null)
  assert.equal(resolutionDuPpd(null), null)
})

test('imprimante proposée : celle par défaut, avec son nom lisible', async () => {
  assert.deepEqual(await mac().impression.imprimante(), { nom: 'Jet_500', affichage: 'Jet 500 Series' })
})

test('pas d\'impression directe sans imprimante par défaut, sans recto verso, ou ailleurs que sur Mac', async () => {
  assert.equal(await mac({ defaut: null }).impression.imprimante(), null)
  assert.equal(await mac({ options: OPTIONS_SANS_VERSO }).impression.imprimante(), null)
  const ailleurs = creerImpressionLivret({ systeme: async () => { throw new Error('aucune commande hors Mac') }, plateforme: 'win32' })
  assert.equal(await ailleurs.imprimante(), null)
  assert.deepEqual(await ailleurs.imprimer({ print() { throw new Error('rien ne part') } }, 'Jet_500'), { ok: false, code: 'NO_PRINTER' })
})

test('le livret part réglé : sans fenêtre, A4 paysage, couleur, recto verso bord long, sans marge', async () => {
  const { etat, contenu, impression } = mac()
  const r = await impression.imprimer(contenu, 'Jet_500')
  assert.deepEqual(r, { ok: true, imprimante: 'Jet_500', travail: 40 })
  assert.deepEqual(etat.imprimes, [{
    silent: true, deviceName: 'Jet_500', color: true, printBackground: true, landscape: true, pageSize: 'A4',
    duplexMode: 'longEdge', margins: { marginType: 'none' }, dpi: { horizontal: 300, vertical: 300 },
  }])
})

test('un nom d\'imprimante douteux n\'atteint jamais une commande', async () => {
  const { etat, contenu, impression } = mac()
  for (const nom of ['-d', 'Jet 500', 'a/b', '', null, 12]) {
    assert.deepEqual(await impression.imprimer(contenu, nom), { ok: false, code: 'NO_PRINTER' })
  }
  assert.deepEqual(etat.commandes, [])
  assert.deepEqual(etat.imprimes, [])
})

test('une autre file que celle par défaut ne reçoit rien', async () => {
  const { etat, contenu, impression } = mac()
  assert.deepEqual(await impression.imprimer(contenu, 'Laser_du_bureau'), { ok: false, code: 'NO_PRINTER' })
  assert.deepEqual(etat.imprimes, [])
  // Ni une imprimante par défaut qui n'a pas le recto verso.
  const sans = mac({ options: OPTIONS_SANS_VERSO })
  assert.deepEqual(await sans.impression.imprimer(sans.contenu, 'Jet_500'), { ok: false, code: 'NO_PRINTER' })
  assert.deepEqual(sans.etat.imprimes, [])
})

test('échec de l\'impression : rien à suivre', async () => {
  const { impression } = mac()
  const r = await impression.imprimer({ print(_reglages, fin) { fin(false, 'Invalid printer settings') } }, 'Jet_500')
  assert.deepEqual(r, { ok: false, code: 'Invalid printer settings' })
})

test('suivi : en cours, arrêté faute de papier, puis terminé', async () => {
  const { etat, contenu, impression } = mac()
  const s = await impression.imprimer(contenu, 'Jet_500')
  assert.deepEqual(await impression.suivre(s), { ok: true, fini: false, souci: null })
  etat.raisons = 'media-needed-warning,media-empty-warning'
  assert.deepEqual(await impression.suivre(s), { ok: true, fini: false, souci: 'paper' })
  etat.raisons = 'cups-waiting-for-job-completed'
  assert.deepEqual(await impression.suivre(s), { ok: true, fini: false, souci: null })
  etat.travaux = [12]
  assert.deepEqual(await impression.suivre(s), { ok: true, fini: true, souci: null })
})

test('annuler : seulement un travail envoyé d\'ici', async () => {
  const { etat, contenu, impression } = mac()
  const s = await impression.imprimer(contenu, 'Jet_500')
  // Le travail 12 était là avant : il appartient à quelqu'un d'autre.
  assert.deepEqual(await impression.annuler({ imprimante: 'Jet_500', travail: 12 }), { ok: false, code: 'UNKNOWN_JOB' })
  assert.deepEqual(await impression.suivre({ imprimante: 'Jet_500', travail: 12 }), { ok: false, code: 'UNKNOWN_JOB' })
  assert.deepEqual(await impression.annuler(s), { ok: true })
  assert.deepEqual(etat.annules, ['Jet_500-40'])
  assert.deepEqual(etat.travaux, [12])
  // Annulé : il ne se suit plus et ne s'annule pas deux fois.
  assert.deepEqual(await impression.annuler(s), { ok: false, code: 'UNKNOWN_JOB' })
})

test('travail introuvable dans la file : le livret est parti quand même', async () => {
  const { contenu, impression } = mac()
  contenu.print = (_reglages, fin) => fin(true, '')
  assert.deepEqual(await impression.imprimer(contenu, 'Jet_500'), { ok: true, imprimante: 'Jet_500', travail: null })
})
