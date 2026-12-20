import { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search, Sidebar, PanelRight, SquarePen, FolderInput, Cloud, Info, CalendarCheck, ListPlus, ListChecks, Share2, History, Ruler, Volume2, Printer, BookOpen, Clock, FileText, TextSearch,
} from 'lucide-react';
import normalizeSearch from '../utils/normalizeSearch';
import { raccourci } from '../utils/raccourci';
import { lireRecents } from '../services/recents';
import { t } from '../services/i18n'
import fileSystem from '../services/fileSystem';
import './CommandPalette.css';

// Palette (⌘⇧P) : les commandes et les notes, par leur nom. Sans saisie, les
// notes ouvertes dernièrement d'abord. Une commande qui ne s'applique pas à
// l'écran du moment (imprimer sans note ouverte) n'est pas proposée.

const MAX_NOTES = 8;
const MAX_RECENTES = 5;
const EXTENSION = /\.(md|markdown)$/i;

function nomSansExtension(nom) {
  return String(nom || '').split('/').pop().replace(EXTENSION, '');
}

function dossierDe(chemin, racine) {
  if (!racine || !chemin?.startsWith(racine) || chemin.startsWith('content://')) return '';
  return chemin.slice(racine.length).split('/').filter(Boolean).slice(0, -1).join(' › ');
}

function aplatir(arbre, racine) {
  const notes = [];
  const parcourir = (items) => {
    for (const it of items || []) {
      if (it.isDirectory) parcourir(it.children);
      else if (EXTENSION.test(it.name || '')) {
        const nom = nomSansExtension(it.name);
        const dossier = dossierDe(it.path, racine);
        notes.push({ chemin: it.path, nom, dossier, cle: normalizeSearch(`${nom} ${dossier}`), cleNom: normalizeSearch(nom) });
      }
    }
  };
  parcourir(arbre);
  return notes;
}

// 4 : égal, 3 : commence par, 2 : un mot commence par, 1 : contient.
function score(texte, q) {
  if (!q) return 0;
  if (texte === q) return 4;
  if (texte.startsWith(q)) return 3;
  if (texte.split(/[^a-z0-9]+/).some((m) => m && m.startsWith(q))) return 2;
  return texte.includes(q) ? 1 : 0;
}

function CommandPalette({ onClose, onCommand, onOpenNote, rootDirPath = null, noteVisible = false, currentFilePath = null, bureau = false }) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [notes, setNotes] = useState([]);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const isCapacitor = fileSystem.isCapacitor()

  // Les notes du vault, lues à l'ouverture (la liste est déjà en mémoire pour la barre latérale).
  useEffect(() => {
    if (!rootDirPath) return undefined;
    let vivant = true;
    fileSystem.listDirectoryFiles(rootDirPath)
      .then((arbre) => { if (vivant && Array.isArray(arbre)) setNotes(aplatir(arbre, rootDirPath)); })
      .catch(() => {});
    return () => { vivant = false; };
  }, [rootDirPath]);

  const commands = useMemo(() => {
    const vault = !!rootDirPath;
    const web = !isCapacitor && !fileSystem.isElectron();
    const tout = [
      // Une note à l'écran
      ...(noteVisible ? [
        { id: 'search', label: t('cmd.search'), description: t('cmd.searchDesc'), icon: Search, keywords: 'search find chercher trouver word', shortcut: raccourci('mod', 'F') },
        // Historique et partage : navigateur et app Mac (docs/collab-design.md § 9).
        ...(web ? [
          { id: 'history', label: t('cmd.history'), description: t('cmd.historyDesc'), icon: History, keywords: 'history versions restore undo previous revision historique' },
          { id: 'share', label: t('cmd.share'), description: t('cmd.shareDesc'), icon: Share2, keywords: 'share collaborate together co-write link partager' },
        ] : []),
        ...(!isCapacitor ? [
          { id: 'print', label: t('cmd.print'), description: t('cmd.printDesc'), icon: Printer, keywords: 'print printer pdf paper imprimer impression', shortcut: raccourci('mod', 'alt', 'P') },
          { id: 'booklet', label: t('cmd.booklet'), description: t('cmd.bookletDesc'), icon: BookOpen, keywords: 'booklet book livret brochure print fold staple' },
        ] : []),
        { id: 'right-sidebar', label: t('cmd.rightSidebar'), description: t('cmd.rightSidebarDesc'), icon: PanelRight, keywords: 'contents outline toc headings table matieres sommaire panel right', shortcut: raccourci('mod', 'shift', 'B') },
        { id: 'ruler', label: t('cmd.ruler'), description: t('cmd.rulerDesc'), icon: Ruler, keywords: 'reading ruler focus line guide lecture regle' },
      ] : []),
      // Le vault
      ...(vault ? [
        { id: 'new-file', label: t('cmd.newFile'), description: t('cmd.newFileDesc'), icon: SquarePen, keywords: 'new note create blank write nouveau nouvelle creer', shortcut: bureau && !fileSystem.isElectron() ? raccourci('mod', 'N') : null },
        { id: 'global-search', label: t('cmd.globalSearch'), description: t('cmd.globalSearchDesc'), icon: TextSearch, keywords: 'search all notes everywhere full text find chercher partout', shortcut: raccourci('mod', 'shift', 'F') },
        { id: 'today', label: t('cmd.today'), description: t('cmd.todayDesc'), icon: CalendarCheck, keywords: 'tasks today todo due overdue reminders week agenda' },
        { id: 'new-task', label: t('cmd.newTask'), description: t('cmd.newTaskDesc'), icon: ListPlus, keywords: 'new task todo reminder inbox add rappel tache', shortcut: fileSystem.isElectron() ? raccourci('mod', 'N') : null },
        { id: 'new-list', label: t('cmd.newList'), description: t('cmd.newListDesc'), icon: ListChecks, keywords: 'new list checklist groceries shopping packing courses liste keep' },
        { id: 'recent', label: t('cmd.recent'), description: t('cmd.recentDesc'), icon: Clock, keywords: 'recent recents history historique last opened notes ouvertes' },
        ...(rootDirPath === 'cloud://' ? [{ id: 'import', label: t('cmd.import'), description: t('cmd.importDesc'), icon: FolderInput, keywords: 'import folder markdown obsidian bear vault importer dossier' }] : []),
      ] : []),
      // Partout
      { id: 'sidebar', label: t('cmd.sidebar'), description: t('cmd.sidebarDesc'), icon: Sidebar, keywords: 'sidebar list notes folders panel left barre laterale', shortcut: raccourci('mod', 'B') },
      { id: 'sounds', label: t('cmd.sounds'), description: t('cmd.soundsDesc'), icon: Volume2, keywords: 'sounds sound audio mute quiet calm sons silence' },
      ...(!isCapacitor ? [{ id: 'cloud', label: t('cmd.cloud'), description: t('cmd.cloudDesc'), icon: Cloud, keywords: 'vault cloud sync synchro chaine chain device key words cle' }] : []),
      { id: 'about', label: t('cmd.about'), description: t('cmd.aboutDesc'), icon: Info, keywords: 'about version privacy credits fonts a propos' },
    ];
    return tout.map((c) => ({ ...c, genre: 'cmd', cle: normalizeSearch(`${c.label} ${c.description} ${c.keywords}`), cleNom: normalizeSearch(c.label) }));
  }, [isCapacitor, rootDirPath, noteVisible, bureau]);

  // Sections affichées : { titre, items }. Les items portent leur index de sélection.
  const sections = useMemo(() => {
    const termes = normalizeSearch(query).split(/\s+/).filter(Boolean);
    let blocs;
    if (!termes.length) {
      const recentes = lireRecents()
        .filter((r) => r.filePath !== currentFilePath && (!rootDirPath || r.filePath.startsWith(rootDirPath)))
        .slice(0, MAX_RECENTES)
        .map((r) => ({ genre: 'note', chemin: r.filePath, nom: nomSansExtension(r.fileName || r.filePath), dossier: dossierDe(r.filePath, rootDirPath) }));
      blocs = [
        { titre: t('recent.title'), items: recentes },
        { titre: t('palette.commands'), items: commands },
      ];
    } else {
      const garde = (x) => termes.every((m) => x.cle.includes(m));
      const classe = (liste) => liste
        .filter(garde)
        .map((x) => ({ ...x, rang: score(x.cleNom, termes[0]) || 0.5 }))
        .sort((a, b) => b.rang - a.rang);
      const cmds = classe(commands);
      const trouvees = classe(notes).slice(0, MAX_NOTES).map((n) => ({ ...n, genre: 'note' }));
      const blocCmds = { titre: t('palette.commands'), items: cmds };
      const blocNotes = { titre: t('palette.notes'), items: trouvees };
      // La section la mieux classée d'abord ; à égalité, les commandes.
      blocs = (trouvees[0]?.rang || 0) > (cmds[0]?.rang || 0) ? [blocNotes, blocCmds] : [blocCmds, blocNotes];
    }
    let i = 0;
    return blocs
      .filter((b) => b.items.length)
      .map((b) => ({ ...b, items: b.items.map((it) => ({ ...it, index: i++ })) }));
  }, [query, commands, notes, currentFilePath, rootDirPath]);

  const items = useMemo(() => sections.flatMap((s) => s.items), [sections]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-index="${selectedIndex}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const execute = (it) => {
    if (it.genre === 'note') onOpenNote?.(it.chemin);
    else onCommand(it.id);
    onClose();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(i => Math.min(i + 1, items.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(i => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[selectedIndex]) execute(items[selectedIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div className="command-palette-overlay" onClick={onClose}>
      <div className="command-palette" role="dialog" aria-label={t('palette.title')} onClick={e => e.stopPropagation()}>
        <div className="command-palette-header">
          <Search size={16} className="command-palette-loupe" aria-hidden="true" />
          <input
            ref={inputRef}
            className="command-palette-input"
            type="text"
            placeholder={t(rootDirPath ? 'cmd.searchCommand' : 'cmd.searchCommandOnly')}
            aria-label={t(rootDirPath ? 'cmd.searchCommand' : 'cmd.searchCommandOnly')}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            spellCheck={false}
          />
        </div>
        <div className="command-palette-list" ref={listRef}>
          {sections.map((s) => (
            <div key={s.titre} className="command-palette-section" role="group" aria-label={s.titre}>
              <div className="command-palette-section-title">{s.titre}</div>
              {s.items.map((it) => {
                const Icon = it.genre === 'note' ? FileText : it.icon;
                const choisi = it.index === selectedIndex;
                return (
                  <button
                    key={it.genre === 'note' ? `n:${it.chemin}` : it.id}
                    data-index={it.index}
                    className={`command-palette-item ${it.genre === 'note' ? 'note' : ''} ${choisi ? 'selected' : ''}`}
                    onClick={() => execute(it)}
                    onMouseMove={() => { if (!choisi) setSelectedIndex(it.index); }}
                  >
                    <span className="command-palette-icon"><Icon size={16} /></span>
                    <div className="command-palette-text">
                      <span className="command-palette-label">{it.genre === 'note' ? it.nom : it.label}</span>
                      {(it.genre === 'note' ? it.dossier : it.description) && (
                        <span className="command-palette-desc">{it.genre === 'note' ? it.dossier : it.description}</span>
                      )}
                    </div>
                    {it.shortcut && <kbd className="command-palette-shortcut">{it.shortcut}</kbd>}
                  </button>
                );
              })}
            </div>
          ))}
          {items.length === 0 && (
            <div className="command-palette-empty">{t('cmd.noResults')}</div>
          )}
        </div>
      </div>
    </div>
  );
}

export default CommandPalette;
