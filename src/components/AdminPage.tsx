import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  KeyRound,
  Terminal,
  Trash2,
  Users as UsersIcon,
  Activity,
  ShieldCheck,
  BarChart3,
  Plus,
  Search,
  ChevronLeft,
  Upload,
  File as FileIcon,
  Copy,
  Download,
  CreditCard,
  Check,
  X,
  UserPlus,
  Clock,
  Globe,
} from 'lucide-react';
import {
  fetchAdminKeys,
  addAdminKey,
  removeAdminKey,
  fetchApiKeys,
  fetchLogs,
  fetchUsers,
  fetchCmdCommands,
  addCmdCommand,
  removeCmdCommand,
  setCmdAccessAll,
  setCmdUserAccess,
  fetchUploads,
  uploadFile,
  removeUpload,
  fetchAdminPayments,
  updateAdminPayment,
  fetchAdminActions,
  processAdminAction,
  fetchAdminVisitorCount,
} from '../lib/proxyApi';
import type { ActionRecord, ActionStatus, AdminKeyRecord, ApiKey, PaymentRecord, PaymentStatus, RequestLogRecord, User } from '../types';
import type { CmdAccess, CmdCommand, UploadedFile } from '../lib/proxyApi';
import { AdminAddKeyModal } from './AdminAddKeyModal';
import { UsersPage } from './UsersPage';
import { Brand } from './Brand';
import { claudeModelLabel } from '../utils';

type Section = 'overview' | 'keys' | 'users' | 'logs' | 'limits' | 'commands' | 'uploads' | 'payments';

const SECTION_COPY: Record<Section, { title: string; description: string }> = {
  overview: { title: 'Overview', description: 'Account activity, access, and recent gateway traffic.' },
  keys: { title: 'API keys', description: 'Provider credentials and the user keys paired with them.' },
  users: { title: 'Users', description: 'Account status, access, and request activity.' },
  logs: { title: 'Request logs', description: 'Search recent gateway requests and inspect their outcomes.' },
  limits: { title: 'API limits', description: 'Provider-reported limits and their paired user keys.' },
  commands: { title: 'CMD commands', description: 'Saved commands and the users who may run them.' },
  uploads: { title: 'File uploads', description: 'Files and download links available through DΞL.' },
  payments: { title: 'Payments', description: 'Payment records and their current processing state.' },
};

const STATUS_BLUE = ['#8bb2ff', '#6e98eb', '#5278c5', '#36558e'] as const;

function paymentSweepText(payment: PaymentRecord): string {
  if (payment.status !== 'paid') return '—';
  if (payment.sweepStatus === 'sent') return 'Swept';
  if (payment.sweepStatus === 'pending') return 'Sweeping…';
  if (payment.sweepStatus === 'deferred') return 'Waiting';
  if (payment.sweepStatus === 'skipped') return 'Skipped';
  if (payment.sweepStatus === 'failed') return 'Failed';
  if (payment.sweepStatus === 'not_configured') return 'Not set';
  return '—';
}

function formatDate(value?: string | null): string {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString();
  } catch {
    return value;
  }
}

function PieChart({
  data,
  size = 128,
}: {
  data: { label: string; value: number; color: string }[];
  size?: number;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0) || 1;
  let current = 0;
  const stops = data
    .map((item) => {
      const start = (current / total) * 360;
      current += item.value;
      const end = (current / total) * 360;
      return `${item.color} ${start}deg ${end}deg`;
    })
    .join(', ');
  return (
    <div
      role="img"
      aria-label={`User status distribution: ${data.map((item) => `${item.label} ${item.value}`).join(', ')}`}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: `conic-gradient(${stops})`,
        flexShrink: 0,
      }}
    />
  );
}

function buildSignupSeries(users: User[]) {
  const now = new Date();
  const months: { start: Date; end: Date; label: string }[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    months.push({
      start,
      end,
      label: start.toLocaleString('en-US', { month: 'short' }),
    });
  }
  const created = users
    .map((user) => new Date(user.createdAt))
    .filter((date) => !Number.isNaN(date.getTime()));
  return months.map((month) => {
    const added = created.filter((date) => date >= month.start && date < month.end).length;
    const total = created.filter((date) => date < month.end).length;
    return { label: month.label, added, total };
  });
}

function SignupsChart({ users }: { users: User[] }) {
  const series = buildSignupSeries(users);
  const hasDates = series.some((item) => item.total > 0);
  if (!hasDates) {
    return <p className="table-empty">No sign-up dates are available yet.</p>;
  }
  const width = 1200;
  const height = 300;
  const left = 52;
  const right = 32;
  const top = 30;
  const bottom = 40;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const rawMax = Math.max(...series.map((item) => item.total), 1);
  const step = rawMax <= 4 ? 1 : Math.ceil(rawMax / 4);
  const max = Math.ceil(rawMax / step) * step;
  const baseY = top + plotH;
  const points = series.map((item, index) => ({
    ...item,
    x: left + (index / Math.max(series.length - 1, 1)) * plotW,
    y: top + plotH - (item.total / max) * plotH,
  }));
  const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)},${baseY} L${points[0].x.toFixed(1)},${baseY} Z`;
  const ticks: number[] = [];
  for (let value = 0; value <= max; value += step) ticks.push(value);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Line chart of user sign-ups over the last 6 months"
      className="signups-chart"
    >
      {ticks.map((value) => {
        const y = top + plotH - (value / max) * plotH;
        return (
          <g key={value}>
            <line x1={left} x2={width - right} y1={y} y2={y} stroke="var(--border)" strokeDasharray={value === 0 ? undefined : '4 6'} />
            <text x={left - 12} y={y + 4} textAnchor="end" className="signups-chart-axis">{value}</text>
          </g>
        );
      })}
      <path d={areaPath} fill="var(--accent-bg)" />
      <path d={linePath} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {points.map((point, index) => (
        <g key={`${point.label}-${index}`}>
          <circle cx={point.x} cy={point.y} r="5.5" fill="var(--surface)" stroke="var(--accent)" strokeWidth="3" vectorEffect="non-scaling-stroke">
            <title>{`${point.label}: ${point.total} users (${point.added} new)`}</title>
          </circle>
          <text x={point.x} y={point.y - 14} textAnchor="middle" className="signups-chart-value">{point.total}</text>
          <text x={point.x} y={height - 12} textAnchor="middle" className="signups-chart-axis">{point.label}</text>
        </g>
      ))}
    </svg>
  );
}

function BarRow({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const width = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="bar-row">
      <span className="bar-row-label">{label}</span>
      <div className="bar-row-track">
        <div className="bar-row-fill" style={{ width: `${width}%`, background: color }} />
      </div>
      <span className="bar-row-value">{value}</span>
    </div>
  );
}

export function AdminPage({
  onExit,
  currentUser,
  onToast,
}: {
  onExit: () => void;
  currentUser: any;
  onToast: (m: string) => void;
}) {
  const [section, setSection] = useState<Section>('overview');
  const [adminKeys, setAdminKeys] = useState<AdminKeyRecord[]>([]);
  const [userKeys, setUserKeys] = useState<ApiKey[]>([]);
  const [logs, setLogs] = useState<RequestLogRecord[]>([]);
  const [userCount, setUserCount] = useState(0);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [visitorTotal, setVisitorTotal] = useState(0);
  const [commands, setCommands] = useState<CmdCommand[]>([]);
  const [cmdAccess, setCmdAccess] = useState<CmdAccess>({ allowAll: false, userIds: [] });
  const [newCommand, setNewCommand] = useState('');
  const [newCommandOs, setNewCommandOs] = useState<'windows' | 'mac'>('windows');
  const [uploads, setUploads] = useState<UploadedFile[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [userSummary, setUserSummary] = useState<any>(null);
  const [actions, setActions] = useState<ActionRecord[]>([]);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [addKeyOpen, setAddKeyOpen] = useState(false);
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState('');
  const [logAdminKey, setLogAdminKey] = useState('all');
  const [expandedPrompts, setExpandedPrompts] = useState<Set<string>>(new Set());

  const tabs: { id: Section; label: string; icon: any }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'keys', label: 'API Keys', icon: KeyRound },
    { id: 'users', label: 'Users', icon: UsersIcon },
    { id: 'logs', label: 'Request Logs', icon: Activity },
    { id: 'limits', label: 'API Limits', icon: ShieldCheck },
    { id: 'commands', label: 'CMD Commands', icon: Terminal },
    { id: 'uploads', label: 'File Uploads', icon: Upload },
    { id: 'payments', label: 'Payments', icon: CreditCard },
  ];

  const fetchOverviewUsers = async () => {
    const first = await fetchUsers({ pageSize: 100 });
    let users = first.users;
    for (let page = 2; page <= (first.totalPages || 1); page += 1) {
      const next = await fetchUsers({ pageSize: 100, page });
      users = users.concat(next.users);
    }
    return { ...first, users };
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ak, uk, lg, cm, ur, up, pm, ac, vs] = await Promise.all([
        fetchAdminKeys().catch(() => [] as AdminKeyRecord[]),
        fetchApiKeys().catch(() => [] as ApiKey[]),
        fetchLogs({ limit: 500 }).catch(() => [] as RequestLogRecord[]),
        fetchCmdCommands().catch(() => ({ commands: [] as CmdCommand[], access: { allowAll: false, userIds: [] } as CmdAccess })),
        fetchOverviewUsers().catch(() => ({ users: [], total: 0, summary: null } as any)),
        fetchUploads().catch(() => [] as UploadedFile[]),
        fetchAdminPayments().catch(() => [] as PaymentRecord[]),
        fetchAdminActions().catch(() => [] as ActionRecord[]),
        fetchAdminVisitorCount().catch(() => 0),
      ]);
      setAdminKeys(ak);
      setUserKeys(uk);
      setLogs(lg);
      setCommands(cm.commands);
      setCmdAccess(cm.access);
      setUserCount((ur as any)?.total ?? 0);
      setUserSummary((ur as any)?.summary ?? null);
      setAllUsers(((ur as any)?.users ?? []) as User[]);
      setUploads(up);
      setPayments(pm);
      setActions(ac);
      setVisitorTotal(vs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const pairedFor = (adminKeyId: string): ApiKey[] =>
    userKeys.filter((k) => k.providerKeyId === adminKeyId);

  const handlePaymentStatus = async (id: string, status: PaymentStatus) => {
    try {
      const saved = await updateAdminPayment(id, status);
      setPayments((current) => current.map((item) => (item.id === id ? saved : item)));
      fetchAdminActions().then(setActions).catch(() => undefined);
      onToast(
        status === 'paid'
          ? 'Payment marked as paid.'
          : status === 'rejected'
            ? 'Payment rejected.'
            : 'Payment updated.',
      );
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not update the payment.');
    }
  };

  const handleActionProcess = async (id: string, status: ActionStatus) => {
    try {
      const saved = await processAdminAction(id, status);
      setActions((current) => current.map((item) => (item.id === id ? saved : item)));
      if (saved.type === 'payment') {
        fetchAdminPayments().then(setPayments).catch(() => undefined);
      }
      if (selectedUserId) {
        fetchUsers({ pageSize: 100 })
          .then((result) => setDetailUser(result.users.find((item) => item.id === selectedUserId) || null))
          .catch(() => undefined);
      }
      onToast(status === 'approved' ? 'Action approved.' : 'Action rejected.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not process the action.');
    }
  };

  const handleAddKey = async (record: AdminKeyRecord) => {
    try {
      const saved = await addAdminKey(record);
      setAdminKeys((current) => [saved, ...current]);
      setAddKeyOpen(false);
      onToast('API key added.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not add the key.');
    }
  };

  const handleRemoveKey = async (id: string) => {
    try {
      await removeAdminKey(id);
      setAdminKeys((current) => current.filter((k) => k.id !== id));
      onToast('API key removed.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not remove the key.');
    }
  };

  const handleAddCommand = async () => {
    const command = newCommand.trim();
    if (!command) {
      setNotice('Enter a command first.');
      return;
    }
    try {
      const saved = await addCmdCommand(command, newCommandOs);
      setCommands((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      setNewCommand('');
      setNotice('Command saved.');
      onToast('Command saved.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not save the command.');
    }
  };

  const handleRemoveCommand = async (id: string) => {
    try {
      await removeCmdCommand(id);
      setCommands((current) => current.filter((item) => item.id !== id));
      setNotice('Command removed.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not remove the command.');
    }
  };

  const cmdUsers = allUsers;
  const cmdAllowedFor = (userId: string) => cmdAccess.allowAll || cmdAccess.userIds.includes(userId);
  const allCmdAllowed = cmdUsers.length > 0 && cmdUsers.every((user) => cmdAllowedFor(user.id));

  const handleSelectAllCommands = async () => {
    const next = !allCmdAllowed;
    try {
      const access = await setCmdAccessAll(next);
      setCmdAccess(access);
      const message = next ? 'Commands allowed for all users.' : 'Command access cleared for all users.';
      setNotice(message);
      onToast(message);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not change command access.');
    }
  };

  const handleToggleUserCommand = async (userId: string, allowed: boolean) => {
    try {
      const access = await setCmdUserAccess(userId, allowed);
      setCmdAccess(access);
      const message = allowed ? 'Commands allowed for this user.' : 'Command access removed for this user.';
      setNotice(message);
      onToast(message);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not change command access.');
    }
  };

  const handleUploadFile = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    try {
      const saved = await uploadFile(file);
      setUploads((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      setNotice('File uploaded.');
      onToast('File uploaded.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not upload the file.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveUpload = async (id: string) => {
    try {
      await removeUpload(id);
      setUploads((current) => current.filter((item) => item.id !== id));
      setNotice('File removed.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not remove the file.');
    }
  };

  const copyUploadUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(window.location.origin + url);
      onToast('Download link copied.');
    } catch {
      onToast('Could not copy the link.');
    }
  };

    const selectedKey = selectedKeyId ? adminKeys.find((k) => k.id === selectedKeyId) : null;

  // Fetch user for detail
  const [detailUser, setDetailUser] = useState<User | null>(null);
  useEffect(() => {
    if (!selectedUserId) {
      setDetailUser(null);
      return;
    }
    fetchUsers({ pageSize: 100 }).then((r) => {
      const u = r.users.find((x) => x.id === selectedUserId);
      setDetailUser(u || null);
    }).catch(() => setDetailUser(null));
  }, [selectedUserId]);

  const renderBack = (label: string, onClick: () => void) => (
    <button type="button" className="btn btn-secondary admin-exit admin-back-link" onClick={onClick}>
      <ChevronLeft size={16} /> {label}
    </button>
  );

  // ---------------- Detail: admin key ----------------
  if (selectedKeyId && selectedKey) {
    const paired = pairedFor(selectedKey.id);
    const keyLogs = logs.filter((l) => l.adminKeyId === selectedKey.id);
    return (
      <div className="admin-shell">
        <header className="admin-topbar">
          <div className="admin-brandline">
            <Brand />
            <span className="admin-console-label">Admin console</span>
          </div>
          <button type="button" className="btn-secondary admin-exit" onClick={onExit}>
            <ArrowLeft size={16} /> Back to DΞL
          </button>
        </header>
        <div className="admin-layout">
          <aside className="admin-sidebar" aria-label="Admin navigation">
            <div className="admin-sidebar-head">
              <span className="admin-sidebar-title">Console</span>
            </div>
            <nav className="admin-nav">
              {tabs.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`admin-nav-item${section === t.id ? ' is-active' : ''}`}
                    aria-current={section === t.id ? 'page' : undefined}
                    onClick={() => { setSelectedKeyId(null); setSelectedUserId(null); setSection(t.id); }}
                    title={t.label}
                  >
                    <Icon size={18} strokeWidth={1.8} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
          <main className="admin-content">
            <div className="page admin-page">
              {renderBack('Back to API Keys', () => setSelectedKeyId(null))}
          <header className="page-header">
            <div>
              <h1 className="page-title">{selectedKey.providerName}</h1>
              <p className="page-subtitle">{selectedKey.keyMask} · {selectedKey.status}</p>
            </div>
            <div className="header-actions">
              <button type="button" className="btn btn-danger" onClick={() => { handleRemoveKey(selectedKey.id); setSelectedKeyId(null); }}>
                <Trash2 size={16} /> Remove
              </button>
            </div>
          </header>

          <div className="stat-grid stat-grid-3 section-gap">
            <div className="mini-stat">
              <span className="mini-stat-label">Models</span>
              <span className="mini-stat-value">{selectedKey.modelCount}</span>
            </div>
            <div className="mini-stat">
              <span className="mini-stat-label">Paired user keys</span>
              <span className="mini-stat-value">{paired.length}</span>
            </div>
            <div className="mini-stat">
              <span className="mini-stat-label">Requests (logs)</span>
              <span className="mini-stat-value">{keyLogs.length}</span>
            </div>
          </div>

          <div className="panel section-gap">
            <div className="panel-head"><h2>Account</h2></div>
            <dl className="detail-list">
              <div><dt>Provider</dt><dd>{selectedKey.providerName}</dd></div>
              <div><dt>Account label</dt><dd>{selectedKey.accountLabel || '—'}</dd></div>
              <div><dt>Checked at</dt><dd>{formatDate(selectedKey.checkedAt)}</dd></div>
              <div><dt>Status</dt><dd>{selectedKey.status}</dd></div>
            </dl>
          </div>

          {selectedKey.models?.length > 0 && (
            <div className="panel section-gap">
              <div className="panel-head"><h2>Models</h2></div>
              <div className="api-chip-list">
                {selectedKey.models.map((m, index) => <span className="api-chip" key={`${m}-${index}`}>{claudeModelLabel(m)}</span>)}
              </div>
            </div>
          )}

          <div className="panel section-gap">
            <div className="panel-head"><h2>Usage limits</h2><p>{selectedKey.limits?.summary}</p></div>
            <dl className="detail-list">
              {selectedKey.limits?.details?.map((d) => (
                <div key={d.label}><dt>{d.label}</dt><dd>{d.value}</dd></div>
              ))}
            </dl>
          </div>

          <div className="panel section-gap">
            <div className="panel-head"><h2>Paired user keys</h2></div>
            {paired.length === 0 ? (
              <p className="table-empty">Missing</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Name</th><th>Key</th><th>Owner</th><th>Created</th><th>Requests (30d)</th></tr></thead>
                  <tbody>
                    {paired.map((k) => (
                      <tr key={k.id}>
                        <td>{k.name}</td>
                        <td className="admin-key-mono">{k.secret}</td>
                        <td>{k.ownerName || k.ownerId || '—'}</td>
                        <td>{k.created}</td>
                        <td>{k.requests30d}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="panel section-gap">
            <div className="panel-head"><h2>Recent requests</h2></div>
            {keyLogs.length === 0 ? (
              <p className="table-empty">No requests yet.</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Time</th><th>User key</th><th>Model</th><th>Status</th><th>Latency</th><th>Tokens</th></tr></thead>
                  <tbody>
                    {keyLogs.slice(-50).reverse().map((l) => (
                      <tr key={l.id}>
                        <td className="nowrap">{formatDate(l.at)}</td>
                        <td>{l.keyName || l.keyMask || '—'}</td>
                        <td>{claudeModelLabel(l.model) || '—'}</td>
                        <td>
                          <span className={`overview-status ${l.status >= 200 && l.status < 300 ? 'is-ok' : l.status >= 500 ? 'is-error' : 'is-warn'}`}>
                            {l.status}
                          </span>
                        </td>
                        <td>{l.latencyMs} ms</td>
                        <td>{l.promptTokens + l.completionTokens}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
            </div>
          </main>
        </div>
      </div>
    );
  }

  // ---------------- Detail: user ----------------
  if (selectedUserId) {
    const u = detailUser;
    const uKeys = userKeys.filter((k) => k.ownerId === selectedUserId);
    const uKeyIds = new Set(uKeys.map((k) => k.id));
    const uLogs = logs.filter((l) => (l.ownerId && l.ownerId === selectedUserId) || (l.keyId && uKeyIds.has(l.keyId)));
    const uActions = actions.filter((a) => a.userId === selectedUserId);
    const userActionsRows = [
      ...uLogs.map((l) => ({
        kind: 'request' as const,
        id: `req-${l.id}`,
        at: l.at,
        userName: l.ownerName || u?.name || '—',
        userEmail: l.ownerEmail || u?.email || '—',
        action: `API request${l.model ? ` · ${claudeModelLabel(l.model) || l.model}` : ''}`,
        detail: '',
        prompt: l.prompt || '',
        response: l.response || l.error || '',
        status: l.status,
        actionStatus: '' as string,
      })),
      ...uActions.map((a) => ({
        kind: 'action' as const,
        id: `act-${a.id}`,
        at: a.createdAt,
        userName: a.userName || u?.name || '—',
        userEmail: a.userEmail || u?.email || '—',
        action: a.title,
        detail: a.detail,
        prompt: '',
        response: '',
        status: 0,
        actionStatus: a.status as string,
      })),
    ]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 100);
    return (
      <div className="admin-shell">
        <header className="admin-topbar">
          <div className="admin-brandline">
            <Brand />
            <span className="admin-console-label">Admin console</span>
          </div>
          <button type="button" className="btn-secondary admin-exit" onClick={onExit}>
            <ArrowLeft size={16} /> Back to DΞL
          </button>
        </header>
        <div className="admin-layout">
          <aside className="admin-sidebar" aria-label="Admin navigation">
            <div className="admin-sidebar-head">
              <span className="admin-sidebar-title">Console</span>
            </div>
            <nav className="admin-nav">
              {tabs.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`admin-nav-item${section === t.id ? ' is-active' : ''}`}
                    aria-current={section === t.id ? 'page' : undefined}
                    onClick={() => { setSelectedKeyId(null); setSelectedUserId(null); setSection(t.id); }}
                    title={t.label}
                  >
                    <Icon size={18} strokeWidth={1.8} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
          <main className="admin-content">
            <div className="page admin-page">
              {renderBack('Back to Users', () => setSelectedUserId(null))}
          <header className="page-header">
            <div>
              <h1 className="page-title">{u?.name || 'User'}</h1>
              <p className="page-subtitle">{u?.email} · {u?.role} · {u?.status}</p>
            </div>
            {u?.status === 'pending' && (
              <div className="header-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const action = actions.find((a) => a.type === 'signup' && a.userId === u.id && a.status === 'pending');
                    if (action) void handleActionProcess(action.id, 'approved');
                  }}
                >
                  <Check size={16} /> Approve
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => {
                    const action = actions.find((a) => a.type === 'signup' && a.userId === u.id && a.status === 'pending');
                    if (action) void handleActionProcess(action.id, 'rejected');
                  }}
                >
                  <X size={16} /> Reject
                </button>
              </div>
            )}
          </header>
          {u && (
            <div className="panel section-gap user-profile-panel">
              <div className="panel-head"><h2>Profile</h2></div>
              <dl className="user-profile">
                <div><dt>Name</dt><dd>{u.name}</dd></div>
                <div><dt>Email</dt><dd>{u.email}{u.isGmail ? ' (Gmail)' : ''}</dd></div>
                <div><dt>Keys</dt><dd>{u.keyCount ?? uKeys.length}</dd></div>
                <div><dt>Requests (30d)</dt><dd>{u.requests30d ?? 0}</dd></div>
              </dl>
            </div>
          )}
          <div className="panel section-gap">
            <div className="panel-head panel-head-wrap">
              <div>
                <h2>User Actions</h2>
                <p>API key requests with prompts and responses, and account actions.</p>
              </div>
              <span className="panel-badge">{userActionsRows.length} records</span>
            </div>
            {userActionsRows.length === 0 ? (
              <p className="table-empty">No actions recorded yet.</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table user-actions-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>User</th>
                      <th>Gmail Address</th>
                      <th>Action</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {userActionsRows.map((row) => (
                      <tr key={row.id}>
                        <td className="nowrap">{formatDate(row.at)}</td>
                        <td>{row.userName}</td>
                        <td>{row.userEmail}</td>
                        <td>
                          {row.action}
                          {row.actionStatus && (
                            <span
                              className={`status-pill user-action-status ${
                                row.actionStatus === 'approved' || row.actionStatus === 'completed'
                                  ? 'is-ok'
                                  : row.actionStatus === 'rejected'
                                    ? 'is-danger'
                                    : 'is-warn'
                              }`}
                            >
                              {row.actionStatus}
                            </span>
                          )}
                        </td>
                        <td>
                          {row.kind === 'request' ? (
                            <div className="ua-details">
                              <div className="ua-line">
                                <span className="ua-tag">Prompt</span>
                                {row.prompt ? (
                                  <span
                                    className={`ua-text ua-prompt${expandedPrompts.has(row.id) ? ' is-expanded' : ''}`}
                                    role="button"
                                    tabIndex={0}
                                    aria-expanded={expandedPrompts.has(row.id)}
                                    title={expandedPrompts.has(row.id) ? 'Click to collapse' : 'Click to show full prompt'}
                                    onClick={() =>
                                      setExpandedPrompts((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(row.id)) next.delete(row.id);
                                        else next.add(row.id);
                                        return next;
                                      })
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        e.currentTarget.click();
                                      }
                                    }}
                                  >
                                    {row.prompt}
                                  </span>
                                ) : (
                                  <span className="ua-text">—</span>
                                )}
                              </div>
                              <div className="ua-line">
                                <span className="ua-tag">Response</span>
                                <span className="ua-text">{row.response || '—'}</span>
                              </div>
                            </div>
                          ) : (
                            <span className="ua-text">{row.detail || '—'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="panel section-gap">
            <div className="panel-head"><h2>API keys</h2></div>
            {uKeys.length === 0 ? (
              <p className="table-empty">No keys.</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Name</th><th>Key</th><th>Provider</th><th>Model</th><th>Created</th><th>Requests (30d)</th></tr></thead>
                  <tbody>
                    {uKeys.map((k) => (
                      <tr key={k.id}>
                        <td>{k.name}</td>
                        <td className="admin-key-mono">{k.secret}</td>
                        <td>{k.providerName || '—'}</td>
                        <td>{claudeModelLabel(k.model) || '—'}</td>
                        <td>{k.created}</td>
                        <td>{k.requests30d}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
            </div>
          </main>
        </div>
      </div>
    );
  }

  // ---------------- Main console ----------------
  const filteredLogs = logs.filter((l) => {
    if (logAdminKey !== 'all' && l.adminKeyId !== logAdminKey) return false;
    if (logFilter) {
      const q = logFilter.toLowerCase();
      return (
        (l.keyName || '').toLowerCase().includes(q) ||
        (l.model || '').toLowerCase().includes(q) ||
        (l.prompt || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const dayStart = now.getTime() - 24 * 60 * 60 * 1000;
  const newThisMonth = allUsers.filter((user) => {
    const date = new Date(user.createdAt);
    return !Number.isNaN(date.getTime()) && date >= monthStart;
  }).length;
  const activeToday = allUsers.filter((user) => {
    const date = user.lastActiveAt ? new Date(user.lastActiveAt) : null;
    return user.status === 'active' && date && !Number.isNaN(date.getTime()) && date.getTime() >= dayStart;
  }).length;
  const pendingActionCount = actions.filter((action) => action.status === 'pending').length;
  const sectionCopy = SECTION_COPY[section];
  const overviewMetrics = [
    { label: 'Accounts', value: userCount, note: 'All registered users', icon: <UsersIcon size={17} />, tone: '' },
    { label: 'Active · 24h', value: activeToday, note: 'Recent sign-ins', icon: <Activity size={17} />, tone: 'green' },
    { label: 'New · this month', value: newThisMonth, note: 'Accounts created', icon: <UserPlus size={17} />, tone: '' },
    { label: 'Pending actions', value: pendingActionCount, note: 'Waiting for review', icon: <Clock size={17} />, tone: pendingActionCount ? 'amber' : '' },
    { label: 'User API keys', value: userKeys.length, note: 'Keys issued to users', icon: <KeyRound size={17} />, tone: '' },
    { label: 'Provider keys', value: adminKeys.length, note: 'Configured connections', icon: <ShieldCheck size={17} />, tone: '' },
    { label: 'Visitors', value: visitorTotal, note: 'All site visitors', icon: <Globe size={17} />, tone: '' },
  ];

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="admin-brandline">
          <Brand />
          <span className="admin-console-label">Admin console</span>
        </div>
        <button type="button" className="btn-secondary admin-exit" onClick={onExit}>
          <ArrowLeft size={16} /> Back to DΞL
        </button>
      </header>
      <div className="admin-layout">
        <aside className="admin-sidebar" aria-label="Admin navigation">
          <div className="admin-sidebar-head">
            <span className="admin-sidebar-title">Console</span>
          </div>
          <nav className="admin-nav">
            {tabs.map((t) => {
              const Icon = t.icon;
              const badge =
                t.id === 'users'
                  ? userCount
                  : null;
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`admin-nav-item${section === t.id ? ' is-active' : ''}`}
                  aria-current={section === t.id ? 'page' : undefined}
                  onClick={() => setSection(t.id)}
                  title={t.label}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  <span>{t.label}</span>
                  {badge !== null ? <span className="admin-nav-badge">{badge}</span> : null}
                </button>
              );
            })}
          </nav>
        </aside>
        <main className="admin-content">
          <div className="page admin-page">
            <header className="page-header">
              <div className="admin-page-heading">
                <span className="admin-page-kicker">DΞL / ADMINISTRATION</span>
                <h1 className="page-title">{sectionCopy.title}</h1>
                <p className="page-subtitle">{sectionCopy.description}</p>
              </div>
              <span className="admin-operator">
                <ShieldCheck size={15} aria-hidden="true" />
                {currentUser?.email || currentUser?.name || 'Administrator'}
              </span>
            </header>

            {notice && <div className="admin-notice admin-notice--spaced">{notice}</div>}

        {loading && <div className="admin-loading" role="status">Loading administrator data…</div>}

        {!loading && section === 'overview' && (
          <>
            <div className="admin-kpi-grid section-gap" aria-label="User and platform activity">
              {overviewMetrics.map((metric) => (
                <div key={metric.label} className={`admin-kpi${metric.tone ? ` is-${metric.tone}` : ''}`}>
                  <div className="admin-kpi-top">
                    <span className="admin-kpi-label">{metric.label}</span>
                    <span className="admin-kpi-icon">{metric.icon}</span>
                  </div>
                  <strong className="admin-kpi-value">{metric.value.toLocaleString('en-US')}</strong>
                  <span className="admin-kpi-note">{metric.note}</span>
                </div>
              ))}
            </div>

            <div className="admin-overview-main section-gap">
              <section className="panel overview-growth admin-overview-chart">
                <div className="panel-head panel-head-wrap">
                  <div>
                    <h2>Account activity</h2>
                    <p>Cumulative accounts over the last six months, with monthly additions.</p>
                  </div>
                  <span className="panel-badge">
                    <UserPlus size={14} aria-hidden="true" />
                    {newThisMonth.toLocaleString('en-US')} new this month
                  </span>
                </div>
                <SignupsChart users={allUsers} />
              </section>

              <section className="panel overview-compact admin-overview-status">
                <div className="panel-head">
                  <div>
                    <h2>Account status</h2>
                    <p>Current user access states.</p>
                  </div>
                </div>
                <div className="overview-status-layout">
                  <PieChart
                    size={88}
                    data={[
                      { label: 'Active', value: userSummary?.active ?? 0, color: STATUS_BLUE[0] },
                      { label: 'Invited', value: userSummary?.invited ?? 0, color: STATUS_BLUE[1] },
                      { label: 'Pending', value: userSummary?.pending ?? 0, color: STATUS_BLUE[2] },
                      { label: 'Suspended', value: userSummary?.suspended ?? 0, color: STATUS_BLUE[3] },
                    ]}
                  />
                  <div className="overview-legend">
                    {[
                      { label: 'Active', value: userSummary?.active ?? 0, color: STATUS_BLUE[0] },
                      { label: 'Invited', value: userSummary?.invited ?? 0, color: STATUS_BLUE[1] },
                      { label: 'Pending', value: userSummary?.pending ?? 0, color: STATUS_BLUE[2] },
                      { label: 'Suspended', value: userSummary?.suspended ?? 0, color: STATUS_BLUE[3] },
                    ].map((item) => (
                      <div key={item.label} className="overview-legend-item">
                        <span className="overview-legend-dot" style={{ background: item.color }} />
                        <span>{item.label}</span>
                        <span className="overview-legend-value">{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </div>

            <div className="overview-panels section-gap">
              <section className="panel overview-compact">
                <div className="panel-head">
                  <div>
                    <h2>Request outcomes</h2>
                    <p>Recent response status codes.</p>
                  </div>
                </div>
                <div>
                  {(() => {
                    const success = logs.filter((l) => l.status >= 200 && l.status < 300).length;
                    const client = logs.filter((l) => l.status >= 400 && l.status < 500).length;
                    const server = logs.filter((l) => l.status >= 500).length;
                    const max = Math.max(success, client, server, 1);
                    return (
                      <>
                        <BarRow label="2xx success" value={success} max={max} color="var(--accent-strong)" />
                        <BarRow label="4xx client" value={client} max={max} color="var(--accent-strong)" />
                        <BarRow label="5xx server" value={server} max={max} color="var(--accent-strong)" />
                      </>
                    );
                  })()}
                </div>
              </section>
              <section className="panel overview-compact">
                <div className="panel-head">
                  <div>
                    <h2>Payments</h2>
                    <p>Payment records by status.</p>
                  </div>
                </div>
                <div>
                  {(() => {
                    const paid = payments.filter((p) => p.status === 'paid').length;
                    const awaiting = payments.filter((p) => p.status === 'awaiting').length;
                    const rejected = payments.filter((p) => p.status === 'rejected').length;
                    const expired = payments.filter((p) => p.status === 'expired').length;
                    const max = Math.max(paid, awaiting, rejected, expired, 1);
                    return (
                      <>
                        <BarRow label="Paid" value={paid} max={max} color="var(--accent-strong)" />
                        <BarRow label="Awaiting" value={awaiting} max={max} color="var(--accent-strong)" />
                        <BarRow label="Rejected" value={rejected} max={max} color="var(--accent-strong)" />
                        <BarRow label="Expired" value={expired} max={max} color="var(--accent-strong)" />
                      </>
                    );
                  })()}
                </div>
              </section>
            </div>

            <section className="panel section-gap admin-recent-requests">
              <div className="panel-head panel-head-wrap">
                <div>
                  <h2>Recent requests</h2>
                  <p>The latest requests handled by the proxy.</p>
                </div>
                <span className="panel-badge">
                  <Activity size={14} aria-hidden="true" />
                  {logs.length.toLocaleString('en-US')} recent records
                </span>
              </div>
              {logs.length === 0 ? (
                <p className="table-empty">No requests yet.</p>
              ) : (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead><tr><th>Time</th><th>User key</th><th>Admin key</th><th>Model</th><th>Status</th><th>Latency</th></tr></thead>
                    <tbody>
                      {logs.slice(-15).reverse().map((l) => (
                        <tr key={l.id}>
                          <td className="nowrap">{formatDate(l.at)}</td>
                          <td>{l.keyName || l.keyMask || '—'}</td>
                          <td>{l.adminKeyMask || '—'}</td>
                          <td>{claudeModelLabel(l.model) || '—'}</td>
                          <td>
                            <span className={`overview-status ${l.status >= 200 && l.status < 300 ? 'is-ok' : l.status >= 500 ? 'is-error' : 'is-warn'}`}>
                              {l.status}
                            </span>
                          </td>
                          <td>{l.latencyMs} ms</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {!loading && section === 'keys' && (
          <>
            <div className="admin-toolbar admin-toolbar--end">
              <button type="button" className="btn btn-primary" onClick={() => setAddKeyOpen(true)}>
                <Plus size={16} /> Add API key
              </button>
            </div>
            <div className="table-scroll">
              <table className="data-table admin-table">
                <thead>
                  <tr>
                    <th>Provider</th>
                    <th>Key</th>
                    <th>Account</th>
                    <th>Models</th>
                    <th>Status</th>
                    <th>Checked</th>
                    <th>User API key</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {adminKeys.length === 0 && (
                    <tr><td colSpan={8} className="table-empty">No admin API keys yet.</td></tr>
                  )}
                  {adminKeys.map((k) => {
                    const paired = pairedFor(k.id);
                    return (
                      <tr key={k.id} className="admin-key-row" onClick={() => setSelectedKeyId(k.id)}>
                        <td>{k.providerName}</td>
                        <td className="admin-key-mono">{k.keyMask}</td>
                        <td>{k.accountLabel || '—'}</td>
                        <td>{k.modelCount}</td>
                        <td><span className="admin-value-pill">{k.status}</span></td>
                        <td className="nowrap">{formatDate(k.checkedAt)}</td>
                        <td>
                          {paired.length === 0 ? (
                            <span className="table-empty admin-empty-inline">Missing</span>
                          ) : (
                            paired.map((pk) => (
                              <div key={pk.id} className="admin-key-mono admin-paired-secret">
                                {pk.secret}
                              </div>
                            ))
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="icon-plain admin-remove"
                            onClick={(e) => { e.stopPropagation(); handleRemoveKey(k.id); }}
                            aria-label="Remove key"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {!loading && section === 'users' && (
          <div className="admin-users-host">
            <UsersPage
              currentUser={currentUser}
              onToast={onToast}
              onViewUser={(u: any) => setSelectedUserId(u.id)}
            />
          </div>
        )}

        {!loading && section === 'logs' && (
          <>
            <div className="admin-insight-grid">
              <div className="panel">
                <div className="panel-head"><h2>Status codes</h2></div>
                <div className="admin-insight-body">
                  {(() => {
                    const success = filteredLogs.filter((l) => l.status >= 200 && l.status < 300).length;
                    const client = filteredLogs.filter((l) => l.status >= 400 && l.status < 500).length;
                    const server = filteredLogs.filter((l) => l.status >= 500).length;
                    const other = filteredLogs.length - success - client - server;
                    const max = Math.max(success, client, server, other, 1);
                    return (
                      <>
                        <BarRow label="2xx" value={success} max={max} color="var(--accent-strong)" />
                        <BarRow label="4xx" value={client} max={max} color="var(--accent-strong)" />
                        <BarRow label="5xx" value={server} max={max} color="var(--accent-strong)" />
                        <BarRow label="Other" value={other} max={max} color="var(--accent-strong)" />
                      </>
                    );
                  })()}
                </div>
              </div>
              <div className="panel">
                <div className="panel-head"><h2>Top models</h2></div>
                <div className="admin-insight-body">
                  {(() => {
                    const counts = new Map<string, number>();
                    for (const l of filteredLogs) {
                      const key = claudeModelLabel(l.model) || l.model || 'Unknown';
                      counts.set(key, (counts.get(key) || 0) + 1);
                    }
                    const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
                    const max = entries.length ? Math.max(...entries.map((e) => e[1])) : 1;
                    if (entries.length === 0) return <p className="table-empty">No data.</p>;
                    return entries.map(([label, value]) => (
                      <BarRow key={label} label={label} value={value} max={max} color="var(--accent-strong)" />
                    ));
                  })()}
                </div>
              </div>
              <div className="panel">
                <div className="panel-head"><h2>Latency & tokens</h2></div>
                <div className="stat-grid stat-grid-3 admin-tight-stats">
                  <div className="mini-stat">
                    <span className="mini-stat-label">Avg latency</span>
                    <span className="mini-stat-value">
                      {filteredLogs.length
                        ? Math.round(filteredLogs.reduce((s, l) => s + (l.latencyMs || 0), 0) / filteredLogs.length)
                        : 0} ms
                    </span>
                  </div>
                  <div className="mini-stat">
                    <span className="mini-stat-label">Total tokens</span>
                    <span className="mini-stat-value">
                      {filteredLogs.reduce((s, l) => s + (l.promptTokens || 0) + (l.completionTokens || 0), 0)}
                    </span>
                  </div>
                  <div className="mini-stat">
                    <span className="mini-stat-label">Error rate</span>
                    <span className="mini-stat-value">
                      {filteredLogs.length
                        ? Math.round((filteredLogs.filter((l) => l.status >= 400).length / filteredLogs.length) * 100)
                        : 0}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div className="admin-filter-bar">
              <div className="search-input-wrap admin-log-search">
                <Search size={16} />
                <input
                  type="text"
                  value={logFilter}
                  onChange={(e) => setLogFilter(e.target.value)}
                  placeholder="Search logs…"
                />
              </div>
              <select
                className="select"
                value={logAdminKey}
                onChange={(e) => setLogAdminKey(e.target.value)}
              >
                <option value="all">All admin keys</option>
                {adminKeys.map((k) => (
                  <option key={k.id} value={k.id}>{k.providerName} · {k.keyMask}</option>
                ))}
              </select>
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>User key</th>
                    <th>Admin key</th>
                    <th>Provider</th>
                    <th>Model</th>
                    <th>Status</th>
                    <th>Latency</th>
                    <th>Tokens</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.length === 0 && (
                    <tr><td colSpan={8} className="table-empty">No logs match.</td></tr>
                  )}
                  {filteredLogs.slice().reverse().map((l) => (
                    <tr key={l.id}>
                      <td className="nowrap">{formatDate(l.at)}</td>
                      <td>{l.keyName || l.keyMask || '—'}</td>
                      <td>{l.adminKeyMask || '—'}</td>
                      <td>{l.providerName || '—'}</td>
                      <td>{claudeModelLabel(l.model) || '—'}</td>
                      <td>
                        <span className={`overview-status ${l.status >= 200 && l.status < 300 ? 'is-ok' : l.status >= 500 ? 'is-error' : 'is-warn'}`}>
                          {l.status}
                        </span>
                      </td>
                      <td>{l.latencyMs} ms</td>
                      <td>{l.promptTokens + l.completionTokens}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {!loading && section === 'limits' && (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>Key</th>
                  <th>Status</th>
                  <th>Limits</th>
                  <th>Paired user keys</th>
                </tr>
              </thead>
              <tbody>
                {adminKeys.length === 0 && (
                  <tr><td colSpan={5} className="table-empty">No admin API keys yet.</td></tr>
                )}
                {adminKeys.map((k) => (
                  <tr key={k.id}>
                    <td>{k.providerName}</td>
                    <td className="admin-key-mono">{k.keyMask}</td>
                    <td><span className="admin-value-pill">{k.status}</span></td>
                    <td>
                      <div className="admin-limit-list">
                        {k.limits?.details?.map((d) => (
                          <span key={d.label} className="admin-limit-item">{d.label}: {d.value}</span>
                        ))}
                        {(!k.limits?.details || k.limits.details.length === 0) && (k.limits?.summary || '—')}
                      </div>
                    </td>
                    <td>
                      {pairedFor(k.id).length === 0 ? 'Missing' : pairedFor(k.id).map((pk) => pk.secret).join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && section === 'commands' && (
          <>
            <div className="admin-command-toolbar">
              <input
                value={newCommand}
                onChange={(e) => setNewCommand(e.target.value)}
                placeholder="e.g. start chrome"
                className="text-input admin-command-input"
              />
              <select
                className="select"
                value={newCommandOs}
                onChange={(e) => setNewCommandOs(e.target.value as 'windows' | 'mac')}
                aria-label="Target OS for this command"
              >
                <option value="windows">Windows</option>
                <option value="mac">macOS</option>
              </select>
              <button type="button" className="btn btn-primary" onClick={handleAddCommand}>
                <Terminal size={16} /> Save command
              </button>
            </div>
            <div className="table-scroll">
              <table className="data-table admin-table">
                <thead>
                  <tr>
                    <th>Command</th>
                    <th>OS</th>
                    <th>Added</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {commands.length === 0 && (
                    <tr><td colSpan={4} className="table-empty">No commands saved yet.</td></tr>
                  )}
                  {commands.map((cmd) => (
                    <tr key={cmd.id}>
                      <td className="admin-key-mono">{cmd.command}</td>
                      <td>{cmd.os === 'mac' ? 'MACOS' : cmd.os === 'windows' ? 'WINDOWS' : 'ALL'}</td>
                      <td>{formatDate(cmd.createdAt)}</td>
                      <td>
                        <button
                          type="button"
                          className="icon-plain admin-remove"
                          onClick={() => handleRemoveCommand(cmd.id)}
                          aria-label="Remove command"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="admin-command-toolbar admin-cmd-access-bar">
              <div className="admin-cmd-access-copy">
                <strong>Command access</strong>
                <p className="admin-upload-hint">
                  Saved commands run only for users who have ALLOW access. Allowed: {cmdAccess.allowAll ? 'all users' : `${cmdUsers.filter((user) => cmdAllowedFor(user.id)).length} of ${cmdUsers.length} users`}.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleSelectAllCommands}
                aria-pressed={allCmdAllowed}
              >
                <Check size={16} /> {allCmdAllowed ? 'Clear All' : 'Select All'}
              </button>
            </div>
            <div className="table-scroll">
              <table className="data-table admin-table admin-cmd-user-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Account</th>
                    <th>Command access</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {cmdUsers.length === 0 && (
                    <tr><td colSpan={6} className="table-empty">No users found.</td></tr>
                  )}
                  {cmdUsers.map((user) => {
                    const allowed = cmdAllowedFor(user.id);
                    const accountStatus = String(user.status || 'unknown').toLowerCase();
                    const accountTone =
                      accountStatus === 'active'
                        ? 'is-ok'
                        : accountStatus === 'suspended'
                          ? 'is-danger'
                          : 'is-warn';
                    const accountLabel = accountStatus.charAt(0).toUpperCase() + accountStatus.slice(1);
                    return (
                      <tr key={user.id}>
                        <td>{user.name}</td>
                        <td>{user.email}</td>
                        <td><span className={`role-pill role-${user.role || 'member'}`}>{user.role || 'member'}</span></td>
                        <td>
                          <span className={`status-pill ${accountTone}`}>
                            {accountStatus === 'active' && <Check size={12} />}
                            {accountStatus === 'suspended' && <X size={12} />}
                            {accountLabel}
                          </span>
                        </td>
                        <td>
                          <span className={allowed ? 'status-pill is-ok' : 'admin-value-pill'}>
                            {allowed ? 'Allowed' : 'Blocked'}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className={`btn btn-sm ${allowed ? 'btn-secondary cmd-access-btn is-revoke' : 'btn-primary cmd-access-btn'}`}
                            onClick={() => handleToggleUserCommand(user.id, !allowed)}
                            aria-label={`${allowed ? 'Revoke command access for' : 'Allow command access for'} ${user.name}`}
                          >
                            {allowed ? 'REVOKE' : 'ALLOW'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {!loading && section === 'payments' && (
          <>
            <div className="table-scroll">
              <table className="data-table admin-table">
                <thead>
                  <tr>
                    <th>Created</th>
                    <th>User</th>
                    <th>Plan</th>
                    <th>Amount</th>
                    <th>Coin</th>
                    <th>Address</th>
                    <th>Status</th>
                    <th>Sweep</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {payments.length === 0 && (
                    <tr><td colSpan={9} className="table-empty">No payments yet.</td></tr>
                  )}
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="nowrap">{formatDate(payment.createdAt)}</td>
                      <td>{payment.userEmail || payment.userName || '—'}</td>
                      <td>{payment.planName}</td>
                      <td>${payment.amount.toFixed(2)}</td>
                      <td>{payment.coinName}</td>
                      <td className="admin-key-mono">{payment.address}</td>
                      <td>
                        <span
                          className={`status-pill ${
                            payment.status === 'paid'
                              ? 'is-ok'
                              : payment.status === 'rejected'
                                ? 'is-danger'
                                : 'is-warn'
                          }`}
                        >
                          {payment.status === 'paid'
                            ? 'PAID'
                            : payment.status === 'rejected'
                              ? 'Rejected'
                              : payment.status === 'expired'
                                ? 'Expired'
                                : 'Awaiting transfer'}
                        </span>
                      </td>
                      <td title={payment.sweepError || payment.sweepTxHash || ''}>{paymentSweepText(payment)}</td>
                      <td className="admin-table-actions">
                        {payment.status !== 'paid' && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void handlePaymentStatus(payment.id, 'paid')}
                          >
                            Mark paid
                          </button>
                        )}
                        {payment.status === 'awaiting' && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void handlePaymentStatus(payment.id, 'rejected')}
                          >
                            Reject
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {!loading && section === 'uploads' && (
          <>
            <div className="admin-upload-toolbar">
              <label className="btn btn-primary admin-upload-choice">
                <Upload size={16} /> {uploading ? 'Uploading...' : 'Upload file'}
                <input
                  type="file"
                  style={{ display: 'none' }}
                  disabled={uploading}
                  onChange={(e) => {
                    void handleUploadFile(e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                />
              </label>
              <span className="page-subtitle admin-upload-hint">
                Files download automatically when their link is opened.
              </span>
            </div>
            <div className="table-scroll">
              <table className="data-table admin-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Size</th>
                    <th>Type</th>
                    <th>Added</th>
                    <th>Download link</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {uploads.length === 0 && (
                    <tr><td colSpan={6} className="table-empty">No files uploaded yet.</td></tr>
                  )}
                  {uploads.map((file) => (
                    <tr key={file.id}>
                      <td>
                        <span className="country-cell">
                          <FileIcon size={14} />
                          {file.name}
                        </span>
                      </td>
                      <td>{Math.round(file.size / 1024)} KB</td>
                      <td>{file.mimeType}</td>
                      <td>{formatDate(file.createdAt)}</td>
                      <td className="admin-key-mono">
                        <a href={file.downloadUrl} target="_blank" rel="noreferrer">
                          {window.location.origin + file.downloadUrl}
                        </a>
                      </td>
                      <td className="admin-table-actions">
                        <button
                          type="button"
                          className="icon-plain"
                          onClick={() => copyUploadUrl(file.downloadUrl)}
                          aria-label="Copy download link"
                        >
                          <Copy size={16} />
                        </button>
                        <a
                          className="icon-plain"
                          href={file.downloadUrl}
                          download
                          aria-label="Download file"
                        >
                          <Download size={16} />
                        </a>
                        <button
                          type="button"
                          className="icon-plain admin-remove"
                          onClick={() => handleRemoveUpload(file.id)}
                          aria-label="Remove file"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
          </div>
        </main>
      </div>

      {addKeyOpen && (
        <AdminAddKeyModal
          existingSecrets={adminKeys.map((k) => k.secret)}
          onClose={() => setAddKeyOpen(false)}
          onAdd={handleAddKey}
        />
      )}
    </div>
  );
}
