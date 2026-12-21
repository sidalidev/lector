// Noms de fichier des notes : d'après leur première ligne, sans doublon.
import { sansEntete } from './entete.js'

/** Premier chemin libre : « x.md », « x 2.md »… (`pris` : chemins en minuscules). */
export function nomLibre(tige, pris) {
  for (let n = 1; ; n++) {
    const essai = n === 1 ? `${tige}.md` : `${tige} ${n}.md`
    if (!pris.has(essai.toLowerCase())) return essai
  }
}

/** Nom tiré de la première ligne écrite, sans syntaxe Markdown ; '' si rien d'utilisable. */
export function titreDe(texte) {
  for (const ligne of sansEntete(texte).split('\n')) {
    const t = ligne
      .replace(/^\s*(#{1,6}\s+|>\s*|[-*+]\s+(\[.\]\s+)?|\d+[.)]\s+)/, '')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[*_`~=]{1,3}/g, '')
      .replace(/[/\\?%*:|"<>#^[\]\u0000-\u001f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[.\s]+/, '')
    const court = [...t].slice(0, 60).join('').trim().replace(/\.+$/, '')
    if (court) return court
  }
  return ''
}
