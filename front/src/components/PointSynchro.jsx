import { useEffect, useState, useSyncExternalStore } from 'react'
import { abonner, lireEtat } from '../services/etatSynchro'
import { t } from '../services/i18n'
import './PointSynchro.css'

// Point de la barre de titre : synchronisé, envoi en cours, hors ligne, ou à
// regarder. Muet quand tout va bien, un mot quand il faut le savoir.
export default function PointSynchro({ onClick }) {
  const e = useSyncExternalStore(abonner, lireEtat)

  // Un envoi reste visible un instant : pas de clignotement à chaque enregistrement.
  const [envoiVisible, setEnvoiVisible] = useState(false)
  useEffect(() => {
    if (e.envois > 0) { setEnvoiVisible(true); return undefined }
    const minuteur = setTimeout(() => setEnvoiVisible(false), 700)
    return () => clearTimeout(minuteur)
  }, [e.envois])

  const genre = e.erreur ? 'erreur'
    : (!e.enLigne || e.enAttente > 0) ? 'hors-ligne'
    : envoiVisible ? 'envoi'
    : 'ok'

  const titre = genre === 'erreur' ? e.erreur
    : genre === 'hors-ligne' ? (e.enAttente > 0
      ? t(e.enAttente === 1 ? 'offline.one' : 'offline.other', { n: e.enAttente })
      : t('syncDot.offline'))
    : genre === 'envoi' ? t('syncDot.syncing')
    : t('syncDot.synced')

  const mot = genre === 'erreur' ? t('syncDot.notSynced')
    : genre === 'hors-ligne' ? t('syncDot.offlineShort')
    : null

  return (
    <button
      className={`point-synchro ${genre}`}
      onClick={onClick}
      title={titre}
      aria-label={titre}
      data-testid="point-synchro"
      data-etat={genre}
    >
      <span className="point-synchro-point" aria-hidden="true" />
      {mot && <span className="point-synchro-mot">{mot}</span>}
    </button>
  )
}
