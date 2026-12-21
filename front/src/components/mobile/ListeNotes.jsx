// L'écran des notes du téléphone, comme dans Bear : les dossiers puis les
// notes, la plus récente en haut, avec leurs premières lignes. Toucher un
// dossier y entre, toucher une note l'ouvre ; le geste retour remonte.
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { CalendarCheck, ChevronLeft, ChevronRight, Ellipsis, FileText, Folder, History, Pin, PinOff, Search, SquarePen, Trash2, X } from 'lucide-react'
import fileSystem from '../../services/fileSystem'
import { lireApercu } from '../../services/apercus'
import { empiler } from '../../services/retour'
import { abonner, etatTaches } from '../../services/rappels'
import Balayage from './Balayage'
import { apercuDossier } from './apercusRetour'
import { trouverNotes } from '../../utils/trouverNotes'
import { avecBrouillons, lireBrouillons } from '../../utils/brouillonsLocaux.js'
import { t } from '../../services/i18n'
import './ListeNotes.css'

const nomDe = (n) => n.name.replace(/\.(md|markdown)$/i, '')
const heure = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', hour12: false })
const jourCourt = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' })
const jourLong = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' })
const jourSemaine = new Intl.DateTimeFormat('en', { weekday: 'long' })

const instant = (n) => {
  const d = typeof n.mtime === 'number' ? n.mtime : Date.parse(n.mtime || n.modified || '')
  return Number.isFinite(d) ? d : null
}

/** « 14:32 », « Yesterday », « Friday », « 18 Dec » ou « 18 Dec 2025 ». */
function quand(ms, maintenant) {
  const d = new Date(ms), m = new Date(maintenant)
  const jour = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const ecart = Math.round((jour(m) - jour(d)) / 86400000)
  if (ecart <= 0) return heure.format(d)
  if (ecart === 1) return t('liste.yesterday')
  if (ecart < 7) return jourSemaine.format(d)
  return d.getFullYear() === m.getFullYear() ? jourCourt.format(d) : jourLong.format(d)
}

const compter = (noeuds) => noeuds.reduce((s, n) => s + (n.isDirectory ? compter(n.children || []) : 1), 0)
const trouverDossier = (noeuds, chemin) => {
  for (const n of noeuds) {
    if (!n.isDirectory) continue
    if (n.path === chemin) return n
    if (chemin.startsWith(`${n.path}/`)) return trouverDossier(n.children || [], chemin)
  }
  return null
}

/** Toutes les notes, chacune avec le nom de ses dossiers (« Jardin / Potager »). */
function toutesLesNotes(arbre) {
  const plat = []
  const marcher = (ns, chemins) => {
    for (const n of ns) {
      if (n.isDirectory) marcher(n.children || [], chemins ? `${chemins} / ${n.name}` : n.name)
      else plat.push({ ...n, dossier: chemins })
    }
  }
  marcher(arbre, '')
  return plat
}

/** Dossiers par nom, puis notes de la plus récente à la plus ancienne. */
function ranger(noeuds) {
  const parNom = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  const dossiers = noeuds.filter((n) => n.isDirectory).sort(parNom)
  const notes = noeuds.filter((n) => !n.isDirectory)
    .sort((a, b) => ((instant(b) ?? -1) - (instant(a) ?? -1)) || parNom(a, b))
  return { dossiers, notes }
}

const LigneNote = memo(function LigneNote({ note, active, epinglee, provisoire, maintenant, dossier, onOuvrir, onActions, onEpingler, onSupprimer }) {
  const ref = useRef(null)
  const [apercu, setApercu] = useState(null)
  const date = instant(note)
  const titre = (provisoire && (apercu?.titre || t('note.new'))) || nomDe(note)

  // L'aperçu se lit quand la ligne approche de l'écran, et se relit si la note a changé.
  useEffect(() => {
    let arret = null
    const oeil = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return
      oeil.disconnect()
      arret = lireApercu({ chemin: note.path, mtime: note.mtime, nom: nomDe(note), provisoire }, setApercu)
    }, { rootMargin: '300px' })
    oeil.observe(ref.current)
    return () => { oeil.disconnect(); arret?.() }
  }, [note.path, note.mtime, provisoire])

  const ligne = (
    <button
      ref={ref}
      className={`liste-note${active ? ' active' : ''}`}
      onClick={() => onOuvrir(note.path)}
      onContextMenu={onActions ? (e) => { e.preventDefault(); onActions({ path: note.path, nom: titre, epinglee }) } : undefined}
      data-path={note.path}
    >
      <span className="liste-note-titre">
        {epinglee && <Pin size={14} className="liste-note-epingle" aria-label={t('note.pinnedLabel')} />}
        {titre}
      </span>
      <span className="liste-note-texte">{apercu?.texte || ' '}</span>
      <span className="liste-note-pied">
        {date !== null && quand(date, maintenant)}
        {dossier && <span className="liste-note-dossier">{dossier}</span>}
      </span>
    </button>
  )
  if (!onEpingler && !onSupprimer) return ligne
  return (
    <Balayage
      droite={onEpingler && { icone: epinglee ? PinOff : Pin, texte: epinglee ? t('note.unpin') : t('note.pin'), faire: () => onEpingler(note.path) }}
      gauche={onSupprimer && { icone: Trash2, texte: t('note.delete'), ton: 'danger', faire: () => onSupprimer(note.path), disparait: true }}
    >
      {ligne}
    </Balayage>
  )
})

export default function ListeNotes({ rootDirPath, currentFilePath, nouvelle = null, refreshKey = 0, visible, onOuvrirNote, onOpenToday, todayCount = 0, onOpenRecent, recentCount = 0, onNouvelleNote, onOutils, onRechercherPartout, onActions = null, onEpingler = null, onSupprimer = null }) {
  const [lu, setLu] = useState([])
  // Une note qu'on vient d'écrire se montre en tête avant d'être relue du casier.
  const arbre = useMemo(() => avecBrouillons(lu, nouvelle, t('note.new'), undefined, Date.now()), [lu, nouvelle])
  const [charge, setCharge] = useState(false)
  const [chemin, setChemin] = useState(null) // dossier ouvert ; null : la racine
  const [sens, setSens] = useState('')
  const [requete, setRequete] = useState('')
  const [maintenant, setMaintenant] = useState(() => Date.now())
  const defile = useRef(null)
  const hauteurs = useRef(new Map()) // dossier → défilement, pour y revenir au même endroit
  const empreinte = useRef('')

  const charger = useCallback(async () => {
    if (!rootDirPath) return
    const noeuds = await fileSystem.listDirectoryFiles(rootDirPath)
    if (noeuds === null) return // liste illisible (réseau) : on garde la précédente
    const cle = JSON.stringify(noeuds)
    if (cle !== empreinte.current) {
      empreinte.current = cle
      setLu(noeuds)
    }
    setCharge(true)
  }, [rootDirPath])

  useEffect(() => { empreinte.current = ''; setCharge(false); setChemin(null) }, [rootDirPath])
  useEffect(() => { charger() }, [charger, refreshKey])
  // De retour sur la liste : la note qu'on vient d'écrire remonte en tête.
  useEffect(() => { if (visible) { setMaintenant(Date.now()); charger() } }, [visible, charger])
  useEffect(() => {
    let minuteur = null
    const bientot = () => { clearTimeout(minuteur); minuteur = setTimeout(charger, 300) }
    window.addEventListener('lector-chaine-change', bientot)
    window.addEventListener('lector-chaine-ecrite', bientot)
    const pouls = setInterval(charger, 30000)
    return () => {
      clearTimeout(minuteur); clearInterval(pouls)
      window.removeEventListener('lector-chaine-change', bientot)
      window.removeEventListener('lector-chaine-ecrite', bientot)
    }
  }, [charger])

  const aller = useCallback((vers, sensDuPas) => {
    hauteurs.current.set(chemin, defile.current?.scrollTop || 0)
    setRequete('')
    setSens(sensDuPas)
    setChemin(vers)
  }, [chemin])

  // Le dossier est supprimé ou renommé ailleurs : retour à la racine.
  const dossier = useMemo(() => (chemin ? trouverDossier(arbre, chemin) : null), [arbre, chemin])
  useEffect(() => { if (chemin && charge && !dossier) setChemin(null) }, [chemin, charge, dossier])

  const parent = useMemo(() => {
    if (!chemin) return null
    const i = chemin.lastIndexOf('/')
    const haut = chemin.slice(0, i)
    return haut && trouverDossier(arbre, haut) ? haut : null
  }, [arbre, chemin])
  useEffect(() => {
    if (!chemin) return undefined
    return empiler(() => aller(parent, 'recule'), apercuDossier(() => defile.current?.querySelector('.liste-corps')))
  }, [chemin]) // eslint-disable-line react-hooks/exhaustive-deps

  // Chaque dossier garde son défilement ; un nouveau s'ouvre en haut.
  useEffect(() => { if (defile.current) defile.current.scrollTop = hauteurs.current.get(chemin) || 0 }, [chemin])

  const contenu = chemin ? dossier?.children || [] : arbre
  const { dossiers, notes } = useMemo(() => ranger(contenu), [contenu])

  const toutes = useMemo(() => toutesLesNotes(arbre), [arbre])

  // Les épinglées en tête : toutes à la racine (avec leur dossier), les siennes dans un dossier.
  const { epingles } = useSyncExternalStore(abonner, etatTaches)
  const { fixees, libres } = useMemo(() => {
    const ici = new Set(epingles)
    if (!ici.size) return { fixees: [], libres: notes }
    const candidates = chemin ? notes : toutes
    return {
      fixees: ranger(candidates.filter((n) => ici.has(n.path))).notes,
      libres: notes.filter((n) => !ici.has(n.path)),
    }
  }, [epingles, notes, toutes, chemin])

  const trouvees = useMemo(() => trouverNotes(toutes, requete, 40), [toutes, requete])

  const provisoires = useMemo(() => new Set(lireBrouillons()), [arbre, maintenant]) // eslint-disable-line react-hooks/exhaustive-deps
  const ligne = (n, avecDossier) => (
    <LigneNote
      key={n.path}
      note={n}
      dossier={avecDossier ? n.dossier : null}
      provisoire={provisoires.has(n.path)}
      epinglee={epingles.includes(n.path)}
      active={n.path === currentFilePath}
      maintenant={maintenant}
      onOuvrir={onOuvrirNote}
      onActions={onActions}
      onEpingler={onEpingler}
      onSupprimer={onSupprimer}
    />
  )

  const titre = chemin ? (dossier?.name || '') : t('app.files')
  const nomParent = parent ? parent.slice(parent.lastIndexOf('/') + 1) : t('app.files')
  const rien = charge && !chemin && !arbre.length

  return (
    <div className="liste-notes" aria-hidden={!visible} inert={!visible}>
      <div className="liste-defile" ref={defile}>
        <header className="liste-tete">
          <div className="liste-barre">
            {chemin ? (
              <button className="liste-parent" onClick={() => aller(parent, 'recule')}>
                <ChevronLeft size={22} aria-hidden="true" /><span>{nomParent}</span>
              </button>
            ) : <span />}
            <button className="liste-icone" onClick={onOutils} aria-label={t('app.tools')} title={t('app.tools')} data-testid="outils">
              <Ellipsis size={22} />
            </button>
          </div>
          <h1 className="liste-titre">{titre}</h1>
          <div className="liste-recherche">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              enterKeyHint="search"
              autoCorrect="off"
              spellCheck={false}
              placeholder={t('sidebar.searchFile')}
              aria-label={t('sidebar.searchFile')}
              value={requete}
              onChange={(e) => setRequete(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && trouvees?.length) { onOuvrirNote(trouvees[0].path); e.currentTarget.blur() } }}
            />
            {requete && (
              <button className="liste-effacer" onClick={() => setRequete('')} aria-label={t('liste.clearSearch')}><X size={16} /></button>
            )}
          </div>
        </header>

        {trouvees ? (
          <div className="liste-corps">
            {trouvees.map((n) => ligne(n, true))}
            {!trouvees.length && <p className="liste-vide">{t('sidebar.searchNone')}</p>}
            {onRechercherPartout && (
              <button className="liste-ligne liste-partout" onClick={() => onRechercherPartout(requete)}>
                <Search size={19} className="liste-ligne-icone" aria-hidden="true" />
                <span className="liste-ligne-nom">{t('liste.searchInside', { q: requete })}</span>
              </button>
            )}
          </div>
        ) : (
          <div key={chemin || 'racine'} className={`liste-corps${sens ? ` ${sens}` : ''}`}>
            {!chemin && (onOpenToday || onOpenRecent) && (
              <div className="liste-groupe">
                {onOpenToday && (
                  <button className="liste-ligne" onClick={onOpenToday}>
                    <CalendarCheck size={20} className="liste-ligne-icone" aria-hidden="true" />
                    <span className="liste-ligne-nom">{t('tasks.today')}</span>
                    {todayCount > 0 && <span className="liste-compte fort">{todayCount}</span>}
                    <ChevronRight size={18} className="liste-chevron" aria-hidden="true" />
                  </button>
                )}
                {onOpenRecent && (
                  <button className="liste-ligne" onClick={onOpenRecent}>
                    <History size={20} className="liste-ligne-icone" aria-hidden="true" />
                    <span className="liste-ligne-nom">{t('recent.title')}</span>
                    {recentCount > 0 && <span className="liste-compte fort">{recentCount}</span>}
                    <ChevronRight size={18} className="liste-chevron" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
            {dossiers.length > 0 && (
              <div className="liste-groupe">
                {dossiers.map((d) => (
                  <button key={d.path} className="liste-ligne" onClick={() => aller(d.path, 'avance')}>
                    <Folder size={20} className="liste-ligne-icone" aria-hidden="true" />
                    <span className="liste-ligne-nom">{d.name}</span>
                    <span className="liste-compte">{compter(d.children || [])}</span>
                    <ChevronRight size={18} className="liste-chevron" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
            {fixees.length > 0 && (
              <section className="liste-notes-groupe" aria-label={t('liste.pinned')}>
                <h2 className="liste-section">{t('liste.pinned')}</h2>
                {fixees.map((n) => ligne(n, !chemin))}
              </section>
            )}
            {libres.length > 0 && (
              <section className={`liste-notes-groupe${fixees.length ? ' suite' : ''}`}>
                {fixees.length > 0 && <h2 className="liste-section">{t('app.files')}</h2>}
                {libres.map((n) => ligne(n, false))}
              </section>
            )}
            {rien && (
              <p className="liste-vide"><FileText size={28} aria-hidden="true" />{t('liste.none')}</p>
            )}
          </div>
        )}
      </div>
      {onNouvelleNote && (
        <button className="liste-nouvelle" onClick={() => onNouvelleNote(chemin)} aria-label={t('note.new')} title={t('note.new')} data-testid="nouvelle-note">
          <SquarePen size={22} />
        </button>
      )}
    </div>
  )
}
