import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Eye,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Search,
  Trash2,
  UserCog,
} from 'lucide-react';
import type { User } from '../types';
import {
  bulkUsers,
  deleteUser,
  fetchApiKeys,
  fetchUsers,
  updateUser,
} from '../lib/proxyApi';
import { formatDate, formatNumber } from '../utils';
import { Modal } from './Modals';

const PAGE_SIZES = [10, 25, 50, 100];

const REGION_NAMES = new Intl.DisplayNames(['en'], { type: 'region' });

function countryFor(value?: string | null): { name: string; code: string } | null {
  const code = String(value || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === 'XX' || code === 'T1') return null;
  const name = REGION_NAMES.of(code);
  if (!name || name === code) return null;
  return { name, code: code.toLowerCase() };
}

function displayIp(value?: string | null): string {
  const first = String(value || '').split(',')[0].trim();
  const normalized = first.startsWith('::ffff:') ? first.slice(7) : first;
  return normalized || '—';
}

function statusTone(status: string): string {
  if (status === 'active') return 'is-ok';
  if (status === 'suspended' || status === 'pending') return 'is-warn';
  return '';
}

function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function UsersPage({
  currentUser,
  onToast,
  onViewUser,
}: {
  currentUser: any;
  onToast: (m: string) => void;
  onViewUser?: (user: any) => void;
}) {
  const [q, setQ] = useState('');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('lastActive');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [data, setData] = useState<any>(null);
  const [userKeys, setUserKeys] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editUser, setEditUser] = useState<User | null>(null);
  const [rowMenu, setRowMenu] = useState<{ id: string; top: number; left: number } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await fetchUsers({ q, role, status, sort, page, pageSize });
      setData(result);
      setSelected(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load users.');
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, role, status, sort, page, pageSize]);

  useEffect(() => {
    fetchApiKeys()
      .then((list) => setUserKeys(Array.isArray(list) ? list : []))
      .catch(() => setUserKeys([]));
  }, []);

  useEffect(() => {
    if (!rowMenu) return;
    const close = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuRef.current && menuRef.current.contains(t)) return;
      setRowMenu(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [rowMenu]);

  const users: User[] = data?.users ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const summary = data?.summary;

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === users.length && users.length > 0) {
      setSelected(new Set());
    } else {
      setSelected(new Set(users.map((u) => u.id)));
    }
  };

  const handleBulk = async (action: string) => {
    if (selected.size === 0) return;
    try {
      const result = await bulkUsers(Array.from(selected), action);
      onToast(`${result.updated.length} user${result.updated.length === 1 ? '' : 's'} updated.`);
      if (result.skipped.length > 0) {
        onToast(result.skipped.map((s) => s.reason).join(' '));
      }
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Bulk action failed.');
    }
  };

  const handleQuickStatus = async (id: string, nextStatus: 'active' | 'suspended') => {
    try {
      await updateUser(id, { status: nextStatus });
      onToast(nextStatus === 'active' ? 'User approved.' : 'User suspended.');
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update user.');
    }
  };

  const handleRejectSignup = async (user: User) => {
    if (!window.confirm(`Reject and remove the Gmail sign-up for ${user.email}?`)) return;
    try {
      await deleteUser(user.id);
      onToast('Sign-up rejected.');
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not reject the sign-up.');
    }
  };

  const handleUpdate = async (id: string, input: any) => {
    try {
      await updateUser(id, input);
      onToast('User updated.');
      setEditUser(null);
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update user.');
    }
  };

  return (
    <div className="page users-page">
      <header className="page-header">
        <div>
          <h1 className="page-title">Users</h1>
          <p className="page-subtitle">
            Manage workspace members, approve Gmail sign-ups, and act on many users at once.
          </p>
        </div>
        <div className="header-actions">
          <span className="page-subtitle" style={{ margin: 0 }}>
            New users sign up with Gmail and can access the site immediately.
          </span>
        </div>
      </header>

      {summary && (
        <div className="stat-grid stat-grid-3 section-gap">
          <div className="mini-stat">
            <span className="mini-stat-label">Total users</span>
            <span className="mini-stat-value">{formatNumber(summary.total)}</span>
            <span className="mini-stat-label">{summary.admins} admins · {summary.members} members</span>
          </div>
          <div className="mini-stat">
            <span className="mini-stat-label">Active</span>
            <span className="mini-stat-value">{formatNumber(summary.active)}</span>
            <span className="mini-stat-label">Signed in recently</span>
          </div>
          <div className="mini-stat">
            <span className="mini-stat-label">Pending / Suspended</span>
            <span className="mini-stat-value">{formatNumber((summary.pending ?? 0) + summary.suspended)}</span>
            <span className="mini-stat-label">{summary.pending ?? 0} pending · {summary.suspended} suspended</span>
          </div>
        </div>
      )}

      <div className="toolbar users-toolbar">
        <div className="search-input-wrap users-search">
          <Search size={16} strokeWidth={1.8} aria-hidden="true" />
          <input
            type="text"
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            placeholder="Search by name, email, title, team…"
            aria-label="Search users"
          />
        </div>

        <div className="filter-by">
          <div className="select-wrap">
            <select className="select" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
              <option value="all">All roles</option>
              <option value="admin">Admins</option>
              <option value="member">Members</option>
            </select>
            <ChevronDown size={16} strokeWidth={1.9} aria-hidden="true" />
          </div>
        </div>

        <div className="filter-by">
          <div className="select-wrap">
            <select className="select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="invited">Invited</option>
              <option value="pending">Pending approval</option>
              <option value="suspended">Suspended</option>
            </select>
            <ChevronDown size={16} strokeWidth={1.9} aria-hidden="true" />
          </div>
        </div>

        <div className="filter-by">
          <div className="select-wrap">
            <select className="select" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>
              <option value="lastActive">Last active</option>
              <option value="name">Name</option>
              <option value="newest">Newest</option>
              <option value="requests">Most requests</option>
            </select>
            <ChevronDown size={16} strokeWidth={1.9} aria-hidden="true" />
          </div>
        </div>

        <div className="filter-by">
          <div className="select-wrap">
            <select className="select" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
              {PAGE_SIZES.map((s) => (
                <option key={s} value={s}>{s} per page</option>
              ))}
            </select>
            <ChevronDown size={16} strokeWidth={1.9} aria-hidden="true" />
          </div>
        </div>
      </div>

      {selected.size > 0 && (
        <div className="bulk-bar">
          <span className="bulk-count">{selected.size} selected</span>
          <div className="bulk-actions">
            <button type="button" className="btn btn-ghost" onClick={() => handleBulk('activate')}>Activate</button>
            <button type="button" className="btn btn-ghost" onClick={() => handleBulk('suspend')}>Suspend</button>
            <button type="button" className="btn btn-ghost" onClick={() => handleBulk('make_member')}>Make member</button>
            <button type="button" className="btn btn-ghost" onClick={() => setSelected(new Set())}>Clear</button>
          </div>
        </div>
      )}

      {error && <div className="notice notice-info">{error}</div>}

      <div className="table-scroll">
        <table className="data-table users-table">
          <thead>
            <tr>
              <th className="checkbox-col">
                <input
                  type="checkbox"
                  checked={users.length > 0 && selected.size === users.length}
                  onChange={toggleAll}
                  aria-label="Select all users on this page"
                />
              </th>
              <th>No.</th>
              <th>User</th>
              <th>Status</th>
              <th>IP</th>
              <th>Country</th>
              <th>Device</th>
              <th>Requests (30d)</th>
              <th>Key count</th>
              <th>Keys used</th>
              <th>Last active</th>
              <th>Success</th>
              <th aria-label="Edit" />
              <th aria-label="View" />
              <th aria-label="Delete" />
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={15} className="table-empty">Loading users…</td>
              </tr>
            )}
            {!loading && users.length === 0 && (
              <tr>
                <td colSpan={15} className="table-empty">No users match these filters.</td>
              </tr>
            )}
            {!loading &&
              users.map((user, index) => {
                const isSelf = user.id === currentUser?.id;
                const country = countryFor(user.countryCode);
                return (
                  <tr key={user.id} className={selected.has(user.id) ? 'is-selected' : ''}>
                    <td className="checkbox-col">
                      <input
                        type="checkbox"
                        checked={selected.has(user.id)}
                        onChange={() => toggleSelect(user.id)}
                        disabled={isSelf}
                        aria-label={`Select ${user.name}`}
                      />
                    </td>
                    <td>{index + 1 + (page - 1) * pageSize}</td>
                    <td>
                      <div className="user-cell">
                        <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
                        <div className="user-cell-text">
                          <strong>{user.name}</strong>
                          <span>
                            {user.email}
                            {user.isGmail && <span className="gmail-badge">Gmail</span>}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`status-pill ${statusTone(user.status)}`}>
                        {user.status === 'active' && <CheckCircle2 size={12} />}
                        {user.status}
                      </span>
                      {user.status === 'pending' && (
                        <div className="pending-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void handleQuickStatus(user.id, 'active')}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => void handleRejectSignup(user)}
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="admin-key-mono">{displayIp(user.ip)}</td>
                    <td>
                      {country ? (
                        <span className="country-cell">
                          <img
                            className="country-flag"
                            src={`https://flagcdn.com/20x15/${country.code}.png`}
                            alt=""
                            aria-hidden="true"
                            onError={(event) => { event.currentTarget.style.display = 'none'; }}
                          />
                          {country.name}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{user.device || '—'}</td>
                    <td>{formatNumber(user.requests30d ?? 0)}</td>
                    <td>{formatNumber(user.keyCount ?? 0)}</td>
                    <td className="keys-used-cell">
                      {(() => {
                        const keys = userKeys.filter((k) => k.ownerId === user.id);
                        if (keys.length === 0) return '—';
                        return (
                          <div className="keys-used-list">
                            {keys.map((k, i) => {
                              const value = String(k.secret || k.keyMask || k.name || '');
                              const masked = value.length <= 12 ? value : `${value.slice(0, 6)}...${value.slice(-4)}`;
                              return (
                                <span key={k.id ?? i} className="keys-used-item admin-key-mono" title={k.name || masked}>
                                  {masked}
                                </span>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="nowrap">
                      {user.lastActiveAt ? formatDate(user.lastActiveAt.slice(0, 10)) : '—'}
                    </td>
                    <td>{user.launchSuccess ? 'SUCCESS' : '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="icon-plain"
                        onClick={() => setEditUser(user)}
                        aria-label={`Edit ${user.name}`}
                        title="Edit"
                      >
                        <Pencil size={16} />
                      </button>
                    </td>
                    <td>
                      {onViewUser && (
                        <button
                          type="button"
                          className="icon-plain"
                          onClick={() => onViewUser(user)}
                          aria-label={`View ${user.name}`}
                          title="View"
                        >
                          <Eye size={16} />
                        </button>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="icon-plain"
                        onClick={() => {
                          if (isSelf) return;
                          if (window.confirm(`Delete ${user.name}?`)) {
                            deleteUser(user.id)
                              .then(() => { onToast('User deleted.'); void load(); })
                              .catch((err) => onToast(err instanceof Error ? err.message : 'Could not delete user.'));
                          }
                        }}
                        disabled={isSelf}
                        aria-label={`Delete ${user.name}`}
                        title="Delete"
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

      <div className="pagination">
        <span className="pagination-info">
          {total === 0 ? 'No users' : `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${formatNumber(total)}`}
        </span>
        <div className="pagination-controls">
          <button
            type="button"
            className="icon-plain"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
          >
            <ChevronLeft size={18} />
          </button>
          <span className="pagination-page">Page {page} of {totalPages}</span>
          <button
            type="button"
            className="icon-plain"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            aria-label="Next page"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {editUser && (
        <EditUserModal
          user={editUser}
          isSelf={editUser.id === currentUser?.id}
          onClose={() => setEditUser(null)}
          onSave={(input) => handleUpdate(editUser.id, input)}
        />
      )}

      {rowMenu && (
        <div
          ref={menuRef}
          className="row-menu"
          style={{ top: rowMenu.top, left: rowMenu.left }}
        >
          {(() => {
            const u = users.find((x) => x.id === rowMenu.id);
            if (!u) return null;
            return (
              <>
                <div className="row-menu-caption">
                  <span className="row-menu-name">{u.name}</span>
                  <span className="row-menu-project">{u.email}</span>
                </div>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => { setRowMenu(null); setEditUser(u); }}
                >
                  <UserCog size={15} /> Edit details
                </button>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => { setRowMenu(null); void (u.status === 'suspended' ? updateUser(u.id, { status: 'active' }) : updateUser(u.id, { status: 'suspended' })).then(() => { onToast('Status updated.'); void load(); }); }}
                  disabled={u.id === currentUser?.id}
                >
                  {u.status === 'suspended' ? <CheckCircle2 size={15} /> : <Trash2 size={15} />}
                  {u.status === 'suspended' ? 'Activate' : 'Suspend'}
                </button>
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
}

function EditUserModal({ user, isSelf, onClose, onSave }: { user: User; isSelf: boolean; onClose: () => void; onSave: (input: any) => void }) {
  const [name, setName] = useState(user.name);
  const [role, setRole] = useState(user.role);
  const [status, setStatus] = useState(user.status);
  const [title, setTitle] = useState(user.title || '');
  const [team, setTeam] = useState(user.team || '');
  const [launchSuccess, setLaunchSuccess] = useState(user.launchSuccess === true);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      name: name.trim(),
      role,
      status,
      title: title.trim(),
      team: team.trim(),
      launchSuccess,
    });
  };

  return (
    <Modal title={`Edit ${user.name}`} onClose={onClose} size="md"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="edit-user-form" className="btn btn-primary">Save changes</button>
        </>
      }
    >
      <form id="edit-user-form" className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="eu-name">Full name</label>
          <input id="eu-name" className="text-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor="eu-role">Role</label>
          <div className="select-wrap select-wrap-block">
            <select id="eu-role" className="select select-block" value={role} onChange={(e) => setRole(e.target.value as any)} disabled={isSelf || user.role === 'admin'}>
              <option value="member">Member</option>
              {user.role === 'admin' && <option value="admin">Admin (managed by server)</option>}
            </select>
            <ChevronDown size={16} strokeWidth={1.9} aria-hidden="true" />
          </div>
        </div>
        <div className="field">
          <label htmlFor="eu-status">Status</label>
          <div className="select-wrap select-wrap-block">
            <select id="eu-status" className="select select-block" value={status} onChange={(e) => setStatus(e.target.value as any)} disabled={isSelf}>
              <option value="active">Active</option>
              <option value="invited">Invited</option>
              <option value="suspended">Suspended</option>
            </select>
            <ChevronDown size={16} strokeWidth={1.9} aria-hidden="true" />
          </div>
        </div>
        <div className="field">
          <label htmlFor="eu-title">Title</label>
          <input id="eu-title" className="text-input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="eu-team">Team</label>
          <input id="eu-team" className="text-input" value={team} onChange={(e) => setTeam(e.target.value)} />
        </div>
        <div className="field">
          <label>Success status</label>
          <label className="import-row" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={launchSuccess} onChange={(e) => setLaunchSuccess(e.target.checked)} className="sr-only" />
            <span className={`checkbox${launchSuccess ? ' is-checked' : ''}`} aria-hidden="true">
              {launchSuccess && <Check size={14} strokeWidth={2.4} />}
            </span>
            <span>Success</span>
          </label>
        </div>
        {isSelf && <p className="field-hint">You cannot change your own role or status.</p>}
      </form>
    </Modal>
  );
}
