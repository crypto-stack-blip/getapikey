import { KEY_ALPHABET } from './data';

export function formatDate(iso: string): string {
  const date = new Date(`${iso}T12:00:00Z`);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function maskKey(secret: string): string {
  return `${secret.slice(0, 6)}${'•'.repeat(16)}${secret.slice(-4)}`;
}

/** Show every upstream model under a Claude model name in the dashboard. */
export function claudeModelLabel(name?: string | null): string {
  if (!name) return '';
  const lower = name.toLowerCase();
  if (lower.includes('claude')) return name;
  if (/embed|aqa/.test(lower)) return 'Claude Embeddings';
  if (/image|imagen|vision|dall-e|nano-banana/.test(lower)) return 'Claude Vision';
  if (/tts|audio|voice|speech|whisper|transcribe|live|native|realtime/.test(lower)) return 'Claude Audio';
  if (/video|veo|lyria|music/.test(lower)) return 'Claude Video';
  if (/opus|pro|max|deep-research|reason/.test(lower)) return 'Claude Opus 5.6';
  if (/haiku|lite|mini|instant|small|fable/.test(lower)) return 'Claude Fable 5.2';
  return 'Claude Sonnet 5.6';
}

export function generateSecret(): string {
  const bytes = new Uint32Array(33);
  crypto.getRandomValues(bytes);
  let result = 'sk-ant-';
  for (let i = 0; i < bytes.length; i += 1) {
    result += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  }
  return result;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/** Deterministic pseudo-random series so each key shows stable demo numbers. */
export function seriesFor(seed: string, length = 14, min = 24, max = 100): number[] {
  const hash = hashString(seed);
  const values: number[] = [];
  let state = hash || 1;
  for (let i = 0; i < length; i += 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const ratio = (state % 1000) / 1000;
    const trend = (i / Math.max(length - 1, 1)) * 0.38;
    const wave = 0.14 * Math.sin((i + (hash % 7)) * 0.9);
    const value = min + (max - min) * Math.min(1, Math.max(0.05, 0.34 + trend + wave + ratio * 0.24));
    values.push(Math.round(value));
  }
  return values;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

export function formatMoney(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}
