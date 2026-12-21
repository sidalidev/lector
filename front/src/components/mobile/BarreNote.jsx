// En haut de la note, de Tasks et de Recent sur le téléphone : le retour vers
// la liste, et les actions de la note ouverte.
import { ChevronLeft, Ellipsis, List, SquarePen } from 'lucide-react'
import { t } from '../../services/i18n'
import './BarreNote.css'

export default function BarreNote({ retour, nomRetour, onSommaire = null, onNouvelleNote = null, onOutils = null }) {
  return (
    <div className="barre-note">
      <button className="barre-note-retour" onClick={retour} aria-label={t('liste.backTo', { name: nomRetour })}>
        <ChevronLeft size={24} aria-hidden="true" />
        <span>{nomRetour}</span>
      </button>
      <div className="barre-note-actions">
        {onSommaire && (
          <button onClick={onSommaire} aria-label={t('app.contents')} title={t('app.contents')} data-testid="sommaire">
            <List size={21} />
          </button>
        )}
        {onNouvelleNote && (
          <button onClick={onNouvelleNote} aria-label={t('note.new')} title={t('note.new')} data-testid="nouvelle-note-barre">
            <SquarePen size={21} />
          </button>
        )}
        {onOutils && (
          <button onClick={onOutils} aria-label={t('app.tools')} title={t('app.tools')}>
            <Ellipsis size={22} />
          </button>
        )}
      </div>
    </div>
  )
}
