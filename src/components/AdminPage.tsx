import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { adminApiLimits } from '../data';
import { addAdminKey, fetchAdminKeys, fetchLogs, removeAdminKey } from '../lib/proxyApi';
import type { AdminApiLimit, AdminKeyRecord, AdminStatus, RequestLogRecord } from '../types';
import { copyText, formatDate, formatNumber } from '../utils';
import { AdminAddKeyModal } from './AdminAddKeyModal';
import { Brand } from './Brand';
import { Modal } from './Modals';

type StatusFilter = 'all' | AdminStatus;

const STORAGE_KEY = 'arc.adminKeys';

function loadAddedKeys(): AdminKeyRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AdminKeyRecord[]) : [];
  } catch {
    return [];
  }
}

function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function formatLogTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function usageTone(percent: number): string {
  if (percent >= 90) return 'red';
  if (percent >= 70) return 'amber';
  return 'accent';
}

export function AdminPage({ onExit }: { onExit: () => void }) {
  const [status, setStatus] = useState<StatusFilter>('all');
  const [addedKeys, setAddedKeys] = useState<AdminKeyRecord[]>(loadAddedKeys);
  const [addOpen, setAddOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef<number | null>(null);
  const [promptView, setPromptView] = useState<{
    adminKey: AdminKeyRecord;
    userKeyId: string | null;
    userKeyName: string | null;
  } | null>(null);
  const [promptLogs, setPromptLogs] = useState<RequestLogRecord[]>([]);
  const [promptLoading, setPromptLoading] = useState(false);
  const [promptError, setPromptError] = useState('');
  const [logs, setLogs] = useState<RequestLogRecord[]>([]);
  const [logsLoading, setLogsLoading] = useState(true);
  const [logsError, setLogsError] = useState('');
  const [logAdminFilter, setLogAdminFilter] = useState('all');
  const [logUserFilter, setLogUserFilter] = useState('all');
  const [logStatus, setLogStatus] = useState<'all' | '200' | 'error'>('all');
  const [openLogId, setOpenLogId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      let serverKeys = await fetchAdminKeys();
      if (serverKeys.length === 0) {
        const cached = loadAddedKeys();
        if (cached.length > 0) {
          for (const record of cached) {
            try {
              await addAdminKey(record);
            } catch {
              /* Skip records the server refuses. */
            }
          }
          try {
            window.localStorage.removeItem(STORAGE_KEY);
          } catch {
            /* Ignore storage errors. */
          }
          serverKeys = await fetchAdminKeys();
        }
      }
      if (active) setAddedKeys(serverKeys);
    };
    load().catch(() => {
      /* Keep the cached list when the proxy server is not running. */
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLogsLoading(true);
    setLogsError('');
    setOpenLogId(null);
    fetchLogs({
      adminKeyId: logAdminFilter === 'all' ? undefined : logAdminFilter,
      keyId: logUserFilter === 'all' ? undefined : logUserFilter,
      limit: 300,
    })
      .then((list) => {
        if (active) setLogs(list);
      })
      .catch((error) => {
        if (!active) return;
        setLogs([]);
        setLogsError(error instanceof Error ? error.message : 'Could not load logs.');
      })
      .finally(() => {
        if (active) setLogsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [logAdminFilter, logUserFilter, addedKeys.length]);

  const pairedUserKeys = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of addedKeys) {
      for (const userKey of item.pairedUserKeys ?? []) {
        if (!map.has(userKey.id)) map.set(userKey.id, userKey.name);
      }
    }
    return Array.from(map, ([id, name]) => ({ id, name }));
  }, [addedKeys]);

  const shownLogs = useMemo(
    () =>
      logs.filter((log) =>
        logStatus === 'all' ? true : logStatus === '200' ? log.status === 200 : log.status !== 200,
      ),
    [logs, logStatus],
  );
  const logErrors = logs.filter((log) => log.status !== 200).length;
  const logLatencies = logs
    .map((log) => log.latencyMs)
    .filter((value) => value > 0)
    .sort((a, b) => a - b);
  const logMedian = logLatencies.length > 0 ? logLatencies[Math.floor(logLatencies.length / 2)] : 0;

  const handleLogAdminChange = (value: string) => {
    setLogAdminFilter(value);
    setLogUserFilter('all');
  };

  const showNotice = (message: string) => {
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 3000);
  };

  const rows = useMemo(
    () => adminApiLimits.filter((row) => status === 'all' || row.status === status),
    [status],
  );
  const successCount = adminApiLimits.filter((row) => row.status === 'SUCCESS').length;
  const pendingCount = adminApiLimits.length - successCount;

  const handleAdd = async (record: AdminKeyRecord) => {
    const saved = await addAdminKey(record);
    setAddedKeys((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
    setAddOpen(false);
    showNotice('API key verified and added.');
  };

  const handleCopy = async (record: AdminKeyRecord) => {
    const ok = await copyText(record.secret);
    showNotice(ok ? `${record.providerName} key copied.` : 'Could not copy the key.');
  };

  const handleRemove = async (record: AdminKeyRecord) => {
    try {
      await removeAdminKey(record.id);
      setAddedKeys((current) => current.filter((item) => item.id !== record.id));
      showNotice(`${record.providerName} key removed.`);
      fetchAdminKeys()
        .then((list) => setAddedKeys(list))
        .catch(() => {
          /* Keep the current list. */
        });
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Could not remove the key.');
    }
  };

  const openPrompts = async (record: AdminKeyRecord, userKeyId: string | null) => {
    const userKey = (record.pairedUserKeys ?? []).find((item) => item.id === userKeyId);
    setPromptView({ adminKey: record, userKeyId, userKeyName: userKey?.name ?? null });
    setPromptLogs([]);
    setPromptError('');
    setPromptLoading(true);
    try {
      const logs = await fetchLogs({ adminKeyId: record.id, keyId: userKeyId || undefined, limit: 100 });
      setPromptLogs(logs);
    } catch (error) {
      setPromptError(error instanceof Error ? error.message : 'Could not load prompts.');
    } finally {
      setPromptLoading(false);
    }
  };

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <Brand />
        <button type="button" className="btn-secondary admin-exit" onClick={onExit}>
          <ArrowLeft size={16} />
          Back to Arc AI Studio
        </button>
      </header>
      <div className="page admin-page">
        <header className="page-header">
          <div>
            <h1 className="page-title">Administrator</h1>
            <p className="page-subtitle">
              Review API usage across the workspace. Each row shows who owns the API and every API that
              owner manages.
            </p>
          </div>
          <div className="header-actions admin-header-actions">
            <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
              <Plus size={16} strokeWidth={2} />
              Add API key
            </button>
            <span className="panel-badge admin-role-badge">
              <ShieldCheck size={14} strokeWidth={1.9} />
              Admin access
            </span>
          </div>
        </header>

        <section className="panel admin-keys-panel">
          <div className="panel-head panel-head-wrap">
            <div>
              <h2 className="admin-table-title">Added API keys</h2>
              <p>
                {addedKeys.length === 0
                  ? 'Add a real API key. The system checks its type, validity, and usage limits before it is added.'
                  : `${addedKeys.length} verified ${addedKeys.length === 1 ? 'key' : 'keys'} in this browser.`}
                {notice && <span className="admin-notice"> {notice}</span>}
              </p>
            </div>
          </div>

          <div className="table-scroll">
            <table className="data-table admin-table admin-keys-table">
              <thead>
                <tr>
                  <th>API type</th>
                  <th>Key</th>
                  <th>Paired user key</th>
                  <th>Validity</th>
                  <th>Usage limits</th>
                  <th>Added</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {addedKeys.length === 0 && (
                  <tr>
                    <td colSpan={7} className="table-empty">
                      No API keys added yet.
                    </td>
                  </tr>
                )}
                {addedKeys.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="admin-key-type">
                        <span className="model-cell">
                          <span className="model-dot" aria-hidden="true" />
                          {item.providerName}
                        </span>
                        <span className="admin-key-sub">
                          {item.accountLabel
                            ? item.accountLabel
                            : item.modelCount > 0
                              ? `${item.modelCount} models available`
                              : 'Valid key'}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className="admin-key-mono">{item.keyMask}</span>
                    </td>
                    <td className="admin-paired-cell">
                      {(item.pairedUserKeys ?? []).length === 0 ? (
                        <span className="admin-key-sub admin-paired-empty">Not paired</span>
                      ) : (
                        <ul className="admin-paired-list">
                          {(item.pairedUserKeys ?? []).map((userKey) => (
                            <li key={userKey.id}>
                              <button
                                type="button"
                                className="admin-paired-link"
                                onClick={() => void openPrompts(item, userKey.id)}
                                title="View prompts sent with this user key"
                              >
                                <strong>{userKey.name}</strong>
                                <span className="admin-key-mono">{userKey.keyMask}</span>
                                <span>
                                  {formatNumber(userKey.requestCount)}{' '}
                                  {userKey.requestCount === 1 ? 'prompt' : 'prompts'}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td>
                      <span className="status-pill admin-status is-ok">
                        <CheckCircle2 size={12} />
                        Valid
                      </span>
                    </td>
                    <td className="admin-owned-cell">
                      <div className="admin-limits-cell">
                        <strong>{item.limits.summary}</strong>
                        <span>{item.limits.details.map((detail) => `${detail.label}: ${detail.value}`).join(' · ')}</span>
                      </div>
                    </td>
                    <td>
                      <span className="admin-key-date">{formatDate(item.checkedAt.slice(0, 10))}</span>
                    </td>
                    <td>
                      <div className="admin-row-actions">
                        <button
                          type="button"
                          className="icon-plain"
                          onClick={() => void openPrompts(item, null)}
                          aria-label={`View prompts sent through ${item.providerName} key`}
                          title="View prompts"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-plain"
                          onClick={() => void handleCopy(item)}
                          aria-label={`Copy ${item.providerName} key`}
                          title="Copy key"
                        >
                          <Copy size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-plain admin-remove"
                          onClick={() => void handleRemove(item)}
                          aria-label={`Remove ${item.providerName} key`}
                          title="Remove key"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel admin-logs-panel">
          <div className="panel-head panel-head-wrap">
            <div>
              <h2 className="admin-table-title">Request log</h2>
              <p>Prompts sent through user keys. Select a row to see the full prompt and reply.</p>
            </div>
            <div className="logs-filters">
              <div className="select-wrap">
                <select
                  className="select"
                  aria-label="Filter by admin key"
                  value={logAdminFilter}
                  onChange={(event) => handleLogAdminChange(event.target.value)}
                >
                  <option value="all">All admin keys</option>
                  {addedKeys.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.providerName} · {item.keyMask}
                    </option>
                  ))}
                </select>
              </div>
              <div className="select-wrap">
                <select
                  className="select"
                  aria-label="Filter by user key"
                  value={logUserFilter}
                  onChange={(event) => setLogUserFilter(event.target.value)}
                >
                  <option value="all">All user keys</option>
                  {pairedUserKeys.map((userKey) => (
                    <option key={userKey.id} value={userKey.id}>
                      {userKey.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="segmented" role="group" aria-label="Filter by status">
                {([
                  { id: 'all', label: 'All' },
                  { id: '200', label: '200 OK' },
                  { id: 'error', label: 'Errors' },
                ] as const).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`segment${logStatus === option.id ? ' is-active' : ''}`}
                    onClick={() => setLogStatus(option.id)}
                    aria-pressed={logStatus === option.id}
                  >
                    <span className="segment-dot" aria-hidden="true" />
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="stat-grid stat-grid-3 section-gap admin-log-stats">
            <div className="mini-stat">
              <span className="mini-stat-label">Requests shown</span>
              <span className="mini-stat-value">{formatNumber(logs.length)}</span>
              <span className="mini-stat-label">Stored by the proxy server</span>
            </div>
            <div className="mini-stat">
              <span className="mini-stat-label">Errors shown</span>
              <span className="mini-stat-value">{String(logErrors)}</span>
              <span className="mini-stat-label">Requests that did not return 200</span>
            </div>
            <div className="mini-stat">
              <span className="mini-stat-label">Median latency</span>
              <span className="mini-stat-value">{logMedian} ms</span>
              <span className="mini-stat-label">For the requests shown</span>
            </div>
          </div>

          {logsError && <div className="notice notice-info">{logsError}</div>}
          <div className="table-scroll">
            <table className="data-table admin-table logs-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>User key</th>
                  <th>Admin key</th>
                  <th>Model</th>
                  <th>Prompt</th>
                  <th>Status</th>
                  <th>Latency</th>
                  <th>Tokens</th>
                </tr>
              </thead>
              <tbody>
                {shownLogs.map((log) => {
                  const isOpen = openLogId === log.id;
                  const tokens = (log.promptTokens || 0) + (log.completionTokens || 0);
                  return (
                    <Fragment key={log.id}>
                      <tr
                        className="log-clickable"
                        onClick={() => setOpenLogId(isOpen ? null : log.id)}
                        aria-expanded={isOpen}
                      >
                        <td className="nowrap">{formatLogTime(log.at)}</td>
                        <td className="nowrap">
                          <strong>{log.keyName || 'Deleted user key'}</strong>
                          {log.keyMask && <span className="log-key-mask">{log.keyMask}</span>}
                        </td>
                        <td className="nowrap">
                          {log.adminProviderName || '—'}
                          {log.adminKeyMask && <span className="log-key-mask">{log.adminKeyMask}</span>}
                        </td>
                        <td className="nowrap">{log.model || '—'}</td>
                        <td className="log-prompt-cell">
                          <span title={log.prompt}>{log.prompt || '(empty prompt)'}</span>
                        </td>
                        <td>
                          <span className={`status-pill ${log.status === 200 ? 'is-ok' : 'is-warn'}`}>
                            {log.status === 200 ? (
                              <>
                                <CheckCircle2 size={12} /> 200
                              </>
                            ) : (
                              log.status
                            )}
                          </span>
                        </td>
                        <td className="nowrap">{log.latencyMs} ms</td>
                        <td>{formatNumber(tokens)}</td>
                      </tr>
                      {isOpen && (
                        <tr className="log-detail-row">
                          <td colSpan={8}>
                            <div className="log-detail-grid">
                              <div>
                                <span className="detail-label">Prompt</span>
                                <pre className="log-detail-text">{log.prompt || '(empty prompt)'}</pre>
                              </div>
                              <div>
                                <span className="detail-label">Reply</span>
                                <pre className="log-detail-text">
                                  {log.response || log.error || '(no reply stored)'}
                                </pre>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {!logsLoading && shownLogs.length === 0 && (
                  <tr>
                    <td colSpan={8} className="table-empty">
                      {logsError ? 'Logs are not available.' : 'No requests match this filter yet.'}
                    </td>
                  </tr>
                )}
                {logsLoading && (
                  <tr>
                    <td colSpan={8} className="table-empty">
                      Loading requests…
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel admin-panel">
          <div className="panel-head panel-head-wrap">
            <div>
              <h2 className="admin-table-title">API LIMITS</h2>
              <p>
                {adminApiLimits.length} APIs tracked · {formatNumber(successCount)} success ·{' '}
                {formatNumber(pendingCount)} pending
              </p>
            </div>
            <div className="segmented" role="group" aria-label="Filter by status">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'SUCCESS', label: 'Success' },
                  { id: 'PENDING', label: 'Pending' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`segment${status === option.id ? ' is-active' : ''}`}
                  onClick={() => setStatus(option.id)}
                  aria-pressed={status === option.id}
                >
                  <span className="segment-dot" aria-hidden="true" />
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="table-scroll">
            <table className="data-table admin-table">
              <thead>
                <tr>
                  <th>API</th>
                  <th>Current usage</th>
                  <th>API owner</th>
                  <th>APIs owned by this user</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row: AdminApiLimit) => {
                  const percent = row.limit > 0 ? Math.min(100, Math.round((row.usage / row.limit) * 100)) : 0;
                  return (
                    <tr key={row.id}>
                      <td>
                        <span className="model-cell">
                          <span className="model-dot" aria-hidden="true" />
                          {row.api}
                        </span>
                      </td>
                      <td>
                        <div className="admin-usage">
                          <div className="admin-usage-top">
                            <strong>{formatNumber(row.usage)}</strong>
                            <span>of {formatNumber(row.limit)} requests today</span>
                          </div>
                          <div className="share-cell">
                            <span className="share-track admin-share-track">
                              <span
                                className={`share-fill admin-share-fill tone-${usageTone(percent)}`}
                                style={{ width: `${percent}%` }}
                              />
                            </span>
                            <span className="share-value">{percent}%</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="admin-owner">
                          <span className="avatar admin-avatar" aria-hidden="true">
                            {initials(row.owner.name)}
                          </span>
                          <span className="admin-owner-text">
                            <strong>{row.owner.name}</strong>
                            <span>{row.owner.email}</span>
                          </span>
                        </span>
                      </td>
                      <td className="admin-owned-cell">
                        <ul className="api-chip-list" aria-label={`APIs owned by ${row.owner.name}`}>
                          {row.ownedApis.map((api) => (
                            <li className="api-chip" key={api}>
                              {api}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td>
                        <span
                          className={`status-pill admin-status ${
                            row.status === 'SUCCESS' ? 'is-ok' : 'is-warn'
                          }`}
                        >
                          {row.status === 'SUCCESS' ? (
                            <CheckCircle2 size={12} />
                          ) : (
                            <Clock size={12} />
                          )}
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="table-empty">
                      No APIs with this status.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {addOpen && (
        <AdminAddKeyModal
          existingSecrets={addedKeys.map((item) => item.secret)}
          onClose={() => setAddOpen(false)}
          onAdd={handleAdd}
        />
      )}

      {promptView && (
        <Modal
          title="Prompts sent through this key"
          subtitle={`${promptView.adminKey.providerName} · ${promptView.adminKey.keyMask}${
            promptView.userKeyId
              ? ` · user key: ${promptView.userKeyName || 'Unknown'}`
              : ' · all paired user keys'
          }`}
          onClose={() => setPromptView(null)}
          size="lg"
          footer={
            <button type="button" className="btn btn-primary" onClick={() => setPromptView(null)}>
              Close
            </button>
          }
        >
          {promptError && <div className="notice notice-info">{promptError}</div>}
          {promptLoading && <p className="modal-note">Loading prompts…</p>}
          {!promptLoading && !promptError && promptLogs.length === 0 && (
            <p className="modal-note">No prompts have been sent through this key yet.</p>
          )}
          <div className="admin-prompt-list">
            {promptLogs.map((log) => (
              <article className="admin-prompt-item" key={log.id}>
                <header>
                  <strong>{log.keyName || 'Deleted user key'}</strong>
                  {log.keyMask && <span className="admin-key-mono">{log.keyMask}</span>}
                  <span className="admin-key-date">{new Date(log.at).toLocaleString()}</span>
                  <span className={`status-pill ${log.status === 200 ? 'is-ok' : 'is-warn'}`}>
                    {log.status}
                  </span>
                </header>
                <div className="admin-prompt-block">
                  <span className="detail-label">Prompt</span>
                  <pre className="log-detail-text">{log.prompt || '(empty prompt)'}</pre>
                </div>
                <div className="admin-prompt-block">
                  <span className="detail-label">Reply</span>
                  <pre className="log-detail-text">{log.response || log.error || '(no reply stored)'}</pre>
                </div>
              </article>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
