// Livret d'un dossier entier : les notes du dossier de la note ouverte, dans
// l'ordre des noms (« 00 - Plan », « 01 - … »), chacune devenant un chapitre.
import fileSystem from './fileSystem'
import { sansEntete } from '../utils/entete'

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

// Deux notes du dossier ne sont pas des chapitres : « Couverture » (ou Cover)
// décore la couverture sous le titre, « Dos » (ou Back) occupe le dos du livret.
const role = (nom) => {
  const n = sansExtension(nom).trim().toLowerCase()
  return /^(couverture|cover)$/.test(n) ? 'couverture' : /^(dos|back|back cover)$/.test(n) ? 'dos' : null
}

/** Le texte d'une note, vide si elle ne se lit pas. */
export const lireNote = (chemin) => fileSystem.readFile(chemin, { base: false }).then((t) => sansEntete(String(t || '')).replace(/^\uFEFF/, ''), () => '')

/**
 * Dossier qui contient la note : { chemin, nom, chemins, noms, couverture, dos },
 * ou null s'il a moins de 2 notes (sans compter la couverture et le dos).
 */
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
  const toutes = (noeud?.children || []).filter((n) => !n.isDirectory && estNote(n.name))
  const notes = toutes.filter((n) => !role(n.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
  if (notes.length < 2) return null
  const speciale = (r) => toutes.find((n) => role(n.name) === r)?.path || null
  return {
    chemin: dirPath,
    nom: noeud.name || 'Notes',
    chemins: notes.map((n) => n.path),
    noms: notes.map((n) => sansExtension(n.name)),
    couverture: speciale('couverture'),
    dos: speciale('dos'),
  }
}

/** Le texte des notes, à la suite : chaque note commence par son titre 1, sinon par son nom. */
export async function texteDuDossier({ chemins, noms }) {
  const textes = (await Promise.all(chemins.map((c) => fileSystem.readFile(c, { base: false }).catch(() => null))))
    .map((texte) => (typeof texte === 'string' ? sansEntete(texte) : texte))
  return textes
    .map((brut, i) => {
      const texte = String(brut || '').replace(/^﻿/, '')
      const premiere = texte.split('\n').find((l) => l.trim()) || ''
      return /^#\s/.test(premiere) ? texte : `# ${noms[i]}\n\n${texte}`
    })
    .join('\n\n')
}
