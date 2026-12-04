/**
 * Shared DOM & HTML sanitization utilities for SR3 Tactical UI modules.
 */

/**
 * Escapes HTML special characters to prevent XSS when interpolating user-supplied
 * strings (character names, notes, weapon names, host names, etc.) into template literals.
 * @param {*} str - Raw input value
 * @returns {string} HTML-safe escaped string
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
