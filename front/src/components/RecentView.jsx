import { useMemo } from 'react'
import { FileText, FilePlus } from 'lucide-react'
import { t } from '../services/i18n'
import './TodayView.css'
import './RecentView.css'

const heure = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', hour12: false })
const jourLong = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long' })
const jourCourt = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' })

const debutDuJour = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** « Today », « Yesterday », sinon la date. */
function titreDuJour(ms, maintenant) {
  const jour = debutDuJour(new Date(ms))
  const aujourdhui = debutDuJour(maintenant)
  if (jour === aujourdhui) return t('recent.today')
  if (aujourdhui - jour <= 86400000 + 3600000 && aujourdhui > jour) return t('recent.yesterday')
  return jourLong.format(new Date(ms))
}

/** Dossier de la note, relatif au dossier des notes : « Jardin / Potager ». */
function dossier(filePath, rootDirPath) {
  let rel = filePath
  if (rootDirPath && rel.startsWith(rootDirPath)) rel = rel.slice(rootDirPath.length)
  rel = rel.replace(/^cloud:\/\//, '').replace(/^\/+/, '')
  const parties = rel.split('/').slice(0, -1)
  return parties.join(' / ')
}

const nomDe = (chemin) => (chemin.split('/').pop() || '').replace(/\.(md|markdown)$/i, '')

/** L'heure si c'est aujourd'hui, sinon le jour : « 18:06 », « 18 Dec ». */
function arriveeLe(ms) {
  const d = new Date(ms)
  return debutDuJour(d) === debutDuJour(new Date()) ? heure.format(d) : jourCourt.format(d)
}

// En tête, les notes arrivées d'ailleurs (autre appareil, autre programme) et
// pas encore ouvertes ici ; puis l'historique des notes ouvertes, groupé par
// jour, les plus récentes d'abord.
export default function RecentView({ recents, arrivees = [], rootDirPath, currentFilePath, onOpen, onClear }) {
  const nouvelles = useMemo(() => arrivees.filter((a) => !rootDirPath || a.chemin.startsWith(rootDirPath)), [arrivees, rootDirPath])
  const groupes = useMemo(() => {
    const maintenant = new Date()
    const parJour = []
    for (const r of recents) {
      if (rootDirPath && !r.filePath.startsWith(rootDirPath)) continue
      const titre = titreDuJour(r.ouvertLe || 0, maintenant)
      const dernier = parJour[parJour.length - 1]
      if (dernier && dernier.titre === titre) dernier.notes.push(r)
      else parJour.push({ titre, notes: [r] })
    }
    return parJour
  }, [recents, rootDirPath])

  return (
    <div className="today-view">
      <div className="today-inner">
        <header className="today-header">
          <div>
            <h1 className="today-title">{t('recent.title')}</h1>
            <p className="today-date">{t('recent.subtitle')}</p>
          </div>
        </header>
        {nouvelles.length > 0 && (
          <section className="today-section">
            <h2 className="today-section-title">{t('recent.arrived')}<span className="recent-count">{nouvelles.length}</span></h2>
            <ul className="today-list">
              {nouvelles.map((a) => (
                <li key={a.chemin} className="today-task recent-item">
                  <FilePlus size={18} className="recent-icon recent-icon-new" aria-hidden="true" />
                  <button className="today-task-body" onClick={() => onOpen(a.chemin)}>
                    <span className="today-task-text">{nomDe(a.chemin)}</span>
                    {dossier(a.chemin, rootDirPath) && <span className="recent-folder">{dossier(a.chemin, rootDirPath)}</span>}
                  </button>
                  <span className="recent-time">{arriveeLe(a.le)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {groupes.length === 0 && nouvelles.length === 0 && <p className="recent-empty">{t('recent.empty')}</p>}
        {groupes.map((g) => (
          <section key={g.titre} className="today-section">
            <h2 className="today-section-title">{g.titre}</h2>
            <ul className="today-list">
              {g.notes.map((r) => (
                <li key={r.filePath} className={`today-task recent-item${r.filePath === currentFilePath ? ' current' : ''}`}>
                  <FileText size={18} className="recent-icon" aria-hidden="true" />
                  <button className="today-task-body" onClick={() => onOpen(r.filePath)}>
                    <span className="today-task-text">{(r.fileName || '').replace(/\.(md|markdown)$/i, '')}</span>
                    {dossier(r.filePath, rootDirPath) && <span className="recent-folder">{dossier(r.filePath, rootDirPath)}</span>}
                  </button>
                  <span className="recent-time">{heure.format(new Date(r.ouvertLe || 0))}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {(groupes.length > 0 || nouvelles.length > 0) && (
          <button className="recent-clear" onClick={onClear}>{t('recent.clear')}</button>
        )}
      </div>
    </div>
  )
}
