import { defineConfig } from 'vite';
import { randomBytes } from 'crypto';
import { readFileSync, readdirSync } from 'fs';
import { createHash } from 'crypto';

// Relais d'essai (version de test de l'app mobile) ; jamais défini pour une version publiée.
const RELAIS = process.env.LECTOR_RELAIS || '';

const pkg = JSON.parse(readFileSync('../package.json', 'utf-8'));

// Politique de sécurité du contenu, posée en tête de index.html : la même pour
// le web, Capacitor et Electron. Aucun script hors des fichiers de l'app,
// jamais 'unsafe-eval', ni WebAssembly, ni script en ligne.
// - style-src 'unsafe-inline' : styles posés par Preact et CodeMirror.
// - connect-src : serveur de synchro et relais de co-écriture seulement (l'app
//   mobile n'est pas sur son origine). Aucun autre service n'est appelé.
// - frame-src : vidéos YouTube, Vimeo, Rumble citées dans une note ; pages
//   HTML locales intégrées sur ordinateur (lector-local:).
// - img-src : https seulement pour une image distante (jamais en clair, http:).
//   Dans un document partagé (/d/), elle attend en plus un clic (decorations.js).
const POLITIQUE = {
  'default-src': ["'self'"],
  'script-src': ["'self'"],
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'data:', 'blob:', 'https:', 'lector-local:'],
  'media-src': ["'self'", 'data:', 'blob:', 'https:', 'http:', 'lector-local:'],
  'font-src': ["'self'", 'data:'],
  'connect-src': [
    "'self'",
    'https://lector.dockerbop.fr',
    'https://lector.sidali.dev',
    // Co-écriture : relais WebSocket (docs/collab-design.md). 'self' couvre la
    // même origine dans les navigateurs récents ; écrit en clair pour les autres.
    'wss://lector.dockerbop.fr',
    'wss://lector.sidali.dev',
    ...(RELAIS ? [RELAIS] : []),
  ],
  'frame-src': ['https://www.youtube.com', 'https://player.vimeo.com', 'https://rumble.com', 'lector-local:'],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  // Service worker de l'app web (sw.js, même origine).
  'worker-src': ["'self'"],
};

// En développement seulement : Vite recharge par websocket ; un nonce tiré au
// démarrage couvre tout script en ligne qu'il ajouterait.
function politique(nonce) {
  const p = { ...POLITIQUE };
  if (nonce) {
    p['script-src'] = [...p['script-src'], `'nonce-${nonce}'`];
    p['connect-src'] = [...p['connect-src'], 'ws://localhost:*'];
  }
  return Object.entries(p).map(([nom, valeurs]) => `${nom} ${valeurs.join(' ')}`).join('; ');
}

// Juste après <meta charset>, avant tout script.
function csp(nonce) {
  const charset = '<meta charset="UTF-8" />';
  return {
    name: 'lector-csp',
    transformIndexHtml(html) {
      if (!html.includes(charset)) throw new Error('index.html: <meta charset> not found, CSP not set');
      return html.replace(charset, `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${politique(nonce)}" />`);
    },
  };
}

// Service worker (src/sw.js) : écrit dans dist/sw.js au build, avec les
// règles de src/utils/swRegles.js et la liste des fichiers du build. Pas de
// dépendance : quelques lignes suffisent pour une coquille en cache.
function serviceWorker() {
  return {
    name: 'lector-sw',
    apply: 'build',
    // Après le plugin HTML de Vite : index.html est alors dans le bundle.
    enforce: 'post',
    generateBundle(_options, bundle) {
      // Mermaid et ce qu'il est seul à charger (d3, dagre, katex…) : jamais
      // préchargés, pris sur le réseau à la première note qui a un diagramme,
      // puis gardés en cache. L'installation de l'app web n'en paie rien.
      const diagrammes = new Set(Object.values(bundle)
        .filter((c) => c.type === 'chunk' && c.moduleIds?.some((m) => m.includes('/node_modules/mermaid/')))
        .map((c) => c.fileName));
      const importeurs = new Map();
      for (const c of Object.values(bundle)) {
        if (c.type !== 'chunk') continue;
        for (const f of [...c.imports, ...c.dynamicImports]) {
          if (!importeurs.has(f)) importeurs.set(f, new Set());
          importeurs.get(f).add(c.fileName);
        }
      }
      for (let ajout = true; ajout; ) {
        ajout = false;
        for (const [f, de] of importeurs) {
          if (!diagrammes.has(f) && bundle[f]?.type === 'chunk' && !bundle[f].isEntry && [...de].every((x) => diagrammes.has(x))) {
            diagrammes.add(f);
            ajout = true;
          }
        }
      }
      const fichiers = Object.keys(bundle).filter((f) => f !== 'index.html' && f !== 'fond.html' && !/^assets\/fond-/.test(f) && !diagrammes.has(f))
      const publics = readdirSync('public')
      const tous = [...fichiers, ...publics].sort()
      // La version change avec le moindre fichier (noms à hash et index.html) :
      // le navigateur voit un nouveau sw.js à chaque déploiement.
      const empreinte = createHash('sha256')
      for (const f of tous) empreinte.update(f)
      const index = bundle['index.html']
      empreinte.update(index ? String(index.source) : '')
      const regles = readFileSync('src/utils/swRegles.js', 'utf-8').replace(/^export /gm, '')
      const corps = readFileSync('src/sw.js', 'utf-8')
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const FICHIERS = ${JSON.stringify(tous)};\nconst VERSION = ${JSON.stringify(empreinte.digest('hex').slice(0, 16))};\n${regles}\n${corps}`,
      });
    },
  };
}

export default defineConfig(({ command }) => {
  const nonce = command === 'serve' ? randomBytes(16).toString('base64') : undefined;
  return {
    plugins: [csp(nonce), serviceWorker()],
    // Preact à la place de React (même API par preact/compat, ~40 Ko gzip de
    // moins au démarrage). Le JSX est compilé par esbuild, sans Babel.
    esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
    resolve: {
      alias: [
        { find: /^react$/, replacement: 'preact/compat' },
        { find: /^react-dom$/, replacement: 'preact/compat' },
        { find: /^react-dom\/client$/, replacement: 'preact/compat/client' },
        { find: /^react\/jsx-runtime$/, replacement: 'preact/jsx-runtime' },
        { find: /^react\/jsx-dev-runtime$/, replacement: 'preact/jsx-dev-runtime' },
      ],
    },
    optimizeDeps: { include: ['preact', 'preact/compat', 'preact/hooks', 'preact/jsx-runtime'] },
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      __RELAIS__: JSON.stringify(RELAIS || 'https://lector.dockerbop.fr'),
    },
    base: './',
    html: { cspNonce: nonce },
    build: {
      outDir: 'dist',
      rollupOptions: {
        // fond.html : passage de fond d'Android (Fond.java), jamais ouvert par le web.
        input: { index: 'index.html', fond: 'fond.html' },
        output: {
          // Par fonction, pas par liste : une liste range aussi les dépendances
          // communes (React, aides de Vite) dans un morceau lourd, que l'entrée
          // importait alors toujours, même sur la page /d/ d'un invité.
          manualChunks(id) {
            if (id.includes('vite/preload-helper') || id.includes('commonjsHelpers')) return 'vendor';
            // Le socle de lucide (Icon, utilitaires) va avec Preact ; chaque icône
            // suit l'écran qui l'utilise, au lieu d'arriver toutes au démarrage.
            if (/node_modules\/preact\//.test(id) || /node_modules\/lucide-react\/dist\/esm\/(shared\/|Icon\.js|createLucideIcon\.js|defaultAttributes\.js|context\.js)/.test(id)) return 'vendor';
            // Textes de l'interface : partagés par l'app et la page /d/.
            if (id.includes('/src/services/i18n') || id.includes('/src/locales/')) return 'i18n';
            return undefined;
          },
        },
      },
    },
    server: {
      port: 5173,
      // Les dépendances (polices, KaTeX) sont dans le node_modules de la racine.
      fs: { allow: ['.', '../node_modules'] },
      // API locale derrière /v1 (chaîne et relais de co-écriture, WebSocket compris).
      // LECTOR_API : l'API de test des tests de bout en bout.
      proxy: {
        '/v1': { target: process.env.LECTOR_API || 'http://localhost:3456', ws: true, changeOrigin: false },
      },
    },
  };
});
