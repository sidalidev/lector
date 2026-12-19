// Livret d'un dossier entier : les notes du dossier de la note ouverte, dans
// l'ordre des noms (« 00 - Plan », « 01 - … »), chacune devenant un chapitre.
import fileSystem from './fileSystem'

const estNote = (nom) => /\.(md|markdown)$/i.test(nom || '')
const sansExtension = (nom) => String(nom || '').replace(/\.(md|markdown)$/i, '')

function trouver(noeuds, chemin) {
  for (const n of noeuds || []) {
    if (n.path === chemin) return n
    if (n.children) {
      const r = trouver(n.children, chemin)
      if (r) return r
    }
  }
  return null
}

/** Dossier qui contient la note : { nom, chemins, noms }, ou null s'il a moins de 2 notes. */
export async function dossierDeLaNote(filePath, rootDirPath) {
  if (!filePath || !rootDirPath) return null
  let dirPath
  if (filePath.startsWith('cloud://')) {
    const rel = filePath.slice('cloud://'.length)
    const i = rel.lastIndexOf('/')
    dirPath = i > 0 ? `cloud://${rel.slice(0, i)}` : rootDirPath
  } else {
    const i = filePath.lastIndexOf('/')
    dirPath = i > 0 ? filePath.slice(0, i) : rootDirPath
  }
  const arbre = await fileSystem.listDirectoryFiles(rootDirPath)
  if (!Array.isArray(arbre)) return null
  const noeud = dirPath === rootDirPath ? { name: '', children: arbre } : trouver(arbre, dirPath)
  const notes = (noeud?.children || [])
    .filter((n) => !n.isDirectory && estNote(n.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
  if (notes.length < 2) return null
  return { nom: noeud.name || 'Notes', chemins: notes.map((n) => n.path), noms: notes.map((n) => sansExtension(n.name)) }
}

/** Le texte des notes, à la suite : chaque note commence par son titre 1, sinon par son nom. */
export async function texteDuDossier({ chemins, noms }) {
  const textes = await Promise.all(chemins.map((c) => fileSystem.readFile(c).catch(() => null)))
  return textes
    .map((brut, i) => {
      const texte = String(brut || '').replace(/^﻿/, '')
      const premiere = texte.split('\n').find((l) => l.trim()) || ''
      return /^#\s/.test(premiere) ? texte : `# ${noms[i]}\n\n${texte}`
    })
    .join('\n\n')
}
