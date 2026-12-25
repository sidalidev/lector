// Pont minimal entre la web app (dans la fenêtre) et la synchro du Mac.
// Bac à sable : pas de module Node. Exposé seulement à l'origine de l'app
// (passée par main.js) : une autre page, une iframe ou la page hors ligne n'y
// ont pas accès, et main.js revérifie l'origine à chaque appel.
const { contextBridge, ipcRenderer } = require('electron')

const ORIGINE = (process.argv.find((a) => a.startsWith('--lector-origine=')) || '').slice('--lector-origine='.length)

if (ORIGINE && window.location.origin === ORIGINE) {
  contextBridge.exposeInMainWorld('lectorDesktop', {
    /** Les 12 mots de la chaîne de ce Mac, une seule fois par chaîne : { ok, mots, chainId } ou { ok: false }. */
    motsDeLaChaine: () => ipcRenderer.invoke('bureau:mots'),
    /** L'interface est connectée à la chaîne de ce Mac. */
    chaineConnectee: (chainId) => ipcRenderer.invoke('bureau:connectee', chainId),
    /** L'utilisateur a créé sa clé ou s'est connecté : ce Mac garde la même chaîne (s'il n'en a pas). */
    garderChaine: (mots) => ipcRenderer.invoke('bureau:garder', mots),
    /** L'imprimante par défaut, si elle peut sortir le livret d'un clic : { ok, nom, affichage } ou { ok: false }. */
    imprimanteLivret: () => ipcRenderer.invoke('bureau:imprimante-livret'),
    /**
     * Imprime le livret affiché (A4 paysage, couleur, recto verso sur le bord long).
     * Avec { imprimante } : tout de suite, sans fenêtre, et renvoie { ok, imprimante, travail }.
     * Sans : la fenêtre d'impression du système s'ouvre, déjà réglée.
     */
    imprimerLivret: (options) => ipcRenderer.invoke('bureau:imprimer-livret', options && typeof options === 'object' ? { imprimante: options.imprimante } : undefined),
    /** Où en est un livret envoyé d'un clic : { ok, fini, souci }. */
    suivreImpression: (suivi) => ipcRenderer.invoke('bureau:suivre-impression', { imprimante: suivi?.imprimante, travail: suivi?.travail }),
    /** Annule un livret envoyé d'un clic, tant qu'il est dans la file. */
    annulerImpression: (suivi) => ipcRenderer.invoke('bureau:annuler-impression', { imprimante: suivi?.imprimante, travail: suivi?.travail }),
    /** Enregistre le livret affiché en PDF (feuilles A4 prêtes à imprimer), où l'utilisateur choisit. */
    pdfLivret: (nom) => ipcRenderer.invoke('bureau:pdf-livret', nom),
  })
}
