import { useMemo, useState, useEffect, useCallback, useRef, memo } from 'react';
import { Folder, FolderOpen, FileText, Copy, Search, Plus, CalendarCheck, ListPlus, History, SquarePen, Pin, PinOff } from 'lucide-react';
import { avecBrouillons } from '../utils/brouillonsLocaux.js';
import fileSystem from '../services/fileSystem';
import { trouverNotes } from '../utils/trouverNotes';
import { t } from '../services/i18n'
import './Sidebar.css';

// Tri : dossiers d'abord, puis ordre alphabétique, à chaque niveau
function trier(items) {
  return [...items].sort((a, b) => {
    if (a.isDirectory && !b.isDirectory) return -1;
    if (!a.isDirectory && b.isDirectory) return 1;
    return a.name.localeCompare(b.name);
  }).map((item) => (item.isDirectory && item.children?.length ? { ...item, children: trier(item.children) } : item));
}


const FileTreeItem = memo(function FileTreeItem({ item, depth, isExpanded, isActive, isHighlighted, onToggleFolder, onOpenFile, onContextMenu, expandedFolders, currentFilePath, highlightedPath }) {
  if (item.isDirectory) {
    return (
      <div className="file-tree-folder">
        <button
          className={`file-tree-item folder ${isHighlighted ? 'highlighted' : ''}`}
          style={{ paddingLeft: `${6 + depth * 14}px` }}
          data-path={item.path}
          onClick={() => onToggleFolder(item.path)}
          onContextMenu={(e) => onContextMenu(e, item.path, true)}
        >
          <span className="file-icon">
            {isExpanded ? <FolderOpen size={15} /> : <Folder size={15} />}
          </span>
          <span className="file-name">{item.name}</span>
        </button>
        {isExpanded && item.children && item.children.length > 0 && (
          <div className="file-tree-children">
            {item.children.map(child => (
              <FileTreeItem
                key={child.path}
                item={child}
                depth={depth + 1}
                isExpanded={!!expandedFolders[child.path]}
                isActive={currentFilePath === child.path}
                isHighlighted={highlightedPath === child.path}
                onToggleFolder={onToggleFolder}
                onOpenFile={onOpenFile}
                onContextMenu={onContextMenu}
                expandedFolders={expandedFolders}
                currentFilePath={currentFilePath}
                highlightedPath={highlightedPath}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <button
      className={`file-tree-item file ${isActive ? 'active' : ''} ${isHighlighted ? 'highlighted' : ''}`}
      style={{ paddingLeft: `${6 + depth * 14}px` }}
      data-path={item.path}
      onClick={() => onOpenFile(item.path)}
      onContextMenu={(e) => onContextMenu(e, item.path)}
    >
      <span className="file-icon">
        <FileText size={15} />
      </span>
      <span className="file-name">{item.name.replace(/\.(md|markdown)$/i, '')}</span>
    </button>
  );
});

const SANS_EPINGLE = [];

function Sidebar({ dirPath, rootDirPath, currentFilePath, onFileSelected, onNewFile, refreshKey = 0, hidden = false, onOpenToday, onNewTask, todayActive = false, todayCount = 0, onOpenRecent, recentActive = false, recentCount = 0, epingles = SANS_EPINGLE, onEpingler = null }) {
  const [files, setFiles] = useState([]);
  // Faux tant que la première liste n'est pas arrivée : on n'annonce pas
  // « aucune note » pendant qu'elles se chargent encore.
  const [charge, setCharge] = useState(false);
  const [expandedFolders, setExpandedFolders] = useState({});
  const [contextMenu, setContextMenu] = useState(null);
  const [highlightedPath, setHighlightedPath] = useState(null);
  const [quickSearchQuery, setQuickSearchQuery] = useState('');
  const quickSearchRef = useRef(null);

  // Load files from root directory (stays anchored, never changes)
  const treeDirPath = rootDirPath || dirPath;
  const prevTreeHash = useRef('');
  const relanceRef = useRef(null);
  const loadFilesRef = useRef(null);
  useEffect(() => () => clearTimeout(relanceRef.current), []);
  const loadFiles = useCallback(async () => {
    if (treeDirPath) {
      const tree = await fileSystem.listDirectoryFiles(treeDirPath);
      // Liste pas encore lisible (hors ligne, relais) : on garde ce qu'on a et on réessaie.
      if (tree === null) {
        clearTimeout(relanceRef.current);
        relanceRef.current = setTimeout(() => loadFilesRef.current?.(), 3000);
        return;
      }
      // Éviter les re-renders si l'arbre n'a pas changé
      const hash = JSON.stringify(tree);
      if (hash !== prevTreeHash.current) {
        prevTreeHash.current = hash;
        setFiles(tree);
      }
      setCharge(true);
    }
  }, [treeDirPath]);

  loadFilesRef.current = loadFiles;
  useEffect(() => {
    loadFiles();
  }, [loadFiles, refreshKey]);

  // Auto-refresh file tree when files change on disk
  useEffect(() => {
    // Electron: fs.watch événements
    let handler = null
    if (fileSystem.isElectron() && window.electron?.onDirChanged) {
      handler = window.electron.onDirChanged(() => loadFiles())
    }

    // Polling fallback : vérifier la structure toutes les 30s (pas 5s: ça bloque le main process)
    const pollInterval = setInterval(() => loadFiles(), 30000)

    // Lector Vault (navigateur, Android) : un autre appareil a écrit ou supprimé une note.
    let minuteur = null
    const surChaine = () => { clearTimeout(minuteur); minuteur = setTimeout(() => loadFiles(), 300) }
    window.addEventListener('lector-chaine-change', surChaine)

    return () => {
      if (handler) window.electron?.removeDirChangedListener?.(handler)
      clearInterval(pollInterval)
      clearTimeout(minuteur)
      window.removeEventListener('lector-chaine-change', surChaine)
    }
  }, [loadFiles]);

  // Scroll to active file when it changes
  useEffect(() => {
    if (!currentFilePath) return;
    setTimeout(() => {
      const el = document.querySelector(`[data-path="${CSS.escape(currentFilePath)}"]`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 150);
  }, [currentFilePath]);

  // Auto-expand folders to reveal current file
  useEffect(() => {
    if (!currentFilePath || !treeDirPath) return;
    // Build all ancestor folder paths between root and current file
    const relative = currentFilePath.startsWith(treeDirPath)
      ? currentFilePath.slice(treeDirPath.length + 1)
      : null;
    if (!relative) return;
    const parts = relative.split('/');
    // Remove the filename, keep only folder parts
    parts.pop();
    const toExpand = {};
    let current = treeDirPath;
    for (const part of parts) {
      current = current + '/' + part;
      toExpand[current] = true;
    }
    if (Object.keys(toExpand).length > 0) {
      setExpandedFolders(prev => ({ ...prev, ...toExpand }));
    }
  }, [currentFilePath, treeDirPath]);


  const toggleFolder = useCallback((path) => {
    setExpandedFolders(prev => ({
      ...prev,
      [path]: !prev[path]
    }));
  }, []);

  const handleContextMenu = useCallback((e, itemPath, isDirectory = false) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, path: itemPath, isDirectory });
  }, []);

  // Close context menu on click anywhere
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [contextMenu]);

  // Toutes les notes de l'arbre, chacune avec le nom de ses dossiers (« Jardin / Potager »).
  const flatFiles = useMemo(() => {
    const result = [];
    const walk = (items, dossier) => {
      for (const item of items) {
        if (!item.isDirectory) result.push({ ...item, dossier });
        if (item.isDirectory && item.children) walk(item.children, dossier ? `${dossier} / ${item.name}` : item.name);
      }
    };
    walk(files, '');
    return result;
  }, [files]);

  // Une note se trouve par son nom ou par celui d'un de ses dossiers.
  const quickSearchResults = useMemo(() => trouverNotes(flatFiles, quickSearchQuery), [quickSearchQuery, flatFiles]);

  // Une nouvelle note se montre dès qu'elle s'ouvre, avant d'exister dans le casier.
  const notesEpinglees = useMemo(() => {
    if (!epingles.length) return [];
    const ensemble = new Set(epingles);
    return flatFiles.filter((f) => ensemble.has(f.path)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }, [flatFiles, epingles]);

  const sortedFiles = useMemo(() => trier(avecBrouillons(files, currentFilePath, t('note.new'))), [files, currentFilePath]);

  const openFile = useCallback(async (filePath) => {
    await fileSystem.openFileByPath(filePath);
    // Notify parent (for mobile: close sidebar after file selection)
    onFileSelected?.();
  }, [onFileSelected]);

  const fileTreeElements = useMemo(() => {
    const render = (items, depth = 0) => items.map(item => (
      <FileTreeItem
        key={item.path}
        item={item}
        depth={depth}
        isExpanded={!!expandedFolders[item.path]}
        isActive={currentFilePath === item.path}
        isHighlighted={highlightedPath === item.path}
        onToggleFolder={toggleFolder}
        onOpenFile={openFile}
        onContextMenu={handleContextMenu}
        expandedFolders={expandedFolders}
        currentFilePath={currentFilePath}
        highlightedPath={highlightedPath}
      />
    ));
    return render(sortedFiles);
  }, [sortedFiles, expandedFolders, currentFilePath, highlightedPath, toggleFolder, openFile, handleContextMenu]);

  return (
    <aside className="sidebar" aria-label={t('sidebar.panel')} style={hidden ? { display: 'none' } : undefined}>
      {/* Trouver une note par son nom (⌘P), en tête comme dans le Finder */}
      {files.length > 0 && (
        <div className="sidebar-quick-search">
          <Search size={14} className="sidebar-search-icon" />
          <input
            ref={quickSearchRef}
            type="text"
            className="sidebar-search-input"
            placeholder={t('sidebar.searchFile')}
            aria-label={t('sidebar.searchFile')}
            value={quickSearchQuery}
            onChange={(e) => setQuickSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && quickSearchResults?.length > 0) {
                openFile(quickSearchResults[0].path);
                setQuickSearchQuery('');
              }
              if (e.key === 'Escape') setQuickSearchQuery('');
            }}
            spellCheck={false}
          />
        </div>
      )}

      {/* Quick search results */}
      {quickSearchResults && quickSearchResults.length > 0 && (
        <div className="sidebar-search-results">
          {quickSearchResults.map(f => (
            <button
              key={f.path}
              className={`sidebar-search-result-item ${currentFilePath === f.path ? 'active' : ''}`}
              onClick={() => { openFile(f.path); setQuickSearchQuery(''); }}
            >
              <FileText size={14} />
              <span className="search-result-text">
                <span className="search-result-name">{f.name.replace(/\.(md|markdown)$/i, '')}</span>
                {f.dossier && <span className="search-result-folder">{f.dossier}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
      {quickSearchResults && quickSearchResults.length === 0 && (
        <p className="sidebar-search-empty">{t('sidebar.searchNone')}</p>
      )}

      {rootDirPath && (onOpenToday || onOpenRecent || onNewFile) && (
        <div className="sidebar-raccourcis">
          {/* Tasks : les tâches datées de toutes les notes */}
          {onOpenToday && (
            <div className="sidebar-today-row">
              <button
                className={`sidebar-today ${todayActive ? 'active' : ''}`}
                onClick={onOpenToday}
                aria-current={todayActive ? 'page' : undefined}
              >
                <CalendarCheck size={16} />
                <span className="sidebar-today-label">{t('tasks.today')}</span>
                {todayCount > 0 && <span className="sidebar-today-count">{todayCount}</span>}
              </button>
              {onNewTask && (
                <button className="sidebar-today-add" onClick={onNewTask} title={t('tasks.newTask')} aria-label={t('tasks.newTask')}>
                  <ListPlus size={16} />
                </button>
              )}
            </div>
          )}
          {/* Recent : les notes ouvertes dernièrement, sur cet appareil */}
          {onOpenRecent && (
            <div className="sidebar-today-row">
              <button
                className={`sidebar-today ${recentActive ? 'active' : ''}`}
                onClick={onOpenRecent}
                aria-current={recentActive ? 'page' : undefined}
              >
                <History size={16} />
                <span className="sidebar-today-label">{t('recent.title')}</span>
                {recentCount > 0 && <span className="sidebar-today-count" title={t('recent.arrived')}>{recentCount}</span>}
              </button>
            </div>
          )}
          {onNewFile && (
            <div className="sidebar-today-row">
              <button className="sidebar-today sidebar-nouvelle" onClick={onNewFile} data-testid="nouvelle-note-liste">
                <SquarePen size={16} />
                <span className="sidebar-today-label">{t('sidebar.newFile')}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Les épinglées, au-dessus de l'arbre et où qu'elles soient rangées */}
      {notesEpinglees.length > 0 && (
        <div className="sidebar-epingles" role="group" aria-label={t('liste.pinned')}>
          {notesEpinglees.map((n) => (
            <button
              key={n.path}
              className={`file-tree-item file epingle ${currentFilePath === n.path ? 'active' : ''}`}
              onClick={() => openFile(n.path)}
              onContextMenu={(e) => handleContextMenu(e, n.path)}
              title={n.dossier || undefined}
            >
              <span className="file-icon"><Pin size={14} /></span>
              <span className="file-name">{n.name.replace(/\.(md|markdown)$/i, '')}</span>
            </button>
          ))}
        </div>
      )}

      <nav className="sidebar-nav file-explorer">
        {files.length === 0 && !charge ? (
          <div className="empty-files-attente" aria-busy="true" />
        ) : files.length === 0 ? (
          <div className="empty-files">
            <Folder size={32} className="empty-icon" />
            <p>{t('sidebar.noFiles')}</p>
            {onNewFile && (
              <button className="empty-files-cta" onClick={onNewFile}>
                <Plus size={16} />
                {t('sidebar.createFirst')}
              </button>
            )}
          </div>
        ) : (
          <div className="file-tree">
            {fileTreeElements}
          </div>
        )}
      </nav>

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="context-menu"
          style={{ top: contextMenu.y, left: contextMenu.x }}
        >
          <button
            className="context-menu-item"
            onClick={() => {
              navigator.clipboard.writeText(contextMenu.path);
              setContextMenu(null);
            }}
          >
            <Copy size={14} />
            {t('sidebar.copyPath')}
          </button>
          {onEpingler && !contextMenu.isDirectory && (
            <button
              className="context-menu-item"
              onClick={() => { onEpingler(contextMenu.path); setContextMenu(null); }}
            >
              {epingles.includes(contextMenu.path) ? <PinOff size={14} /> : <Pin size={14} />}
              {epingles.includes(contextMenu.path) ? t('note.unpin') : t('note.pin')}
            </button>
          )}
        </div>
      )}
    </aside>
  );
}

export default memo(Sidebar);
