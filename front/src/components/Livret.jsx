import { useEffect, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ChevronLeft, ChevronRight, FileDown, Printer, X } from 'lucide-react'
import { t } from '../services/i18n'
import fileSystem from '../services/fileSystem'
import { dossierDeLaNote, lireNote, texteDuDossier } from '../services/livretDossier'
import { sansEntete } from '../utils/entete'
import { rendre as rendreDiagramme, rendu as diagrammeRendu } from './editor/livePreview/diagramme'
import { accordsHtml, estBlocAccords } from './editor/livePreview/accords'
import { chargerPartitions, estBlocPartition, partitionHtml } from './editor/livePreview/partition'
import { estBlocManche, mancheHtml } from './editor/livePreview/manche'
import { estBlocInstrument, instrumentHtml } from './editor/livePreview/instrument'
import { classeNote, colorerNomsDansDom, decouperNoms } from './editor/livePreview/notes'
import './editor/livePreview/notes.css'
import './Livret.css'

// Livret : la note ouverte, ou tout son dossier, en petit livre A5 à feuilleter
// (couverture, sommaire, chapitres sur les pages de droite, numéros dans les
// coins extérieurs, titres courants), puis imprimé en A4 paysage, deux pages par
// côté, dans l'ordre d'un livret à plier et agrafer ou coudre. La mise en pages
// se fait avec des colonnes CSS : chaque page est une colonne de la note.

// A5 à 96 dpi, marges de livre (la marge côté reliure est la plus large).
const PAGE_W = 559, PAGE_H = 794
const M_HAUT = 68, M_BAS = 76, M_INT = 68, M_EXT = 45
const FLUX_W = PAGE_W - M_INT - M_EXT, FLUX_H = PAGE_H - M_HAUT - M_BAS
const MAX_SOMMAIRE = 24
// Largeur de mise en page des portées (abcjs), ramenée ensuite à la largeur du texte.
const LARGEUR_PARTITION = 520
const RELIURE_KEY = 'lector-livret-reliure'
// Les dossiers qu'on imprime en entier : le livret s'y rouvre sur « tout le dossier ».
const DOSSIERS_KEY = 'lector-livret-dossiers'
const dossiersEntiers = () => {
  try {
    const v = JSON.parse(localStorage.getItem(DOSSIERS_KEY) || '[]')
    return Array.isArray(v) ? v : []
  } catch { return [] }
}

// Les emojis sortent en gris à l'impression : retirés des titres courants, du sommaire et de la couverture.
const sansEmoji = (txt) => String(txt).replace(/[\p{Extended_Pictographic}️‍]/gu, '').replace(/\s+/g, ' ').trim()

// Le texte d'un titre ; une note écrite seule (`Do`) y garde ses accents graves,
// pour retrouver sa couleur au sommaire et dans les titres courants.
const titreDe = (h) => {
  const copie = h.cloneNode(true)
  for (const j of copie.querySelectorAll('.lx-jeton')) j.textContent = `\`${j.textContent}\``
  return sansEmoji(copie.textContent)
}

// Un titre avec ses notes nommées en couleur, comme dans le texte.
const avecNotes = (txt) => decouperNoms(txt).map((p, i) => (p.hauteur === null ? p.texte
  : <span key={i} className={`lx-nommee ${classeNote(p.hauteur)}`}>{p.texte}</span>))

// Une image tient dans la page : au plus la largeur du texte, et les deux tiers de sa hauteur.
const IMAGE_W = FLUX_W, IMAGE_H = 430

// Le Markdown en HTML : rendu hors écran, de façon synchrone, puis relu.
// Une image data: garde son adresse, comme dans l'éditeur.
const adresse = (url, cle) => (cle === 'src' && /^data:image\//i.test(url) ? url : defaultUrlTransform(url))
// Les propriétés de la note (en-tête YAML) ne sont pas dans le livre.
function enHtml(brut) {
  const texte = sansEntete(brut)
  const source = document.createElement('div')
  const racine = createRoot(source)
  flushSync(() => racine.render(<ReactMarkdown remarkPlugins={[remarkGfm]} urlTransform={adresse}>{texte}</ReactMarkdown>))
  const html = source.innerHTML
  racine.unmount()
  return html
}

const sourceDiagramme = (code) => code.textContent.replace(/\n$/, '')

// Une image prête à poser : son adresse et sa taille, ou null si elle manque.
// Locale : lue par l'hôte comme dans l'éditeur ; distante : chargée telle quelle.
async function chargerImage(src, dossier) {
  if (!src) return null
  let url = src
  if (!/^(https?:|data:image\/|blob:)/i.test(src)) {
    try { url = dossier ? await fileSystem.readLocalMedia(decodeURI(src), dossier) : null } catch { url = null }
  }
  if (!url) return null
  return new Promise((fin) => {
    const img = new Image()
    const delai = setTimeout(() => fin(null), 8000)
    img.onload = () => { clearTimeout(delai); fin(img.naturalWidth ? { url, w: img.naturalWidth, h: img.naturalHeight } : null) }
    img.onerror = () => { clearTimeout(delai); fin(null) }
    img.src = url
  })
}

/**
 * Ce que la mise en pages, synchrone, doit trouver prêt : les diagrammes mermaid
 * dessinés pour le papier, et les images résolues et mesurées (adresse → image).
 */
async function preparer(texte, dossier) {
  const m = document.createElement('div')
  m.innerHTML = enHtml(texte)
  const diagrammes = new Set([...m.querySelectorAll('pre > code.language-mermaid')].map(sourceDiagramme))
  for (const d of diagrammes) await rendreDiagramme(d, { papier: true })
  const images = new Map()
  const adresses = new Set([...m.querySelectorAll('img')].map((i) => i.getAttribute('src') || ''))
  await Promise.all([...adresses].map(async (src) => { images.set(src, await chargerImage(src, dossier)) }))
  return images
}

// Le Markdown mis en forme pour le livret, dans un bloc hors de la page : HTML,
// dessins (accords, partitions, manche, instrument, diagrammes), images,
// typographie, notes en couleur.
function mettreEnForme(texte, images) {
  const m = document.createElement('div')
  m.className = 'lv-flux lv-mesure'
  m.style.cssText = `width:${FLUX_W}px;height:${FLUX_H}px`
  m.innerHTML = enHtml(texte)
  // Les blocs ```chords deviennent des grilles d'accords, les blocs ```abc des
  // partitions (abcjs déjà chargé, voir plus bas), comme dans l'éditeur.
  for (const code of m.querySelectorAll('pre > code')) {
    const langue = [...code.classList].find((c) => c.startsWith('language-'))?.slice(9)
    const diagramme = langue === 'mermaid' ? diagrammeRendu(sourceDiagramme(code), { papier: true })?.svg : null
    const dessin = diagramme ? `<div class="lv-diagramme">${diagramme}</div>`
      : estBlocAccords(langue) ? accordsHtml(code.textContent, langue)
      : estBlocPartition(langue) ? partitionHtml(code.textContent, langue, LARGEUR_PARTITION)?.html
      : estBlocManche(langue) ? mancheHtml(code.textContent, langue)
      : estBlocInstrument(langue) ? instrumentHtml(code.textContent, langue)
      : null
    if (dessin) code.parentElement.outerHTML = dessin
  }
  // Les images, résolues et mesurées d'avance : à leur taille, sans dépasser la page.
  // Une image qui manque laisse son texte de remplacement, comme dans l'éditeur.
  for (const img of m.querySelectorAll('img')) {
    const r = images?.get(img.getAttribute('src') || '')
    if (!r) {
      const absente = document.createElement('span')
      absente.className = 'lv-image-absente'
      absente.textContent = img.getAttribute('alt') || img.getAttribute('src') || ''
      img.replaceWith(absente)
      continue
    }
    const k = Math.min(1, IMAGE_W / r.w, IMAGE_H / r.h)
    img.setAttribute('src', r.url)
    img.setAttribute('width', String(Math.round(r.w * k)))
    img.setAttribute('height', String(Math.round(r.h * k)))
    img.className = r.h * k < 40 ? 'lv-image lv-en-ligne' : 'lv-image'
  }
  // Typographie française : « : », « ; », « ? », « ! » et les guillemets ne
  // restent jamais seuls en début de ligne (espace insécable), hors du code.
  const marcheur = document.createTreeWalker(m, NodeFilter.SHOW_TEXT)
  for (let n = marcheur.nextNode(); n; n = marcheur.nextNode()) {
    if (n.parentElement?.closest('pre, code')) continue
    const v = n.nodeValue.replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0')
    if (v !== n.nodeValue) n.nodeValue = v
  }
  // Chaque note nommée, « Do (C) », « La m (Am) », à la couleur de sa note.
  colorerNomsDansDom(m)
  return m
}

// Une note « Couverture » ou « Dos » : son contenu mis en forme, sans titre 1
// (la couverture porte déjà le titre du livret).
function illustration(texte, images) {
  if (!String(texte || '').trim()) return ''
  const m = mettreEnForme(texte, images)
  for (const h of m.querySelectorAll('h1')) h.remove()
  return m.innerHTML.trim()
}

// Découpe le texte en pages. Ajoute une page blanche avant chaque chapitre qui
// tomberait à gauche, et relève chapitres, sections et sommaire avec leur page.
function paginer(texte, images) {
  const m = mettreEnForme(texte, images)
  // Plusieurs titres 1 : des chapitres, numérotés au-dessus de leur titre.
  const chapitres = m.querySelectorAll('h1').length > 1
  if (chapitres) m.classList.add('lv-chapitres')
  document.body.appendChild(m)
  const page = (el) => Math.floor((el.offsetLeft + 1) / FLUX_W)
  try {
    // Un chapitre (titre 1) commence à droite : page de contenu paire (la page 3 du livre est la 0).
    for (let garde = 0; garde < 60; garde++) {
      const mauvais = [...m.querySelectorAll('h1')].find((h) => page(h) % 2 === 1)
      if (!mauvais) break
      const vide = document.createElement('div')
      vide.className = 'lv-vide'
      mauvais.parentNode.insertBefore(vide, mauvais)
    }
    const nb = Math.max(1, Math.ceil((m.scrollWidth - 1) / FLUX_W))
    const h1 = [...m.querySelectorAll('h1')]
    // Un seul titre 1 : c'est le titre de la note, les sections (titres 2) font office de chapitres.
    const [haut, bas] = h1.length > 1 ? ['H1', 'H2'] : ['H2', 'H3']
    const sections = [...m.querySelectorAll(haut)].map((h) => ({ page: page(h), titre: titreDe(h) }))
    let entrees = [...m.querySelectorAll(`${haut}, ${bas}`)]
      .map((h) => ({ niveau: h.tagName === haut ? 1 : 2, titre: titreDe(h), page: page(h) + 3 }))
      .filter((e) => e.titre)
    if (entrees.length > MAX_SOMMAIRE) entrees = entrees.filter((e) => e.niveau === 1)
    return {
      html: m.innerHTML,
      chapitres,
      nb,
      sections,
      debuts: h1.map((h) => page(h)),
      titre: h1[0] ? titreDe(h1[0]) : '',
      entrees: entrees.slice(0, MAX_SOMMAIRE),
    }
  } finally {
    m.remove()
  }
}

// Le titre du sommaire suit la langue du texte imprimé (l'interface reste en anglais).
const MOTS_FR = /\b(le|la|les|des|du|une|est|et|pour|dans|que|qui|avec|sur|aux|pas|ce|cette)\b/gi
const MOTS_EN = /\b(the|and|is|of|to|in|for|with|that|on|you|this|are|it)\b/gi
function titreSommaire(texte) {
  const fr = (texte.match(MOTS_FR) || []).length
  const en = (texte.match(MOTS_EN) || []).length
  return fr > en ? 'Sommaire' : t('booklet.contents')
}

function construirePages(texte, nom, titreImpose, { couverture = '', dos = '', images = null } = {}) {
  const { html, chapitres, nb, sections, debuts, titre, entrees } = paginer(texte, images)
  const pages = [{ type: 'couverture', art: illustration(couverture, images) }, entrees.length ? { type: 'sommaire', entrees, titre: titreSommaire(texte) } : { type: 'vide' }]
  for (let k = 0; k < nb; k++) {
    const sec = sections.filter((c) => c.page <= k).pop()
    // Pas de titre courant sur la page où commence un chapitre : son grand titre suffit.
    pages.push({ type: 'texte', k, chapitre: sec?.titre || '', debut: debuts.includes(k), chapitres })
  }
  // Le dos du livret : la dernière page, après les pages blanches qui complètent les feuilles.
  const artDos = illustration(dos, images)
  while ((pages.length + (artDos ? 1 : 0)) % 4) pages.push({ type: 'vide' })
  if (artDos) pages.push({ type: 'dos', art: artDos })
  // La couverture et le titre courant de gauche : le titre imposé (dossier), sinon le premier titre de la note.
  return { pages, html, titre: sansEmoji(titreImpose || '') || titre || sansEmoji(nom) }
}

function Page({ numero, page, html, nom }) {
  const droite = numero % 2 === 1
  const marges = { paddingTop: M_HAUT, paddingBottom: M_BAS, paddingLeft: droite ? M_INT : M_EXT, paddingRight: droite ? M_EXT : M_INT }
  if (page.type === 'couverture') {
    return (
      <div className={`lv-page lv-couv${page.art ? ' lv-illustree' : ''}`}>
        <h1>{avecNotes(nom)}</h1><div className="lv-filet" />
        {page.art && <div className="lv-couv-art" dangerouslySetInnerHTML={{ __html: page.art }} />}
      </div>
    )
  }
  if (page.type === 'dos') {
    return <div className="lv-page lv-couv lv-dos"><div className="lv-couv-art" dangerouslySetInnerHTML={{ __html: page.art }} /></div>
  }
  if (page.type === 'vide') return <div className="lv-page" />
  if (page.type === 'sommaire') {
    return (
      <div className="lv-page" style={marges}>
        <div className="lv-sommaire">
          <h2>{page.titre}</h2>
          <ol>
            {page.entrees.map((e, i) => (
              <li key={i} className={`n${e.niveau}`}>
                <span className="lv-som-titre">{avecNotes(e.titre)}</span>
                <span className="lv-som-points" />
                <span className="lv-som-page">{e.page}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    )
  }
  return (
    <div className="lv-page" style={marges}>
      {!page.debut && <div className={`lv-titre-courant ${droite ? 'droite' : 'gauche'}`}>{avecNotes(droite ? page.chapitre : nom)}</div>}
      <div className="lv-fenetre" style={{ width: FLUX_W, height: FLUX_H }}>
        <div className={`lv-flux ${page.chapitres ? 'lv-chapitres' : ''}`} style={{ width: FLUX_W, height: FLUX_H, transform: `translateX(${-page.k * FLUX_W}px)` }}
          dangerouslySetInnerHTML={{ __html: html }} />
      </div>
      <div className={`lv-numero ${droite ? 'droite' : 'gauche'}`}>{numero}</div>
    </div>
  )
}

// Les feuilles telles qu'elles sortent de l'imprimante : A4 paysage, recto puis verso,
// deux pages côte à côte (imposition d'un livret). Rendues hors de l'application
// (dans <body>) pour que la feuille @media print n'imprime qu'elles.
// Le recto verso par défaut des imprimantes (macOS « On », Chrome) retourne la
// feuille par le bord long : les versos sont donc tournés de 180° pour que le
// livret se lise à l'endroit sans toucher au réglage.
function Impression({ pages, html, nom, reliure }) {
  const n = pages.length
  const faces = []
  for (let k = 0; k < n / 4; k++) {
    faces.push([n - 1 - 2 * k, 2 * k])     // recto : dernière | première
    faces.push([2 * k + 1, n - 2 - 2 * k]) // verso : deuxième | avant-dernière
  }
  return createPortal(
    <div className="lv-impr">
      {faces.map(([g, d], i) => (
        <div key={i} className={`lv-impr-face${i % 2 ? ' verso' : ''}`}>
          <Page numero={g + 1} page={pages[g]} html={html} nom={nom} />
          <Page numero={d + 1} page={pages[d]} html={html} nom={nom} />
          {/* Repères de pli en haut et en bas. Agrafes : deux repères sur le pli,
              à l'extérieur du livret (recto de la première feuille), cachés par les
              agrafes. Couture : trois trous au milieu du livret (dernier verso). */}
          <i className="lv-pli haut" /><i className="lv-pli bas" />
          {reliure === 'agrafes' && i === 0 && <><i className="lv-agrafage haut" /><i className="lv-agrafage bas" /></>}
          {reliure === 'couture' && i === faces.length - 1 && <><i className="lv-trou haut" /><i className="lv-trou milieu" /><i className="lv-trou bas" /></>}
        </div>
      ))}
    </div>,
    document.body,
  )
}

export default function Livret({ texte, nom, filePath, dirPath, rootDirPath, onClose }) {
  const [mode, setMode] = useState('note')
  const [dossier, setDossier] = useState(null)
  const [reliure, setReliure] = useState(() => (localStorage.getItem(RELIURE_KEY) === 'couture' ? 'couture' : 'agrafes'))
  const [mise, setMise] = useState(null)

  // Le dossier de la note : proposé quand il contient au moins deux notes.
  useEffect(() => {
    let annule = false
    dossierDeLaNote(filePath, rootDirPath).then((d) => {
      if (annule) return
      setDossier(d)
      // Un dossier déjà imprimé en entier se rouvre en entier.
      if (d && dossiersEntiers().includes(d.chemin)) setMode('dossier')
    }).catch(() => {})
    return () => { annule = true }
  }, [filePath, rootDirPath])

  // La mise en pages rend un autre arbre : elle se fait après le rendu, jamais pendant,
  // et après le chargement des polices, pour mesurer le texte tel qu'il sera imprimé.
  useEffect(() => {
    let annule = false
    setMise(null)
    const polices = ['400 13.5px Figtree', 'italic 400 13.5px Figtree', '700 13.5px Figtree', '700 24px "Bricolage Grotesque"', '800 34px "Bricolage Grotesque"', '400 11px "JetBrains Mono Variable"']
    ;(async () => {
      await Promise.all(polices.map((p) => document.fonts.load(p).catch(() => null)))
      let source = texte
      let titreImpose = null
      let couverture = ''
      let dos = ''
      if (mode === 'dossier' && dossier) {
        ;[source, couverture, dos] = await Promise.all([
          texteDuDossier(dossier),
          dossier.couverture ? lireNote(dossier.couverture) : '',
          dossier.dos ? lireNote(dossier.dos) : '',
        ])
        titreImpose = dossier.nom
      }
      // Des partitions : abcjs chargé avant la mise en pages, qui reste synchrone.
      if (/^\s*(```|~~~)\s*abc/im.test(`${source}\n${couverture}\n${dos}`)) await chargerPartitions()
      // Diagrammes et images : dessinés et mesurés d'avance, pour la même raison.
      const images = await preparer(`${source}\n\n${couverture}\n\n${dos}`, dirPath || null)
      if (!annule) setMise(construirePages(source, nom, titreImpose, { couverture, dos, images }))
    })()
    return () => { annule = true }
  }, [texte, nom, mode, dossier, dirPath])

  const choisirMode = (m) => {
    setMode(m)
    if (!dossier?.chemin) return
    const liste = dossiersEntiers().filter((c) => c !== dossier.chemin)
    if (m === 'dossier') liste.unshift(dossier.chemin)
    try { localStorage.setItem(DOSSIERS_KEY, JSON.stringify(liste.slice(0, 30))) } catch { /* rien */ }
  }

  const choisirReliure = (r) => {
    setReliure(r)
    try { localStorage.setItem(RELIURE_KEY, r) } catch { /* rien */ }
  }

  return (
    <div className="lv-fond" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <button className="lv-fermer" onClick={onClose} aria-label={t('booklet.close')}><X size={20} /></button>
      <div className="lv-choix">
        {dossier && (
          <div className="lv-seg" role="group">
            <button className={mode === 'note' ? 'actif' : ''} onClick={() => choisirMode('note')}>{t('booklet.thisNote')}</button>
            <button className={mode === 'dossier' ? 'actif' : ''} onClick={() => choisirMode('dossier')}>{t('booklet.thisFolder', { n: dossier.chemins.length })}</button>
          </div>
        )}
        <div className="lv-seg" role="group">
          <button className={reliure === 'agrafes' ? 'actif' : ''} onClick={() => choisirReliure('agrafes')}>{t('booklet.staples')}</button>
          <button className={reliure === 'couture' ? 'actif' : ''} onClick={() => choisirReliure('couture')}>{t('booklet.sewing')}</button>
        </div>
      </div>
      {mise
        ? <Livre key={`${mode}-${mise.pages.length}-${mise.titre}`} mise={mise} reliure={reliure} onClose={onClose} />
        : <div className="lv-attente">{t('booklet.preparing')}</div>}
    </div>
  )
}

// Suivi d'un livret envoyé d'un clic : une lecture de la file toutes les 2 s, 30 min au plus.
const SUIVI_PAS = 2000
const SUIVI_MAX = 30 * 60 * 1000
const SOUCIS = ['jam', 'paper', 'cover', 'ink', 'paused', 'offline']

function messageSuivi(suivi) {
  const printer = suivi.affichage
  if (suivi.phase === 'sending') return t('booklet.sending', { printer })
  if (suivi.phase === 'sent') return t('booklet.sent', { printer })
  if (suivi.phase === 'done') return t('booklet.printed', { printer })
  if (suivi.phase === 'canceled') return t('booklet.canceled')
  if (suivi.phase === 'failed') return t('booklet.printFailed', { printer })
  return t(SOUCIS.includes(suivi.souci) ? `booklet.trouble.${suivi.souci}` : 'booklet.printing', { printer })
}

// Le livret ouvert tient dans la fenêtre, avec sa barre et ses réglages.
const echelleDuLivre = () => Math.min((window.innerWidth * 0.92) / (PAGE_W * 2), (window.innerHeight - 230) / PAGE_H, 1.3)

function Livre({ mise, reliure, onClose }) {
  const { pages, html, titre: nom } = mise
  const L = pages.length / 2
  const S = pages.length / 4
  // À la bonne taille dès le premier dessin : pas de livret trop grand le temps d'une image.
  const [echelle, setEchelle] = useState(echelleDuLivre)
  const [tournees, setTournees] = useState(0)
  const [sortie, setSortie] = useState(null) // 'print' | 'pdf' pendant l'impression
  const desktop = !!window.lectorDesktop
  // Sur le Mac : l'imprimante par défaut, quand elle sort le livret d'un clic
  // (elle sait faire le recto verso), puis où en est le travail envoyé.
  const [imprimante, setImprimante] = useState(null) // { nom, affichage }
  const [suivi, setSuivi] = useState(null) // { phase, affichage, imprimante, travail, souci }
  // Pendant l'impression, seules les feuilles gardent le texte : un diagramme
  // renvoie à ses flèches par leur identifiant, qui doit désigner une copie imprimée.
  const htmlEcran = sortie ? '' : html

  useEffect(() => {
    const maj = () => setEchelle(echelleDuLivre())
    maj()
    window.addEventListener('resize', maj)
    return () => window.removeEventListener('resize', maj)
  }, [])

  useEffect(() => {
    let annule = false
    Promise.resolve(window.lectorDesktop?.imprimanteLivret?.())
      .then((r) => { if (!annule && r?.ok && r.nom) setImprimante({ nom: r.nom, affichage: r.affichage || r.nom }) })
      .catch(() => {})
    return () => { annule = true }
  }, [])

  // Le travail est suivi dans la file de l'imprimante tant que le livret reste
  // ouvert : terminé, ou arrêté (papier, bourrage, capot, encre, injoignable).
  // Un arrêt n'est annoncé qu'à la deuxième lecture d'affilée : la file garde un
  // instant l'état du travail d'avant.
  const phase = suivi?.phase
  const fileSuivie = suivi?.imprimante
  const travailSuivi = suivi?.travail
  useEffect(() => {
    if (phase !== 'printing') return undefined
    let arrete = false
    let dernier = null
    const debut = Date.now()
    const pour = (maj) => setSuivi((s) => (s?.phase === 'printing' && s.travail === travailSuivi ? maj(s) : s))
    const lire = async () => {
      const r = await Promise.resolve(window.lectorDesktop?.suivreImpression?.({ imprimante: fileSuivie, travail: travailSuivi })).catch(() => null)
      if (arrete || !r?.ok) return
      if (r.fini) { pour((s) => ({ ...s, phase: 'done', souci: null })); return }
      const confirme = r.souci && r.souci === dernier
      dernier = r.souci || null
      if (!r.souci) pour((s) => (s.souci ? { ...s, souci: null } : s))
      else if (confirme) pour((s) => (s.souci === r.souci ? s : { ...s, souci: r.souci }))
    }
    const minuterie = setInterval(() => {
      if (Date.now() - debut > SUIVI_MAX) { clearInterval(minuterie); return }
      lire()
    }, SUIVI_PAS)
    return () => { arrete = true; clearInterval(minuterie) }
  }, [phase, fileSuivie, travailSuivi])

  const annulerImpression = async () => {
    if (suivi?.phase !== 'printing') return
    const r = await Promise.resolve(window.lectorDesktop?.annulerImpression?.({ imprimante: suivi.imprimante, travail: suivi.travail })).catch(() => null)
    if (r?.ok) setSuivi((s) => (s?.phase === 'printing' ? { ...s, phase: 'canceled', souci: null } : s))
  }

  const aller = (n) => setTournees(Math.max(0, Math.min(L, n)))
  useEffect(() => {
    const touche = (e) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') aller(tournees + 1)
      else if (e.key === 'ArrowLeft') aller(tournees - 1)
    }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  })

  // Imprimer ou enregistrer en PDF : les feuilles sont dessinées d'abord, puis Lector
  // (sur le Mac) ou le navigateur prend la main. Sur le Mac, le livret part d'un
  // clic sur l'imprimante par défaut ; « Other printer » ouvre la fenêtre du système.
  const sortir = (genre, { fenetre = false } = {}) => {
    const directe = genre === 'print' && !fenetre ? imprimante : null
    setSortie(genre)
    // La fenêtre du système prend le relais : l'ancien message ne dit plus rien de vrai.
    if (directe) setSuivi({ phase: 'sending', affichage: directe.affichage })
    else if (genre === 'print') setSuivi(null)
    let fini = false
    const fin = () => {
      if (fini) return
      fini = true
      window.removeEventListener('afterprint', fin)
      document.body.classList.remove('lv-imprime')
      setSortie(null)
    }
    setTimeout(async () => {
      document.body.classList.add('lv-imprime')
      const bureau = window.lectorDesktop
      if (directe) {
        let r = null
        try { r = await bureau.imprimerLivret({ imprimante: directe.nom }) } catch { /* r reste null : échec */ } finally { fin() }
        setSuivi(r?.ok
          ? { phase: Number.isInteger(r.travail) ? 'printing' : 'sent', affichage: directe.affichage, imprimante: r.imprimante, travail: r.travail, souci: null }
          : { phase: 'failed', affichage: directe.affichage })
        return
      }
      if (genre === 'pdf' && bureau?.pdfLivret) {
        try { await bureau.pdfLivret(nom.replace(/`/g, '')) } finally { fin() }
        return
      }
      if (genre === 'print' && bureau?.imprimerLivret) {
        try { await bureau.imprimerLivret() } finally { fin() }
        return
      }
      window.addEventListener('afterprint', fin)
      window.print()
      setTimeout(fin, 120000)
    }, 400)
  }

  const decalage = tournees === 0 ? -0.5 : tournees === L ? 0.5 : 0
  const info = tournees === 0 ? t('booklet.cover')
    : tournees === L ? t('booklet.end')
    : t('booklet.pages', { left: tournees * 2, right: tournees * 2 + 1 })

  return (
    <>
      <div style={{ width: PAGE_W * 2 * echelle, height: PAGE_H * echelle, marginTop: 40 }}>
        <div className="lv-echelle" style={{ transform: `scale(${echelle})` }}>
          <div className="lv-scene">
            <div className="lv-livre" style={{ transform: `translateX(${decalage * PAGE_W}px)` }}>
              {Array.from({ length: L }, (_, i) => {
                const tournee = i < tournees
                return (
                  <div key={i} className={`lv-feuille${tournee ? ' tournee' : ''}`} style={{ zIndex: tournee ? i + 1 : L - i }}
                    onClick={() => aller(tournee ? i : i + 1)}>
                    <div className="lv-face avant">
                      <Page numero={2 * i + 1} page={pages[2 * i]} html={htmlEcran} nom={nom} />
                      {i === 0 && reliure === 'agrafes' && <><i className="lv-agrafage-3d haut" /><i className="lv-agrafage-3d bas" /></>}
                    </div>
                    <div className="lv-face arriere"><Page numero={2 * i + 2} page={pages[2 * i + 1]} html={htmlEcran} nom={nom} /></div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
      <div className="lv-barre">
        <button onClick={() => aller(tournees - 1)} disabled={tournees === 0} aria-label={t('booklet.prev')}><ChevronLeft size={20} /></button>
        <span className="lv-info">{info}</span>
        <button onClick={() => aller(tournees + 1)} disabled={tournees === L} aria-label={t('booklet.next')}><ChevronRight size={20} /></button>
        <button className="lv-imprimer" onClick={() => sortir('print')} disabled={!!sortie}><Printer size={16} />{t('booklet.print')}</button>
        <button className="lv-texte" onClick={() => sortir('pdf')} disabled={!!sortie}><FileDown size={16} />{t('booklet.savePdf')}</button>
      </div>
      {/* Sur le Mac, la ligne du suivi garde sa place : rien ne saute quand elle se remplit. */}
      {desktop && (
        <div className={`lv-suivi${suivi?.souci || suivi?.phase === 'failed' ? ' souci' : ''}`} role="status" aria-live="polite">
          {suivi && <span>{messageSuivi(suivi)}</span>}
          {suivi?.phase === 'printing' && <button className="lv-lien" onClick={annulerImpression}>{t('booklet.cancelPrint')}</button>}
        </div>
      )}
      <div className="lv-sous">
        {t('booklet.sheets', { pages: pages.length, sheets: S })} · {imprimante
          ? <>{t('booklet.directHint', { printer: imprimante.affichage })} · <button className="lv-lien" onClick={() => sortir('print', { fenetre: true })} disabled={!!sortie}>{t('booklet.otherPrinter')}</button></>
          : t('booklet.printHint')}
        <br />
        {sortie === 'pdf' && !desktop ? t('booklet.pdfWeb') : t(reliure === 'couture' ? 'booklet.bindSewing' : 'booklet.bindStaples')}
      </div>
      {sortie && <Impression pages={pages} html={html} nom={nom} reliure={reliure} />}
    </>
  )
}
