/**
 * Centralized input validation, numeric clamping, text sanitization, and
 * hardened JSON file upload verification for SR3 Tactical (OWASP A05/A06/A08).
 */

export const MAX_UPLOAD_BYTES = 512 * 1024; // 512 KB
export const MAX_JSON_DEPTH = 12;
export const NAME_MIN_LEN = 1;
export const NAME_MAX_LEN = 40;

/**
 * Clamps a numeric input to a finite integer within [min, max].
 * Rejects NaN, Infinity, and -Infinity.
 */
export function clampInt(val, min, max, fallback = min) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

/**
 * Clamps a numeric input to a finite float within [min, max], rounded to `decimals`.
 * Rejects NaN, Infinity, and -Infinity.
 */
export function clampFloat(val, min, max, fallback = min, decimals = 2) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(min, Math.min(max, n));
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

/**
 * Strips null bytes and non-printable ASCII control characters (preserving tabs/newlines)
 * and enforces a strict maximum character length.
 */
export function sanitizeText(val, maxLen = 200, fallback = '') {
  if (val === null || val === undefined) return fallback;
  const cleaned = String(val)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .slice(0, maxLen);
  return cleaned || fallback;
}

/**
 * Enforces the 1-40 character name policy (trimmed, control-char stripped).
 */
export function sanitizeName(val, fallback = 'Unnamed') {
  const cleaned = sanitizeText(val, NAME_MAX_LEN, '').trim();
  if (cleaned.length < NAME_MIN_LEN) return fallback.slice(0, NAME_MAX_LEN);
  return cleaned.slice(0, NAME_MAX_LEN);
}

/**
 * Validates and normalizes an SR3 damage code (e.g., "9M", "12S") with Power clamped to [1, 50].
 */
export function sanitizeDamageCode(val, fallback = '6M') {
  const clean = sanitizeText(val, 16, fallback).trim().toUpperCase();
  const match = clean.match(/^(\d+)\s*([LMSD])/);
  if (!match) return fallback;
  const power = clampInt(match[1], 1, 50, 6);
  return `${power}${match[2]}`;
}

/**
 * Checks whether a File object meets extension, MIME, and 512 KB size constraints
 * before FileReader reads it into memory.
 */
export function validateJsonFileMeta(file) {
  if (!file) return { ok: false, error: 'No file selected.' };
  const name = String(file.name || '').toLowerCase();
  const type = String(file.type || '').toLowerCase();
  const allowedMime = type === '' || type === 'application/json' || type === 'text/json' || type === 'text/plain';

  if (!name.endsWith('.json') || !allowedMime) {
    return { ok: false, error: 'Invalid file type. Only .json files are permitted.' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'File exceeds 512 KB limit. Please upload a smaller encounter JSON.' };
  }
  return { ok: true, error: '' };
}

/**
 * Validates raw JSON text content before JSON.parse():
 * - Rejects payloads > 512 KB
 * - Rejects null bytes / binary control characters
 * - Rejects deeply nested JSON (> MAX_JSON_DEPTH) to prevent stack exhaustion / UI freeze
 */
export function validateJsonContent(text) {
  if (typeof text !== 'string' || text.trim().length === 0) {
    return { ok: false, error: 'JSON input is empty.' };
  }
  if (text.length > MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'JSON text exceeds 512 KB limit.' };
  }
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text)) {
    return { ok: false, error: 'Binary or control characters detected. Upload rejected.' };
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{' || ch === '[') {
      depth++;
      if (depth > MAX_JSON_DEPTH) {
        return { ok: false, error: `JSON nesting exceeds maximum depth of ${MAX_JSON_DEPTH}.` };
      }
    } else if (ch === '}' || ch === ']') {
      depth--;
    }
  }

  return { ok: true, error: '' };
}
