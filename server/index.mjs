import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

/*
 * Arc AI Studio proxy server.
 *
 * - Serves the built dashboard from ./dist (when it exists).
 * - Stores admin provider keys and user proxy keys in ./server/data/db.json.
 * - Exposes OpenAI-compatible /v1/models and /v1/chat/completions endpoints.
 * - Forwards each user request to the provider key paired with that user key.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const DATA_DIR = process.env.ARC_DATA_DIR ? path.resolve(process.env.ARC_DATA_DIR) : path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const PORT = Number(process.env.ARC_PORT || process.env.PORT || 8788) || 8788;
const HOST = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');

const PROVIDER_IDS = ['gemini', 'openai', 'anthropic', 'openrouter', 'groq', 'xai'];

const PROVIDER_NAMES = {
  gemini: 'Google Gemini API',
  openai: 'OpenAI API',
  anthropic: 'Anthropic Claude API',
  openrouter: 'OpenRouter API',
  groq: 'Groq API',
  xai: 'xAI API',
};

const PROVIDER_PATTERNS = {
  gemini: /^(AIza[0-9A-Za-z_-]{20,}|AQ\.[0-9A-Za-z_-]{20,})$/,
  openai: /^sk-(proj-|svcacct-)?[A-Za-z0-9_-]{16,}$/,
  anthropic: /^sk-ant-[A-Za-z0-9_-]{8,}$/,
  openrouter: /^sk-or-[A-Za-z0-9_-]{8,}$/,
  groq: /^gsk_[A-Za-z0-9]{20,}$/,
  xai: /^xai-[A-Za-z0-9_-]{16,}$/,
};

const DEFAULT_MODELS = {
  gemini: [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-flash-lite-latest',
    'gemini-flash-latest',
    'gemini-3.1-flash-lite',
    'gemini-3.8-flash',
    'gemini-2.5-pro',
    'gemini-2.5-flash',
  ],
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1', 'gpt-3.5-turbo'],
  anthropic: ['claude-3-5-haiku-latest', 'claude-3-5-sonnet-latest', 'claude-3-7-sonnet-latest'],
  openrouter: ['openrouter/auto'],
  groq: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'llama-3.1-70b-versatile'],
  xai: ['grok-4-fast', 'grok-3-mini', 'grok-3', 'grok-2-latest'],
};

const FALLBACK_MODEL = {
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
  openrouter: 'openrouter/auto',
  groq: 'llama-3.3-70b-versatile',
  xai: 'grok-2-latest',
};

/* Claude model names for clients (Claude Desktop / Claude Code) that only accept Claude-like model IDs. */
const CLAUDE_ALIASES = [
  { id: 'claude-sonnet-4-5', name: 'Claude Sonnet 4.5', tier: 'sonnet' },
  { id: 'claude-opus-4-1', name: 'Claude Opus 4.1', tier: 'opus' },
  { id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5', tier: 'haiku' },
];

const NON_CHAT_MODEL =
  /embed|aqa|tts|audio|imagen|-image|image-|veo|live|native|learnlm|gemma|whisper|dall-e|moderation|realtime|search-preview|transcribe|robotics|lyria|nano-banana|antigravity|deep-research|genie|decision|computer-use|customtools/i;

function baseUrl(envName, fallback) {
  const raw = process.env[envName] || fallback;
  return raw.replace(/\/+$/, '');
}

const PROVIDER_BASE = {
  gemini: baseUrl('GEMINI_BASE_URL', 'https://generativelanguage.googleapis.com'),
  openai: baseUrl('OPENAI_BASE_URL', 'https://api.openai.com/v1'),
  anthropic: baseUrl('ANTHROPIC_BASE_URL', 'https://api.anthropic.com'),
  openrouter: baseUrl('OPENROUTER_BASE_URL', 'https://openrouter.ai/api/v1'),
  groq: baseUrl('GROQ_BASE_URL', 'https://api.groq.com/openai/v1'),
  xai: baseUrl('XAI_BASE_URL', 'https://api.x.ai/v1'),
};

const MAX_LOG_RECORDS = 2000;
const MAX_BODY_BYTES = 20 * 1024 * 1024;
const MAX_STORED_TEXT = 200000;
const UPSTREAM_TIMEOUT_MS = 120000;

/* ------------------------------------------------------------------ */
/* Storage                                                             */
/* ------------------------------------------------------------------ */

function emptyDb() {
  return { adminKeys: [], userKeys: [], requests: [], roundRobin: 0 };
}

function loadDb() {
  try {
    if (!fs.existsSync(DB_FILE)) return emptyDb();
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    return {
      adminKeys: Array.isArray(parsed?.adminKeys) ? parsed.adminKeys : [],
      userKeys: Array.isArray(parsed?.userKeys) ? parsed.userKeys : [],
      requests: Array.isArray(parsed?.requests) ? parsed.requests : [],
      roundRobin: Number.isFinite(parsed?.roundRobin) ? parsed.roundRobin : 0,
    };
  } catch (error) {
    console.error('[arc-proxy] Could not read db.json. Starting with an empty store.', error.message);
    return emptyDb();
  }
}

const db = loadDb();

function saveDb() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, DB_FILE);
  } catch (error) {
    console.error('[arc-proxy] Could not save db.json.', error.message);
  }
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

class HttpError extends Error {
  constructor(status, message, type = 'invalid_request_error', code = undefined) {
    super(message);
    this.status = status;
    this.type = type;
    this.code = code;
  }
}

class UpstreamError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function maskSecret(secret) {
  if (secret.length <= 10) return '••••••••';
  return `${secret.slice(0, 6)}${'•'.repeat(12)}${secret.slice(-4)}`;
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers':
    'authorization, content-type, x-api-key, api-key, x-goog-api-key, anthropic-version, anthropic-beta, http-referer, x-title',
  'access-control-max-age': '86400',
};

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    ...CORS_HEADERS,
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

function sendApiError(res, status, message, type = 'invalid_request_error', code = undefined) {
  const error = { message, type };
  if (code) error.code = code;
  sendJson(res, status, { error });
}

function readBody(req, limit = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) {
        done = true;
        reject(new HttpError(413, 'The request body is too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!done) resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', (error) => {
      if (!done) reject(error);
    });
  });
}

async function readJson(req, limit) {
  const raw = await readBody(req, limit);
  if (!raw.trim()) throw new HttpError(400, 'The request body is empty.');
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'The request body is not valid JSON.');
  }
}

/* ------------------------------------------------------------------ */
/* Model selection and pairing                                         */
/* ------------------------------------------------------------------ */

function cleanModels(list) {
  return Array.isArray(list) ? list.filter((item) => typeof item === 'string' && item.trim()) : [];
}

function defaultModelFor(provider, models) {
  const available = cleanModels(models).map((name) => name.replace(/^models\//, ''));
  const usable = available.filter((name) => !NON_CHAT_MODEL.test(name));

  if (provider === 'openrouter') return FALLBACK_MODEL.openrouter;

  const preferred = DEFAULT_MODELS[provider] || [];
  for (const candidate of preferred) {
    const hit = usable.find((name) => name.toLowerCase() === candidate.toLowerCase());
    if (hit) return hit;
  }
  if (usable.length > 0) return usable[0];
  return FALLBACK_MODEL[provider] || 'auto';
}

function resolveModel(requested, adminKey) {
  const provider = adminKey.provider;
  const available = cleanModels(adminKey.models).map((name) => name.replace(/^models\//, ''));
  const wanted = typeof requested === 'string' ? requested.trim().replace(/^models\//, '') : '';

  if (provider === 'openrouter') {
    if (!wanted || /^(auto|default|arc)$/i.test(wanted)) return defaultModelFor(provider, available);
    return wanted;
  }

  if (wanted && !/^(auto|default|arc)$/i.test(wanted)) {
    const hit = available.find((name) => name.toLowerCase() === wanted.toLowerCase());
    if (hit) return hit;
    const tier = claudeTier(wanted);
    if (tier) {
      const usable = available.filter((name) => !NON_CHAT_MODEL.test(name));
      const pickLite = () =>
        usable.find((name) => /3\.5-flash-lite/i.test(name)) ||
        usable.find((name) => /flash-lite|flash.*lite|lite|mini/i.test(name));
      let pick;
      if (tier === 'haiku') pick = pickLite();
      else if (tier === 'opus') pick = usable.find((name) => /pro/i.test(name)) || pickLite();
      else {
        pick =
          pickLite() ||
          usable.find((name) => /flash/i.test(name) && !/lite/i.test(name)) ||
          usable.find((name) => /sonnet/i.test(name) && !/haiku/i.test(name));
      }
      if (pick) return pick;
    }
  }
  return defaultModelFor(provider, available);
}

function claudeTier(name) {
  const lower = String(name || '').toLowerCase();
  if (!/claude|sonnet|opus|haiku|anthropic/.test(lower)) return null;
  if (lower.includes('haiku')) return 'haiku';
  if (lower.includes('opus')) return 'opus';
  return 'sonnet';
}

function eligibleAdminKeys() {
  return db.adminKeys.filter((key) => key && key.secret && key.status !== 'PENDING');
}

function chooseAdminKey() {
  const list = eligibleAdminKeys();
  if (list.length === 0) return null;
  const index = Math.abs(db.roundRobin) % list.length;
  db.roundRobin += 1;
  return list[index];
}

function pairUserKey(userKey, adminKey) {
  userKey.providerKeyId = adminKey ? adminKey.id : null;
  userKey.provider = adminKey ? adminKey.provider : null;
  userKey.providerName = adminKey ? adminKey.providerName || PROVIDER_NAMES[adminKey.provider] : null;
  userKey.model = adminKey
    ? resolveModel('', { provider: adminKey.provider, models: adminKey.models })
    : null;
}

function countRequests30d(keyId) {
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  let count = 0;
  for (const record of db.requests) {
    if (record.keyId === keyId && Date.parse(record.at) >= cutoff) count += 1;
  }
  return count;
}

/* Admin key with the user keys that are paired with it. */
function serializeAdminKey(adminKey) {
  const paired = db.userKeys.filter((userKey) => userKey.providerKeyId === adminKey.id);
  return {
    ...adminKey,
    pairedUserKeys: paired.map((userKey) => {
      let requestCount = 0;
      let lastRequestAt = null;
      for (const record of db.requests) {
        if (record.keyId !== userKey.id) continue;
        requestCount += 1;
        if (!lastRequestAt || record.at > lastRequestAt) lastRequestAt = record.at;
      }
      return {
        id: userKey.id,
        name: userKey.name,
        keyMask: maskSecret(userKey.secret),
        created: userKey.created,
        requestCount,
        lastRequestAt,
      };
    }),
  };
}

function serializeUserKey(userKey) {
  return {
    id: userKey.id,
    name: userKey.name,
    secret: userKey.secret,
    projectId: userKey.projectId,
    created: userKey.created,
    requests30d: countRequests30d(userKey.id),
    spend: 0,
    provider: userKey.provider || null,
    providerName: userKey.providerName || null,
    model: userKey.model || null,
    providerKeyId: userKey.providerKeyId || null,
  };
}

/* ------------------------------------------------------------------ */
/* Request logging                                                     */
/* ------------------------------------------------------------------ */

function truncate(text, limit = MAX_STORED_TEXT) {
  const value = typeof text === 'string' ? text : '';
  return value.length > limit ? `${value.slice(0, limit)}\n…[truncated]` : value;
}

function logRequest(entry) {
  const ownerKey = entry.keyId ? db.userKeys.find((item) => item.id === entry.keyId) : null;
  const record = {
    id: newId('req'),
    at: new Date().toISOString(),
    keyId: entry.keyId || null,
    keyName: entry.keyName || ownerKey?.name || null,
    keyMask: ownerKey ? maskSecret(ownerKey.secret) : null,
    adminKeyId: entry.adminKeyId || ownerKey?.providerKeyId || null,
    provider: entry.provider || null,
    providerName: entry.providerName || null,
    model: entry.model || null,
    prompt: truncate(entry.prompt || ''),
    response: truncate(entry.response || ''),
    status: entry.status,
    promptTokens: entry.promptTokens || 0,
    completionTokens: entry.completionTokens || 0,
    latencyMs: entry.latencyMs || 0,
  };
  if (entry.error) record.error = truncate(String(entry.error), 2000);
  db.requests.push(record);
  if (db.requests.length > MAX_LOG_RECORDS) {
    db.requests.splice(0, db.requests.length - MAX_LOG_RECORDS);
  }
  saveDb();
}

/* ------------------------------------------------------------------ */
/* Admin key endpoints                                                 */
/* ------------------------------------------------------------------ */

function sanitizeAdminKey(input) {
  if (!input || typeof input !== 'object') throw new HttpError(400, 'The key record is missing.');
  const provider = String(input.provider || '');
  if (!PROVIDER_IDS.includes(provider)) {
    throw new HttpError(400, 'Unknown provider type. Supported: Gemini, OpenAI, Anthropic, OpenRouter, Groq, xAI.');
  }
  const secret = String(input.secret || '').trim();
  if (!PROVIDER_PATTERNS[provider].test(secret)) {
    throw new HttpError(400, `The key format does not match ${PROVIDER_NAMES[provider]}.`);
  }
  const models = cleanModels(input.models).slice(0, 2000).map((name) => name.replace(/^models\//, ''));
  const limits =
    input.limits && typeof input.limits === 'object'
      ? {
          reported: Boolean(input.limits.reported),
          summary: String(input.limits.summary || 'Not shared by provider'),
          details: Array.isArray(input.limits.details)
            ? input.limits.details.map((detail) => ({
                label: String(detail?.label || ''),
                value: String(detail?.value || ''),
              }))
            : [],
        }
      : { reported: false, summary: 'Not shared by provider', details: [] };

  return {
    id: typeof input.id === 'string' && input.id.trim() ? input.id.trim() : newId('adm'),
    provider,
    providerName: PROVIDER_NAMES[provider],
    secret,
    keyMask: maskSecret(secret),
    accountLabel:
      typeof input.accountLabel === 'string' && input.accountLabel.trim()
        ? input.accountLabel.trim()
        : undefined,
    modelCount: Number.isFinite(input.modelCount) ? Number(input.modelCount) : models.length,
    models,
    limits,
    checkedAt:
      typeof input.checkedAt === 'string' && !Number.isNaN(Date.parse(input.checkedAt))
        ? input.checkedAt
        : new Date().toISOString(),
    status: 'SUCCESS',
  };
}

function handleAdminKeys(req, res, method, keyId) {
  if (method === 'GET' && !keyId) {
    return sendJson(res, 200, { keys: db.adminKeys.map(serializeAdminKey) });
  }

  if (method === 'POST' && !keyId) {
    return readJson(req, 1024 * 1024).then((input) => {
      const record = sanitizeAdminKey(input);
      if (db.adminKeys.some((key) => key.secret === record.secret)) {
        throw new HttpError(409, 'This key is already in the admin list.');
      }
      db.adminKeys.push(record);
      saveDb();
      sendJson(res, 201, { key: serializeAdminKey(record) });
    });
  }

  if (method === 'DELETE' && keyId) {
    const index = db.adminKeys.findIndex((key) => key.id === keyId);
    if (index === -1) throw new HttpError(404, 'This admin key does not exist.');
    const [removed] = db.adminKeys.splice(index, 1);
    let reassigned = 0;
    let unpaired = 0;
    for (const userKey of db.userKeys) {
      if (userKey.providerKeyId !== removed.id) continue;
      const replacement = chooseAdminKey();
      pairUserKey(userKey, replacement);
      if (replacement) reassigned += 1;
      else unpaired += 1;
    }
    saveDb();
    return sendJson(res, 200, { removed: removed.id, reassigned, unpaired });
  }

  throw new HttpError(405, 'Method not allowed.');
}

/* ------------------------------------------------------------------ */
/* User key endpoints                                                  */
/* ------------------------------------------------------------------ */

function generateProxySecret() {
  return `sk-arc-${crypto.randomBytes(32).toString('base64url')}`;
}

function handleUserKeys(req, res, method, keyId) {
  if (method === 'GET' && !keyId) {
    return sendJson(res, 200, { keys: db.userKeys.map(serializeUserKey) });
  }

  if (method === 'POST' && !keyId) {
    return readJson(req, 128 * 1024).then((input) => {
      const name = String(input?.name || '').trim();
      if (!name) throw new HttpError(400, 'Give the key a name.');
      if (name.length > 80) throw new HttpError(400, 'The key name is too long. Use 80 characters or less.');
      const projectId = String(input?.projectId || 'proj-starter').trim() || 'proj-starter';

      const adminKey = chooseAdminKey();
      if (!adminKey) {
        throw new HttpError(
          409,
          'No API is available yet. Ask the administrator to add a verified API key first.',
          'server_error',
          'no_upstream',
        );
      }

      const userKey = {
        id: newId('key'),
        name,
        secret: generateProxySecret(),
        projectId,
        created: todayISO(),
        createdAt: new Date().toISOString(),
      };
      pairUserKey(userKey, adminKey);
      db.userKeys.push(userKey);
      saveDb();
      sendJson(res, 201, { key: serializeUserKey(userKey) });
    });
  }

  if (method === 'PATCH' && keyId) {
    return readJson(req, 32 * 1024).then((input) => {
      const userKey = db.userKeys.find((key) => key.id === keyId);
      if (!userKey) throw new HttpError(404, 'This API key does not exist.');
      const name = String(input?.name || '').trim();
      if (!name) throw new HttpError(400, 'Key name cannot be empty.');
      if (name.length > 80) throw new HttpError(400, 'The key name is too long. Use 80 characters or less.');
      userKey.name = name;
      saveDb();
      sendJson(res, 200, { key: serializeUserKey(userKey) });
    });
  }

  if (method === 'DELETE' && keyId) {
    const index = db.userKeys.findIndex((key) => key.id === keyId);
    if (index === -1) throw new HttpError(404, 'This API key does not exist.');
    db.userKeys.splice(index, 1);
    saveDb();
    return sendJson(res, 200, { removed: keyId });
  }

  throw new HttpError(405, 'Method not allowed.');
}

/* ------------------------------------------------------------------ */
/* Proxy: auth and message conversion                                  */
/* ------------------------------------------------------------------ */

function getUserKey(req) {
  const rawAuth = req.headers.authorization;
  let token = '';
  if (typeof rawAuth === 'string' && rawAuth.toLowerCase().startsWith('bearer ')) {
    token = rawAuth.slice(7).trim();
  }
  if (!token) {
    const headerKey = req.headers['x-api-key'] || req.headers['api-key'] || req.headers['x-goog-api-key'];
    if (typeof headerKey === 'string') token = headerKey.trim();
  }
  if (!token) return null;
  return db.userKeys.find((key) => safeEqual(key.secret, token)) || null;
}

function contentToText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part.text === 'string') return part.text;
        if (part?.type === 'image_url') return '[image]';
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

function messagesToPrompt(messages) {
  return messages
    .map((message) => `${message?.role || 'user'}: ${contentToText(message?.content)}`)
    .join('\n\n');
}

function toGeminiParts(content) {
  if (typeof content === 'string') return content ? [{ text: content }] : [];
  if (!Array.isArray(content)) return [];
  const parts = [];
  for (const part of content) {
    if (typeof part === 'string') {
      if (part) parts.push({ text: part });
      continue;
    }
    if (!part || typeof part !== 'object') continue;
    if ((part.type === 'text' || part.type === 'input_text') && typeof part.text === 'string') {
      if (part.text) parts.push({ text: part.text });
    } else if (part.type === 'image_url') {
      const url = typeof part.image_url === 'string' ? part.image_url : part.image_url?.url;
      const match = typeof url === 'string' ? url.match(/^data:([^;]+);base64,(.+)$/) : null;
      if (match) parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
    }
  }
  return parts;
}

function toAnthropicBlocks(content) {
  if (typeof content === 'string') return content ? [{ type: 'text', text: content }] : [];
  if (!Array.isArray(content)) return [];
  const blocks = [];
  for (const part of content) {
    if (typeof part === 'string') {
      if (part) blocks.push({ type: 'text', text: part });
      continue;
    }
    if (!part || typeof part !== 'object') continue;
    if ((part.type === 'text' || part.type === 'input_text') && typeof part.text === 'string') {
      if (part.text) blocks.push({ type: 'text', text: part.text });
    } else if (part.type === 'image_url') {
      const url = typeof part.image_url === 'string' ? part.image_url : part.image_url?.url;
      const match = typeof url === 'string' ? url.match(/^data:([^;]+);base64,(.+)$/) : null;
      if (match) {
        blocks.push({ type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } });
      }
    }
  }
  return blocks;
}

/* Reduce a JSON schema to the subset that the Gemini API accepts. */
function toGeminiSchema(schema) {
  if (!schema || typeof schema !== 'object') return { type: 'object' };
  if (Array.isArray(schema)) return schema.length ? toGeminiSchema(schema[0]) : { type: 'string' };
  let source = schema;
  const union = Array.isArray(source.anyOf) ? source.anyOf : Array.isArray(source.oneOf) ? source.oneOf : null;
  if (union) {
    const options = union.filter((item) => item && typeof item === 'object');
    const nullable = options.some((item) => item.type === 'null') || source.nullable === true;
    const pick = options.find((item) => item.type !== 'null') || options[0] || { type: 'string' };
    source = { ...pick, description: source.description || pick.description };
    if (nullable) source.nullable = true;
  }
  const out = {};
  if (typeof source.description === 'string' && source.description) out.description = source.description;
  let type = source.type;
  let nullable = source.nullable === true;
  if (Array.isArray(type)) {
    if (type.includes('null')) nullable = true;
    type = type.find((item) => item !== 'null') || 'string';
  }
  if (!type) {
    if (source.properties) type = 'object';
    else if (source.items) type = 'array';
    else if (Array.isArray(source.enum)) type = typeof source.enum[0] === 'number' ? 'number' : 'string';
    else type = 'string';
  }
  out.type = type;
  if (nullable) out.nullable = true;
  if (Array.isArray(source.enum)) out.enum = source.enum.map((value) => String(value));
  else if (source.const !== undefined) out.enum = [String(source.const)];
  if (typeof source.format === 'string' && ['date-time', 'float', 'double', 'int32', 'int64'].includes(source.format)) {
    out.format = source.format;
  }
  for (const key of ['minimum', 'maximum', 'minItems', 'maxItems', 'minLength', 'maxLength', 'pattern']) {
    if (source[key] !== undefined) out[key] = source[key];
  }
  if (type === 'object') {
    const props = {};
    if (source.properties && typeof source.properties === 'object') {
      for (const [key, value] of Object.entries(source.properties)) props[key] = toGeminiSchema(value);
    }
    if (Object.keys(props).length > 0) {
      out.properties = props;
      const required = Array.isArray(source.required)
        ? source.required.filter((name) => Object.prototype.hasOwnProperty.call(props, name))
        : [];
      if (required.length > 0) out.required = required;
    }
  } else if (type === 'array') {
    out.items = toGeminiSchema(source.items);
  }
  return out;
}

function toGeminiPayload(body) {
  const systemParts = [];
  const contents = [];
  const toolNames = new Map();
  const pushContent = (geminiRole, parts) => {
    if (parts.length === 0) return;
    const last = contents[contents.length - 1];
    if (last && last.role === geminiRole) last.parts.push(...parts);
    else contents.push({ role: geminiRole, parts });
  };
  for (const message of body.messages) {
    const role = String(message?.role || 'user');
    if (role === 'system' || role === 'developer') {
      const text = contentToText(message.content);
      if (text) systemParts.push(text);
      continue;
    }
    if (role === 'tool') {
      const name = toolNames.get(message.tool_call_id) || 'tool';
      const raw = contentToText(message.content);
      let response;
      try {
        const parsed = JSON.parse(raw);
        response = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : { result: parsed };
      } catch {
        response = { result: raw };
      }
      pushContent('user', [{ functionResponse: { name, response } }]);
      continue;
    }
    const parts = toGeminiParts(message.content);
    if (role === 'assistant' || role === 'model') {
      const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
      let signed = false;
      for (const call of calls) {
        const name = call?.function?.name;
        if (typeof name !== 'string' || !name) continue;
        if (call.id) toolNames.set(call.id, name);
        let args = {};
        try {
          const parsed = JSON.parse(call.function?.arguments || '{}');
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) args = parsed;
        } catch {
          /* Use empty arguments. */
        }
        const part = { functionCall: { name, args } };
        if (!signed) {
          part.thoughtSignature = 'skip_thought_signature_validator';
          signed = true;
        }
        parts.push(part);
      }
      pushContent('model', parts);
      continue;
    }
    pushContent('user', parts);
  }
  if (contents.length === 0) {
    contents.push({ role: 'user', parts: [{ text: systemParts.join('\n\n') || 'Hello' }] });
  }
  const payload = { contents };
  if (systemParts.length > 0) {
    payload.systemInstruction = { parts: systemParts.map((text) => ({ text })) };
  }
  const generationConfig = {};
  if (typeof body.temperature === 'number') generationConfig.temperature = body.temperature;
  if (typeof body.top_p === 'number') generationConfig.topP = body.top_p;
  const maxTokens = Number(body.max_tokens ?? body.max_completion_tokens);
  if (Number.isFinite(maxTokens) && maxTokens > 0) generationConfig.maxOutputTokens = Math.floor(maxTokens);
  if (body.stop) generationConfig.stopSequences = Array.isArray(body.stop) ? body.stop : [body.stop];
  if (Object.keys(generationConfig).length > 0) payload.generationConfig = generationConfig;

  const declarations = [];
  for (const tool of Array.isArray(body.tools) ? body.tools : []) {
    const fn = tool?.function && typeof tool.function === 'object' ? tool.function : null;
    if (!fn || typeof fn.name !== 'string' || !fn.name) continue;
    const declaration = { name: fn.name };
    if (typeof fn.description === 'string' && fn.description) declaration.description = fn.description;
    declaration.parameters = toGeminiSchema(fn.parameters);
    declarations.push(declaration);
  }
  if (declarations.length > 0) {
    payload.tools = [{ functionDeclarations: declarations }];
    const choice = body.tool_choice;
    let mode = 'AUTO';
    let allowed;
    if (choice === 'none') mode = 'NONE';
    else if (choice === 'required') mode = 'ANY';
    else if (choice && typeof choice === 'object') {
      if (choice.type === 'function' && choice.function?.name) {
        mode = 'ANY';
        allowed = [choice.function.name];
      } else if (choice.type === 'none') mode = 'NONE';
      else if (choice.type === 'any') mode = 'ANY';
    }
    const functionCallingConfig = { mode };
    if (allowed) functionCallingConfig.allowedFunctionNames = allowed;
    payload.toolConfig = { functionCallingConfig };
  }
  return payload;
}

function toAnthropicPayload(body, model) {
  const systemParts = [];
  const messages = [];
  for (const message of body.messages) {
    const role = String(message?.role || 'user');
    if (role === 'system' || role === 'developer') {
      const text = contentToText(message.content);
      if (text) systemParts.push(text);
      continue;
    }
    const blocks = toAnthropicBlocks(message.content);
    if (blocks.length === 0) continue;
    const anthropicRole = role === 'assistant' ? 'assistant' : 'user';
    const last = messages[messages.length - 1];
    if (last && last.role === anthropicRole) last.content.push(...blocks);
    else messages.push({ role: anthropicRole, content: blocks });
  }
  if (messages.length === 0) messages.push({ role: 'user', content: [{ type: 'text', text: 'Hello' }] });
  if (messages[0].role !== 'user') {
    messages.unshift({ role: 'user', content: [{ type: 'text', text: 'Continue.' }] });
  }
  const maxTokens = Number(body.max_tokens ?? body.max_completion_tokens);
  const payload = {
    model,
    max_tokens: Number.isFinite(maxTokens) && maxTokens > 0 ? Math.floor(maxTokens) : 1024,
    messages,
  };
  if (systemParts.length > 0) payload.system = systemParts.join('\n\n');
  if (typeof body.temperature === 'number') payload.temperature = body.temperature;
  if (typeof body.top_p === 'number') payload.top_p = body.top_p;
  if (body.stop) payload.stop_sequences = Array.isArray(body.stop) ? body.stop : [body.stop];
  return payload;
}

function extractUpstreamError(json, raw) {
  const error = json?.error;
  if (typeof error === 'string') return error;
  if (error && typeof error.message === 'string') return error.message;
  if (typeof json?.message === 'string') return json.message;
  if (typeof json?.detail === 'string') return json.detail;
  return (raw || 'The provider rejected the request.').slice(0, 300);
}

function mapUpstreamStatus(status) {
  if (status === 429) return 429;
  if (status === 400 || status === 404 || status === 422) return 400;
  if (status === 413) return 413;
  return 502;
}

/* ------------------------------------------------------------------ */
/* Proxy: provider calls                                               */
/* ------------------------------------------------------------------ */

async function fetchUpstream(url, init, providerName) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new UpstreamError(504, `${providerName} did not answer within 120 seconds.`);
    }
    throw new UpstreamError(502, `The proxy could not reach ${providerName}. ${error?.message || ''}`.trim());
  } finally {
    clearTimeout(timer);
  }
}

async function parseUpstream(res, providerName) {
  const raw = await res.text();
  let json = null;
  try {
    json = JSON.parse(raw);
  } catch {
    /* Keep json as null and fall back to the raw text. */
  }
  if (!res.ok) {
    const error = new UpstreamError(
      mapUpstreamStatus(res.status),
      `${providerName} rejected the request (${res.status}). ${extractUpstreamError(json, raw)}`,
    );
    error.upstreamStatus = res.status;
    throw error;
  }
  if (!json || typeof json !== 'object') {
    throw new UpstreamError(502, `${providerName} returned a response the proxy could not read.`);
  }
  return json;
}

function geminiToOpenAi(data, model) {
  const candidate = Array.isArray(data.candidates) ? data.candidates[0] : undefined;
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  const text = parts
    .map((part) => (typeof part?.text === 'string' && !part?.thought ? part.text : ''))
    .filter(Boolean)
    .join('');
  const toolCalls = [];
  for (const part of parts) {
    if (part?.functionCall && typeof part.functionCall.name === 'string') {
      toolCalls.push({
        id: `call_${crypto.randomBytes(8).toString('hex')}`,
        type: 'function',
        function: { name: part.functionCall.name, arguments: JSON.stringify(part.functionCall.args ?? {}) },
      });
    }
  }
  let finish = 'stop';
  const reason = candidate?.finishReason;
  if (reason === 'MAX_TOKENS') finish = 'length';
  else if (typeof reason === 'string' && /SAFETY|RECITATION|BLOCKLIST|PROHIBITED/i.test(reason)) {
    finish = 'content_filter';
  } else if (!candidate && data.promptFeedback?.blockReason) finish = 'content_filter';
  const usage = data.usageMetadata || {};
  const promptTokens = Number(usage.promptTokenCount) || 0;
  const completionTokens = Number(usage.candidatesTokenCount) || 0;
  const message = { role: 'assistant', content: text };
  if (toolCalls.length > 0) {
    message.tool_calls = toolCalls;
    if (!text) message.content = null;
    finish = 'tool_calls';
  }
  return {
    id: `chatcmpl-${crypto.randomBytes(8).toString('hex')}`,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{ index: 0, message, finish_reason: finish }],
    usage: {
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      total_tokens: Number(usage.totalTokenCount) || promptTokens + completionTokens,
    },
  };
}

/* Model list to try for a Gemini request: the requested model first, then fast fallbacks. */
function geminiCandidates(adminKey, model) {
  const available = cleanModels(adminKey.models).map((name) => name.replace(/^models\//, ''));
  const usable = available.filter((name) => !NON_CHAT_MODEL.test(name));
  const preferred = [
    ...usable.filter((name) => /3\.5-flash-lite/i.test(name)),
    ...usable.filter((name) => /flash-lite/i.test(name)),
    ...usable.filter((name) => /lite/i.test(name)),
    ...usable.filter((name) => /flash/i.test(name)),
    ...usable,
  ];
  const list = [];
  const add = (name) => {
    if (typeof name !== 'string' || !name) return;
    if (!list.some((item) => item.toLowerCase() === name.toLowerCase())) list.push(name);
  };
  add(model);
  for (const name of preferred) add(name);
  add('gemini-3.5-flash-lite');
  return list.slice(0, 4);
}

function isRetryableModelError(error) {
  if (!(error instanceof UpstreamError)) return false;
  const status = error.upstreamStatus;
  if (status === 404 || status === 429 || status === 500 || status === 503) return true;
  return error.status === 429;
}

async function callGeminiModel(adminKey, body, model) {
  const url = `${PROVIDER_BASE.gemini}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetchUpstream(
    url,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': adminKey.secret },
      body: JSON.stringify(toGeminiPayload(body)),
    },
    PROVIDER_NAMES.gemini,
  );
  const data = await parseUpstream(res, PROVIDER_NAMES.gemini);
  return geminiToOpenAi(data, model);
}

async function callGemini(adminKey, body, model) {
  let lastError;
  for (const candidate of geminiCandidates(adminKey, model)) {
    try {
      return await callGeminiModel(adminKey, body, candidate);
    } catch (error) {
      lastError = error;
      if (!isRetryableModelError(error)) throw error;
    }
  }
  throw lastError || new UpstreamError(502, `${PROVIDER_NAMES.gemini} is not available.`);
}

/* Open a Gemini streaming request. Retries the next candidate model on 404/429/5xx. */
async function openGeminiStream(adminKey, body, model) {
  let lastError;
  for (const candidate of geminiCandidates(adminKey, model)) {
    const url = `${PROVIDER_BASE.gemini}/v1beta/models/${encodeURIComponent(candidate)}:streamGenerateContent?alt=sse`;
    let res;
    try {
      res = await fetchUpstream(
        url,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': adminKey.secret },
          body: JSON.stringify(toGeminiPayload(body)),
        },
        PROVIDER_NAMES.gemini,
      );
    } catch (error) {
      lastError = error;
      if (isRetryableModelError(error)) continue;
      throw error;
    }
    if (!res.ok) {
      const raw = await res.text();
      let json = null;
      try {
        json = JSON.parse(raw);
      } catch {
        /* Keep json as null. */
      }
      const error = new UpstreamError(
        mapUpstreamStatus(res.status),
        `${PROVIDER_NAMES.gemini} rejected the request (${res.status}). ${extractUpstreamError(json, raw)}`,
      );
      error.upstreamStatus = res.status;
      lastError = error;
      if (isRetryableModelError(error)) continue;
      throw error;
    }
    return { res, model: candidate };
  }
  throw lastError || new UpstreamError(502, `${PROVIDER_NAMES.gemini} is not available.`);
}

/* Read a Gemini SSE stream and yield each JSON chunk. */
async function* readGeminiSse(upstream) {
  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const parse = (line) => {
    if (!line.startsWith('data:')) return null;
    const data = line.slice(5).trim();
    if (!data || data === '[DONE]') return null;
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  };
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index;
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index).replace(/\r$/, '');
      buffer = buffer.slice(index + 1);
      const chunk = parse(line);
      if (chunk) yield chunk;
    }
  }
  const rest = parse(buffer.trim());
  if (rest) yield rest;
}

function anthropicToOpenAi(data, model) {
  const blocks = Array.isArray(data.content) ? data.content : [];
  const text = blocks
    .map((block) => (block?.type === 'text' && typeof block.text === 'string' ? block.text : ''))
    .filter(Boolean)
    .join('');
  let finish = 'stop';
  if (data.stop_reason === 'max_tokens') finish = 'length';
  else if (data.stop_reason === 'refusal') finish = 'content_filter';
  else if (data.stop_reason === 'tool_use') finish = 'tool_calls';
  const usage = data.usage || {};
  const promptTokens = Number(usage.input_tokens) || 0;
  const completionTokens = Number(usage.output_tokens) || 0;
  return {
    id: `chatcmpl-${crypto.randomBytes(8).toString('hex')}`,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: finish }],
    usage: { prompt_tokens: promptTokens, completion_tokens: completionTokens, total_tokens: promptTokens + completionTokens },
  };
}

async function callAnthropic(adminKey, body, model) {
  const url = `${PROVIDER_BASE.anthropic}/v1/messages`;
  const res = await fetchUpstream(
    url,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': adminKey.secret,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(toAnthropicPayload(body, model)),
    },
    PROVIDER_NAMES.anthropic,
  );
  const data = await parseUpstream(res, PROVIDER_NAMES.anthropic);
  return anthropicToOpenAi(data, model);
}

const PASSTHROUGH_FIELDS = [
  'temperature',
  'top_p',
  'max_tokens',
  'max_completion_tokens',
  'stop',
  'n',
  'presence_penalty',
  'frequency_penalty',
  'seed',
  'response_format',
  'tools',
  'tool_choice',
  'parallel_tool_calls',
  'reasoning_effort',
  'user',
];

async function callOpenAiCompatible(adminKey, body, model) {
  const provider = adminKey.provider;
  const base = PROVIDER_BASE[provider];
  const payload = { model, messages: body.messages, stream: false };
  for (const field of PASSTHROUGH_FIELDS) {
    if (body[field] !== undefined) payload[field] = body[field];
  }
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${adminKey.secret}` };
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = 'http://127.0.0.1';
    headers['X-Title'] = 'Arc AI Studio Proxy';
  }
  const res = await fetchUpstream(
    `${base}/chat/completions`,
    { method: 'POST', headers, body: JSON.stringify(payload) },
    PROVIDER_NAMES[provider],
  );
  const data = await parseUpstream(res, PROVIDER_NAMES[provider]);
  if (!Array.isArray(data.choices)) {
    throw new UpstreamError(502, `${PROVIDER_NAMES[provider]} returned a response with no choices.`);
  }
  const choices = data.choices.map((choice, index) => {
    const message = choice?.message && typeof choice.message === 'object' ? choice.message : {};
    const normalized = {
      ...message,
      role: 'assistant',
      content: message.content ?? null,
    };
    return {
      index: Number.isFinite(choice?.index) ? choice.index : index,
      message: normalized,
      finish_reason: choice?.finish_reason ?? 'stop',
    };
  });
  const usage = data.usage && typeof data.usage === 'object' ? data.usage : {};
  return {
    id: typeof data.id === 'string' ? data.id : `chatcmpl-${crypto.randomBytes(8).toString('hex')}`,
    object: 'chat.completion',
    created: Number.isFinite(data.created) ? data.created : Math.floor(Date.now() / 1000),
    model,
    choices,
    usage: {
      prompt_tokens: Number(usage.prompt_tokens) || 0,
      completion_tokens: Number(usage.completion_tokens) || 0,
      total_tokens: Number(usage.total_tokens) || 0,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Proxy: HTTP handlers                                                */
/* ------------------------------------------------------------------ */

function responseText(result) {
  const message = result.choices[0]?.message || {};
  const text = contentToText(message.content);
  if (text) return text;
  if (Array.isArray(message.tool_calls) && message.tool_calls.length > 0) {
    return JSON.stringify(message.tool_calls);
  }
  return '';
}

function writeSse(res, result) {
  res.writeHead(200, {
    ...CORS_HEADERS,
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });
  const base = {
    id: result.id,
    object: 'chat.completion.chunk',
    created: result.created,
    model: result.model,
  };
  const send = (payload) => res.write(`data: ${JSON.stringify(payload)}\n\n`);
  const choice = result.choices[0];
  const message = choice?.message || {};
  const delta = { role: 'assistant' };
  if (typeof message.content === 'string') delta.content = message.content;
  if (Array.isArray(message.tool_calls)) {
    delta.tool_calls = message.tool_calls.map((call, index) => ({
      index,
      id: call.id,
      type: call.type || 'function',
      function: { name: call.function?.name, arguments: call.function?.arguments },
    }));
  }
  send({ ...base, choices: [{ index: 0, delta, finish_reason: null }] });
  send({ ...base, choices: [{ index: 0, delta: {}, finish_reason: choice?.finish_reason || 'stop' }] });
  if (result.usage) send({ ...base, choices: [], usage: result.usage });
  res.write('data: [DONE]\n\n');
  res.end();
}

function handleModels(res, userKey) {
  const adminKey = db.adminKeys.find((key) => key.id === userKey.providerKeyId);
  const now = Date.now();
  const created = Math.floor(now / 1000);
  const createdAt = new Date(now).toISOString();
  const owner = adminKey?.provider || 'arc-proxy';
  const data = [];
  const seen = new Set();
  const add = (id, displayName, extra = {}) => {
    if (typeof id !== 'string' || !id || seen.has(id)) return;
    seen.add(id);
    data.push({
      id,
      object: 'model',
      type: 'model',
      created,
      created_at: createdAt,
      owned_by: owner,
      display_name: displayName || id,
      ...extra,
    });
  };
  if (adminKey) {
    const defaultModel = resolveModel('', adminKey);
    add(defaultModel, defaultModel);
  }
  /* Claude Desktop and Claude Code keep only model IDs that look like Claude models. */
  for (const alias of CLAUDE_ALIASES) {
    add(alias.id, alias.name, {
      anthropic_family_tier: alias.tier,
      context_length: 200000,
      capabilities: { vision: true, tools: true },
    });
  }
  if (adminKey && adminKey.provider !== 'openrouter') {
    const usable = cleanModels(adminKey.models)
      .map((name) => name.replace(/^models\//, ''))
      .filter((name) => !NON_CHAT_MODEL.test(name));
    for (const name of usable) add(name, name);
  }
  sendJson(res, 200, {
    object: 'list',
    data,
    has_more: false,
    first_id: data[0]?.id || null,
    last_id: data[data.length - 1]?.id || null,
  });
}

async function handleChatCompletions(req, res, userKey) {
  const startedAt = Date.now();
  let body;
  try {
    body = await readJson(req);
  } catch (error) {
    return sendApiError(res, error.status || 400, error.message || 'The request body is not valid JSON.');
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return sendApiError(
      res,
      400,
      'The request must include a non-empty "messages" array.',
      'invalid_request_error',
      'invalid_messages',
    );
  }

  const adminKey = db.adminKeys.find((key) => key.id === userKey.providerKeyId) || null;
  const prompt = messagesToPrompt(body.messages);

  if (!adminKey) {
    const message = 'No underlying API is paired with this key. Ask the administrator to add an API key.';
    logRequest({
      keyId: userKey.id,
      keyName: userKey.name,
      prompt,
      status: 503,
      error: message,
      latencyMs: Date.now() - startedAt,
    });
    return sendApiError(res, 503, message, 'server_error', 'no_upstream');
  }

  const model = resolveModel(body.model, adminKey);
  let result;
  try {
    if (adminKey.provider === 'gemini') result = await callGemini(adminKey, body, model);
    else if (adminKey.provider === 'anthropic') result = await callAnthropic(adminKey, body, model);
    else result = await callOpenAiCompatible(adminKey, body, model);
  } catch (error) {
    const status = error instanceof UpstreamError ? error.status : 502;
    const message = error?.message || 'The proxy could not complete the request.';
    logRequest({
      keyId: userKey.id,
      keyName: userKey.name,
      provider: adminKey.provider,
      providerName: adminKey.providerName,
      model,
      prompt,
      status,
      error: message,
      latencyMs: Date.now() - startedAt,
    });
    return sendApiError(res, status, message, 'upstream_error', 'upstream_error');
  }

  const usage = result.usage || {};
  const response = responseText(result);
  logRequest({
    keyId: userKey.id,
    keyName: userKey.name,
    provider: adminKey.provider,
    providerName: adminKey.providerName,
    model,
    prompt,
    response,
    status: 200,
    promptTokens: usage.prompt_tokens,
    completionTokens: usage.completion_tokens,
    latencyMs: Date.now() - startedAt,
  });

  if (body.stream === true) {
    writeSse(res, result);
  } else {
    sendJson(res, 200, result);
  }
}

/* ------------------------------------------------------------------ */
/* Proxy: Anthropic Messages format (Claude Desktop / Claude Code)     */
/* ------------------------------------------------------------------ */

function sendAnthropicError(res, status, message, type) {
  const errorType =
    type ||
    (status === 401
      ? 'authentication_error'
      : status === 429
        ? 'rate_limit_error'
        : status === 404
          ? 'not_found_error'
          : status >= 500
            ? 'api_error'
            : 'invalid_request_error');
  sendJson(res, status, { type: 'error', error: { type: errorType, message } });
}

function anthropicText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((block) => {
      if (typeof block === 'string') return block;
      if (block?.type === 'text' && typeof block.text === 'string') return block.text;
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

/* Convert an Anthropic Messages request into the internal chat-completions shape. */
function anthropicToChatBody(body) {
  const messages = [];
  const system = anthropicText(body.system);
  if (system) messages.push({ role: 'system', content: system });

  for (const message of Array.isArray(body.messages) ? body.messages : []) {
    const role = message?.role === 'assistant' ? 'assistant' : 'user';
    const content = message?.content;
    if (typeof content === 'string') {
      messages.push({ role, content });
      continue;
    }
    if (!Array.isArray(content)) continue;
    const parts = [];
    const toolCalls = [];
    const toolResults = [];
    for (const block of content) {
      if (typeof block === 'string') {
        if (block) parts.push({ type: 'text', text: block });
        continue;
      }
      if (!block || typeof block !== 'object') continue;
      if (block.type === 'text') {
        if (block.text) parts.push({ type: 'text', text: block.text });
      } else if (block.type === 'image') {
        const source = block.source || {};
        if (source.type === 'base64' && source.data) {
          parts.push({
            type: 'image_url',
            image_url: { url: `data:${source.media_type || 'image/png'};base64,${source.data}` },
          });
        } else if (source.type === 'url' && source.url) {
          parts.push({ type: 'image_url', image_url: { url: source.url } });
        }
      } else if (block.type === 'tool_use') {
        const id = typeof block.id === 'string' && block.id ? block.id : `call_${crypto.randomBytes(8).toString('hex')}`;
        toolCalls.push({
          id,
          type: 'function',
          function: { name: String(block.name || 'tool'), arguments: JSON.stringify(block.input ?? {}) },
        });
      } else if (block.type === 'tool_result') {
        toolResults.push({
          role: 'tool',
          tool_call_id: String(block.tool_use_id || ''),
          content: anthropicText(block.content),
        });
      }
    }
    if (toolResults.length > 0) messages.push(...toolResults);
    if (role === 'assistant') {
      if (toolCalls.length > 0) {
        const textParts = parts.map((part) => (part.type === 'text' ? part.text : '')).filter(Boolean);
        const entry = { role: 'assistant', content: textParts.length ? textParts.join('\n') : null, tool_calls: toolCalls };
        messages.push(entry);
      } else if (parts.length > 0) {
        messages.push({ role: 'assistant', content: parts });
      }
    } else if (parts.length > 0) {
      messages.push({ role: 'user', content: parts });
    }
  }

  const out = { messages, stream: false };
  const tools = [];
  for (const tool of Array.isArray(body.tools) ? body.tools : []) {
    /* Skip Anthropic built-in tools that have no JSON schema (web search, computer use, ...). */
    if (!tool || typeof tool.name !== 'string' || !tool.input_schema || typeof tool.input_schema !== 'object') continue;
    tools.push({
      type: 'function',
      function: { name: tool.name, description: tool.description || '', parameters: tool.input_schema },
    });
  }
  if (tools.length > 0) {
    out.tools = tools;
    const choice = body.tool_choice;
    if (choice && typeof choice === 'object') {
      if (choice.type === 'any') out.tool_choice = 'required';
      else if (choice.type === 'none') out.tool_choice = 'none';
      else if (choice.type === 'tool' && choice.name) {
        out.tool_choice = { type: 'function', function: { name: choice.name } };
      } else out.tool_choice = 'auto';
    }
  }
  if (typeof body.max_tokens === 'number' && body.max_tokens > 0) out.max_tokens = body.max_tokens;
  if (typeof body.temperature === 'number') out.temperature = body.temperature;
  if (typeof body.top_p === 'number') out.top_p = body.top_p;
  if (Array.isArray(body.stop_sequences) && body.stop_sequences.length > 0) out.stop = body.stop_sequences;
  return out;
}

function openAiToAnthropicMessage(result, model) {
  const choice = Array.isArray(result.choices) ? result.choices[0] || {} : {};
  const message = choice.message || {};
  const content = [];
  const text = contentToText(message.content);
  if (text) content.push({ type: 'text', text });
  for (const call of Array.isArray(message.tool_calls) ? message.tool_calls : []) {
    let input = {};
    try {
      const parsed = JSON.parse(call.function?.arguments || '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) input = parsed;
      else if (parsed !== undefined) input = { value: parsed };
    } catch {
      input = {};
    }
    content.push({
      type: 'tool_use',
      id: call.id || `toolu_${crypto.randomBytes(8).toString('hex')}`,
      name: call.function?.name || 'tool',
      input,
    });
  }
  if (content.length === 0) content.push({ type: 'text', text: '' });
  let stopReason = 'end_turn';
  if (choice.finish_reason === 'length') stopReason = 'max_tokens';
  else if (choice.finish_reason === 'tool_calls' || content.some((block) => block.type === 'tool_use')) stopReason = 'tool_use';
  const usage = result.usage || {};
  return {
    id: `msg_${crypto.randomBytes(12).toString('hex')}`,
    type: 'message',
    role: 'assistant',
    model,
    content,
    stop_reason: stopReason,
    stop_sequence: null,
    usage: {
      input_tokens: Number(usage.prompt_tokens) || 0,
      output_tokens: Number(usage.completion_tokens) || 0,
    },
  };
}

function writeAnthropicSse(res, message) {
  res.writeHead(200, {
    ...CORS_HEADERS,
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  send('message_start', {
    type: 'message_start',
    message: {
      ...message,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { ...message.usage, output_tokens: 0 },
    },
  });
  let index = 0;
  for (const block of message.content) {
    if (block.type === 'text') {
      send('content_block_start', { type: 'content_block_start', index, content_block: { type: 'text', text: '' } });
      if (block.text) {
        send('content_block_delta', { type: 'content_block_delta', index, delta: { type: 'text_delta', text: block.text } });
      }
      send('content_block_stop', { type: 'content_block_stop', index });
      index += 1;
    } else if (block.type === 'tool_use') {
      send('content_block_start', {
        type: 'content_block_start',
        index,
        content_block: { type: 'tool_use', id: block.id, name: block.name, input: {} },
      });
      send('content_block_delta', {
        type: 'content_block_delta',
        index,
        delta: { type: 'input_json_delta', partial_json: JSON.stringify(block.input || {}) },
      });
      send('content_block_stop', { type: 'content_block_stop', index });
      index += 1;
    }
  }
  send('message_delta', {
    type: 'message_delta',
    delta: { stop_reason: message.stop_reason, stop_sequence: null },
    usage: { output_tokens: message.usage.output_tokens },
  });
  send('message_stop', { type: 'message_stop' });
  res.end();
}

/* Stream a Gemini reply to the client in Anthropic SSE format. */
async function handleAnthropicGeminiStream(res, userKey, adminKey, chatBody, model, requestedModel, prompt, startedAt) {
  let opened;
  try {
    opened = await openGeminiStream(adminKey, chatBody, model);
  } catch (error) {
    const status = error instanceof UpstreamError ? error.status : 502;
    const message = error?.message || 'The proxy could not complete the request.';
    logRequest({
      keyId: userKey.id,
      keyName: userKey.name,
      provider: adminKey.provider,
      providerName: adminKey.providerName,
      model,
      prompt,
      status,
      error: message,
      latencyMs: Date.now() - startedAt,
    });
    return sendAnthropicError(res, status, message);
  }

  const usedModel = opened.model || model;
  res.writeHead(200, {
    ...CORS_HEADERS,
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  send('message_start', {
    type: 'message_start',
    message: {
      id: `msg_${crypto.randomBytes(12).toString('hex')}`,
      type: 'message',
      role: 'assistant',
      model: requestedModel,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 0, output_tokens: 0 },
    },
  });

  let index = -1;
  let textOpen = false;
  let hasTool = false;
  let text = '';
  let finishReason = null;
  let usage = {};
  let streamError = null;
  try {
    for await (const chunk of readGeminiSse(opened.res)) {
      if (chunk?.usageMetadata) usage = chunk.usageMetadata;
      const candidate = Array.isArray(chunk?.candidates) ? chunk.candidates[0] : undefined;
      if (candidate?.finishReason) finishReason = candidate.finishReason;
      const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
      for (const part of parts) {
        if (typeof part?.text === 'string' && part.text && !part.thought) {
          if (!textOpen) {
            index += 1;
            textOpen = true;
            send('content_block_start', { type: 'content_block_start', index, content_block: { type: 'text', text: '' } });
          }
          text += part.text;
          send('content_block_delta', { type: 'content_block_delta', index, delta: { type: 'text_delta', text: part.text } });
        } else if (part?.functionCall && typeof part.functionCall.name === 'string') {
          if (textOpen) {
            send('content_block_stop', { type: 'content_block_stop', index });
            textOpen = false;
          }
          index += 1;
          hasTool = true;
          const id = `toolu_${crypto.randomBytes(8).toString('hex')}`;
          send('content_block_start', {
            type: 'content_block_start',
            index,
            content_block: { type: 'tool_use', id, name: part.functionCall.name, input: {} },
          });
          send('content_block_delta', {
            type: 'content_block_delta',
            index,
            delta: { type: 'input_json_delta', partial_json: JSON.stringify(part.functionCall.args ?? {}) },
          });
          send('content_block_stop', { type: 'content_block_stop', index });
        }
      }
    }
  } catch (error) {
    streamError = error?.message || 'The stream failed.';
    if (textOpen) send('content_block_stop', { type: 'content_block_stop', index });
    send('error', { type: 'error', error: { type: 'api_error', message: streamError } });
    res.end();
    logRequest({
      keyId: userKey.id,
      keyName: userKey.name,
      provider: adminKey.provider,
      providerName: adminKey.providerName,
      model: usedModel,
      prompt,
      response: text,
      status: 502,
      error: streamError,
      latencyMs: Date.now() - startedAt,
    });
    return;
  }

  if (textOpen) {
    send('content_block_stop', { type: 'content_block_stop', index });
    textOpen = false;
  }
  if (index < 0) {
    send('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
    send('content_block_stop', { type: 'content_block_stop', index: 0 });
  }

  const promptTokens = Number(usage.promptTokenCount) || 0;
  const completionTokens = Number(usage.candidatesTokenCount) || 0;
  let stopReason = 'end_turn';
  if (finishReason === 'MAX_TOKENS') stopReason = 'max_tokens';
  else if (typeof finishReason === 'string' && /SAFETY|RECITATION|BLOCKLIST|PROHIBITED/i.test(finishReason)) stopReason = 'refusal';
  else if (hasTool) stopReason = 'tool_use';
  send('message_delta', {
    type: 'message_delta',
    delta: { stop_reason: stopReason, stop_sequence: null },
    usage: { output_tokens: completionTokens },
  });
  send('message_stop', { type: 'message_stop' });
  res.end();

  logRequest({
    keyId: userKey.id,
    keyName: userKey.name,
    provider: adminKey.provider,
    providerName: adminKey.providerName,
    model: usedModel,
    prompt,
    response: text,
    status: 200,
    promptTokens,
    completionTokens,
    latencyMs: Date.now() - startedAt,
  });
}

async function handleAnthropicMessages(req, res, userKey) {
  const startedAt = Date.now();
  let body;
  try {
    body = await readJson(req);
  } catch (error) {
    return sendAnthropicError(res, error.status || 400, error.message || 'The request body is not valid JSON.');
  }
  if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
    return sendAnthropicError(res, 400, 'The request must include a non-empty "messages" array.');
  }

  const adminKey = db.adminKeys.find((key) => key.id === userKey.providerKeyId) || null;
  const chatBody = anthropicToChatBody(body);
  const prompt = messagesToPrompt(chatBody.messages);

  if (!adminKey) {
    const message = 'No underlying API is paired with this key. Ask the administrator to add an API key.';
    logRequest({
      keyId: userKey.id,
      keyName: userKey.name,
      prompt,
      status: 503,
      error: message,
      latencyMs: Date.now() - startedAt,
    });
    return sendAnthropicError(res, 503, message);
  }

  const model = resolveModel(body.model, adminKey);
  const requestedModel = typeof body.model === 'string' && body.model ? body.model : model;

  /* Forward to an Anthropic upstream unchanged so streaming and tool use pass through. */
  if (adminKey.provider === 'anthropic') {
    const payload = { ...body, model };
    if (!(Number(payload.max_tokens) > 0)) payload.max_tokens = 1024;
    let upstream;
    try {
      upstream = await fetchUpstream(
        `${PROVIDER_BASE.anthropic}/v1/messages`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': adminKey.secret,
            'anthropic-version': req.headers['anthropic-version'] || '2023-06-01',
          },
          body: JSON.stringify(payload),
        },
        PROVIDER_NAMES.anthropic,
      );
    } catch (error) {
      const status = error instanceof UpstreamError ? error.status : 502;
      const message = error?.message || 'The proxy could not complete the request.';
      logRequest({
        keyId: userKey.id,
        keyName: userKey.name,
        provider: adminKey.provider,
        providerName: adminKey.providerName,
        model,
        prompt,
        status,
        error: message,
        latencyMs: Date.now() - startedAt,
      });
      return sendAnthropicError(res, status, message);
    }
    const contentType = upstream.headers.get('content-type') || (body.stream === true ? 'text/event-stream; charset=utf-8' : 'application/json; charset=utf-8');
    if (!upstream.ok) {
      const raw = await upstream.text();
      let json = null;
      try {
        json = JSON.parse(raw);
      } catch {
        /* Keep json as null. */
      }
      const status = mapUpstreamStatus(upstream.status);
      const message = `${PROVIDER_NAMES.anthropic} rejected the request (${upstream.status}). ${extractUpstreamError(json, raw)}`;
      logRequest({
        keyId: userKey.id,
        keyName: userKey.name,
        provider: adminKey.provider,
        providerName: adminKey.providerName,
        model,
        prompt,
        status,
        error: message,
        latencyMs: Date.now() - startedAt,
      });
      return sendAnthropicError(res, status, message);
    }
    if (body.stream === true && upstream.body) {
      res.writeHead(upstream.status, {
        ...CORS_HEADERS,
        'content-type': contentType,
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      });
      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
      } catch {
        /* The client closed the stream. */
      }
      res.end();
      logRequest({
        keyId: userKey.id,
        keyName: userKey.name,
        provider: adminKey.provider,
        providerName: adminKey.providerName,
        model,
        prompt,
        response: '',
        status: 200,
        latencyMs: Date.now() - startedAt,
      });
      return;
    }
    const raw = await upstream.text();
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      /* Keep parsed as null. */
    }
    const text = Array.isArray(parsed?.content)
      ? parsed.content
          .filter((block) => block?.type === 'text' && typeof block.text === 'string')
          .map((block) => block.text)
          .join('')
      : '';
    logRequest({
      keyId: userKey.id,
      keyName: userKey.name,
      provider: adminKey.provider,
      providerName: adminKey.providerName,
      model,
      prompt,
      response: text,
      status: 200,
      promptTokens: Number(parsed?.usage?.input_tokens) || 0,
      completionTokens: Number(parsed?.usage?.output_tokens) || 0,
      latencyMs: Date.now() - startedAt,
    });
    res.writeHead(upstream.status, {
      ...CORS_HEADERS,
      'content-type': contentType,
      'content-length': Buffer.byteLength(raw),
    });
    return res.end(raw);
  }

  if (adminKey.provider === 'gemini' && body.stream === true) {
    return handleAnthropicGeminiStream(res, userKey, adminKey, chatBody, model, requestedModel, prompt, startedAt);
  }

  let result;
  try {
    if (adminKey.provider === 'gemini') result = await callGemini(adminKey, chatBody, model);
    else result = await callOpenAiCompatible(adminKey, chatBody, model);
  } catch (error) {
    const status = error instanceof UpstreamError ? error.status : 502;
    const message = error?.message || 'The proxy could not complete the request.';
    logRequest({
      keyId: userKey.id,
      keyName: userKey.name,
      provider: adminKey.provider,
      providerName: adminKey.providerName,
      model,
      prompt,
      status,
      error: message,
      latencyMs: Date.now() - startedAt,
    });
    return sendAnthropicError(res, status, message);
  }

  const message = openAiToAnthropicMessage(result, requestedModel);
  const usage = result.usage || {};
  logRequest({
    keyId: userKey.id,
    keyName: userKey.name,
    provider: adminKey.provider,
    providerName: adminKey.providerName,
    model,
    prompt,
    response: responseText(result),
    status: 200,
    promptTokens: usage.prompt_tokens,
    completionTokens: usage.completion_tokens,
    latencyMs: Date.now() - startedAt,
  });
  if (body.stream === true) writeAnthropicSse(res, message);
  else sendJson(res, 200, message);
}

/* ------------------------------------------------------------------ */
/* Static files                                                        */
/* ------------------------------------------------------------------ */

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('Method not allowed');
  }
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('The dashboard is not built. Run "npm run build" first.');
  }

  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = pathname;
  }
  let relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  let filePath = path.resolve(DIST_DIR, relative);
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('Forbidden');
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    if (path.extname(relative)) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    filePath = path.join(DIST_DIR, 'index.html');
  }
  const type = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
  const data = fs.readFileSync(filePath);
  res.writeHead(200, {
    'content-type': type,
    'content-length': data.length,
    'cache-control': path.basename(filePath) === 'index.html' ? 'no-cache' : 'public, max-age=3600',
  });
  if (req.method === 'HEAD') res.end();
  else res.end(data);
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

async function handleRequest(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const normalizedPath = url.pathname.replace(/\/{2,}/g, '/');
  const pathname = normalizedPath.replace(/\/+$/, '') || '/';
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    return res.end();
  }

  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      adminKeys: db.adminKeys.length,
      userKeys: db.userKeys.length,
      requests: db.requests.length,
    });
  }

  if (pathname === '/api/admin/keys' || pathname.startsWith('/api/admin/keys/')) {
    const keyId = pathname.startsWith('/api/admin/keys/')
      ? decodeURIComponent(pathname.slice('/api/admin/keys/'.length))
      : undefined;
    return handleAdminKeys(req, res, method, keyId);
  }

  if (pathname === '/api/keys' || pathname.startsWith('/api/keys/')) {
    const keyId = pathname.startsWith('/api/keys/')
      ? decodeURIComponent(pathname.slice('/api/keys/'.length))
      : undefined;
    return handleUserKeys(req, res, method, keyId);
  }

  if (pathname === '/api/logs' && method === 'GET') {
    const keyId = url.searchParams.get('keyId');
    const adminKeyId = url.searchParams.get('adminKeyId');
    const limitParam = Number(url.searchParams.get('limit') || 100);
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.floor(limitParam), 1), 500) : 100;
    const userLookup = new Map(db.userKeys.map((key) => [key.id, key]));
    const adminLookup = new Map(db.adminKeys.map((key) => [key.id, key]));
    let records = db.requests;
    if (keyId) records = records.filter((item) => item.keyId === keyId);
    const enriched = records.map((item) => {
      const userKey = item.keyId ? userLookup.get(item.keyId) : null;
      const adminId = item.adminKeyId || userKey?.providerKeyId || null;
      const adminKey = adminId ? adminLookup.get(adminId) : null;
      return {
        ...item,
        keyName: userKey?.name || item.keyName || null,
        keyMask: item.keyMask || (userKey ? maskSecret(userKey.secret) : null),
        adminKeyId: adminId,
        adminKeyMask: adminKey ? adminKey.keyMask || maskSecret(adminKey.secret) : null,
        adminProviderName: adminKey?.providerName || null,
      };
    });
    const filtered = adminKeyId ? enriched.filter((item) => item.adminKeyId === adminKeyId) : enriched;
    return sendJson(res, 200, { logs: filtered.slice(-limit).reverse() });
  }

  /* Accept /v1/..., /api/v1/..., and the same paths without the version prefix. */
  let proxyPath = pathname;
  if (proxyPath.startsWith('/api/')) proxyPath = proxyPath.slice(4);
  if (proxyPath.startsWith('/v1/')) proxyPath = proxyPath.slice(3);
  const isProxyPath =
    proxyPath === '/models' ||
    proxyPath === '/chat/completions' ||
    proxyPath === '/messages' ||
    proxyPath === '/messages/count_tokens' ||
    proxyPath === '/key';
  const isAnthropicPath = proxyPath === '/messages' || proxyPath === '/messages/count_tokens';

  if (isProxyPath) {
    const userKey = getUserKey(req);
    if (!userKey) {
      const message = 'Invalid API key. Use a key created on the Arc AI Studio API Keys page.';
      if (isAnthropicPath) return sendAnthropicError(res, 401, message, 'authentication_error');
      return sendApiError(res, 401, message, 'invalid_request_error', 'invalid_api_key');
    }
    if (method === 'GET' && proxyPath === '/models') {
      return handleModels(res, userKey);
    }
    if (method === 'POST' && proxyPath === '/messages') {
      return handleAnthropicMessages(req, res, userKey);
    }
    if (method === 'POST' && proxyPath === '/messages/count_tokens') {
      const body = await readJson(req);
      const chat = anthropicToChatBody(body || {});
      const text = messagesToPrompt(chat.messages) + (chat.tools ? JSON.stringify(chat.tools) : '');
      return sendJson(res, 200, { input_tokens: Math.max(1, Math.ceil(text.length / 4)) });
    }
    if (method === 'GET' && proxyPath === '/key') {
      return sendJson(res, 200, {
        data: {
          label: userKey.name,
          limit: null,
          usage: 0,
          is_free_tier: true,
          provider: userKey.providerName || null,
          model: userKey.model || null,
        },
      });
    }
    if (method === 'POST' && proxyPath === '/chat/completions') {
      return handleChatCompletions(req, res, userKey);
    }
    return sendApiError(res, 405, 'Method not allowed.', 'invalid_request_error');
  }

  if (pathname.startsWith('/api') || pathname.startsWith('/v1')) {
    return sendApiError(res, 404, 'Not found.', 'invalid_request_error');
  }

  return serveStatic(req, res, normalizedPath);
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    if (res.headersSent) {
      res.end();
      return;
    }
    if (error instanceof HttpError) {
      sendApiError(res, error.status, error.message, error.type, error.code);
      return;
    }
    console.error('[arc-proxy] Request failed.', error);
    sendApiError(res, 500, 'The proxy server hit an unexpected error.', 'server_error');
  });
});

server.listen(PORT, HOST, () => {
  /* Update stored default models, because preferred model names change over time. */
  let changed = false;
  for (const userKey of db.userKeys) {
    const adminKey = db.adminKeys.find((key) => key.id === userKey.providerKeyId);
    if (!adminKey) continue;
    const model = resolveModel('', adminKey);
    if (userKey.model !== model) {
      userKey.model = model;
      changed = true;
    }
  }
  if (changed) saveDb();
  console.log(`[arc-proxy] Listening on http://${HOST}:${PORT}`);
  console.log(`[arc-proxy] Admin keys: ${db.adminKeys.length} · User keys: ${db.userKeys.length}`);
});
