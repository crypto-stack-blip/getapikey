export type Tier = 'free' | 'tier1' | 'tier2';

export type PageId =
  | 'keys'
  | 'projects'
  | 'usage'
  | 'rate-limit'
  | 'spend'
  | 'billing';

export type AdminStatus = 'SUCCESS' | 'PENDING';

export type ProviderId = 'gemini' | 'openai' | 'anthropic' | 'openrouter' | 'groq' | 'xai';

export interface LimitDetail {
  label: string;
  value: string;
}

export interface LimitAssessment {
  reported: boolean;
  summary: string;
  details: LimitDetail[];
}

export interface PairedUserKey {
  id: string;
  name: string;
  keyMask: string;
  created: string;
  requestCount: number;
  lastRequestAt: string | null;
}

export interface AdminKeyRecord {
  id: string;
  provider: ProviderId;
  providerName: string;
  secret: string;
  keyMask: string;
  accountLabel?: string;
  modelCount: number;
  models: string[];
  limits: LimitAssessment;
  checkedAt: string;
  status: AdminStatus;
  pairedUserKeys?: PairedUserKey[];
}

export interface RequestLogRecord {
  id: string;
  at: string;
  keyId: string | null;
  keyName: string | null;
  keyMask?: string | null;
  adminKeyId?: string | null;
  adminKeyMask?: string | null;
  adminProviderName?: string | null;
  provider: string | null;
  providerName: string | null;
  model: string | null;
  prompt: string;
  response: string;
  status: number;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  error?: string;
}

export interface AdminApiLimit {
  id: string;
  api: string;
  usage: number;
  limit: number;
  owner: { name: string; email: string };
  ownedApis: string[];
  status: AdminStatus;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  tier: Tier;
  created: string;
  imported: boolean;
  spend: number;
}

export interface ApiKey {
  id: string;
  name: string;
  secret: string;
  projectId: string;
  created: string;
  requests30d: number;
  spend: number;
  provider?: string | null;
  providerName?: string | null;
  model?: string | null;
  providerKeyId?: string | null;
}

export type DetailView = 'spend' | 'usage';

export type ModalState =
  | { type: 'create' }
  | { type: 'reveal'; keyId: string }
  | { type: 'rename'; keyId: string }
  | { type: 'delete'; keyId: string }
  | { type: 'import' }
  | { type: 'quickstart' }
  | { type: 'detail'; keyId: string; view: DetailView }
  | { type: 'search' }
  | null;
