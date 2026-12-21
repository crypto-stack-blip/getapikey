import type { AdminKeyRecord, ApiKey, RequestLogRecord } from '../types';

interface ApiErrorShape {
  error?: { message?: string } | string;
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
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

export async function createApiKey(name: string, projectId: string): Promise<ApiKey> {
  const data = await call<{ key: ApiKey }>('/api/keys', jsonInit('POST', { name, projectId }));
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
