import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { createPortal } from 'react-dom'
import { createRoot } from 'react-dom/client'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ChevronLeft, ChevronRight, Printer, X } from 'lucide-react'
import { t } from '../services/i18n'
import './LivretSimulation.css'

// Simulation d'un livret imprimé : la note est mise en pages A5 comme un livre
// (couverture, chapitres sur les pages de droite, numéros dans les coins
// extérieurs, titre courant), puis feuilletée en 3D. La mise en pages se fait
// avec des colonnes CSS : chaque page est une colonne de la note.

// A5 à 96 dpi, marges de livre (la marge côté reliure est la plus large).
const PAGE_W = 559, PAGE_H = 794
const M_HAUT = 68, M_BAS = 76, M_INT = 68, M_EXT = 45
const FLUX_W = PAGE_W - M_INT - M_EXT, FLUX_H = PAGE_H - M_HAUT - M_BAS

// Découpe la note en pages. Renvoie le HTML (avec pages blanches ajoutées avant
// les chapitres qui tomberaient à gauche) et les titres de chapitre par page.
function paginer(texte) {
  // La note en HTML : rendue hors écran, de façon synchrone, puis relue.
  const source = document.createElement('div')
  const racine = createRoot(source)
  flushSync(() => racine.render(<ReactMarkdown remarkPlugins={[remarkGfm]}>{texte}</ReactMarkdown>))
  const html = source.innerHTML
  racine.unmount()
  const m = document.createElement('div')
  m.className = 'lv-flux lv-mesure'
  m.style.cssText = `width:${FLUX_W}px;height:${FLUX_H}px`
  m.innerHTML = html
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
    // Titre courant de droite : le chapitre (titre 1), ou la section (titre 2)
    // quand le seul titre 1 est le titre de la note.
    const h1 = [...m.querySelectorAll('h1')]
    const niveau = h1.length > 1 ? 'h1' : 'h2'
    const sections = [...m.querySelectorAll(niveau)].map((h) => ({ page: page(h), titre: sansEmoji(h.textContent) }))
    const debuts = h1.map((h) => page(h))
    const titre = sansEmoji(h1[0]?.textContent || '')
    return { html: m.innerHTML, nb, sections, debuts, titre }
  } finally {
    m.remove()
  }
}

// Les emojis sortent en gris à l'impression : retirés des titres courants et de la couverture.
const sansEmoji = (t) => String(t).replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim()

function construirePages(texte, nom) {
  const { html, nb, sections, debuts, titre } = paginer(texte)
  const pages = [{ type: 'couverture' }, { type: 'vide' }]
  for (let k = 0; k < nb; k++) {
    const sec = sections.filter((c) => c.page <= k).pop()
    // Pas de titre courant sur la page où commence un chapitre : son grand titre suffit.
    pages.push({ type: 'texte', k, chapitre: sec?.titre || '', debut: debuts.includes(k) })
  }
  while (pages.length % 4) pages.push({ type: 'vide' })
  // La couverture et le titre courant prennent le premier titre de la note, sinon le nom du fichier.
  return { pages, html, titre: titre || sansEmoji(nom) }
}

function Page({ numero, page, html, nom }) {
  const droite = numero % 2 === 1
  const marges = { paddingTop: M_HAUT, paddingBottom: M_BAS, paddingLeft: droite ? M_INT : M_EXT, paddingRight: droite ? M_EXT : M_INT }
  if (page.type === 'couverture') {
    return <div className="lv-page lv-couv"><h1>{nom}</h1><div className="lv-filet" /></div>
  }
  if (page.type === 'vide') return <div className="lv-page" />
  return (
    <div className="lv-page" style={marges}>
      {!page.debut && <div className={`lv-titre-courant ${droite ? 'droite' : 'gauche'}`}>{droite ? page.chapitre : nom}</div>}
      <div className="lv-fenetre" style={{ width: FLUX_W, height: FLUX_H }}>
        <div className="lv-flux" style={{ width: FLUX_W, height: FLUX_H, transform: `translateX(${-page.k * FLUX_W}px)` }}
          dangerouslySetInnerHTML={{ __html: html }} />
      </div>
      <div className={`lv-numero ${droite ? 'droite' : 'gauche'}`}>{numero}</div>
    </div>
  )
}


// Une feuille A4 imprimée recto verso, vue en deux moitiés (gauche et droite)
// qui se plient à la reliure. Les pages suivent l'imposition d'un livret :
// feuille k, recto = [dernière-2k | 2k+1], verso = [2k+2 | avant-dernière-2k].
function FeuilleA4({ k, pages, html, nom, style, plie, onTransitionEnd }) {
  const n = pages.length
  const demi = (cote, avant, arriere) => (
    <div className={`lv-demi ${cote}`} style={cote === 'gauche' && plie ? { transform: 'translateZ(-1px) rotateY(-180deg)' } : undefined}>
      <div className="lv-face avant">
        <Page numero={avant + 1} page={pages[avant]} html={html} nom={nom} />
        {k === 0 && cote === 'droite' && <><i className="lv-agrafage-3d haut" /><i className="lv-agrafage-3d bas" /></>}
      </div>
      <div className="lv-face arriere"><Page numero={arriere + 1} page={pages[arriere]} html={html} nom={nom} /></div>
    </div>
  )
  return (
    <div className="lv-sh" style={style} onTransitionEnd={onTransitionEnd}>
      {demi('gauche', n - 1 - 2 * k, n - 2 - 2 * k)}
      {demi('droite', 2 * k, 2 * k + 1)}
    </div>
  )
}


// Le bonhomme : il regarde l'imprimante, plie la pile, agrafe, puis lit.
// Chaque bras est un segment qui tourne autour de l'épaule (0° = le long du corps).
const EPAULE_Y = 418
function Bras({ angle, x, ton, anim }) {
  return (
    <g style={{ transformOrigin: `${x}px ${EPAULE_Y}px`, transform: `rotate(${angle}deg)`, transition: 'transform .6s cubic-bezier(.45,.05,.25,1)' }}>
      <g className={anim ? 'lv-secoue' : undefined} style={{ transformOrigin: `${x}px ${EPAULE_Y}px` }}>
        <line x1={x} y1={EPAULE_Y} x2={x} y2={EPAULE_Y + 240} stroke={ton} strokeWidth="22" strokeLinecap="round" />
        <circle cx={x} cy={EPAULE_Y + 244} r="13" fill="#F1C9A5" />
      </g>
    </g>
  )
}

function Bonhomme({ pose, agr, visible }) {
  const front = pose === 'attend' ? -4
    : pose === 'plie' ? -84
    : pose === 'agrafe' ? [-80, -139, -134, -47, -43, -8][agr]
    : -74
  const back = pose === 'attend' ? 4 : pose === 'plie' ? -88 : pose === 'agrafe' ? -84 : 6
  const regard = pose === 'lit' ? 4 : 0
  return (
    <svg className="lv-bonhomme" viewBox="0 0 1118 800" style={{ opacity: visible ? 1 : 0 }} aria-hidden="true">
      <ellipse cx="90" cy="792" rx="64" ry="8" fill="#0006" />
      <rect x="70" y="580" width="20" height="205" rx="9" fill="#33475b" />
      <rect x="94" y="580" width="20" height="205" rx="9" fill="#33475b" />
      <rect x="64" y="776" width="32" height="14" rx="7" fill="#1D1A16" />
      <rect x="90" y="776" width="32" height="14" rx="7" fill="#1D1A16" />
      <Bras angle={back} x={70} ton="#C98A2B" />
      <rect x="60" y="392" width="62" height="205" rx="26" fill="#E9A23B" />
      <circle cx="91" cy="345" r="42" fill="#F1C9A5" />
      <ellipse cx="91" cy="312" rx="50" ry="17" fill="#1D1A16" />
      <circle cx="97" cy="294" r="5" fill="#1D1A16" />
      <circle cx={104} cy={346 + regard} r="4.5" fill="#1D1A16" />
      <circle cx={122} cy={346 + regard} r="4.5" fill="#1D1A16" />
      <path d={`M104 ${364 + regard} q9 8 18 0`} stroke="#1D1A16" strokeWidth="3" fill="none" strokeLinecap="round" />
      <Bras angle={front} x={110} ton="#E9A23B" anim={pose === 'plie'} />
    </svg>
  )
}

// Les feuilles telles qu'elles sortent de l'imprimante : A4 paysage, recto puis verso,
// deux pages côte à côte (imposition d'un livret). Rendues hors de l'application
// (dans <body>) pour que la feuille @media print n'imprime qu'elles.
// Le recto verso par défaut des imprimantes (macOS « On », Chrome) retourne la
// feuille par le bord long : les versos sont donc tournés de 180° pour que le
// livret se lise à l'endroit sans toucher au réglage.
function Impression({ pages, html, nom }) {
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
          {/* Repères de pli en haut et en bas ; sur l'extérieur du livret (recto de la
              première feuille), deux repères d'agrafes sur le pli, cachés par les agrafes. */}
          <i className="lv-pli haut" /><i className="lv-pli bas" />
          {i === 0 && <><i className="lv-agrafage haut" /><i className="lv-agrafage bas" /></>}
        </div>
      ))}
    </div>,
    document.body,
  )
}

function transformFeuille(k, S, phase, etape) {
  const dz = etape === 'impression' ? k * 2 : (S - k) * 2
  const dy = -k * 3
  switch (phase) {
    case 'attente': return `translateY(-900px) translateZ(${dz}px)`
    case 'sortie': return `translateY(0px) translateZ(${dz}px)`
    case 'retourne': return `translateY(0px) translateZ(${dz}px) rotateY(180deg)`
    case 'pile': return `translate(0px, ${dy}px) translateZ(${dz}px) rotateY(180deg)`
    default: return `translate(0px, ${dy}px) translateZ(${dz}px) rotateY(0deg)`
  }
}

export default function LivretSimulation({ texte, nom, onClose }) {
  // La mise en pages rend un autre arbre : elle se fait après le rendu, jamais pendant.
  const [mise, setMise] = useState(null)
  useEffect(() => {
    // Les polices du livret d'abord : la mise en pages mesure le texte tel qu'il sera imprimé.
    let annule = false
    const polices = ['400 13.5px Figtree', 'italic 400 13.5px Figtree', '700 13.5px Figtree', '700 24px "Bricolage Grotesque"', '800 34px "Bricolage Grotesque"', '400 11px "JetBrains Mono Variable"']
    Promise.all(polices.map((p) => document.fonts.load(p).catch(() => null)))
      .then(() => { if (!annule) setMise(construirePages(texte, nom)) })
    return () => { annule = true }
  }, [texte, nom])
  if (!mise) return <div className="lv-fond"><div className="lv-legende">{t('booklet.preparing')}</div></div>
  return <Simulation mise={mise} onClose={onClose} />
}

function Simulation({ mise, onClose }) {
  const { pages, html, titre: nom } = mise
  const L = pages.length / 2
  const S = pages.length / 4
  const [echelle, setEchelle] = useState(1)
  const [run, setRun] = useState(0)
  const [etape, setEtape] = useState('impression') // impression, pli, agrafes, livre
  const [phases, setPhases] = useState(() => Array(S).fill('attente'))
  const [plie, setPlie] = useState(false)
  const [agr, setAgr] = useState(0)
  const [legende, setLegende] = useState('')
  const [tournees, setTournees] = useState(0)
  const [petit, setPetit] = useState(false)
  const [imprime, setImprime] = useState(false)
  const saute = useRef(false)

  useEffect(() => {
    const maj = () => setEchelle(Math.min((window.innerWidth * 0.92) / (PAGE_W * 2), (window.innerHeight - 200) / 800, 1.3))
    maj()
    window.addEventListener('resize', maj)
    return () => window.removeEventListener('resize', maj)
  }, [])

  // Le film : l'imprimante sort chaque feuille (recto puis verso), on prend la
  // pile, on la plie en deux, on agrafe sur le pli, puis on feuillette.
  useEffect(() => {
    const T = []
    saute.current = false
    // « Skip » arrête le film : les étapes encore prévues ne s'appliquent plus.
    const at = (ms, fn) => T.push(setTimeout(() => { if (!saute.current) fn() }, ms))
    const mettre = (k, ph) => setPhases((p) => p.map((v, i) => (i === k ? ph : v)))
    setEtape('impression'); setPhases(Array(S).fill('attente')); setPlie(false); setAgr(0); setTournees(0); setPetit(false)
    setLegende(t('booklet.step.start'))
    for (let k = 0; k < S; k++) {
      const d = 800 + k * 2300
      at(d, () => { mettre(k, 'sortie'); setLegende(t('booklet.step.front', { n: k + 1, total: S })) })
      at(d + 1100, () => { mettre(k, 'retourne'); setLegende(t('booklet.step.back', { n: k + 1, total: S })) })
      at(d + 2000, () => mettre(k, 'pile'))
    }
    const fin = 800 + S * 2300 + 300
    at(fin, () => { setEtape('pli'); setPhases(Array(S).fill('plat')); setLegende(t('booklet.step.fold')) })
    at(fin + 1100, () => setPlie(true))
    const agrafage = fin + 1100 + 1400 + S * 0 + 900
    at(agrafage, () => { setEtape('agrafes'); setLegende(t('booklet.step.staple')) })
    ;[1, 2, 3, 4, 5].forEach((v, i) => at(agrafage + 1500 + i * 650, () => setAgr(v)))
    const lecture = agrafage + 1500 + 5 * 650 + 900
    at(lecture, () => { setEtape('lecture'); setLegende(t('booklet.step.read')) })
    at(lecture + 80, () => setPetit(true))
    for (let i = 1; i <= 4; i++) at(lecture + 1400 + i * 1500, () => setTournees(i))
    at(lecture + 1400 + 5 * 1500 + 600, () => { setPetit(false); setEtape('livre'); setLegende(t('booklet.step.done')) })
    return () => T.forEach(clearTimeout)
  }, [run, S])

  // Imprime le livret : les feuilles sont dessinées d'abord, puis la fenêtre d'impression s'ouvre.
  const imprimer = () => {
    setImprime(true)
    let fini = false
    const fin = () => {
      if (fini) return
      fini = true
      window.removeEventListener('afterprint', fin)
      document.body.classList.remove('lv-imprime')
      setImprime(false)
    }
    setTimeout(async () => {
      document.body.classList.add('lv-imprime')
      // Sur le Mac, Lector règle lui-même la fenêtre d'impression.
      if (window.lectorDesktop?.imprimerLivret) {
        try { await window.lectorDesktop.imprimerLivret() } finally { fin() }
        return
      }
      window.addEventListener('afterprint', fin)
      window.print()
      setTimeout(fin, 120000)
    }, 400)
  }

  const aller = (n) => setTournees(Math.max(0, Math.min(L, n)))
  useEffect(() => {
    const touche = (e) => {
      if (e.key === 'Escape') onClose()
      else if (etape === 'livre' && e.key === 'ArrowRight') aller(tournees + 1)
      else if (etape === 'livre' && e.key === 'ArrowLeft') aller(tournees - 1)
    }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  })

  const decalage = tournees === 0 ? -0.5 : tournees === L ? 0.5 : 0
  const info = tournees === 0 ? t('booklet.cover')
    : tournees === L ? t('booklet.end')
    : t('booklet.pages', { left: tournees * 2, right: tournees * 2 + 1 })
  const film = etape === 'impression' || etape === 'pli' || etape === 'agrafes'
  const livre = etape === 'livre'
  const pose = etape === 'impression' ? 'attend' : etape === 'pli' ? 'plie' : etape === 'agrafes' ? 'agrafe' : 'lit'
  const enPile = etape === 'agrafes'
  const transfPile = enPile ? `translate(-${PAGE_W / 2}px, -300px) scale(1)` : 'translate(0px, 0px) scale(0.6)'

  return (
    <div className="lv-fond" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <button className="lv-fermer" onClick={onClose} aria-label={t('booklet.close')}><X size={20} /></button>
      <div className="lv-legende">{legende}</div>
      <div style={{ width: PAGE_W * 2 * echelle, height: 800 * echelle, marginTop: 34 }}>
        <div className="lv-echelle" style={{ transform: `scale(${echelle})` }}>
          {film && (
            <div className="lv-plateau">
              <div className={`lv-pile${etape === 'pli' ? ' leve' : ''}`} style={{ transform: transfPile }}>
                {Array.from({ length: S }, (_, k) => (
                  <FeuilleA4 key={k} k={k} pages={pages} html={html} nom={nom} plie={plie}
                    style={{ transform: transformFeuille(k, S, phases[k], etape) }} />
                ))}
              </div>
              <div className="lv-imprimante" style={{ opacity: enPile ? 0 : 1 }}>
                <div className="lv-imp-haut" />
                <div className="lv-imp-corps"><span className="lv-led" /><span>Lector</span></div>
                <div className="lv-imp-fente" />
              </div>
              {enPile && (
                <>
                  <div className="lv-agrafe" style={{ top: 198, opacity: agr >= 2 ? 1 : 0 }} />
                  <div className="lv-agrafe" style={{ top: 596, opacity: agr >= 4 ? 1 : 0 }} />
                  <div className="lv-agrafeuse" style={{ top: agr >= 3 ? 596 : 198, left: agr === 0 || agr === 5 ? 120 : 215, opacity: agr === 0 || agr === 5 ? 0 : 1,
                    transform: agr === 2 || agr === 4 ? 'scaleY(.8)' : 'scaleY(1)' }}><i /></div>
                </>
              )}
            </div>
          )}
          {!film && (
            <div className="lv-scene" style={{ transform: petit ? 'translate(90px, 0px) scale(0.62)' : 'none', transition: 'transform 1s cubic-bezier(.45,.05,.25,1)', pointerEvents: livre ? 'auto' : 'none' }}>
              <div className="lv-livre" style={{ transform: `translateX(${decalage * PAGE_W}px)` }}>
                {Array.from({ length: L }, (_, i) => {
                  const tournee = i < tournees
                  return (
                    <div key={i} className={`lv-feuille${tournee ? ' tournee' : ''}`} style={{ zIndex: tournee ? i + 1 : L - i }}
                      onClick={() => aller(tournee ? i : i + 1)}>
                      <div className="lv-face avant"><Page numero={2 * i + 1} page={pages[2 * i]} html={html} nom={nom} /></div>
                      <div className="lv-face arriere"><Page numero={2 * i + 2} page={pages[2 * i + 1]} html={html} nom={nom} /></div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
          <Bonhomme pose={pose} agr={agr} visible={!livre} />
        </div>
      </div>
      <div className="lv-barre">
        {!livre ? (
          <button className="lv-texte" onClick={() => { saute.current = true; setPetit(false); setEtape('livre'); setPhases(Array(S).fill('plat')); setLegende(t('booklet.step.done')) }}>{t('booklet.skip')}</button>
        ) : (
          <>
            <button onClick={() => aller(tournees - 1)} disabled={tournees === 0} aria-label={t('booklet.prev')}><ChevronLeft size={20} /></button>
            <span className="lv-info">{info}</span>
            <button onClick={() => aller(tournees + 1)} disabled={tournees === L} aria-label={t('booklet.next')}><ChevronRight size={20} /></button>
            <button className="lv-texte" onClick={() => setRun((r) => r + 1)}>{t('booklet.replay')}</button>
            <button className="lv-imprimer" onClick={imprimer}><Printer size={16} />{t('booklet.print')}</button>
          </>
        )}
      </div>
      <div className="lv-sous">{t('booklet.sheets', { pages: pages.length, sheets: S })}{livre ? ` · ${t('booklet.printHint')}` : ''}</div>
      {imprime && <Impression pages={pages} html={html} nom={nom} />}
    </div>
  )
}
