// Une ligne de liste qu'on balaie du doigt, comme dans Bear : vers la droite
// une action, vers la gauche une autre. Passé le seuil, un petit coup dans le
// doigt ; relâcher alors agit, relâcher avant ramène la ligne. Les mouvements
// sont posés à la main, sans rendu par image.
import { useRef, useState } from 'react'
import { haptique } from '../../services/haptique'
import './Balayage.css'

const DECIDE = 12 // px avant de choisir entre balayer et défiler
const VITE = 0.55 // px/ms : un geste vif agit sans aller jusqu'au seuil

const seuilDe = (largeur) => Math.min(largeur * 0.36, 150)

/**
 * `droite` / `gauche` : { icone, texte, ton, faire, disparait }. `faire` peut
 * renvoyer une promesse de false : l'action a échoué, la ligne revient.
 */
export default function Balayage({ droite = null, gauche = null, children }) {
  const enveloppe = useRef(null)
  const ligne = useRef(null)
  const geste = useRef(null)
  const vientDeBalayer = useRef(false)
  const [cote, setCote] = useState(null)
  const action = cote === 'droite' ? droite : cote === 'gauche' ? gauche : null

  const poser = (x, anime) => {
    const el = ligne.current
    if (!el) return
    el.style.transition = anime ? 'transform 240ms cubic-bezier(0.32, 0.72, 0, 1)' : 'none'
    el.style.transform = x ? `translate3d(${x}px, 0, 0)` : ''
  }
  const revenir = () => {
    poser(0, true)
    setTimeout(() => { if (!geste.current) setCote(null) }, 250)
  }
  // La ligne s'en va et se referme ; elle revient si l'action a échoué.
  const partir = (faire, sens, largeur) => {
    const el = enveloppe.current
    poser(sens * largeur, true)
    setTimeout(() => {
      if (!el) return
      el.style.height = `${el.offsetHeight}px`
      el.style.transition = 'height 200ms ease'
      requestAnimationFrame(() => { el.style.height = '0px' })
    }, 180)
    Promise.resolve(faire()).then((ok) => {
      if (ok !== false || !el?.isConnected) return
      el.style.height = ''
      revenir()
    })
  }

  const debut = (e) => {
    if (e.pointerType === 'mouse' || geste.current) return
    geste.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), decide: false, passe: false, dx: 0 }
  }
  const bouge = (e) => {
    const g = geste.current
    if (!g || g.id !== e.pointerId) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (!g.decide) {
      if (Math.abs(dy) > DECIDE && Math.abs(dy) > Math.abs(dx)) { geste.current = null; return }
      if (Math.abs(dx) < DECIDE || Math.abs(dx) < Math.abs(dy) * 1.3) return
      if (!(dx > 0 ? droite : gauche)) { geste.current = null; return }
      g.decide = true
      g.x = e.clientX - Math.sign(dx) // la ligne part du doigt, sans saut
      setCote(dx > 0 ? 'droite' : 'gauche')
      try { enveloppe.current.setPointerCapture(e.pointerId) } catch { /* pointeur déjà parti */ }
    }
    const largeur = enveloppe.current.offsetWidth
    const permis = (e.clientX - g.x > 0 ? droite : gauche) ? 1 : 0.12 // pas d'action de ce côté : ça résiste
    g.dx = (e.clientX - g.x) * permis
    const passe = Math.abs(g.dx) > seuilDe(largeur)
    if (passe !== g.passe) {
      g.passe = passe
      enveloppe.current.classList.toggle('passe', passe)
      if (passe) haptique('seuil', null)
    }
    poser(g.dx, false)
  }
  const fin = (e) => {
    const g = geste.current
    if (!g || g.id !== e.pointerId) return
    geste.current = null
    if (!g.decide) return
    vientDeBalayer.current = true
    setTimeout(() => { vientDeBalayer.current = false }, 350)
    enveloppe.current.classList.remove('passe')
    const largeur = enveloppe.current.offsetWidth
    const vitesse = g.dx / Math.max(1, performance.now() - g.t)
    const agir = e.type === 'pointerup' && (Math.abs(g.dx) > seuilDe(largeur) || (Math.abs(vitesse) > VITE && Math.abs(g.dx) > 50))
    const a = g.dx > 0 ? droite : gauche
    if (!agir || !a) { revenir(); return }
    if (a.disparait) partir(a.faire, Math.sign(g.dx), largeur)
    else {
      revenir()
      setTimeout(() => a.faire(), 120)
    }
  }
  // Le doigt se lève après un balayage : ce n'est pas une touche sur la ligne.
  const avantClic = (e) => {
    if (!vientDeBalayer.current) return
    e.preventDefault()
    e.stopPropagation()
  }
  const avantMenu = (e) => { if (geste.current?.decide || vientDeBalayer.current) { e.preventDefault(); e.stopPropagation() } }

  const Icone = action?.icone
  return (
    <div
      ref={enveloppe}
      className="balayage"
      onPointerDown={debut}
      onPointerMove={bouge}
      onPointerUp={fin}
      onPointerCancel={fin}
      onClickCapture={avantClic}
      onContextMenuCapture={avantMenu}
    >
      {action && (
        <div className={`balayage-fond ${cote} ${action.ton || ''}`} aria-hidden="true">
          {Icone && <Icone size={22} />}
          <span>{action.texte}</span>
        </div>
      )}
      <div ref={ligne} className="balayage-ligne">{children}</div>
    </div>
  )
}
