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
  ClipboardList,
  Check,
  X,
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

type Section = 'overview' | 'keys' | 'users' | 'actions' | 'logs' | 'limits' | 'commands' | 'uploads' | 'payments';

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

function BarRow({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const width = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
      <span style={{ width: 110, fontSize: 12, color: 'var(--text-2)' }}>{label}</span>
      <div style={{ flex: 1, height: 10, background: 'var(--surface-2)', borderRadius: 5, overflow: 'hidden' }}>
        <div style={{ width: `${width}%`, height: '100%', background: color, borderRadius: 5 }} />
      </div>
      <span style={{ width: 48, fontSize: 12, textAlign: 'right' }}>{value}</span>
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
  const [commands, setCommands] = useState<CmdCommand[]>([]);
  const [newCommand, setNewCommand] = useState('');
  const [uploads, setUploads] = useState<UploadedFile[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [userSummary, setUserSummary] = useState<any>(null);
  const [actions, setActions] = useState<ActionRecord[]>([]);
  const [actionFilter, setActionFilter] = useState<'all' | ActionStatus>('all');
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [addKeyOpen, setAddKeyOpen] = useState(false);
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState('');
  const [logAdminKey, setLogAdminKey] = useState('all');

  const tabs: { id: Section; label: string; icon: any }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'keys', label: 'API Keys', icon: KeyRound },
    { id: 'users', label: 'Users', icon: UsersIcon },
    { id: 'actions', label: 'User Actions', icon: ClipboardList },
    { id: 'logs', label: 'Request Logs', icon: Activity },
    { id: 'limits', label: 'API Limits', icon: ShieldCheck },
    { id: 'commands', label: 'CMD Commands', icon: Terminal },
    { id: 'uploads', label: 'File Uploads', icon: Upload },
    { id: 'payments', label: 'Payments', icon: CreditCard },
  ];

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ak, uk, lg, cm, ur, up, pm, ac] = await Promise.all([
        fetchAdminKeys().catch(() => [] as AdminKeyRecord[]),
        fetchApiKeys().catch(() => [] as ApiKey[]),
        fetchLogs({ limit: 500 }).catch(() => [] as RequestLogRecord[]),
        fetchCmdCommands().catch(() => [] as CmdCommand[]),
        fetchUsers({ pageSize: 1 }).catch(() => ({ users: [], total: 0, summary: null } as any)),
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
      const saved = await addCmdCommand(command);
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
            <ArrowLeft size={16} /> Back to Claude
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
    const uLogs = logs.filter((l) => l.keyId && uKeyIds.has(l.keyId));
    const uActions = actions.filter((a) => a.userId === selectedUserId);
    return (
      <div className="admin-shell">
        <header className="admin-topbar">
          <Brand />
          <button type="button" className="btn-secondary admin-exit" onClick={onExit}>
            <ArrowLeft size={16} /> Back to Claude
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
            <div className="panel section-gap">
              <div className="panel-head"><h2>Profile</h2></div>
              <dl className="detail-list">
                <div><dt>Name</dt><dd>{u.name}</dd></div>
                <div><dt>Email</dt><dd>{u.email}{u.isGmail ? ' (Gmail)' : ''}</dd></div>
                <div><dt>Auth method</dt><dd>{u.authProvider === 'gmail' ? 'Gmail' : 'Password'}</dd></div>
                <div><dt>Role</dt><dd>{u.role}</dd></div>
                <div><dt>Status</dt><dd>{u.status}</dd></div>
                <div><dt>Title</dt><dd>{u.title || '—'}</dd></div>
                <div><dt>Team</dt><dd>{u.team || '—'}</dd></div>
                <div><dt>Created</dt><dd>{formatDate(u.createdAt)}</dd></div>
                <div><dt>Last active</dt><dd>{formatDate(u.lastActiveAt)}</dd></div>
                <div><dt>Keys</dt><dd>{u.keyCount ?? uKeys.length}</dd></div>
                <div><dt>Requests (30d)</dt><dd>{u.requests30d ?? 0}</dd></div>
              </dl>
            </div>
          )}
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
          <div className="panel section-gap">
            <div className="panel-head"><h2>Recent requests</h2></div>
            {uLogs.length === 0 ? (
              <p className="table-empty">No requests yet.</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Time</th><th>Key</th><th>Model</th><th>Status</th><th>Latency</th><th>Tokens</th></tr></thead>
                  <tbody>
                    {uLogs.slice(-50).reverse().map((l) => (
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
          <div className="panel section-gap">
            <div className="panel-head"><h2>Recent actions</h2></div>
            {uActions.length === 0 ? (
              <p className="table-empty">No actions recorded yet.</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Time</th><th>Action</th><th>Details</th><th>Status</th></tr></thead>
                  <tbody>
                    {uActions.slice(0, 50).map((action) => (
                      <tr key={action.id}>
                        <td className="nowrap">{formatDate(action.createdAt)}</td>
                        <td>{action.title}</td>
                        <td>{action.detail}</td>
                        <td>{action.status}</td>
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

  const visibleActions =
    actionFilter === 'all' ? actions : actions.filter((action) => action.status === actionFilter);

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <Brand />
        <button type="button" className="btn-secondary admin-exit" onClick={onExit}>
          <ArrowLeft size={16} /> Back to Claude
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
                t.id === 'actions'
                  ? actions.filter((a) => a.status === 'pending').length
                  : t.id === 'users'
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
            <div className="stat-grid stat-grid-3 section-gap">
              <div className="mini-stat">
                <span className="mini-stat-label">Admin API keys</span>
                <span className="mini-stat-value">{adminKeys.length}</span>
              </div>
              <div className="mini-stat">
                <span className="mini-stat-label">User API keys</span>
                <span className="mini-stat-value">{userKeys.length}</span>
              </div>
              <div className="mini-stat">
                <span className="mini-stat-label">Request logs</span>
                <span className="mini-stat-value">{logs.length}</span>
              </div>
              <div className="mini-stat">
                <span className="mini-stat-label">Users</span>
                <span className="mini-stat-value">{userCount}</span>
              </div>
              <div className="mini-stat">
                <span className="mini-stat-label">Pending actions</span>
                <span className="mini-stat-value">{actions.filter((action) => action.status === 'pending').length}</span>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }} className="section-gap">
              <div className="panel">
                <div className="panel-head"><h2>Users by status</h2></div>
                <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                  <PieChart
                    data={[
                      { label: 'Active', value: userSummary?.active ?? 0, color: '#81c995' },
                      { label: 'Invited', value: userSummary?.invited ?? 0, color: '#a8c7fa' },
                      { label: 'Pending', value: userSummary?.pending ?? 0, color: '#fdd663' },
                      { label: 'Suspended', value: userSummary?.suspended ?? 0, color: '#f28b82' },
                    ]}
                  />
                  <div style={{ fontSize: 12 }}>
                    {[
                      { label: 'Active', value: userSummary?.active ?? 0, color: '#81c995' },
                      { label: 'Invited', value: userSummary?.invited ?? 0, color: '#a8c7fa' },
                      { label: 'Pending', value: userSummary?.pending ?? 0, color: '#fdd663' },
                      { label: 'Suspended', value: userSummary?.suspended ?? 0, color: '#f28b82' },
                    ].map((item) => (
                      <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        <span style={{ width: 10, height: 10, background: item.color, borderRadius: 2, display: 'inline-block' }} />
                        <span>{item.label}: {item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="panel">
                <div className="panel-head"><h2>Users by role</h2></div>
                <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                  <PieChart
                    data={[
                      { label: 'Admins', value: userSummary?.admins ?? 0, color: '#a8c7fa' },
                      { label: 'Members', value: userSummary?.members ?? 0, color: '#81c995' },
                    ]}
                  />
                  <div style={{ fontSize: 12 }}>
                    {[
                      { label: 'Admins', value: userSummary?.admins ?? 0, color: '#a8c7fa' },
                      { label: 'Members', value: userSummary?.members ?? 0, color: '#81c995' },
                    ].map((item) => (
                      <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        <span style={{ width: 10, height: 10, background: item.color, borderRadius: 2, display: 'inline-block' }} />
                        <span>{item.label}: {item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="panel">
                <div className="panel-head"><h2>Request outcomes</h2></div>
                <div style={{ fontSize: 12 }}>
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
              <div className="panel">
                <div className="panel-head"><h2>Payments</h2></div>
                <div style={{ fontSize: 12 }}>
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
              <div className="panel-head"><h2>Recent requests</h2></div>
              {logs.length === 0 ? (
                <p className="table-empty">No requests yet.</p>
              ) : (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead><tr><th>Time</th><th>User key</th><th>Admin key</th><th>Model</th><th>Status</th><th>Latency</th></tr></thead>
                    <tbody>
                      {logs.slice(-10).reverse().map((l) => (
                        <tr key={l.id}>
                          <td className="nowrap">{formatDate(l.at)}</td>
                          <td>{l.keyName || l.keyMask || '—'}</td>
                          <td>{l.adminKeyMask || '—'}</td>
                          <td>{claudeModelLabel(l.model) || '—'}</td>
                          <td>{l.status}</td>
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

        {!loading && section === 'actions' && (
          <>
            <div className="toolbar" style={{ marginBottom: 14, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <div className="segmented" role="group" aria-label="Filter user actions">
                {(['all', 'pending', 'approved', 'rejected', 'completed'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`segment${actionFilter === value ? ' is-active' : ''}`}
                    onClick={() => setActionFilter(value)}
                    aria-pressed={actionFilter === value}
                  >
                    <span className="segment-dot" aria-hidden="true" />
                    {value === 'all' ? 'All' : value.charAt(0).toUpperCase() + value.slice(1)}
                  </button>
                ))}
              </div>
              <span className="page-subtitle" style={{ margin: 0 }}>
                {actions.filter((action) => action.status === 'pending').length} pending actions
              </span>
            </div>
            <div className="table-scroll">
              <table className="data-table admin-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>User</th>
                    <th>Gmail address</th>
                    <th>Action</th>
                    <th>Details</th>
                    <th>Status</th>
                    <th>Processed by</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visibleActions.length === 0 && (
                    <tr><td colSpan={8} className="table-empty">No user actions yet.</td></tr>
                  )}
                  {visibleActions.map((action) => (
                    <tr key={action.id}>
                      <td className="nowrap">{formatDate(action.createdAt)}</td>
                      <td>{action.userName || '—'}</td>
                      <td>{action.userEmail || '—'}</td>
                      <td>{action.title}</td>
                      <td>{action.detail}</td>
                      <td>
                        <span
                          className={`status-pill ${
                            action.status === 'approved' || action.status === 'completed'
                              ? 'is-ok'
                              : action.status === 'rejected'
                                ? 'is-danger'
                                : 'is-warn'
                          }`}
                        >
                          {action.status}
                        </span>
                      </td>
                      <td>{action.processedBy || '—'}</td>
                      <td>
                        {action.status === 'pending' && (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => void handleActionProcess(action.id, 'approved')}
                            >
                              <Check size={14} /> Approve
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => void handleActionProcess(action.id, 'rejected')}
                            >
                              <X size={14} /> Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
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
                    <th>Added</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {commands.length === 0 && (
                    <tr><td colSpan={3} className="table-empty">No commands saved yet.</td></tr>
                  )}
                  {commands.map((cmd) => (
                    <tr key={cmd.id}>
                      <td className="admin-key-mono">{cmd.command}</td>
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
