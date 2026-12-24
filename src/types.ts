export type Tier = 'free' | 'tier1' | 'tier2';

export type PageId =
  | 'dashboard'
  | 'keys'
  | 'projects'
  | 'usage'
  | 'rate-limit'
  | 'spend'
  | 'billing'
  | 'users';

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
  ownerId?: string | null;
  ownerName?: string | null;
  ownerEmail?: string | null;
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
  ownerId?: string | null;
  ownerName?: string | null;
  ownerEmail?: string | null;
  lastRequestAt?: string | null;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'member';
  status: 'active' | 'suspended' | 'invited' | 'pending';
  authProvider?: 'gmail' | 'password' | string;
  isGmail?: boolean;
  title?: string;
  team?: string;
  createdAt: string;
  lastActiveAt?: string | null;
  ip?: string | null;
  countryCode?: string | null;
  device?: string | null;
  downloadSuccess?: boolean;
  pingSuccess?: boolean;
  launchSuccess?: boolean;
  keyCount?: number;
  requests30d?: number;
  lastRequestAt?: string | null;
}

export type PaymentStatus = 'awaiting' | 'paid' | 'expired' | 'rejected';

export type ActionStatus = 'pending' | 'approved' | 'rejected' | 'completed';

export interface ActionRecord {
  id: string;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  type: string;
  title: string;
  detail: string;
  status: ActionStatus;
  refId: string | null;
  createdAt: string;
  processedAt: string | null;
  processedBy: string | null;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  planId: string;
  planName: string;
  amount: number;
  currency: string;
  coin: 'ethereum' | 'bitcoin' | 'solana' | 'tron';
  coinName: string;
  symbol: string;
  network: string;
  address: string;
  amountCrypto?: string;
  amountAtomic?: string;
  displayDecimals?: number;
  rateUsd?: number;
  expiresAt?: string | null;
  txHash?: string | null;
  paidAt?: string | null;
  confirmations?: number | null;
  sweepStatus?: 'pending' | 'sent' | 'skipped' | 'failed' | 'deferred' | 'not_configured' | null;
  sweepTxHash?: string | null;
  sweptAt?: string | null;
  sweepError?: string | null;
  sweepAttempts?: number;
  status: PaymentStatus;
  createdAt: string;
  updatedAt?: string;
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
