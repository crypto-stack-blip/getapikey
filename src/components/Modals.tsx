import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronDown,
  CircleDollarSign,
  Copy,
  CreditCard,
  FileText,
  Folder,
  FolderPlus,
  Gauge,
  KeyRound,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react';
import { TIER_LABEL } from '../data';
import type { ApiKey, DetailView, PageId, Project } from '../types';
import { formatDate, formatMoney, formatNumber, hashString, maskKey, seriesFor } from '../utils';

/* ------------------------------------------------------------------ */
/* Shared modal shell                                                  */
/* ------------------------------------------------------------------ */

interface ModalProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function Modal({ title, subtitle, onClose, children, footer, size = 'md', className = '' }: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return createPortal(
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={`modal modal-${size} ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="modal-head">
          <div>
            <h2 id={titleId} className="modal-title">
              {title}
            </h2>
            {subtitle && <p className="modal-subtitle">{subtitle}</p>}
          </div>
          <button type="button" className="icon-plain modal-close" onClick={onClose} aria-label="Close dialog">
            <X size={20} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

function SelectField({
  id,
  value,
  onChange,
  children,
  disabled = false,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <div className={`select-wrap select-wrap-block${disabled ? ' is-disabled' : ''}`}>
      <select
        id={id}
        className="select select-block"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      >
        {children}
      </select>
      <ChevronDown size={16} strokeWidth={1.9} aria-hidden="true" />
    </div>
  );
}

function Bars({ values, tone = 'accent' }: { values: number[]; tone?: 'accent' | 'green' | 'amber' }) {
  const max = Math.max(...values, 1);
  return (
    <div className={`bars bars-${tone}`} aria-hidden="true">
      {values.map((value, index) => (
        <span
          key={index}
          className={`bar${index === values.length - 1 ? ' is-latest' : ''}`}
          style={{ height: `${Math.max(8, Math.round((value / max) * 100))}%` }}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Create key                                                          */
/* ------------------------------------------------------------------ */

interface CreateKeyModalProps {
  projects: Project[];
  defaultProjectId?: string;
  onClose: () => void;
  onCreate: (name: string, projectId: string) => void;
}

export function CreateKeyModal({ projects, defaultProjectId, onClose, onCreate }: CreateKeyModalProps) {
  const imported = useMemo(() => projects.filter((project) => project.imported), [projects]);
  const [name, setName] = useState('DIL API Key');
  const [projectId, setProjectId] = useState(
    imported.find((project) => project.id === defaultProjectId)?.id ?? imported[0]?.id ?? '',
  );
  const [error, setError] = useState('');
  const nameRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      nameRef.current?.focus();
      nameRef.current?.select();
    }, 40);
    return () => window.clearTimeout(timer);
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Enter a name for your key.');
      nameRef.current?.focus();
      return;
    }
    if (!projectId) {
      setError('Import a project before you create a key.');
      return;
    }
    onCreate(cleanName, projectId);
  };

  return (
    <Modal
      title="Create a new key"
      subtitle="Keys are tied to a project and inherit its billing tier."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="create-key-form" className="btn btn-primary">
            <KeyRound size={16} strokeWidth={1.9} />
            Create key
          </button>
        </>
      }
    >
      <form id="create-key-form" className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="key-name">Name your key</label>
          <input
            ref={nameRef}
            id="key-name"
            className={`text-input${error && !name.trim() ? ' has-error' : ''}`}
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError('');
            }}
            placeholder="e.g. Production backend"
            maxLength={48}
            autoComplete="off"
          />
          <span className="field-hint">Use a name that tells you where this key is used.</span>
        </div>

        <div className="field">
          <label htmlFor="key-project">Choose an imported project</label>
          <SelectField
            id="key-project"
            value={projectId}
            onChange={(value) => {
              setProjectId(value);
              if (error) setError('');
            }}
            disabled={imported.length === 0}
          >
            {imported.length === 0 && <option value="">No imported projects</option>}
            {imported.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name} — {TIER_LABEL[project.tier]}
              </option>
            ))}
          </SelectField>
          {imported.length === 0 && (
            <span className="field-hint field-hint-warn">Import a project first to create a key.</span>
          )}
        </div>

        {error && (
          <p className="form-error" role="alert">
            <AlertTriangle size={14} />
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Reveal newly created key                                            */
/* ------------------------------------------------------------------ */

export function RevealKeyModal({
  apiKey,
  project,
  onCopy,
  onClose,
}: {
  apiKey: ApiKey;
  project: Project | undefined;
  onCopy: (key: ApiKey) => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    onCopy(apiKey);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Modal
      title="Your new API key"
      subtitle={`${apiKey.name}${project ? ` · ${project.name}` : ''}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Done
          </button>
          <button type="button" className="btn btn-primary" onClick={handleCopy}>
            {copied ? <Check size={16} /> : <Copy size={16} strokeWidth={1.9} />}
            {copied ? 'Copied' : 'Copy API key'}
          </button>
        </>
      }
    >
      <div className="notice notice-warn">
        <AlertTriangle size={18} strokeWidth={1.9} />
        <p>
          <strong>Copy this key now.</strong> For your security, you will not be able to see it in full
          again. Store it in a secret manager or an environment variable.
        </p>
      </div>

      <div className="secret-box">
        <code>{apiKey.secret}</code>
        <button type="button" className="icon-plain" onClick={handleCopy} aria-label="Copy API key">
          {copied ? <Check size={17} /> : <Copy size={17} />}
        </button>
      </div>

      <p className="modal-note">
        Created {formatDate(apiKey.created)} · {project ? TIER_LABEL[project.tier] : 'Free tier'}
      </p>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Rename                                                              */
/* ------------------------------------------------------------------ */

export function RenameKeyModal({
  apiKey,
  onClose,
  onRename,
}: {
  apiKey: ApiKey;
  onClose: () => void;
  onRename: (keyId: string, name: string) => void;
}) {
  const [name, setName] = useState(apiKey.name);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 40);
    return () => window.clearTimeout(timer);
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Key name cannot be empty.');
      return;
    }
    onRename(apiKey.id, cleanName);
  };

  return (
    <Modal
      title="Rename key"
      subtitle="Choose a name that is easy to recognize in logs and usage reports."
      onClose={onClose}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="rename-key-form" className="btn btn-primary">
            Save changes
          </button>
        </>
      }
    >
      <form id="rename-key-form" className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="rename-key">Key name</label>
          <input
            ref={inputRef}
            id="rename-key"
            className={`text-input${error ? ' has-error' : ''}`}
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError('');
            }}
            maxLength={48}
            autoComplete="off"
          />
          {error && (
            <p className="form-error" role="alert">
              <AlertTriangle size={14} />
              {error}
            </p>
          )}
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Delete                                                              */
/* ------------------------------------------------------------------ */

export function DeleteKeyModal({
  apiKey,
  project,
  onClose,
  onDelete,
}: {
  apiKey: ApiKey;
  project: Project | undefined;
  onClose: () => void;
  onDelete: (keyId: string) => void;
}) {
  return (
    <Modal
      title="Delete API key?"
      onClose={onClose}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={() => onDelete(apiKey.id)}>
            Delete key
          </button>
        </>
      }
    >
      <div className="notice notice-danger">
        <AlertTriangle size={18} strokeWidth={1.9} />
        <p>
          <strong>{apiKey.name}</strong>
          {project ? ` in ${project.name}` : ''} will be permanently deleted. Apps that use this key
          will stop working right away. This action cannot be undone.
        </p>
      </div>
      <p className="modal-note">Created {formatDate(apiKey.created)} · {maskKey(apiKey.secret)}</p>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Import projects                                                     */
/* ------------------------------------------------------------------ */

export function ImportProjectsModal({
  projects,
  onClose,
  onImport,
}: {
  projects: Project[];
  onClose: () => void;
  onImport: (ids: string[]) => void;
}) {
  const available = useMemo(() => projects.filter((project) => !project.imported), [projects]);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <Modal
      title="Import projects"
      subtitle="Choose projects to manage in DIL. Their API keys will appear on the API Keys page."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={selected.size === 0}
            onClick={() => onImport(Array.from(selected))}
          >
            <FolderPlus size={16} strokeWidth={1.9} />
            Import{selected.size > 0 ? ` (${selected.size})` : ''}
          </button>
        </>
      }
    >
      {available.length === 0 ? (
        <div className="mini-empty">
          <span className="empty-icon" aria-hidden="true">
            <Folder size={20} strokeWidth={1.7} />
          </span>
          <p>All available projects are already imported.</p>
        </div>
      ) : (
        <div className="import-list">
          {available.map((project) => {
            const checked = selected.has(project.id);
            return (
              <label key={project.id} className={`import-row${checked ? ' is-checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(project.id)}
                  className="sr-only"
                />
                <span className={`checkbox${checked ? ' is-checked' : ''}`} aria-hidden="true">
                  {checked && <Check size={14} strokeWidth={2.4} />}
                </span>
                <span className="import-icon" aria-hidden="true">
                  <Folder size={17} strokeWidth={1.8} />
                </span>
                <span className="import-text">
                  <span className="import-name">{project.name}</span>
                  <span className="import-desc">{project.description}</span>
                </span>
                <span className={`tier-pill tier-pill-${project.tier}`}>
                  {project.tier === 'free' ? 'Free tier' : TIER_LABEL[project.tier].replace('Paid · ', '')}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Quickstart                                                          */
/* ------------------------------------------------------------------ */

function quickstartSnippets(): { id: string; label: string; code: string }[] {
  const base = `${window.location.origin}/v1`;
  return [
    {
      id: 'curl',
      label: 'cURL',
      code: `curl "${base}/chat/completions" \\
  -H "Authorization: Bearer $CLAUDE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "auto",
    "messages": [{ "role": "user", "content": "Explain how AI works in a few words" }]
  }'`,
    },
    {
      id: 'python',
      label: 'Python',
      code: `import os
from openai import OpenAI

client = OpenAI(
    base_url="${base}",
    api_key=os.environ["CLAUDE_API_KEY"],
)

response = client.chat.completions.create(
    model="auto",
    messages=[{"role": "user", "content": "Explain how AI works in a few words"}],
)

print(response.choices[0].message.content)`,
    },
    {
      id: 'javascript',
      label: 'JavaScript',
      code: `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${base}",
  apiKey: process.env.CLAUDE_API_KEY,
});

const response = await client.chat.completions.create({
  model: "auto",
  messages: [{ role: "user", content: "Explain how AI works in a few words" }],
});

console.log(response.choices[0].message.content);`,
    },
  ];
}

export function QuickstartModal({
  onClose,
  onCopyText,
}: {
  onClose: () => void;
  onCopyText: (text: string, message?: string) => void;
}) {
  const [tab, setTab] = useState('curl');
  const [copied, setCopied] = useState(false);
  const snippets = useMemo(quickstartSnippets, []);
  const active = snippets.find((snippet) => snippet.id === tab) ?? snippets[0];

  const handleCopy = () => {
    onCopyText(active.code, 'Code snippet copied to clipboard');
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Modal
      title="API quickstart"
      subtitle={'Send an OpenAI-compatible request to this server. Replace CLAUDE_API_KEY with a key from your project. The model "auto" uses the API paired with your key.'}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <span className="footer-hint">Requests pass through this server. The server stores each prompt and reply.</span>
          <button type="button" className="btn btn-primary" onClick={handleCopy}>
            {copied ? <Check size={16} /> : <Copy size={16} strokeWidth={1.9} />}
            {copied ? 'Copied' : 'Copy snippet'}
          </button>
        </>
      }
    >
      <div className="code-tabs" role="tablist" aria-label="Code language">
        {snippets.map((snippet) => (
          <button
            key={snippet.id}
            type="button"
            role="tab"
            aria-selected={tab === snippet.id}
            className={`code-tab${tab === snippet.id ? ' is-active' : ''}`}
            onClick={() => {
              setTab(snippet.id);
              setCopied(false);
            }}
          >
            <FileText size={14} strokeWidth={1.8} />
            {snippet.label}
          </button>
        ))}
      </div>
      <pre className="code-block" tabIndex={0}>
        <code>{active.code}</code>
      </pre>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Key details: spend / usage                                          */
/* ------------------------------------------------------------------ */

const DETAIL_TABS: { id: DetailView; label: string; icon: LucideIcon }[] = [
  { id: 'spend', label: 'Spend', icon: CircleDollarSign },
  { id: 'usage', label: 'Usage', icon: BarChart3 },
];

export function KeyDetailModal({
  apiKey,
  project,
  view,
  onViewChange,
  onClose,
  onCopy,
}: {
  apiKey: ApiKey;
  project: Project | undefined;
  view: DetailView;
  onViewChange: (view: DetailView) => void;
  onClose: () => void;
  onCopy: (key: ApiKey) => void;
}) {
  const hash = hashString(apiKey.id);
  const spendSeries = useMemo(() => seriesFor(`${apiKey.id}-spend`, 14, 18, 96), [apiKey.id]);
  const usageSeries = useMemo(() => seriesFor(`${apiKey.id}-usage`, 14, 26, 100), [apiKey.id]);
  const tokens = Math.round(apiKey.requests30d * (2.1 + (hash % 19) / 10));
  const avgLatency = 180 + (hash % 420);
  const tier = project?.tier ?? 'free';
  const avgCost = apiKey.requests30d > 0 ? (apiKey.spend / apiKey.requests30d).toFixed(4) : '0.0000';

  return (
    <Modal
      title={apiKey.name}
      subtitle={`${project?.name ?? 'Unknown project'} · ${maskKey(apiKey.secret)}`}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <span className="footer-hint">Metrics cover the last 14 days.</span>
          <button type="button" className="btn btn-secondary" onClick={() => onCopy(apiKey)}>
            <Copy size={16} strokeWidth={1.8} />
            Copy API key
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <div className="detail-tabs" role="tablist" aria-label="Key details">
        {DETAIL_TABS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={view === item.id}
              className={`detail-tab${view === item.id ? ' is-active' : ''}`}
              onClick={() => onViewChange(item.id)}
            >
              <Icon size={15} strokeWidth={1.9} />
              {item.label}
            </button>
          );
        })}
      </div>

      {view === 'spend' && (
        <div className="detail-panel" role="tabpanel">
          <div className="detail-hero">
            <div>
              <span className="detail-label">Spend this month</span>
              <div className="detail-value">{formatMoney(apiKey.spend)}</div>
            </div>
            <span className={`tier-pill tier-pill-${tier}`}>
              {tier === 'free' ? 'Free tier' : TIER_LABEL[tier]}
            </span>
          </div>

          {apiKey.spend > 0 ? (
            <>
              <div className="chart-card">
                <div className="chart-head">
                  <span>Daily spend</span>
                  <span className="chart-total">{formatMoney(apiKey.spend)} total</span>
                </div>
                <Bars values={spendSeries} tone="accent" />
                <div className="chart-axis">
                  <span>14 days ago</span>
                  <span>Today</span>
                </div>
              </div>
              <div className="stat-grid stat-grid-3">
                <div className="mini-stat">
                  <span className="mini-stat-label">Requests</span>
                  <span className="mini-stat-value">{formatNumber(apiKey.requests30d)}</span>
                </div>
                <div className="mini-stat">
                  <span className="mini-stat-label">Avg. cost / request</span>
                  <span className="mini-stat-value">${avgCost}</span>
                </div>
                <div className="mini-stat">
                  <span className="mini-stat-label">Billing tier</span>
                  <span className="mini-stat-value mini-stat-small">
                    {tier === 'free' ? 'No billing' : TIER_LABEL[tier]}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="detail-empty">
              <span className="empty-icon" aria-hidden="true">
                <CircleDollarSign size={22} strokeWidth={1.7} />
              </span>
              <h3>No spend on this key</h3>
              <p>This key belongs to a project on the free tier. Upgrade billing to raise limits and unlock paid models.</p>
            </div>
          )}
        </div>
      )}

      {view === 'usage' && (
        <div className="detail-panel" role="tabpanel">
          <div className="stat-grid stat-grid-3">
            <div className="mini-stat">
              <span className="mini-stat-label">Requests</span>
              <span className="mini-stat-value">{formatNumber(apiKey.requests30d)}</span>
            </div>
            <div className="mini-stat">
              <span className="mini-stat-label">Tokens processed</span>
              <span className="mini-stat-value">{formatNumber(tokens)}</span>
            </div>
            <div className="mini-stat">
              <span className="mini-stat-label">Avg. latency</span>
              <span className="mini-stat-value">{avgLatency} ms</span>
            </div>
          </div>
          <div className="chart-card">
            <div className="chart-head">
              <span>Requests per day</span>
              <span className="chart-total">Last 14 days</span>
            </div>
            <Bars values={usageSeries} tone="green" />
            <div className="chart-axis">
              <span>14 days ago</span>
              <span>Today</span>
            </div>
          </div>
          <p className="modal-note">
            Usage is grouped by project, so the rate limits on {project?.name ?? 'this project'} apply
            to every key in it.
          </p>
        </div>
      )}

    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

const SEARCH_PAGES: { id: PageId; label: string; group: string; icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'Project', icon: BarChart3 },
  { id: 'keys', label: 'API Keys', group: 'Project', icon: KeyRound },
  { id: 'projects', label: 'Projects', group: 'Project', icon: Folder },
  { id: 'usage', label: 'Usage', group: 'Usage & billing', icon: BarChart3 },
  { id: 'rate-limit', label: 'Rate Limit', group: 'Usage & billing', icon: Gauge },
  { id: 'spend', label: 'Spend', group: 'Usage & billing', icon: CircleDollarSign },
  { id: 'billing', label: 'Billing', group: 'Usage & billing', icon: CreditCard },
];

export function SearchModal({
  keys,
  projects,
  onClose,
  onSelectPage,
  onSelectKey,
}: {
  keys: ApiKey[];
  projects: Project[];
  onClose: () => void;
  onSelectPage: (page: PageId) => void;
  onSelectKey: (keyId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const projectMap = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, []);

  const q = query.trim().toLowerCase();
  const matchingPages = SEARCH_PAGES.filter((item) => !q || item.label.toLowerCase().includes(q));
  const matchingKeys = keys
    .filter((key) => {
      if (!q) return true;
      const projectName = projectMap.get(key.projectId)?.name.toLowerCase() ?? '';
      return key.name.toLowerCase().includes(q) || projectName.includes(q);
    })
    .slice(0, 6);

  const hasResults = matchingPages.length > 0 || matchingKeys.length > 0;

  const handleEnter = (event: FormEvent) => {
    event.preventDefault();
    if (matchingPages.length > 0) {
      onSelectPage(matchingPages[0].id);
    } else if (matchingKeys.length > 0) {
      onSelectKey(matchingKeys[0].id);
    }
  };

  return (
    <Modal title="Search" onClose={onClose} size="md" className="search-modal">
      <form className="search-input-wrap" onSubmit={handleEnter}>
        <Search size={18} strokeWidth={1.8} aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search pages and API keys…"
          aria-label="Search pages and API keys"
          autoComplete="off"
        />
        <kbd>Esc</kbd>
      </form>

      <div className="search-results">
        {matchingPages.length > 0 && (
          <div className="search-section">
            <div className="search-section-label">Pages</div>
            {matchingPages.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="search-result"
                  onClick={() => onSelectPage(item.id)}
                >
                  <span className="search-result-icon" aria-hidden="true">
                    <Icon size={17} strokeWidth={1.8} />
                  </span>
                  <span className="search-result-text">
                    <span className="search-result-title">{item.label}</span>
                    <span className="search-result-sub">{item.group}</span>
                  </span>
                  <span className="search-result-meta">Page</span>
                </button>
              );
            })}
          </div>
        )}

        {matchingKeys.length > 0 && (
          <div className="search-section">
            <div className="search-section-label">API keys</div>
            {matchingKeys.map((apiKey) => (
              <button
                key={apiKey.id}
                type="button"
                className="search-result"
                onClick={() => onSelectKey(apiKey.id)}
              >
                <span className="search-result-icon" aria-hidden="true">
                  <KeyRound size={17} strokeWidth={1.8} />
                </span>
                <span className="search-result-text">
                  <span className="search-result-title">{apiKey.name}</span>
                  <span className="search-result-sub">
                    {projectMap.get(apiKey.projectId)?.name ?? 'Unknown project'}
                  </span>
                </span>
                <span className="search-result-meta">Key</span>
              </button>
            ))}
          </div>
        )}

        {!hasResults && (
          <div className="mini-empty">
            <span className="empty-icon" aria-hidden="true">
              <Search size={20} strokeWidth={1.7} />
            </span>
            <p>No pages or API keys match “{query.trim()}”.</p>
          </div>
        )}
      </div>
      <div className="search-footer">
        <span>
          <kbd>Enter</kbd> open first result
        </span>
        <span>
          <kbd>Esc</kbd> close
        </span>
      </div>
    </Modal>
  );
}
