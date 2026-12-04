/**
 * Application entrypoint for SR3 Tactical.
 * Initializes the reactive UI renderer and connects to the Owlbear Rodeo SDK.
 */
import { initOBRSync } from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import { initUI } from 'https://sr3-owlbear-deck.onrender.com/src/ui/render.js';

initUI();
initOBRSync();
