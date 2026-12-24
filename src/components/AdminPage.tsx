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
  TrendingUp,
  UserPlus,
  Clock,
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
  runCmdCommand,
  fetchUploads,
  uploadFile,
  removeUpload,
  fetchAdminPayments,
  updateAdminPayment,
  fetchAdminActions,
  processAdminAction,
} from '../lib/proxyApi';
import type { ActionRecord, ActionStatus, AdminKeyRecord, ApiKey, PaymentRecord, PaymentStatus, RequestLogRecord, User } from '../types';
import type { CmdCommand, UploadedFile } from '../lib/proxyApi';
import { AdminAddKeyModal } from './AdminAddKeyModal';
import { UsersPage } from './UsersPage';
import { Brand } from './Brand';
import { claudeModelLabel } from '../utils';

type Section = 'overview' | 'keys' | 'users' | 'logs' | 'limits' | 'commands' | 'uploads' | 'payments';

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
      aria-label="Pie chart"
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
      <defs>
        <linearGradient id="signupsFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.38" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((value) => {
        const y = top + plotH - (value / max) * plotH;
        return (
          <g key={value}>
            <line x1={left} x2={width - right} y1={y} y2={y} stroke="var(--border)" strokeDasharray={value === 0 ? undefined : '4 6'} />
            <text x={left - 12} y={y + 4} textAnchor="end" className="signups-chart-axis">{value}</text>
          </g>
        );
      })}
      <path d={areaPath} fill="url(#signupsFill)" />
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
  const [commands, setCommands] = useState<CmdCommand[]>([]);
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
      const [ak, uk, lg, cm, ur, up, pm, ac] = await Promise.all([
        fetchAdminKeys().catch(() => [] as AdminKeyRecord[]),
        fetchApiKeys().catch(() => [] as ApiKey[]),
        fetchLogs({ limit: 500 }).catch(() => [] as RequestLogRecord[]),
        fetchCmdCommands().catch(() => [] as CmdCommand[]),
        fetchOverviewUsers().catch(() => ({ users: [], total: 0, summary: null } as any)),
        fetchUploads().catch(() => [] as UploadedFile[]),
        fetchAdminPayments().catch(() => [] as PaymentRecord[]),
        fetchAdminActions().catch(() => [] as ActionRecord[]),
      ]);
      setAdminKeys(ak);
      setUserKeys(uk);
      setLogs(lg);
      setCommands(cm);
      setUserCount((ur as any)?.total ?? 0);
      setUserSummary((ur as any)?.summary ?? null);
      setAllUsers(((ur as any)?.users ?? []) as User[]);
      setUploads(up);
      setPayments(pm);
      setActions(ac);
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

  const handleAllowCommand = async () => {
    try {
      await runCmdCommand();
      setNotice('Command allowed and executed.');
      onToast('Command allowed and executed.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not execute the command.');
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
    <button type="button" className="btn-secondary admin-exit" onClick={onClick} style={{ marginBottom: 12 }}>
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
          <Brand />
          <button type="button" className="btn-secondary admin-exit" onClick={onExit}>
            <ArrowLeft size={16} /> Back to DIL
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
                        <td>{l.status}</td>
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
          <Brand />
          <button type="button" className="btn-secondary admin-exit" onClick={onExit}>
            <ArrowLeft size={16} /> Back to DIL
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

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <Brand />
        <button type="button" className="btn-secondary admin-exit" onClick={onExit}>
          <ArrowLeft size={16} /> Back to DIL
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
                  onClick={() => setSection(t.id)}
                  title={t.label}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  <span>{t.label}</span>
                  {badge ? <span className="admin-nav-badge">{badge}</span> : null}
                </button>
              );
            })}
          </nav>
        </aside>
        <main className="admin-content">
          <div className="page admin-page">
            <header className="page-header">
              <div>
                <h1 className="page-title">Administrator Console</h1>
              </div>
            </header>

            {notice && <div className="admin-notice" style={{ marginBottom: 12 }}>{notice}</div>}

        {loading && <div className="loading-shell" style={{ padding: 20 }}>Loading…</div>}

        {!loading && section === 'overview' && (
          <>
            {(() => {
              const now = new Date();
              const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
              const newThisMonth = allUsers.filter((user) => {
                const date = new Date(user.createdAt);
                return !Number.isNaN(date.getTime()) && date >= monthStart;
              }).length;
              const metrics = [
                { label: 'Users', value: userCount, hint: 'Total accounts', icon: <UsersIcon size={16} /> },
                { label: 'Admin API keys', value: adminKeys.length, hint: 'Provider connections', icon: <KeyRound size={16} /> },
                { label: 'User API keys', value: userKeys.length, hint: 'Keys issued to users', icon: <ShieldCheck size={16} /> },
              ];
              return (
                <div className="panel overview-growth section-gap">
                  <div className="panel-head panel-head-wrap">
                    <div>
                      <h2>Users and API keys</h2>
                      <p>Cumulative users over the last 6 months, with current key totals.</p>
                    </div>
                    <span className="panel-badge">
                      <UserPlus size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                      {newThisMonth} new this month
                    </span>
                  </div>
                  <div className="overview-metrics">
                    {metrics.map((metric) => (
                      <div key={metric.label} className="overview-metric">
                        <span className="overview-metric-icon">{metric.icon}</span>
                        <div className="overview-metric-body">
                          <span className="overview-metric-label">{metric.label}</span>
                          <span className="overview-metric-value">{metric.value}</span>
                          <span className="overview-metric-hint">{metric.hint}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <SignupsChart users={allUsers} />
                </div>
              );
            })()}
            <div className="overview-secondary section-gap">
              <div className="mini-stat overview-stat">
                <div className="overview-stat-top">
                  <span className="mini-stat-label">Request logs</span>
                  <span className="overview-stat-icon"><Activity size={15} /></span>
                </div>
                <span className="mini-stat-value">{logs.length}</span>
                <span className="overview-stat-hint">Recorded proxy requests</span>
              </div>
              <div className="mini-stat overview-stat">
                <div className="overview-stat-top">
                  <span className="mini-stat-label">Pending actions</span>
                  <span className="overview-stat-icon"><Clock size={15} /></span>
                </div>
                <span className="mini-stat-value">{actions.filter((action) => action.status === 'pending').length}</span>
                <span className="overview-stat-hint">Waiting for review</span>
              </div>
            </div>
            <div className="overview-panels section-gap">
              <div className="panel overview-compact">
                <div className="panel-head">
                  <div>
                    <h2>Users by status</h2>
                    <p>Current account states.</p>
                  </div>
                </div>
                <div className="overview-status-layout">
                  <PieChart
                    size={64}
                    data={[
                      { label: 'Active', value: userSummary?.active ?? 0, color: '#81c995' },
                      { label: 'Invited', value: userSummary?.invited ?? 0, color: '#a8c7fa' },
                      { label: 'Pending', value: userSummary?.pending ?? 0, color: '#fdd663' },
                      { label: 'Suspended', value: userSummary?.suspended ?? 0, color: '#f28b82' },
                    ]}
                  />
                  <div className="overview-legend">
                    {[
                      { label: 'Active', value: userSummary?.active ?? 0, color: '#81c995' },
                      { label: 'Invited', value: userSummary?.invited ?? 0, color: '#a8c7fa' },
                      { label: 'Pending', value: userSummary?.pending ?? 0, color: '#fdd663' },
                      { label: 'Suspended', value: userSummary?.suspended ?? 0, color: '#f28b82' },
                    ].map((item) => (
                      <div key={item.label} className="overview-legend-item">
                        <span className="overview-legend-dot" style={{ background: item.color }} />
                        <span>{item.label}</span>
                        <span className="overview-legend-value">{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="panel overview-compact">
                <div className="panel-head">
                  <div>
                    <h2>Request outcomes</h2>
                    <p>Responses by status code.</p>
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
                        <BarRow label="2xx success" value={success} max={max} color="#81c995" />
                        <BarRow label="4xx client" value={client} max={max} color="#fdd663" />
                        <BarRow label="5xx server" value={server} max={max} color="#f28b82" />
                      </>
                    );
                  })()}
                </div>
              </div>
              <div className="panel overview-compact">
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
                        <BarRow label="Paid" value={paid} max={max} color="#81c995" />
                        <BarRow label="Awaiting" value={awaiting} max={max} color="#fdd663" />
                        <BarRow label="Rejected" value={rejected} max={max} color="#f28b82" />
                        <BarRow label="Expired" value={expired} max={max} color="#6d737c" />
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>
            <div className="panel section-gap">
              <div className="panel-head panel-head-wrap">
                <div>
                  <h2>Recent requests</h2>
                  <p>The last 15 requests handled by the proxy.</p>
                </div>
                <span className="panel-badge">
                  <TrendingUp size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  {logs.length} total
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
            </div>
          </>
        )}

        {!loading && section === 'keys' && (
          <>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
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
                      <tr key={k.id} style={{ cursor: 'pointer' }} onClick={() => setSelectedKeyId(k.id)}>
                        <td>{k.providerName}</td>
                        <td className="admin-key-mono">{k.keyMask}</td>
                        <td>{k.accountLabel || '—'}</td>
                        <td>{k.modelCount}</td>
                        <td>{k.status}</td>
                        <td className="nowrap">{formatDate(k.checkedAt)}</td>
                        <td>
                          {paired.length === 0 ? (
                            <span className="table-empty" style={{ padding: 0 }}>Missing</span>
                          ) : (
                            paired.map((pk) => (
                              <div key={pk.id} className="admin-key-mono" style={{ fontSize: 12 }}>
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
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, marginBottom: 12 }}>
              <div className="panel">
                <div className="panel-head"><h2>Status codes</h2></div>
                <div style={{ fontSize: 12 }}>
                  {(() => {
                    const success = filteredLogs.filter((l) => l.status >= 200 && l.status < 300).length;
                    const client = filteredLogs.filter((l) => l.status >= 400 && l.status < 500).length;
                    const server = filteredLogs.filter((l) => l.status >= 500).length;
                    const other = filteredLogs.length - success - client - server;
                    const max = Math.max(success, client, server, other, 1);
                    return (
                      <>
                        <BarRow label="2xx" value={success} max={max} color="#81c995" />
                        <BarRow label="4xx" value={client} max={max} color="#fdd663" />
                        <BarRow label="5xx" value={server} max={max} color="#f28b82" />
                        <BarRow label="Other" value={other} max={max} color="#6d737c" />
                      </>
                    );
                  })()}
                </div>
              </div>
              <div className="panel">
                <div className="panel-head"><h2>Top models</h2></div>
                <div style={{ fontSize: 12 }}>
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
                      <BarRow key={label} label={label} value={value} max={max} color="#a8c7fa" />
                    ));
                  })()}
                </div>
              </div>
              <div className="panel">
                <div className="panel-head"><h2>Latency & tokens</h2></div>
                <div className="stat-grid stat-grid-3" style={{ gap: 8 }}>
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
            <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              <div className="search-input-wrap" style={{ flex: 1, minWidth: 200 }}>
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
                      <td>{l.status}</td>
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
                    <td>{k.status}</td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {k.limits?.details?.map((d) => (
                          <span key={d.label} style={{ fontSize: 12 }}>{d.label}: {d.value}</span>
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
            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
              <input
                className="text-input"
                value={newCommand}
                onChange={(e) => setNewCommand(e.target.value)}
                placeholder="e.g. start chrome"
                style={{ flex: 1 }}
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
              <button type="button" className="btn btn-secondary" onClick={handleAllowCommand}>
                ALLOW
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
                      <td style={{ display: 'flex', gap: 6 }}>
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
            <div style={{ display: 'flex', gap: 8, marginBottom: 16, alignItems: 'center' }}>
              <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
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
              <span className="page-subtitle" style={{ margin: 0 }}>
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
                      <td style={{ display: 'flex', gap: 6 }}>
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
