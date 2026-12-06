/**
 * Input validation, numeric clamping, string sanitization, and JSON upload guards.
 */
export const MAX_UPLOAD_BYTES = 512 * 1024; // 512 KB
export const MAX_JSON_DEPTH = 12;

export function clampInt(val, min = 0, max = 100, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

export function clampFloat(val, min = 0, max = 100, fallback = 0, decimals = 2) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(min, Math.min(max, n));
  const factor = Math.pow(10, Math.max(0, decimals));
  return Math.round(clamped * factor) / factor;
}

export function sanitizeName(val, fallback = 'Unnamed') {
  const clean = String(val ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 60);
  return clean || fallback;
}

export function sanitizeText(val, maxLen = 500, fallback = '') {
  if (val === null || val === undefined) return fallback;
  const clean = String(val)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .slice(0, maxLen);
  return clean;
}

export function sanitizeDamageCode(val, fallback = '6M') {
  const clean = String(val ?? '').trim().toUpperCase();
  const match = clean.match(/^(\d{1,2})\s*([LMSD])/);
  if (!match) return fallback;
  const pwr = clampInt(match[1], 1, 30, 6);
  return `${pwr}${match[2]}`;
}

export function validateJsonFileMeta(file) {
  if (!file) return { ok: false, error: 'No file selected.' };
  const name = String(file.name || '').toLowerCase();
  const type = String(file.type || '').toLowerCase();
  if (!name.endsWith('.json') && type && type !== 'application/json' && type !== 'text/plain') {
    return { ok: false, error: 'Only .json files are accepted.' };
  }
  if (Number(file.size) > MAX_UPLOAD_BYTES) {
    return { ok: false, error: `File exceeds maximum size of ${Math.round(MAX_UPLOAD_BYTES / 1024)} KB.` };
  }
  return { ok: true };
}

function measureDepth(obj, depth = 0) {
  if (depth > MAX_JSON_DEPTH) return depth;
  if (!obj || typeof obj !== 'object') return depth;
  let max = depth;
  const values = Array.isArray(obj) ? obj : Object.values(obj);
  for (const v of values) {
    if (v && typeof v === 'object') {
      const d = measureDepth(v, depth + 1);
      if (d > max) max = d;
      if (max > MAX_JSON_DEPTH) return max;
    }
  }
  return max;
}

export function validateJsonContent(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    return { ok: false, error: 'JSON content is empty.' };
  }
  if (jsonText.length > MAX_UPLOAD_BYTES) {
    return { ok: false, error: `JSON payload exceeds maximum size of ${Math.round(MAX_UPLOAD_BYTES / 1024)} KB.` };
  }
  try {
    const parsed = JSON.parse(jsonText);
    if (measureDepth(parsed) > MAX_JSON_DEPTH) {
      return { ok: false, error: `JSON nesting depth exceeds maximum of ${MAX_JSON_DEPTH}.` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Malformed JSON.' };
  }
}
