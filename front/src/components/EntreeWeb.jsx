// Entrée de l'app, web et Android : la clé de 12 mots tient lieu de compte.
// - Déjà connecté sur cet appareil : cet écran ne s'affiche pas (App.jsx).
// - Sinon : « Start » (une note s'ouvre, la synchro est active, la clé se garde
//   ensuite) ou « I already use Lector » (le gestionnaire remplit les 12 mots).
// Pas de prénom, pas d'email, pas de mot de passe à inventer, pas de dossier.
// - App Mac (window.lectorDesktop, front/desktop/preload.js) : si le Mac a déjà
//   une chaîne, l'interface s'y connecte toute seule ; sinon, la clé créée ou
//   saisie ici est transmise au Mac, qui synchronise son dossier avec elle.

import { useEffect, useRef, useState } from 'react'
import { KeyRound, Eye, EyeOff, Loader2, ChevronLeft } from 'lucide-react'
import AppMark from './AppMark'
import { t } from '../services/i18n'
import { ID_CHAINE, ANNULE, estNatif, estDisponible, enregistrerDansGestionnaire, recupererDepuisGestionnaire } from '../services/credentials'
import { noterSauvegarde, cleGardee, reporterRappelCle } from '../services/cleAGarder'
import { messageChaine } from '../utils/messagesErreur'
import { prechargerEditeur } from '../services/prechargement'
import './Panel.css'
import './Onboarding.css'
import './ChaineSync.css'
import './EntreeWeb.css'

// Pont avec l'app Mac, absent dans un navigateur.
const bureau = typeof window !== 'undefined' ? window.lectorDesktop : null

/** Le Mac garde la même chaîne que l'interface (sans attendre sa réponse). */
const transmettreAuMac = (mots) => { bureau?.garderChaine(mots).catch(() => {}) }

export default function EntreeWeb({ onPret }) {
  const [vue, setVue] = useState(bureau ? 'mac' : 'choix') // mac | choix | connexion
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [saisie, setSaisie] = useState('')
  const [visible, setVisible] = useState(false)
  const renonce = useRef(false) // fenêtre du gestionnaire fermée une fois : « Start » crée alors une clé

  // Cet appareil a déjà une chaîne : ses notes s'ouvrent, jamais une clé par-dessus.
  useEffect(() => {
    import('../services/chaineWeb').then((m) => m.aUneChaine()).then((oui) => { if (oui) onPret({ nouvelle: false }) }).catch(() => {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // App Mac déjà reliée à une chaîne : connexion avec ses mots, sans rien taper.
  useEffect(() => {
    if (!bureau) return undefined
    let vivant = true
    ;(async () => {
      try {
        const r = await bureau.motsDeLaChaine()
        if (r?.ok && r.mots) {
          const m = await import('../services/chaineWeb')
          const c = await m.rejoindreWeb(r.mots)
          if (c?.ok) {
            noterSauvegarde(c.chainId)
            await bureau.chaineConnectee(c.chainId)
            await onPret({ nouvelle: false })
            return
          }
        }
      } catch { /* l'écran habituel prend le relais */ }
      if (vivant) setVue('choix')
    })()
    return () => { vivant = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const agir = async (fn) => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) { setErr(messageChaine(e)) } finally { setBusy(false) }
  }

  // Un seul geste : la clé déjà dans le gestionnaire de mots de passe rouvre les
  // notes ; sinon une clé est créée, la note s'ouvre et la synchro est active.
  // Les 12 mots se gardent ensuite (BandeauCle), sans barrer la route.
  const commencer = () => agir(async () => {
    prechargerEditeur()
    const deja = await recupererDepuisGestionnaire()
    if (deja === ANNULE && !renonce.current) { renonce.current = true; return }
    if (deja && deja !== ANNULE && (await ouvrirAvec(deja))) return
    const m = await import('../services/chaineWeb')
    const r = await m.creerWeb({ attendreRelais: !!bureau })
    if (!r?.ok) { setErr(messageChaine(r)); return }
    transmettreAuMac(r.mots.join(' '))
    reporterRappelCle(2 * 60_000)
    await onPret({ nouvelle: true })
    // Android : la fenêtre du système propose de garder la clé, en un geste.
    if (estNatif() && await enregistrerDansGestionnaire(r.mots)) await cleGardee(r.chainId)
  })

  /** Rejoint la chaîne de ces mots. Faux (et message) si aucune ne correspond. */
  const ouvrirAvec = async (texte) => {
    const m = await import('../services/chaineWeb')
    const r = await m.rejoindreWeb(texte)
    if (!r?.ok) {
      setErr(r?.code === 'CHAIN_UNKNOWN' ? t('entry.noChain') : messageChaine(r))
      return false
    }
    noterSauvegarde(r.chainId)
    transmettreAuMac(texte)
    setSaisie('')
    await onPret({ nouvelle: false })
    return true
  }

  const connecter = (texte) => agir(() => ouvrirAvec(texte))

  const depuisGestionnaire = (discret = false) => agir(async () => {
    const texte = await recupererDepuisGestionnaire()
    if (!texte || texte === ANNULE) { if (!discret && texte !== ANNULE) setErr(t('entry.managerEmpty')); return }
    setSaisie(texte)
    await ouvrirAvec(texte)
  })

  const dejaUtilisateur = () => {
    setErr('')
    setVue('connexion')
    prechargerEditeur()
    // Téléphone : le gestionnaire s'ouvre tout seul ; s'il n'a rien, le champ reste.
    if (estNatif()) depuisGestionnaire(true)
  }

  return (
    <div className="onboarding">
      <div className="onboarding-inner entree">
        <div className="onboarding-mark"><AppMark size={56} /></div>

        {vue === 'mac' && (
          <>
            <h1 className="onboarding-title">{t('entry.title')}</h1>
            <p className="onboarding-body" aria-busy="true"><Loader2 className="spin" size={15} /> {t('entry.desktopConnecting')}</p>
          </>
        )}

        {vue === 'choix' && (
          <>
            <h1 className="onboarding-title">{t('entry.title')}</h1>
            <p className="onboarding-body">{t('entry.body')}</p>
            <div className="onboarding-actions">
              <button type="button" className="onboarding-primary" onClick={commencer} disabled={busy} data-testid="entree-commencer">
                {busy ? <Loader2 className="spin" size={15} /> : null} {t('onboarding.start')}
              </button>
              <button type="button" className="onboarding-secondary" onClick={dejaUtilisateur} disabled={busy} data-testid="entree-connexion">
                {t('onboarding.alreadyUser')}
              </button>
            </div>
            <p className="onboarding-reassure">{t('entry.reassure')}</p>
          </>
        )}

        {vue === 'connexion' && (
          <>
            <h1 className="onboarding-title">{t('entry.signInTitle')}</h1>
            <p className="onboarding-body">{t('entry.signInBody')}</p>
            <form className="entree-form" onSubmit={(e) => { e.preventDefault(); if (saisie.trim()) connecter(saisie) }}>
              <input className="entree-cache" name="username" autoComplete="username" value={ID_CHAINE} readOnly tabIndex={-1} aria-hidden="true" />
              <div className="chaine-champ-mots">
                <input
                  className="panel-input"
                  type={visible ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  placeholder={t('sync.join.placeholder')}
                  aria-label={t('sync.join.placeholder')}
                  value={saisie}
                  onChange={(e) => setSaisie(e.target.value)}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus={!estNatif()}
                  data-testid="entree-mots-saisie"
                />
                <button type="button" className="chaine-oeil" onClick={() => setVisible((v) => !v)} aria-label={visible ? t('sync.join.hide') : t('sync.join.show')}>
                  {visible ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              <div className="onboarding-actions">
                <button type="submit" className="onboarding-primary" disabled={busy || !saisie.trim()} data-testid="entree-valider">
                  {busy ? <Loader2 className="spin" size={15} /> : null} {t('entry.signIn')}
                </button>
                {estDisponible() && (
                  <button type="button" className="onboarding-secondary" onClick={() => depuisGestionnaire()} disabled={busy}>
                    <KeyRound size={15} /> {t('sync.join.fromManager')}
                  </button>
                )}
              </div>
            </form>
            <button type="button" className="onboarding-link" onClick={() => { setErr(''); setVue('choix') }}>
              <ChevronLeft size={13} /> {t('entry.back')}
            </button>
          </>
        )}

        {err && <p className="onboarding-error" role="alert">{err}</p>}
      </div>
    </div>
  )
}
