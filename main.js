/**
 * Application entrypoint for SR3 Tactical.
 * Initializes the reactive UI renderer, connects to the Owlbear Rodeo SDK,
 * and registers a global unhandledrejection safety net (OWASP A10).
 */
import { initOBRSync, notifyError } from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import { initUI } from 'https://sr3-owlbear-deck.onrender.com/src/ui/render.js';

window.addEventListener('unhandledrejection', (event) => {
  event.preventDefault();
  notifyError(event.reason, 'An unexpected asynchronous error occurred.');
});

initUI();
initOBRSync();
