import { useMemo } from 'react'
import { FileText } from 'lucide-react'
import { t } from '../services/i18n'
import './TodayView.css'
import './RecentView.css'

const heure = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', hour12: false })
const jourLong = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long' })

const debutDuJour = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** « Today », « Yesterday », sinon la date. */
function titreDuJour(ms, maintenant) {
  const jour = debutDuJour(new Date(ms))
  const aujourdhui = debutDuJour(maintenant)
  if (jour === aujourdhui) return t('recent.today')
  if (aujourdhui - jour <= 86400000 + 3600000 && aujourdhui > jour) return t('recent.yesterday')
  return jourLong.format(new Date(ms))
}

/** Dossier de la note, relatif au dossier des notes : « Formations / Conseiller IA ». */
function dossier(filePath, rootDirPath) {
  let rel = filePath
  if (rootDirPath && rel.startsWith(rootDirPath)) rel = rel.slice(rootDirPath.length)
  rel = rel.replace(/^cloud:\/\//, '').replace(/^\/+/, '')
  const parties = rel.split('/').slice(0, -1)
  return parties.join(' / ')
}

// Historique des notes ouvertes, groupé par jour, les plus récentes d'abord.
export default function RecentView({ recents, rootDirPath, currentFilePath, onOpen, onClear }) {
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
        {groupes.length === 0 && <p className="recent-empty">{t('recent.empty')}</p>}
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
        {groupes.length > 0 && (
          <button className="recent-clear" onClick={onClear}>{t('recent.clear')}</button>
        )}
      </div>
    </div>
  )
}
