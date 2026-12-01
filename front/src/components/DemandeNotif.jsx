import { useEffect, useState, useSyncExternalStore } from 'react'
import { abonner, etatTaches, etatPermission, demanderPermission } from '../services/rappels'
import { t } from '../services/i18n'
import './TodayView.css'

const CLE = 'lector-notif-demandee'
const dejaDemande = () => { try { return localStorage.getItem(CLE) === '1' } catch { return true } }

/**
 * Téléphone : une note a un rappel à venir (écrit ici ou sur un autre appareil)
 * et les notifications n'ont jamais été demandées. Une phrase, puis la question
 * du système, une seule fois ; ensuite le bandeau de Today suffit.
 */
export default function DemandeNotif() {
  const etat = useSyncExternalStore(abonner, etatTaches)
  const [ouvert, setOuvert] = useState(false)

  useEffect(() => {
    if (dejaDemande() || !etat.taches.some((x) => !x.fait && x.rappel !== null && x.rappel > Date.now())) return
    etatPermission().then((p) => { if (p === 'prompt') setOuvert(true) })
  }, [etat.maj])

  if (!ouvert) return null
  const fermer = () => {
    try { localStorage.setItem(CLE, '1') } catch { /* redemandé au prochain lancement */ }
    setOuvert(false)
  }
  return (
    <div className="new-file-overlay">
      <div className="new-file-dialog new-task-dialog" role="dialog" aria-label={t('tasks.notifTitle')}>
        <h3>{t('tasks.notifTitle')}</h3>
        <p className="new-task-why">{t('tasks.notifWhy')}</p>
        <div className="new-file-actions">
          <button className="new-file-cancel" onClick={fermer}>{t('tasks.notNow')}</button>
          <button className="new-file-confirm" onClick={() => { fermer(); demanderPermission() }}>{t('tasks.allow')}</button>
        </div>
      </div>
    </div>
  )
}
