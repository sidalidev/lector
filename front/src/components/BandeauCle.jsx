import { lazy, Suspense, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { t } from '../services/i18n'
import { delaiRappelCle, reporterRappelCle } from '../services/cleAGarder'

const GarderCle = lazy(() => import('./GarderCle'))
const JOUR = 24 * 3600_000

/**
 * Chaîne créée ici et 12 mots pas encore gardés : un bandeau le rappelle, sans
 * bloquer l'écriture. « Later » le repousse d'un jour ; gardés, il ne revient plus.
 */
export default function BandeauCle() {
  const [aGarder, setAGarder] = useState(false)
  const [du, setDu] = useState(() => delaiRappelCle() === 0)
  const [ouvert, setOuvert] = useState(false)

  useEffect(() => {
    let vivant = true
    const relire = () => import('../services/chaineWeb').then((m) => m.motsAGarder()).then((mots) => { if (vivant) setAGarder(!!mots) }).catch(() => {})
    relire()
    window.addEventListener('lector-cle-gardee', relire)
    return () => { vivant = false; window.removeEventListener('lector-cle-gardee', relire) }
  }, [])

  useEffect(() => {
    if (!aGarder || du) return undefined
    const minuteur = setTimeout(() => setDu(true), delaiRappelCle())
    return () => clearTimeout(minuteur)
  }, [aGarder, du])

  if (ouvert) return <Suspense fallback={null}><GarderCle onFermer={() => { setOuvert(false); reporterRappelCle(JOUR); setDu(false) }} /></Suspense>
  if (!aGarder || !du) return null
  return (
    <div className="update-banner" data-testid="bandeau-cle">
      <span>{t('keyBanner.text')}</span>
      <button className="update-banner-btn" onClick={() => setOuvert(true)}>{t('keyBanner.save')}</button>
      <button className="update-banner-dismiss" onClick={() => { reporterRappelCle(JOUR); setDu(false) }} aria-label={t('keyBanner.later')} title={t('keyBanner.later')}>
        <X size={14} />
      </button>
    </div>
  )
}
