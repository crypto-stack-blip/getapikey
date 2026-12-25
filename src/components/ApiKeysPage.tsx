import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChartNoAxesCombined,
  ClipboardCopy,
  ChevronDown,
  Ellipsis,
  FileText,
  Folder,
  FolderPlus,
  HandCoins,
  KeyRound,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { TIER_SHORT } from '../data';
import type { ApiKey, DetailView, Project } from '../types';
import { formatDate, maskKey } from '../utils';

interface ApiKeysPageProps {
  keys: ApiKey[];
  projects: Project[];
  groupBy: 'key' | 'project';
  onGroupByChange: (value: 'key' | 'project') => void;
  filterProject: string;
  onFilterChange: (value: string) => void;
  onCopy: (key: ApiKey) => void;
  onOpenDetail: (keyId: string, view: DetailView) => void;
  onRename: (keyId: string) => void;
  onDelete: (keyId: string) => void;
  onCreate: () => void;
  onQuickstart: () => void;
  onImport: () => void;
  onLearnMore: () => void;
  onOpenBilling: () => void;
}

interface RowMenuState {
  keyId: string;
  top: number;
  left: number;
}

interface KeyRowProps {
  apiKey: ApiKey;
  project: Project | undefined;
  onCopy: (key: ApiKey) => void;
  onOpenDetail: (keyId: string, view: DetailView) => void;
  onMore: (event: React.MouseEvent<HTMLButtonElement>, key: ApiKey) => void;
  onOpenBilling: () => void;
  menuOpen: boolean;
}

function KeyRow({
  apiKey,
  project,
  onCopy,
  onOpenDetail,
  onMore,
  onOpenBilling,
  menuOpen,
}: KeyRowProps) {
  const tier = project?.tier ?? 'free';
  return (
    <div className="key-row" role="row">
      <div className="cell key-cell" role="cell">
        <span className="key-name">{apiKey.name}</span>
        <span className="key-mask">{maskKey(apiKey.secret)}</span>
      </div>
      <div className="cell project-cell" role="cell">
        <Folder size={15} strokeWidth={1.7} aria-hidden="true" />
        <span>{project?.name ?? 'Unknown project'}</span>
      </div>
      <div className="cell created-cell" role="cell">
        <span className="mobile-label">Created </span>
        {formatDate(apiKey.created)}
      </div>
      <div className="cell billing-cell" role="cell">
        <button type="button" className={`tier-btn tier-${tier}`} onClick={onOpenBilling}>
          <span className="tier-main">{tier === 'free' ? 'Free tier' : 'Paid usage'}</span>
          <span className="tier-sub">{tier === 'free' ? 'Upgrade plan' : TIER_SHORT[tier]}</span>
        </button>
      </div>
      <div className="cell actions-cell" role="cell">
        <button
          type="button"
          className="row-action"
          onClick={() => onCopy(apiKey)}
          aria-label={`Copy API key for ${apiKey.name}`}
          title="Copy API key"
        >
          <ClipboardCopy size={18} strokeWidth={1.9} />
        </button>
        <button
          type="button"
          className="row-action"
          onClick={() => onOpenDetail(apiKey.id, 'spend')}
          aria-label={`View spend for ${apiKey.name}`}
          title="View spend"
        >
          <HandCoins size={18} strokeWidth={1.9} />
        </button>
        <button
          type="button"
          className="row-action"
          onClick={() => onOpenDetail(apiKey.id, 'usage')}
          aria-label={`View usage for ${apiKey.name}`}
          title="View usage"
        >
          <ChartNoAxesCombined size={18} strokeWidth={1.9} />
        </button>
        <button
          type="button"
          className={`row-action${menuOpen ? ' is-open' : ''}`}
          onClick={(event) => onMore(event, apiKey)}
          aria-label={`More actions for ${apiKey.name}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          title="More actions"
        >
          <Ellipsis size={18} strokeWidth={1.9} />
        </button>
      </div>
    </div>
  );
}

export function ApiKeysPage({
  keys,
  projects,
  groupBy,
  onGroupByChange,
  filterProject,
  onFilterChange,
  onCopy,
  onOpenDetail,
  onRename,
  onDelete,
  onCreate,
  onQuickstart,
  onImport,
  onLearnMore,
  onOpenBilling,
}: ApiKeysPageProps) {
  const [menu, setMenu] = useState<RowMenuState | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const importedProjects = useMemo(() => projects.filter((project) => project.imported), [projects]);
  const projectMap = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);

  const visibleKeys = useMemo(() => {
    return keys
      .filter((key) => filterProject === 'all' || key.projectId === filterProject)
      .slice()
      .sort((a, b) => b.created.localeCompare(a.created) || a.name.localeCompare(b.name));
  }, [keys, filterProject]);

  const groups = useMemo(() => {
    const orderedProjectIds = importedProjects.map((project) => project.id);
    return orderedProjectIds
      .map((projectId) => ({
        project: projectMap.get(projectId) as Project,
        keys: visibleKeys.filter((key) => key.projectId === projectId),
      }))
      .filter((group) => group.keys.length > 0);
  }, [importedProjects, projectMap, visibleKeys]);

  const filteredProject = filterProject !== 'all' ? projectMap.get(filterProject) : undefined;

  useEffect(() => {
    if (!menu) return undefined;
    const closeOnOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current && menuRef.current.contains(target)) return;
      if ((target as Element).closest?.('[data-row-menu-trigger]')) return;
      setMenu(null);
    };
    const close = () => setMenu(null);
    document.addEventListener('pointerdown', closeOnOutside);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [menu]);

  useEffect(() => {
    if (menu && !keys.some((key) => key.id === menu.keyId)) {
      setMenu(null);
    }
  }, [keys, menu]);

  const handleMore = (event: React.MouseEvent<HTMLButtonElement>, apiKey: ApiKey) => {
    event.stopPropagation();
    if (menu?.keyId === apiKey.id) {
      setMenu(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const width = 196;
    const left = Math.min(Math.max(12, rect.right - width), window.innerWidth - width - 12);
    const estimatedHeight = 152;
    const top =
      rect.bottom + 6 + estimatedHeight > window.innerHeight
        ? Math.max(12, rect.top - estimatedHeight - 6)
        : rect.bottom + 6;
    setMenu({ keyId: apiKey.id, top, left });
  };

  const menuKey = menu ? keys.find((key) => key.id === menu.keyId) : undefined;
  const menuProject = menuKey ? projectMap.get(menuKey.projectId) : undefined;

  const tableHead = (
    <div className="keys-head" role="row">
      <div role="columnheader">Key</div>
      <div role="columnheader">Project</div>
      <div role="columnheader">Created</div>
      <div role="columnheader">Billing Tier</div>
      <div role="columnheader" className="actions-head">
        Actions
      </div>
    </div>
  );

  return (
    <div className="page keys-page">
      <header className="page-header">
        <div>
          <h1 className="page-title">API Keys</h1>
          <p className="page-subtitle">Create, group, and manage keys for your projects.</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-ghost" onClick={onQuickstart}>
            <FileText size={17} strokeWidth={1.8} />
            API quickstart
          </button>
          <button type="button" className="btn btn-primary-soft" onClick={onCreate}>
            <KeyRound size={16} strokeWidth={1.9} />
            Create API key
          </button>
        </div>
      </header>

      <div className="toolbar">
        <div className="group-by">
          <span className="toolbar-label">Group by</span>
          <div className="segmented" role="group" aria-label="Group keys by">
            <button
              type="button"
              className={`segment${groupBy === 'key' ? ' is-active' : ''}`}
              onClick={() => onGroupByChange('key')}
              aria-pressed={groupBy === 'key'}
            >
              <span className="segment-dot" aria-hidden="true" />
              API Key
            </button>
            <button
              type="button"
              className={`segment${groupBy === 'project' ? ' is-active' : ''}`}
              onClick={() => onGroupByChange('project')}
              aria-pressed={groupBy === 'project'}
            >
              <span className="segment-dot" aria-hidden="true" />
              Project
            </button>
          </div>
        </div>

        <div className="filter-by">
          <label className="toolbar-label" htmlFor="project-filter">
            Filter by
          </label>
          <div className="select-wrap">
            <select
              id="project-filter"
              className="select"
              value={filterProject}
              onChange={(event) => onFilterChange(event.target.value)}
            >
              <option value="all">All projects</option>
              {importedProjects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
            <ChevronDown size={16} strokeWidth={1.9} aria-hidden="true" />
          </div>
        </div>
      </div>

      <div className="keys-table-wrap">
        {visibleKeys.length > 0 ? (
          <div className="keys-table" role="table" aria-label="API keys">
            {tableHead}
            {groupBy === 'project' ? (
              groups.map((group) => (
                <section className="key-group" key={group.project.id} aria-label={group.project.name}>
                  <div className="group-head">
                    <div className="group-title">
                      <span className="group-icon" aria-hidden="true">
                        <Folder size={16} strokeWidth={1.8} />
                      </span>
                      <span>{group.project.name}</span>
                      <span className="group-count">
                        {group.keys.length} {group.keys.length === 1 ? 'key' : 'keys'}
                      </span>
                    </div>
                    <span className={`tier-pill tier-pill-${group.project.tier}`}>
                      {group.project.tier === 'free' ? 'Free tier' : TIER_SHORT[group.project.tier]}
                    </span>
                  </div>
                  <div role="rowgroup">
                    {group.keys.map((apiKey) => (
                      <KeyRow
                        key={apiKey.id}
                        apiKey={apiKey}
                        project={group.project}
                        onCopy={onCopy}
                        onOpenDetail={onOpenDetail}
                        onMore={handleMore}
                        onOpenBilling={onOpenBilling}
                        menuOpen={menu?.keyId === apiKey.id}
                      />
                    ))}
                  </div>
                </section>
              ))
            ) : (
              <div role="rowgroup">
                {visibleKeys.map((apiKey) => (
                  <KeyRow
                    key={apiKey.id}
                    apiKey={apiKey}
                    project={projectMap.get(apiKey.projectId)}
                    onCopy={onCopy}
                    onOpenDetail={onOpenDetail}
                    onMore={handleMore}
                    onOpenBilling={onOpenBilling}
                    menuOpen={menu?.keyId === apiKey.id}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="empty-state">
            <span className="empty-icon" aria-hidden="true">
              <KeyRound size={22} strokeWidth={1.7} />
            </span>
            <h2>{keys.length === 0 ? 'No API keys yet' : 'No keys in this view'}</h2>
            <p>
              {keys.length === 0
                ? 'Create an API key to start calling Claude models from your app.'
                : `No keys match ${filteredProject ? filteredProject.name : 'the current filter'}. Try another project or create a new key.`}
            </p>
            <div className="empty-actions">
              {filterProject !== 'all' && (
                <button type="button" className="btn btn-secondary" onClick={() => onFilterChange('all')}>
                  Clear filter
                </button>
              )}
              <button type="button" className="btn btn-primary-soft" onClick={onCreate}>
                <Plus size={16} />
                Create API key
              </button>
            </div>
          </div>
        )}
      </div>

      <section className="import-cta" aria-labelledby="import-cta-title">
        <span className="import-cta-icon" aria-hidden="true">
          <img src="/logo256.png" alt="" width={48} height={48} />
        </span>
        <h2 id="import-cta-title">Can&apos;t find your API keys here?</h2>
        <p>
          This list only shows API keys for projects imported into DΞL. Import other
          projects to manage their associated API keys. You can also create a new API key above.{' '}
          <button type="button" className="inline-link" onClick={onLearnMore}>
            Learn more
          </button>
        </p>
        <button type="button" className="btn btn-secondary" onClick={onImport}>
          <FolderPlus size={16} strokeWidth={1.8} />
          Import projects
        </button>
      </section>

      {menu && menuKey && (
        <div
          ref={menuRef}
          className="row-menu"
          role="menu"
          aria-label={`Actions for ${menuKey.name}`}
          style={{ top: menu.top, left: menu.left }}
        >
          <div className="row-menu-caption">
            <span className="row-menu-name">{menuKey.name}</span>
            <span className="row-menu-project">{menuProject?.name}</span>
          </div>
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => {
              setMenu(null);
              onRename(menuKey.id);
            }}
          >
            <Pencil size={15} strokeWidth={1.8} />
            Rename key
          </button>
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => {
              setMenu(null);
              onCopy(menuKey);
            }}
          >
            <ClipboardCopy size={15} strokeWidth={1.8} />
            Copy API key
          </button>
          <div className="menu-separator" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="menu-item is-danger"
            onClick={() => {
              setMenu(null);
              onDelete(menuKey.id);
            }}
          >
            <Trash2 size={15} strokeWidth={1.8} />
            Delete key
          </button>
        </div>
      )}
    </div>
  );
}
