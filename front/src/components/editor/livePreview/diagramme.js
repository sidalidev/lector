// Diagrammes ```mermaid de l'éditeur mis en forme.
//
// Mermaid (et d3 avec lui) n'est chargé qu'à la première note qui contient un
// diagramme : le démarrage de l'app n'en paie rien. 'strict' : SVG passé à
// DOMPurify, liens assainis, aucun rappel « click » branché sur la page.

let chargement = null
let schemaCourant = null
let compteur = 0
const cache = new Map() // `${schema}\n${source}` → { svg } ou { erreur }

const sombre = () => !!window.matchMedia?.('(prefers-color-scheme: dark)').matches

// Couleurs de l'app, lues dans ses variables CSS au moment du rendu.
function couleurs() {
  const s = getComputedStyle(document.documentElement)
  const v = (nom, defaut) => s.getPropertyValue(nom).trim() || defaut
  return {
    fond: v('--bg-primary', '#FBF7EF'),
    surface: v('--surface', '#FFFDF8'),
    alt: v('--bg-secondary', '#F3EDE1'),
    texte: v('--text-primary', '#2E1D14'),
    ligne: v('--text-muted', '#705C4D'),
    bord: v('--accent', '#6E2A22'),
    noeud: v('--accent-soft', '#F0E0C2'),
  }
}

function configurer(mermaid) {
  const schema = sombre() ? 'dark' : 'light'
  if (schema === schemaCourant) return schema
  schemaCourant = schema
  const c = couleurs()
  mermaid.initialize({
    startOnLoad: false,
    theme: 'base',
    darkMode: schema === 'dark',
    securityLevel: 'strict',
    fontFamily: "'Figtree', system-ui, sans-serif",
    fontSize: 14,
    themeVariables: {
      background: c.fond,
      primaryColor: c.noeud, primaryBorderColor: c.bord, primaryTextColor: c.texte,
      secondaryColor: c.alt, secondaryBorderColor: c.ligne, secondaryTextColor: c.texte,
      tertiaryColor: c.surface, tertiaryBorderColor: c.ligne, tertiaryTextColor: c.texte,
      lineColor: c.ligne, textColor: c.texte, mainBkg: c.noeud, nodeBorder: c.bord,
      clusterBkg: c.alt, clusterBorder: c.ligne, edgeLabelBackground: c.fond,
      noteBkgColor: c.surface, noteBorderColor: c.ligne, noteTextColor: c.texte,
      actorBkg: c.noeud, actorBorder: c.bord, actorTextColor: c.texte,
      signalColor: c.texte, signalTextColor: c.texte,
      labelBoxBkgColor: c.noeud, labelBoxBorderColor: c.bord, labelTextColor: c.texte,
    },
    flowchart: { useMaxWidth: true, htmlLabels: true, curve: 'basis', padding: 10 },
    sequence: { useMaxWidth: true },
  })
  return schema
}

/** Rendu déjà connu (même source, même thème) : affichage immédiat, sans saut. */
export function rendu(source) {
  return cache.get(`${sombre() ? 'dark' : 'light'}\n${source}`) || null
}

/** Rend une source mermaid : { svg } ou { erreur }. Jamais d'exception. */
export async function rendre(source) {
  const deja = rendu(source)
  if (deja) return deja
  let mermaid
  try {
    chargement ||= import('mermaid').then((m) => m.default)
    mermaid = await chargement
  } catch {
    // Web hors ligne avant le premier chargement : on réessaiera plus tard.
    chargement = null
    return { erreur: 'hors-ligne' }
  }
  try {
    const schema = configurer(mermaid)
    const { svg } = await mermaid.render(`lector-diagramme-${++compteur}`, source)
    const r = { svg }
    cache.set(`${schema}\n${source}`, r)
    return r
  } catch (err) {
    // Mermaid laisse parfois son brouillon d'erreur dans la page.
    document.querySelectorAll('[id^="dlector-diagramme-"]').forEach((n) => n.remove())
    const r = { erreur: String(err?.message || err).split('\n').slice(0, 3).join('\n') }
    cache.set(`${schemaCourant}\n${source}`, r)
    return r
  }
}
