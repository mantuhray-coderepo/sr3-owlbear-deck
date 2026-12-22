/**
 * Extension entrypoint: initializes Owlbear Rodeo SDK sync, reactive UI rendering,
 * and a global async error boundary (OWASP A10).
 */
import { initOBRSync, notifyError } from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import { initUI } from 'https://sr3-owlbear-deck.onrender.com/src/ui/render.js';

window.addEventListener('unhandledrejection', (event) => {
  event.preventDefault();
  notifyError(event.reason, 'An unexpected asynchronous error occurred.');
});

window.addEventListener('error', (event) => {
  notifyError(event.error || new Error(event.message || 'Unexpected runtime error'));
});

initUI();
initOBRSync();
