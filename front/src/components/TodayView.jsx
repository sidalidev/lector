import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Plus, BellOff, ListPlus, Inbox, ChevronDown, ChevronUp, ChevronRight } from 'lucide-react'
import {
  abonner, etatTaches, etatPermission, demanderPermission,
  basculerDansNote, actualiser, actualiserBientot, noteEcrite,
  ajouterTache, ajouterALaNote, creerListe, listesVides, retenirListeVide, oublierListesVides,
} from '../services/rappels'
import { vueAujourdhui, vueListes, nomDeNote, ajouterJours, jourLocal } from '../services/taches/taches.js'
import { haptique } from '../services/haptique'
import { messageChaine } from '../utils/messagesErreur'
import fileSystem from '../services/fileSystem'
import { t } from '../services/i18n'
import './TodayView.css'

const jourCourt = new Intl.DateTimeFormat('en', { weekday: 'short', day: 'numeric', month: 'short' })
const jourLong = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long' })

// Tâches ouvertes montrées sur une carte repliée, et tâches cochées du jour gardées dessous.
const APERCU = 6
const FAITES_APERCU = 3

function dateDuJour(jour) {
  const [a, m, j] = jour.split('-').map(Number)
  return new Date(a, m - 1, j, 12)
}

/** « 14:30 », « Due today », « Tue 3 Nov · 10:00 », « Due Thu 5 Nov ». */
function quand(tache, aujourdhui) {
  if (tache.jour === aujourdhui) return tache.heure && !tache.echeanceSeule ? tache.heure : t('tasks.dueToday')
  const jour = jourCourt.format(dateDuJour(tache.jour))
  return tache.heure && !tache.echeanceSeule ? `${jour} · ${tache.heure}` : t('tasks.due', { date: jour })
}

const cleDe = (tache) => `${tache.chemin}:${tache.ligne}`
// L'Inbox garde la même clé quand sa note est créée : sa carte, et le champ où l'on tape, restent en place.
const cleCarte = (carte) => (carte.inbox ? 'inbox' : carte.chemin)

// Dernière demande « New list » servie : la page peut être montée après la demande.
let derniereDemandeDeListe = 0

function Ligne({ tache, aujourdhui, fait, avecNote, onCocher, onOuvrir }) {
  const date = tache.jour ? quand(tache, aujourdhui) : null
  const retard = !fait && tache.jour && tache.jour < aujourdhui
  return (
    <li className={`today-task${fait ? ' done' : ''}${retard ? ' late' : ''}`}>
      <input
        type="checkbox"
        className="today-check"
        checked={fait}
        onChange={() => onCocher(tache)}
        aria-label={fait ? t('tasks.markOpen') : t('tasks.markDone')}
      />
      <button className="today-task-body" onClick={() => onOuvrir(tache)} title={t('tasks.openNote')}>
        <span className="today-task-text">{tache.texte}</span>
        {(date || avecNote) && (
          <span className="today-task-meta">
            {date && <span className="today-task-when">{date}</span>}
            {avecNote && <span className="today-task-note">{nomDeNote(tache.chemin)}</span>}
          </span>
        )}
      </button>
    </li>
  )
}

/**
 * Une carte : son titre, ses premières tâches ouvertes, celles cochées
 * aujourd'hui (pour pouvoir les décocher) et, pour une liste, le champ qui
 * ajoute une ligne à la note.
 */
function Carte({ titre, icone: Icone, ton, ouvertes, faites, enAttente = [], avecNote, etendue, onEtendre, onTitre, ajout, focus, vide, aujourdhui, enVol, onCocher, onOuvrir }) {
  const champ = useRef(null)
  const [texte, setTexte] = useState('')

  useEffect(() => {
    if (!focus) return
    champ.current?.focus()
    champ.current?.scrollIntoView?.({ block: 'nearest' })
  }, [focus])

  const visibles = etendue ? ouvertes : ouvertes.slice(0, APERCU)
  const cachees = ouvertes.length - visibles.length
  const faitesVisibles = etendue ? faites : faites.slice(-FAITES_APERCU)
  const repliable = ouvertes.length > APERCU || faites.length > FAITES_APERCU
  const rien = !visibles.length && !faitesVisibles.length && !enAttente.length
  const ligne = (tache) => (
    <Ligne
      key={`${cleDe(tache)}:${tache.brut}`}
      tache={tache}
      fait={enVol.get(cleDe(tache)) ?? tache.fait}
      aujourdhui={aujourdhui}
      avecNote={avecNote}
      onCocher={onCocher}
      onOuvrir={onOuvrir}
    />
  )
  const valider = (e) => {
    e.preventDefault()
    const propre = texte.trim()
    if (!propre) return
    setTexte('')
    ajout.onAjouter(propre)
  }

  return (
    <section className={`task-card${ton ? ` ${ton}` : ''}`}>
      <header className="task-card-head">
        {onTitre ? (
          <button className="task-card-title" onClick={onTitre} title={t('tasks.openNote')}>
            {Icone && <Icone size={16} aria-hidden="true" />}
            <span>{titre}</span>
          </button>
        ) : (
          <h3 className="task-card-title">{Icone && <Icone size={16} aria-hidden="true" />}<span>{titre}</span></h3>
        )}
        {ouvertes.length > 0 && <span className="task-card-count">{ouvertes.length}</span>}
      </header>
      {rien ? (vide && <p className="task-card-empty">{vide}</p>) : (
        <ul className="task-card-list">
          {visibles.map(ligne)}
          {enAttente.map((attendu, i) => (
            <li key={`attente:${i}:${attendu}`} className="today-task pending" aria-busy="true">
              <span className="today-check-ghost" />
              <span className="today-task-body"><span className="today-task-text">{attendu}</span></span>
            </li>
          ))}
          {faitesVisibles.map(ligne)}
        </ul>
      )}
      {repliable && (
        <button className="task-card-more" onClick={onEtendre} aria-expanded={!!etendue}>
          {etendue ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
          {etendue ? t('tasks.showLess') : cachees > 0 ? t('tasks.more', { n: cachees }) : t('tasks.showAll')}
        </button>
      )}
      {ajout && (
        <form className="task-card-add" onSubmit={valider}>
          <Plus size={16} aria-hidden="true" />
          <input
            ref={champ}
            type="text"
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            placeholder={ajout.placeholder}
            aria-label={ajout.label}
            enterKeyHint="done"
            autoComplete="off"
          />
        </form>
      )}
    </section>
  )
}

/** Nom d'une nouvelle liste : elle devient une note, avec son titre. */
function NouvelleListe({ onClose, onCreate }) {
  const [nom, setNom] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const champ = useRef(null)

  useEffect(() => { champ.current?.focus() }, [])

  const valider = async () => {
    if (!nom.trim() || envoi) return
    setEnvoi(true)
    const ok = await onCreate(nom)
    setEnvoi(false)
    if (ok) onClose()
  }

  return (
    <div className="new-file-overlay" onClick={onClose}>
      <div
        className="new-file-dialog new-task-dialog"
        role="dialog"
        aria-label={t('tasks.newList')}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}
      >
        <h3>{t('tasks.newList')}</h3>
        <input
          type="text"
          className="new-file-input"
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') valider() }}
          placeholder={t('tasks.listName')}
          aria-label={t('tasks.listName')}
          ref={champ}
          autoFocus
          enterKeyHint="done"
        />
        <p className="new-task-why">{t('tasks.listHint')}</p>
        <div className="new-file-actions">
          <button className="new-file-cancel" onClick={onClose}>{t('cmd.cancel')}</button>
          <button className="new-file-confirm" onClick={valider} disabled={!nom.trim() || envoi}>{t('tasks.createList')}</button>
        </div>
      </div>
    </div>
  )
}

/**
 * Page Tasks, en cartes. D'abord les rappels, toutes notes confondues (en
 * retard, aujourd'hui, 7 jours suivants), puis les listes : l'Inbox et chaque
 * note faite surtout de cases à cocher. On coche et on ajoute sur la carte ;
 * toucher un titre ou une tâche ouvre la note.
 */
export default function TodayView({ rootDirPath, onOpenTask, onNewTask, onNoteChanged, onNotesChanged, newListRequest = 0 }) {
  const etat = useSyncExternalStore(abonner, etatTaches)
  const [maintenant, setMaintenant] = useState(() => Date.now())
  const [enVol, setEnVol] = useState(() => new Map())
  const [attente, setAttente] = useState(() => new Map())
  const [etendues, setEtendues] = useState(() => new Set())
  const [vides, setVides] = useState(listesVides)
  const [dialogueListe, setDialogueListe] = useState(false)
  const [voirAnciennes, setVoirAnciennes] = useState(false)
  const [focusSur, setFocusSur] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [permission, setPermission] = useState(null)

  useEffect(() => { setMaintenant(Date.now()) }, [etat.maj])
  useEffect(() => {
    etatPermission().then(setPermission)
  }, [etat.maj])

  // Palette de commandes : « New list » ouvre la page puis ce dialogue, une fois par demande.
  useEffect(() => {
    if (newListRequest <= derniereDemandeDeListe) return
    derniereDemandeDeListe = newListRequest
    setDialogueListe(true)
  }, [newListRequest])

  // Une liste créée ici a reçu sa première tâche, ou sa note a disparu : plus besoin de la retenir.
  useEffect(() => {
    if (!etat.pret || !vides.length) return
    const avecTaches = new Set(etat.taches.map((x) => x.chemin))
    const connus = etat.chemins ? new Set(etat.chemins) : null
    const finies = vides.filter((c) => avecTaches.has(c) || (connus && !connus.has(c)))
    if (finies.length) setVides(oublierListesVides(finies))
  }, [etat.maj]) // eslint-disable-line react-hooks/exhaustive-deps

  const aujourdhui = jourLocal(maintenant)
  const taches = useMemo(() => etat.taches.map((x) => ({ ...x, echeanceSeule: !x.heure })), [etat.taches])
  const vue = useMemo(() => vueAujourdhui(taches, maintenant), [taches, maintenant])
  const listes = useMemo(() => vueListes(taches, {
    autres: etat.autres, dates: etat.dates, vides, maintenant, inbox: rootDirPath === 'cloud://' ? 'cloud://Inbox.md' : null,
  }), [taches, etat.autres, etat.dates, vides, maintenant, rootDirPath])
  // Les listes qui n'ont pas bougé depuis deux mois attendent sous « Older lists ».
  const vivantes = listes.filter((c) => !c.ancienne)
  const anciennes = listes.filter((c) => c.ancienne)
  const total = vue.enRetard.length + vue.aujourdhui.length + vue.aVenir.length
  const rappels = [
    { cle: 'retard', titre: t('tasks.overdue'), ton: 'late', taches: vue.enRetard },
    { cle: 'jour', titre: t('tasks.todaySection'), taches: vue.aujourdhui },
    { cle: 'avenir', titre: t('tasks.next7'), taches: vue.aVenir },
  ].filter((c) => c.taches.length)
  // Démo : rien n'est programmé, donc rien à autoriser.
  const rappelsAVenir = etat.taches.some((x) => !x.fait && x.rappel !== null && x.rappel > maintenant)
  const web = !fileSystem.isElectron() && !fileSystem.isCapacitor()

  const echec = (err) => setErreur(err?.code ? messageChaine(err) : t('tasks.writeFailed'))

  const cocher = async (tache) => {
    const cle = cleDe(tache)
    const fait = !(enVol.get(cle) ?? tache.fait)
    setEnVol((m) => new Map(m).set(cle, fait))
    setErreur(null)
    haptique(fait ? 'confirm' : 'tick')
    let relire = false
    try {
      const r = await basculerDansNote(tache)
      if (!r) {
        setErreur(t('tasks.changed'))
        relire = true
      } else {
        noteEcrite(tache.chemin, r.contenu)
        onNoteChanged?.(tache.chemin, r.contenu)
      }
    } catch (err) {
      echec(err)
      relire = true
    }
    if (relire) await actualiser(rootDirPath)
    else actualiserBientot(rootDirPath, 800)
    setEnVol((m) => { const n = new Map(m); n.delete(cle); return n })
  }

  const enAttenteDe = (cle, texte, ajouter) => setAttente((m) => {
    const n = new Map(m)
    const liste = [...(n.get(cle) || [])]
    if (ajouter) liste.push(texte)
    else liste.splice(liste.indexOf(texte), 1)
    if (liste.length) n.set(cle, liste)
    else n.delete(cle)
    return n
  })

  // Une ligne de plus dans la note de la carte (l'Inbox est créée au besoin).
  const ajouter = async (carte, texte) => {
    const cle = cleCarte(carte)
    setErreur(null)
    haptique('confirm')
    enAttenteDe(cle, texte, true)
    try {
      const r = carte.chemin ? await ajouterALaNote(carte.chemin, texte) : await ajouterTache(rootDirPath, texte)
      if (r) {
        noteEcrite(r.chemin, r.contenu)
        onNoteChanged?.(r.chemin, r.contenu)
        if (!carte.chemin) onNotesChanged?.()
      }
    } catch (err) {
      echec(err)
    }
    enAttenteDe(cle, texte, false)
    actualiserBientot(rootDirPath, 800)
  }

  const creer = async (nom) => {
    setErreur(null)
    try {
      const r = await creerListe(rootDirPath, nom)
      if (!r) return false
      haptique('confirm', 'note')
      noteEcrite(r.chemin, r.contenu)
      setVides(retenirListeVide(r.chemin))
      setFocusSur(r.chemin)
      if (r.creee) onNotesChanged?.()
      return true
    } catch (err) {
      echec(err)
      return false
    }
  }

  const autoriser = async () => {
    setPermission(await demanderPermission())
    actualiser(rootDirPath)
  }

  const etendre = (cle) => setEtendues((s) => {
    const n = new Set(s)
    if (n.has(cle)) n.delete(cle)
    else n.add(cle)
    return n
  })

  const lignes = { aujourdhui, enVol, onCocher: cocher, onOuvrir: onOpenTask }

  const carteDeListe = (c) => {
    const cle = cleCarte(c)
    const nom = c.inbox ? t('tasks.inbox') : c.nom
    return (
      <Carte
        key={cle}
        titre={nom}
        icone={c.inbox ? Inbox : null}
        ouvertes={c.ouvertes}
        faites={c.faites}
        enAttente={attente.get(cle)}
        etendue={etendues.has(cle)}
        onEtendre={() => etendre(cle)}
        onTitre={c.chemin ? () => onOpenTask({ chemin: c.chemin, ligne: 1 }) : null}
        ajout={{
          placeholder: c.inbox ? t('tasks.addToInbox') : t('tasks.addItem'),
          label: t('tasks.addTo', { name: nom }),
          onAjouter: (texte) => ajouter(c, texte),
        }}
        focus={focusSur === c.chemin}
        vide={c.inbox ? t('tasks.inboxEmpty') : c.total ? t('tasks.allDone') : null}
        {...lignes}
      />
    )
  }
  const chargement = !etat.pret && etat.taches.length === 0

  return (
    <div className="today-view">
      <div className="today-inner board">
        <header className="today-header">
          <div>
            <h1 className="today-title">{t('tasks.today')}</h1>
            <p className="today-date">
              {jourLong.format(dateDuJour(aujourdhui))}
              {!chargement && total === 0 && ` · ${t('tasks.empty')}`}
            </p>
          </div>
          <div className="today-actions">
            <button className="today-new secondary" onClick={() => setDialogueListe(true)}>
              <ListPlus size={16} />
              {t('tasks.newList')}
            </button>
            <button className="today-new" onClick={onNewTask}>
              <Plus size={16} />
              {t('tasks.newTask')}
            </button>
          </div>
        </header>

        {rappelsAVenir && permission === 'prompt' && (
          <div className="today-note">
            <BellOff size={16} />
            <span>{t('tasks.notifOff')}</span>
            <button onClick={autoriser}>{t('tasks.allow')}</button>
          </div>
        )}
        {rappelsAVenir && permission === 'denied' && (
          <div className="today-note"><BellOff size={16} /><span>{t('tasks.notifDenied')}</span></div>
        )}
        {erreur && <div className="today-error" role="alert">{erreur}</div>}

        {chargement ? (
          <div className="today-placeholder" aria-busy="true">{t('tasks.loading')}</div>
        ) : (
          <>
            {rappels.length > 0 && (
              <section className="tasks-group">
                <h2 className="tasks-group-title">{t('tasks.reminders')}</h2>
                <div className="tasks-board">
                  {rappels.map((c) => (
                    <Carte
                      key={c.cle}
                      titre={c.titre}
                      ton={c.ton}
                      ouvertes={c.taches.filter((x) => !x.fait)}
                      faites={c.taches.filter((x) => x.fait)}
                      avecNote
                      etendue={etendues.has(c.cle)}
                      onEtendre={() => etendre(c.cle)}
                      {...lignes}
                    />
                  ))}
                </div>
              </section>
            )}
            <section className="tasks-group">
              <h2 className="tasks-group-title">{t('tasks.lists')}</h2>
              <div className="tasks-board">{vivantes.map(carteDeListe)}</div>
              {anciennes.length > 0 && (
                <>
                  <button className="tasks-older" onClick={() => setVoirAnciennes((v) => !v)} aria-expanded={voirAnciennes}>
                    {voirAnciennes ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                    {t('tasks.olderLists')}
                    <span className="tasks-older-count">{anciennes.length}</span>
                  </button>
                  {voirAnciennes && <div className="tasks-board">{anciennes.map(carteDeListe)}</div>}
                </>
              )}
            </section>
            <p className="today-end">
              {t('tasks.listsHint')}
              {total === 0 ? ` ${t('tasks.emptyHint')}` : ''}
              {rappelsAVenir && (web ? ` ${t('tasks.webOnlyOpen')}` : fileSystem.isElectron() ? ` ${t('tasks.desktopRunning')}` : '')}
            </p>
          </>
        )}
      </div>
      {dialogueListe && <NouvelleListe onClose={() => setDialogueListe(false)} onCreate={creer} />}
    </div>
  )
}
