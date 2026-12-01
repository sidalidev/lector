// Copie hors ligne du casier (navigateur et téléphone, vault « cloud:// »).
//
// Le dernier manifeste et les blocs tels que le relais les donne, donc toujours
// chiffrés (contenus et chemins) : jamais un texte en clair sur le disque.
// IndexedDB « lector-copie » ; en mémoire sans IndexedDB.

const BASE = 'lector-copie'
const MANIFESTES = 'manifestes'
const BLOCS = 'blocs'

let promesse = null

function base() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  if (!promesse) {
    promesse = new Promise((resolve) => {
      try {
        const req = indexedDB.open(BASE, 1)
        req.onupgradeneeded = () => {
          req.result.createObjectStore(MANIFESTES)
          req.result.createObjectStore(BLOCS)
        }
        req.onsuccess = () => {
          // Effacement demandé (« tout effacer », autre onglet) : on rend la base.
          req.result.onversionchange = () => { req.result.close(); promesse = null }
          resolve(req.result)
        }
        req.onerror = () => resolve(null)
        req.onblocked = () => resolve(null)
      } catch {
        resolve(null)
      }
    })
  }
  return promesse
}

async function operation(magasin, mode, fn) {
  const db = await base()
  if (!db) return undefined
  return new Promise((resolve, reject) => {
    const tx = db.transaction(magasin, mode)
    const req = fn(tx.objectStore(magasin))
    tx.oncomplete = () => resolve(req && 'result' in req ? req.result : undefined)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

/** Copie d'une chaîne : { manifeste, garderManifeste, bloc, garderBloc, oublierBloc, docIds }. */
export function copieHorsLigne(chainId) {
  const k = (docId) => `${chainId}:${docId}`
  const plage = () => IDBKeyRange.bound(`${chainId}:`, `${chainId}:￿`)
  return {
    manifeste: () => operation(MANIFESTES, 'readonly', (s) => s.get(chainId)),
    garderManifeste: (m) => operation(MANIFESTES, 'readwrite', (s) => s.put(m, chainId)),
    bloc: (docId) => operation(BLOCS, 'readonly', (s) => s.get(k(docId))),
    garderBloc: (docId, b) => operation(BLOCS, 'readwrite', (s) => s.put(b, k(docId))),
    oublierBloc: (docId) => operation(BLOCS, 'readwrite', (s) => s.delete(k(docId))),
    async docIds() {
      if (!(await base())) return []
      const cles = await operation(BLOCS, 'readonly', (s) => s.getAllKeys(plage()))
      return (cles || []).map((c) => c.slice(chainId.length + 1))
    },
  }
}

/** Retire les copies de toutes les chaînes (chaîne quittée, effacée ou renouvelée). */
export async function oublierCopies() {
  await operation(MANIFESTES, 'readwrite', (s) => s.clear())
  await operation(BLOCS, 'readwrite', (s) => s.clear())
}

/** Copie en mémoire seulement (tests). */
export function copieEnMemoire() {
  let m
  const blocs = new Map()
  return {
    manifeste: async () => m,
    garderManifeste: async (x) => { m = structuredClone(x) },
    bloc: async (d) => blocs.get(d),
    garderBloc: async (d, b) => { blocs.set(d, b) },
    oublierBloc: async (d) => { blocs.delete(d) },
    docIds: async () => [...blocs.keys()],
  }
}
