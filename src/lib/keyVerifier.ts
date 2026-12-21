import type { LimitAssessment, LimitDetail, ProviderId } from '../types';

export interface ProviderInfo {
  id: ProviderId;
  name: string;
}

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  gemini: { id: 'gemini', name: 'Google Gemini API' },
  openai: { id: 'openai', name: 'OpenAI API' },
  anthropic: { id: 'anthropic', name: 'Anthropic Claude API' },
  openrouter: { id: 'openrouter', name: 'OpenRouter API' },
  groq: { id: 'groq', name: 'Groq API' },
  xai: { id: 'xai', name: 'xAI API' },
};

export const SUPPORTED_TYPES =
  'Google Gemini (starts with AIza or AQ.), OpenAI (sk-), Anthropic (sk-ant-), OpenRouter (sk-or-), Groq (gsk_) and xAI (xai-).';

export interface KeyCheckResult {
  provider: ProviderInfo;
  keyMask: string;
  accountLabel?: string;
  modelCount: number;
  models: string[];
  limits: LimitAssessment;
  checkedAt: string;
}

export type KeyCheckErrorKind = 'unknown-type' | 'invalid' | 'blocked' | 'network';

export class KeyCheckError extends Error {
  kind: KeyCheckErrorKind;

  constructor(kind: KeyCheckErrorKind, message: string) {
    super(message);
    this.name = 'KeyCheckError';
    this.kind = kind;
  }
}

const DETECTORS: { id: ProviderId; test: (key: string) => boolean }[] = [
  { id: 'anthropic', test: (key) => /^sk-ant-[A-Za-z0-9_-]{8,}$/.test(key) },
  { id: 'openrouter', test: (key) => /^sk-or-[A-Za-z0-9_-]{8,}$/.test(key) },
  { id: 'openai', test: (key) => /^sk-(proj-|svcacct-)?[A-Za-z0-9_-]{16,}$/.test(key) },
  { id: 'gemini', test: (key) => /^AIza[0-9A-Za-z_-]{20,}$/.test(key) || /^AQ\.[0-9A-Za-z_-]{20,}$/.test(key) },
  { id: 'groq', test: (key) => /^gsk_[A-Za-z0-9]{20,}$/.test(key) },
  { id: 'xai', test: (key) => /^xai-[A-Za-z0-9_-]{16,}$/.test(key) },
];

export function detectProvider(key: string): ProviderInfo | null {
  const clean = key.trim();
  if (!clean) return null;
  const match = DETECTORS.find((detector) => detector.test(clean));
  return match ? PROVIDERS[match.id] : null;
}

function maskSecret(secret: string): string {
  if (secret.length <= 10) return '••••••••';
  return `${secret.slice(0, 6)}${'•'.repeat(12)}${secret.slice(-4)}`;
}

const NUMBER = new Intl.NumberFormat('en-US');

function fmt(value: number): string {
  return NUMBER.format(value);
}

function notReported(providerName: string): LimitAssessment {
  return {
    reported: false,
    summary: 'Not shared by provider',
    details: [{ label: 'Usage limits', value: `${providerName} does not return limit data for this key.` }],
  };
}

function header(res: Response, name: string): string | null {
  const value = res.headers.get(name);
  return value && value.trim() ? value.trim() : null;
}

async function readError(res: Response): Promise<string> {
  try {
    const raw = await res.text();
    if (!raw) return res.statusText || 'No details.';
    try {
      const data = JSON.parse(raw);
      const error = data?.error;
      if (typeof error === 'string') return error;
      if (typeof error?.message === 'string') return error.message;
      if (typeof data?.message === 'string') return data.message;
      if (typeof data?.detail === 'string') return data.detail;
      return raw.slice(0, 200);
    } catch {
      return raw.slice(0, 200);
    }
  } catch {
    return res.statusText || 'No details.';
  }
}

async function call(url: string, init: RequestInit, providerName: string): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new KeyCheckError('network', `${providerName} did not answer within 15 seconds. Try again.`);
    }
    throw new KeyCheckError(
      'network',
      `The browser could not get an answer from ${providerName}. Check your network. The provider may also block checks made from a browser.`,
    );
  } finally {
    window.clearTimeout(timer);
  }
}

interface CheckOutcome {
  accountLabel?: string;
  models: string[];
  modelCount: number;
  limits: LimitAssessment;
}

function openAiStyleLimits(res: Response, providerName: string): LimitAssessment {
  const details: LimitDetail[] = [];
  const limitRequests = header(res, 'x-ratelimit-limit-requests');
  const leftRequests = header(res, 'x-ratelimit-remaining-requests');
  const limitTokens = header(res, 'x-ratelimit-limit-tokens');
  const leftTokens = header(res, 'x-ratelimit-remaining-tokens');

  if (limitRequests) {
    details.push({
      label: 'Requests limit',
      value: `${limitRequests} per minute${leftRequests ? ` · ${leftRequests} left` : ''}`,
    });
  }
  if (limitTokens) {
    details.push({
      label: 'Tokens limit',
      value: `${limitTokens} per minute${leftTokens ? ` · ${leftTokens} left` : ''}`,
    });
  }

  if (details.length === 0) return notReported(providerName);

  return {
    reported: true,
    summary: limitRequests ? `${limitRequests} requests / min` : `${limitTokens} tokens / min`,
    details,
  };
}

async function checkOpenAiCompatible(provider: ProviderInfo, key: string, url: string): Promise<CheckOutcome> {
  const res = await call(url, { method: 'GET', headers: { Authorization: `Bearer ${key}` } }, provider.name);

  if (res.status === 401) {
    throw new KeyCheckError('invalid', `${provider.name} rejected the key (401 Unauthorized). ${await readError(res)}`);
  }
  if (res.status === 403) {
    throw new KeyCheckError('blocked', `${provider.name} refused the check (403 Forbidden). ${await readError(res)}`);
  }
  if (res.status === 429) {
    const limits = openAiStyleLimits(res, provider.name);
    return {
      models: [],
      modelCount: 0,
      limits: limits.reported ? { ...limits, summary: 'Rate limit reached right now' } : { ...limits, reported: true, summary: 'Rate limit reached right now' },
    };
  }
  if (!res.ok) {
    throw new KeyCheckError('invalid', `${provider.name} returned ${res.status}. ${await readError(res)}`);
  }

  let models: string[] = [];
  try {
    const data = await res.json();
    const list = Array.isArray(data?.data) ? data.data : [];
    models = list
      .map((item: { id?: unknown }) => (typeof item?.id === 'string' ? item.id : ''))
      .filter(Boolean);
  } catch {
    /* The key is valid even if the model list cannot be read. */
  }

  return { models, modelCount: models.length, limits: openAiStyleLimits(res, provider.name) };
}

async function checkGemini(provider: ProviderInfo, key: string): Promise<CheckOutcome> {
  const url = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000';
  const res = await call(url, { method: 'GET', headers: { 'x-goog-api-key': key } }, provider.name);

  if (!res.ok) {
    const message = await readError(res);
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      throw new KeyCheckError('invalid', `Google rejected the key (${res.status}). ${message}`);
    }
    throw new KeyCheckError('blocked', `Google could not check the key (${res.status}). ${message}`);
  }

  let models: string[] = [];
  try {
    const data = await res.json();
    const list = Array.isArray(data?.models) ? data.models : [];
    models = list
      .map((item: { name?: unknown }) =>
        typeof item?.name === 'string' ? item.name.replace(/^models\//, '') : '',
      )
      .filter(Boolean);
  } catch {
    /* The key is valid even if the model list cannot be read. */
  }

  return {
    models,
    modelCount: models.length,
    limits: {
      reported: false,
      summary: 'Not shared by Google',
      details: [
        {
          label: 'Usage limits',
          value: 'Gemini does not return plan or rate limits for API keys. Check the plan in Google AI Studio.',
        },
      ],
    },
  };
}

async function checkAnthropic(provider: ProviderInfo, key: string): Promise<CheckOutcome> {
  const res = await call(
    'https://api.anthropic.com/v1/models?limit=100',
    {
      method: 'GET',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
    },
    provider.name,
  );

  if (res.status === 401) {
    throw new KeyCheckError('invalid', `Anthropic rejected the key (401 Unauthorized). ${await readError(res)}`);
  }
  if (!res.ok) {
    throw new KeyCheckError('blocked', `Anthropic refused the check (${res.status}). ${await readError(res)}`);
  }

  let models: string[] = [];
  try {
    const data = await res.json();
    const list = Array.isArray(data?.data) ? data.data : [];
    models = list
      .map((item: { id?: unknown }) => (typeof item?.id === 'string' ? item.id : ''))
      .filter(Boolean);
  } catch {
    /* The key is valid even if the model list cannot be read. */
  }

  const requestLimit = header(res, 'anthropic-ratelimit-requests-limit');
  const requestLeft = header(res, 'anthropic-ratelimit-requests-remaining');
  const inputLimit = header(res, 'anthropic-ratelimit-input-tokens-limit');
  const outputLimit = header(res, 'anthropic-ratelimit-output-tokens-limit');

  const details: LimitDetail[] = [];
  if (requestLimit) {
    details.push({
      label: 'Requests limit',
      value: `${requestLimit} per minute${requestLeft ? ` · ${requestLeft} left` : ''}`,
    });
  }
  if (inputLimit) details.push({ label: 'Input tokens limit', value: `${inputLimit} per minute` });
  if (outputLimit) details.push({ label: 'Output tokens limit', value: `${outputLimit} per minute` });

  const limits: LimitAssessment =
    details.length > 0
      ? {
          reported: true,
          summary: requestLimit ? `${requestLimit} requests / min` : `${inputLimit} input tokens / min`,
          details,
        }
      : notReported(provider.name);

  return { models, modelCount: models.length, limits };
}

async function checkOpenRouter(provider: ProviderInfo, key: string): Promise<CheckOutcome> {
  const res = await call(
    'https://openrouter.ai/api/v1/key',
    { method: 'GET', headers: { Authorization: `Bearer ${key}` } },
    provider.name,
  );

  if (res.status === 401) {
    throw new KeyCheckError('invalid', `OpenRouter rejected the key (401 Unauthorized). ${await readError(res)}`);
  }
  if (!res.ok) {
    throw new KeyCheckError('blocked', `OpenRouter refused the check (${res.status}). ${await readError(res)}`);
  }

  const data = (await res.json())?.data ?? {};
  const accountLabel = typeof data.label === 'string' && data.label ? data.label : undefined;
  const limit = typeof data.limit === 'number' ? data.limit : undefined;
  const usage = typeof data.usage === 'number' ? data.usage : undefined;
  const remaining = typeof data.limit_remaining === 'number' ? data.limit_remaining : undefined;
  const rate = data.rate_limit && typeof data.rate_limit === 'object' ? data.rate_limit : undefined;
  const requestRate = rate && typeof rate.requests === 'number' ? rate.requests : undefined;
  const interval = rate && typeof rate.interval === 'string' ? rate.interval : undefined;

  const details: LimitDetail[] = [];
  if (requestRate != null) {
    details.push({ label: 'Requests limit', value: `${fmt(requestRate)} per ${interval ?? 'interval'}` });
  }
  if (limit != null) details.push({ label: 'Credit limit', value: `$${limit.toFixed(2)}` });
  if (usage != null) details.push({ label: 'Credit used', value: `$${usage.toFixed(2)}` });
  if (remaining != null) details.push({ label: 'Credit left', value: `$${remaining.toFixed(2)}` });
  if (typeof data.is_free_tier === 'boolean') {
    details.push({ label: 'Free tier', value: data.is_free_tier ? 'Yes' : 'No' });
  }

  let reported = false;
  let summary = 'Not shared by OpenRouter';
  if (limit != null && usage != null) {
    summary = `$${usage.toFixed(2)} used of $${limit.toFixed(2)} limit`;
    reported = true;
  } else if (requestRate != null) {
    summary = `${fmt(requestRate)} requests / ${interval ?? 'interval'}`;
    reported = true;
  } else if (limit != null) {
    summary = `$${limit.toFixed(2)} credit limit`;
    reported = true;
  } else if (usage != null) {
    summary = `$${usage.toFixed(2)} used · no spending cap set`;
    reported = true;
  }

  return {
    accountLabel,
    models: [],
    modelCount: 0,
    limits: reported ? { reported, summary, details } : notReported(provider.name),
  };
}

export async function verifyApiKey(rawKey: string): Promise<KeyCheckResult> {
  const key = rawKey.trim();
  const provider = detectProvider(key);
  if (!provider) {
    throw new KeyCheckError('unknown-type', `Key type not recognized. Supported keys: ${SUPPORTED_TYPES}`);
  }

  let outcome: CheckOutcome;
  if (provider.id === 'gemini') outcome = await checkGemini(provider, key);
  else if (provider.id === 'anthropic') outcome = await checkAnthropic(provider, key);
  else if (provider.id === 'openrouter') outcome = await checkOpenRouter(provider, key);
  else if (provider.id === 'openai') {
    outcome = await checkOpenAiCompatible(provider, key, 'https://api.openai.com/v1/models');
  } else if (provider.id === 'groq') {
    outcome = await checkOpenAiCompatible(provider, key, 'https://api.groq.com/openai/v1/models');
  } else {
    outcome = await checkOpenAiCompatible(provider, key, 'https://api.x.ai/v1/models');
  }

  return {
    provider,
    keyMask: maskSecret(key),
    accountLabel: outcome.accountLabel,
    modelCount: outcome.modelCount,
    models: outcome.models,
    limits: outcome.limits,
    checkedAt: new Date().toISOString(),
  };
}
