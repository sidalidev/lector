// La barre au-dessus du clavier du téléphone, comme dans Bear : titre, gras,
// italique, case, puce, lien, annuler, rétablir et fermer le clavier. Elle se
// montre quand le curseur est dans la note et que le clavier est ouvert. Ses
// boutons ne prennent jamais le focus : le clavier reste, la sélection aussi.
import { useEffect, useState } from 'react'
import { undo, redo } from '@codemirror/commands'
import { Bold, Heading, Italic, KeyboardOff, Link, List, ListTodo, Redo2, Undo2 } from 'lucide-react'
import { executer } from '../../services/editeurCourant'
import { basculerMarque, titreSuivant, basculerPuce, basculerACocher, insererLien } from '../editor/livePreview/commandes'
import { etatClavier, suivreClavier } from '../../utils/clavier'
import { t } from '../../services/i18n'
import './BarreEcriture.css'

const applique = (commande) => () => executer((view) => { view.dispatch(commande(view.state)) })

const BOUTONS = [
  { cle: 'heading', icone: Heading, fait: applique(titreSuivant) },
  { cle: 'bold', icone: Bold, fait: applique((s) => basculerMarque(s, '**')) },
  { cle: 'italic', icone: Italic, fait: applique((s) => basculerMarque(s, '_')) },
  { cle: 'todo', icone: ListTodo, fait: applique(basculerACocher) },
  { cle: 'bullets', icone: List, fait: applique(basculerPuce) },
  { cle: 'link', icone: Link, fait: applique(insererLien) },
  { cle: 'undo', icone: Undo2, fait: () => executer((view) => { undo(view) }) },
  { cle: 'redo', icone: Redo2, fait: () => executer((view) => { redo(view) }) },
]

const dansLaNote = () => !!document.activeElement?.closest?.('.document-view .cm-content')

export default function BarreEcriture({ onVisible }) {
  const [etat, setEtat] = useState({ visible: false, recouvre: 0 })

  useEffect(() => {
    const suivre = () => {
      const { ouvert, recouvre } = etatClavier()
      const visible = ouvert && dansLaNote()
      setEtat((e) => (e.visible === visible && e.recouvre === recouvre ? e : { visible, recouvre }))
    }
    // focusout précède le nouveau focus : on regarde après.
    const apres = () => setTimeout(suivre, 0)
    const arreter = suivreClavier(suivre)
    document.addEventListener('focusin', suivre)
    document.addEventListener('focusout', apres)
    suivre()
    return () => {
      arreter()
      document.removeEventListener('focusin', suivre)
      document.removeEventListener('focusout', apres)
    }
  }, [])

  useEffect(() => { onVisible?.(etat.visible) }, [etat.visible, onVisible])

  if (!etat.visible) return null
  const garder = (e) => e.preventDefault()
  return (
    <div className="barre-ecriture" role="toolbar" aria-label={t('ecriture.bar')} style={{ marginBottom: etat.recouvre }} onPointerDown={garder} onMouseDown={garder}>
      <div className="barre-ecriture-boutons">
        {BOUTONS.map(({ cle, icone: Icone, fait }) => (
          <button key={cle} type="button" tabIndex={-1} onClick={fait} aria-label={t(`ecriture.${cle}`)}>
            <Icone size={20} />
          </button>
        ))}
      </div>
      <button type="button" className="barre-ecriture-fermer" tabIndex={-1} onClick={() => document.activeElement?.blur?.()} aria-label={t('ecriture.hide')}>
        <KeyboardOff size={20} />
      </button>
    </div>
  )
}
