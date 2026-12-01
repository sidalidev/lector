// Garder sa clé : les 12 mots d'une chaîne créée sur cet appareil, une fois pour
// toutes (gestionnaire de mots de passe, copie ou papier). Ensuite l'appareil
// les oublie. Ouvert depuis le bandeau et depuis l'écran Synchronisation.

import { useEffect, useRef, useState } from 'react'
import { KeyRound, Copy, Check } from 'lucide-react'
import FullscreenOverlay from './FullscreenOverlay'
import { t } from '../services/i18n'
import { ID_CHAINE, estDisponible, estNatif, enregistrerDansGestionnaire } from '../services/credentials'
import { cleGardee } from '../services/cleAGarder'
import './Panel.css'
import './Onboarding.css'
import './ChaineSync.css'
import './EntreeWeb.css'

// L'app Mac n'a pas de gestionnaire de mots de passe dans sa fenêtre.
const bureau = typeof window !== 'undefined' ? window.lectorDesktop : null

export default function GarderCle({ onFermer }) {
  const [cle, setCle] = useState(null) // { mots, chainId }
  const [garde, setGarde] = useState(null) // 'gestionnaire' | 'copie' | 'ecrit'
  const [err, setErr] = useState('')
  const form = useRef(null)
  const effacerCopie = useRef(null)

  useEffect(() => {
    let vivant = true
    import('../services/chaineWeb').then(async (m) => {
      const mots = await m.motsAGarder()
      const cles = await m.clesWeb()
      if (!vivant) return
      if (mots && cles) setCle({ mots, chainId: cles.id })
      else onFermer()
    }).catch(() => { if (vivant) onFermer() })
    return () => { vivant = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const terminer = async () => {
    await cleGardee(cle.chainId)
    onFermer()
  }

  const enregistrer = async () => {
    setErr('')
    if (estNatif()) {
      // Le système confirme : rien d'autre à demander.
      if (await enregistrerDansGestionnaire(cle.mots)) { await terminer(); return }
      setErr(t('entry.managerHint', { name: ID_CHAINE }))
      return
    }
    // Extensions (Proton Pass, Bitwarden) : un vrai formulaire soumis ; navigateur : l'API.
    form.current?.requestSubmit()
    await enregistrerDansGestionnaire(cle.mots)
    setGarde('gestionnaire')
  }

  const copier = async () => {
    const texte = cle.mots.join(' ')
    try {
      await navigator.clipboard.writeText(texte)
      setGarde('copie')
      // Le presse-papiers est vidé au bout d'une minute (si rien d'autre n'y a été mis).
      clearTimeout(effacerCopie.current)
      effacerCopie.current = setTimeout(async () => {
        try { if ((await navigator.clipboard.readText()) === texte) await navigator.clipboard.writeText('') } catch { /* page en arrière-plan */ }
      }, 60_000)
    } catch {
      setErr(t('entry.copyFailed'))
    }
  }

  if (!cle) return null
  return (
    <FullscreenOverlay onClose={onFermer} className="panel-overlay">
      <div className="panel entree garder-cle" data-testid="garder-cle">
        <h2 className="onboarding-title">{t('entry.keyTitle')}</h2>
        <p className="onboarding-body">{t('entry.keyBody')}</p>
        <ol className="chaine-mots" data-testid="entree-mots">
          {cle.mots.map((m, i) => (
            <li key={i}><span className="chaine-mot-n">{i + 1}</span><span className="chaine-mot">{m}</span></li>
          ))}
        </ol>
        {/* Formulaire réel : c'est lui que Proton Pass ou Bitwarden proposent d'enregistrer. */}
        {!bureau && !estNatif() && (
          <form ref={form} className="entree-form entree-enregistrement" onSubmit={(e) => e.preventDefault()}>
            <label>
              <span>{t('entry.savedAs')}</span>
              <input className="panel-input" name="username" autoComplete="username" value={ID_CHAINE} readOnly />
            </label>
            <label>
              <span>{t('entry.key')}</span>
              <input className="panel-input" type="password" name="password" autoComplete="new-password" value={cle.mots.join(' ')} readOnly tabIndex={-1} />
            </label>
          </form>
        )}
        <div className="onboarding-actions">
          {!bureau && (
            <button type="button" className={estNatif() ? 'onboarding-primary' : 'onboarding-secondary'} onClick={enregistrer} data-testid="entree-gestionnaire">
              {garde === 'gestionnaire' ? <Check size={15} /> : <KeyRound size={15} />} {t('entry.saveManager')}
            </button>
          )}
          <button type="button" className="onboarding-secondary" onClick={copier} data-testid="entree-copier">
            {garde === 'copie' ? <Check size={15} /> : <Copy size={15} />} {garde === 'copie' ? t('entry.copied') : t('entry.copy')}
          </button>
          {(garde || !estNatif()) && (
            <button type="button" className="onboarding-primary" onClick={terminer} disabled={!garde} data-testid="entree-continuer">
              {t('entry.done')}
            </button>
          )}
        </div>
        {!garde && (
          <button type="button" className="onboarding-link" onClick={() => setGarde('ecrit')}>{t('entry.wroteDown')}</button>
        )}
        {garde === 'gestionnaire' && !estDisponible() && <p className="onboarding-reassure">{t('entry.managerHint', { name: ID_CHAINE })}</p>}
        <p className="onboarding-reassure">{t('entry.keyWarning')}</p>
        {err && <p className="onboarding-error" role="alert">{err}</p>}
      </div>
    </FullscreenOverlay>
  )
}
