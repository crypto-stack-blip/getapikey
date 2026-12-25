import type { ActionRecord, ActionStatus, AdminKeyRecord, ApiKey, PaymentRecord, PaymentStatus, RequestLogRecord, User } from '../types';
import type { CryptoMethod } from '../payments';

interface ApiErrorShape {
  error?: { message?: string } | string;
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { credentials: 'include', ...init });
  } catch {
    throw new Error('Cannot reach the proxy server. Start it with "npm run server" and try again.');
  }
  const raw = await res.text();
  let data: unknown = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const error = (data as ApiErrorShape | null)?.error;
    const message = typeof error === 'string' ? error : error?.message;
    throw new Error(message || `The server returned ${res.status}.`);
  }
  return data as T;
}

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

/* User keys (OpenAI-compatible proxy keys) */

export async function fetchApiKeys(): Promise<ApiKey[]> {
  const data = await call<{ keys: ApiKey[] }>('/api/keys');
  return data.keys;
}

export async function createApiKey(name: string, projectId: string, adminKeyId?: string): Promise<ApiKey> {
  const body: Record<string, unknown> = { name, projectId };
  if (adminKeyId) body.adminKeyId = adminKeyId;
  const data = await call<{ key: ApiKey }>('/api/keys', jsonInit('POST', body));
  return data.key;
}

export async function linkApiKey(id: string, adminKeyId: string | null): Promise<ApiKey> {
  const data = await call<{ key: ApiKey }>(`/api/keys/${encodeURIComponent(id)}`, jsonInit('PATCH', { adminKeyId }));
  return data.key;
}

export async function renameApiKey(id: string, name: string): Promise<ApiKey> {
  const data = await call<{ key: ApiKey }>(`/api/keys/${encodeURIComponent(id)}`, jsonInit('PATCH', { name }));
  return data.key;
}

export async function deleteApiKey(id: string): Promise<void> {
  await call<{ removed: string }>(`/api/keys/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/* Admin provider keys */

const VISITOR_ID_KEY = 'dil.visitorId';
const VISITOR_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;

/* One stable ID per browser, so guests and signed-in users are counted as visitors. */
function getVisitorId(): string {
  try {
    const stored = window.localStorage.getItem(VISITOR_ID_KEY);
    if (stored && VISITOR_ID_PATTERN.test(stored)) return stored;
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(VISITOR_ID_KEY, created);
    return created;
  } catch {
    return '';
  }
}

export async function trackVisitor(): Promise<void> {
  const visitorId = getVisitorId();
  await call<{ ok: boolean }>('/api/visitors/track', jsonInit('POST', visitorId ? { visitorId } : {}));
}

export async function fetchAdminVisitorCount(): Promise<number> {
  const data = await call<{ total: number }>('/api/admin/visitors');
  return Number(data.total) || 0;
}

export async function fetchAdminKeys(): Promise<AdminKeyRecord[]> {
  const data = await call<{ keys: AdminKeyRecord[] }>('/api/admin/keys');
  return data.keys;
}

export async function addAdminKey(record: AdminKeyRecord): Promise<AdminKeyRecord> {
  const data = await call<{ key: AdminKeyRecord }>('/api/admin/keys', jsonInit('POST', record));
  return data.key;
}

export async function removeAdminKey(id: string): Promise<void> {
  await call<{ removed: string }>(`/api/admin/keys/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/* Admin CMD commands */

export interface CmdCommand {
  id: string;
  command: string;
  os?: 'windows' | 'mac' | string;
  createdAt: string;
}

export interface CmdAccess {
  allowAll: boolean;
  userIds: string[];
}

export interface CmdCommandsResult {
  commands: CmdCommand[];
  access: CmdAccess;
}

const EMPTY_CMD_ACCESS: CmdAccess = { allowAll: false, userIds: [] };

export async function fetchCmdCommands(): Promise<CmdCommandsResult> {
  const data = await call<Partial<CmdCommandsResult>>('/api/admin/commands');
  return {
    commands: Array.isArray(data?.commands) ? data.commands : [],
    access: data?.access && typeof data.access === 'object'
      ? { allowAll: data.access.allowAll === true, userIds: Array.isArray(data.access.userIds) ? data.access.userIds : [] }
      : EMPTY_CMD_ACCESS,
  };
}

export async function addCmdCommand(command: string, os: 'windows' | 'mac'): Promise<CmdCommand> {
  const data = await call<{ command: CmdCommand }>('/api/admin/commands', jsonInit('POST', { command, os }));
  return data.command;
}

export async function removeCmdCommand(id: string): Promise<void> {
  await call<{ removed: string }>(`/api/admin/commands/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function setCmdAccessAll(allowAll: boolean): Promise<CmdAccess> {
  const data = await call<{ access: CmdAccess }>('/api/admin/commands/access', jsonInit('POST', { allowAll }));
  return data.access;
}

export async function setCmdUserAccess(userId: string, allowed: boolean): Promise<CmdAccess> {
  const data = await call<{ access: CmdAccess }>('/api/admin/commands/access', jsonInit('POST', { userId, allowed }));
  return data.access;
}

/* Admin uploads */

export interface UploadedFile {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  downloadUrl: string;
  createdAt: string;
}

export async function fetchUploads(): Promise<UploadedFile[]> {
  const data = await call<{ uploads: UploadedFile[] }>('/api/admin/uploads');
  return data.uploads;
}

export async function uploadFile(file: File): Promise<UploadedFile> {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
  const result = await call<{ upload: UploadedFile }>('/api/admin/uploads', jsonInit('POST', {
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    data,
  }));
  return result.upload;
}

export async function removeUpload(id: string): Promise<void> {
  await call<{ removed: string }>(`/api/admin/uploads/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/* Request logs */

export async function fetchLogs(params: { keyId?: string; adminKeyId?: string; limit?: number } = {}): Promise<RequestLogRecord[]> {
  const query = new URLSearchParams();
  if (params.keyId) query.set('keyId', params.keyId);
  if (params.adminKeyId) query.set('adminKeyId', params.adminKeyId);
  if (params.limit) query.set('limit', String(params.limit));
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const data = await call<{ logs: RequestLogRecord[] }>(`/api/logs${suffix}`);
  return data.logs;
}

/* ------------------------------------------------------------------ */
/* Auth                                                               */
/* ------------------------------------------------------------------ */

export async function login(email: string, password: string): Promise<User> {
  const data = await call<{ user: User }>('/api/auth/login', jsonInit('POST', { email, password }));
  return data.user;
}

export async function logout(): Promise<void> {
  await call<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export async function fetchMe(): Promise<User> {
  const data = await call<{ user: User }>('/api/auth/me');
  return data.user;
}

/* ------------------------------------------------------------------ */
/* Users (admin)                                                       */
/* ------------------------------------------------------------------ */

export interface FetchUsersParams {
  q?: string;
  role?: string;
  status?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
}

export interface FetchUsersResult {
  users: User[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: {
    total: number;
    active: number;
    invited: number;
    suspended: number;
    admins: number;
    members: number;
  };
}

export async function fetchUsers(params: FetchUsersParams = {}): Promise<FetchUsersResult> {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.role && params.role !== 'all') query.set('role', params.role);
  if (params.status && params.status !== 'all') query.set('status', params.status);
  if (params.sort) query.set('sort', params.sort);
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const data = await call<FetchUsersResult>(`/api/users${suffix}`);
  return data;
}

export async function createUser(input: {
  name: string;
  email: string;
  role?: string;
  title?: string;
  team?: string;
}): Promise<{ user: User; temporaryPassword: string }> {
  const data = await call<{ user: User; temporaryPassword: string }>('/api/users', jsonInit('POST', input));
  return data;
}

export async function updateUser(id: string, input: Partial<User>): Promise<User> {
  const data = await call<{ user: User }>(`/api/users/${encodeURIComponent(id)}`, jsonInit('PATCH', input));
  return data.user;
}

export async function bulkUsers(ids: string[], action: string): Promise<{
  updated: User[];
  skipped: { id: string; reason: string }[];
  summary: FetchUsersResult['summary'];
}> {
  const data = await call('/api/users/bulk', jsonInit('POST', { ids, action }));
  return data as any;
}

export async function deleteUser(id: string): Promise<void> {
  await call<{ removed: string }>(`/api/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchUserKeysForOwner(ownerId: string): Promise<ApiKey[]> {
  const all = await call<{ keys: ApiKey[] }>('/api/keys');
  // server already filters by actor; for admin returns all. Filter client-side.
  return all.keys.filter((k) => k.ownerId === ownerId);
}

/* Payments */
export async function fetchPayments(): Promise<PaymentRecord[]> {
  const data = await call<{ payments: PaymentRecord[] }>('/api/payments');
  return data.payments;
}

export async function fetchPaymentMethods(): Promise<CryptoMethod[]> {
  const data = await call<{ methods: CryptoMethod[] }>('/api/payments/methods');
  return data.methods;
}

export async function createPayment(input: {
  planId: string;
  coin: string;
  address: string;
}): Promise<PaymentRecord> {
  const data = await call<{ payment: PaymentRecord }>('/api/payments', jsonInit('POST', input));
  return data.payment;
}

export async function verifyPayment(id: string): Promise<PaymentRecord> {
  const data = await call<{ payment: PaymentRecord }>(
    `/api/payments/${encodeURIComponent(id)}/verify`,
    { method: 'POST' },
  );
  return data.payment;
}

export async function fetchAdminPayments(): Promise<PaymentRecord[]> {
  const data = await call<{ payments: PaymentRecord[] }>('/api/admin/payments');
  return data.payments;
}

export async function updateAdminPayment(id: string, status: PaymentStatus): Promise<PaymentRecord> {
  const data = await call<{ payment: PaymentRecord }>(
    `/api/admin/payments/${encodeURIComponent(id)}`,
    jsonInit('PATCH', { status }),
  );
  return data.payment;
}

/* Admin payment wallet */
export interface WalletAddressView {
  address: string;
  path: string | null;
  balanceAtomic: string | null;
  balanceDisplay: string | null;
  error: string | null;
}

export interface WalletCoinView {
  id: string;
  name: string;
  symbol: string;
  network: string;
  decimals: number;
  treasury: string | null;
  treasuryEnv: string;
  addresses: WalletAddressView[];
}

export interface AdminWalletView {
  configured: boolean;
  source: 'seed' | 'static';
  error: string | null;
  autoSweep: boolean;
  coins: WalletCoinView[];
}

export interface WalletSweepResult {
  address: string;
  txHash?: string;
  skipped?: boolean;
  reason?: string;
  error?: string;
}

export async function fetchAdminWallet(): Promise<AdminWalletView> {
  const data = await call<{ wallet: AdminWalletView }>('/api/admin/wallet');
  return data.wallet;
}

export async function sweepAdminWallet(coin: string): Promise<WalletSweepResult[]> {
  const data = await call<{ results: WalletSweepResult[] }>(
    '/api/admin/wallet/sweep',
    jsonInit('POST', { coin }),
  );
  return data.results;
}

/* Admin user actions */
export async function fetchAdminActions(params: { status?: string; userId?: string } = {}): Promise<ActionRecord[]> {
  const query = new URLSearchParams();
  if (params.status && params.status !== 'all') query.set('status', params.status);
  if (params.userId) query.set('userId', params.userId);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const data = await call<{ actions: ActionRecord[] }>(`/api/admin/actions${suffix}`);
  return data.actions;
}

export async function processAdminAction(id: string, status: ActionStatus): Promise<ActionRecord> {
  const data = await call<{ action: ActionRecord }>(
    `/api/admin/actions/${encodeURIComponent(id)}`,
    jsonInit('PATCH', { status }),
  );
  return data.action;
}
