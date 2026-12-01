// Fichiers de la web app embarquée (front/dist), servis à la fenêtre par
// lector-app://app/. Lecture seule, jamais hors du dossier.

const fs = require('fs')
const path = require('path')

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
}

/** Renvoie (requête) => Response pour le dossier `racine`. */
function serveurDeFichiers(racine) {
  return async (requete) => {
    const refus = (status) => new Response(null, { status })
    if (requete.method !== 'GET' && requete.method !== 'HEAD') return refus(405)
    let relatif
    try {
      const u = new URL(requete.url)
      if (u.host !== 'app') return refus(404)
      relatif = decodeURIComponent(u.pathname)
    } catch { return refus(400) }
    if (relatif.includes('\0')) return refus(400)
    const fichier = path.join(racine, relatif === '/' ? 'index.html' : relatif)
    if (!fichier.startsWith(racine + path.sep)) return refus(403)
    const type = TYPES[path.extname(fichier).toLowerCase()]
    if (!type) return refus(404)
    try {
      return new Response(requete.method === 'HEAD' ? null : await fs.promises.readFile(fichier), {
        headers: { 'content-type': type, 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' },
      })
    } catch { return refus(404) }
  }
}

module.exports = { serveurDeFichiers }
