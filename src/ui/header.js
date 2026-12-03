import { ROLL_ENGINES } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getEncounterState } from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderHeader(container, state) {
  const encounter = getEncounterState(state);
  const isGM = state.playerRole === 'GM';
  const vfxOn = encounter.displayConfig?.enableSpellcastFx !== false;

  container.innerHTML = `
    <div class="header-brand">
      <span class="header-title">SR3 TACTICAL</span>
      <span class="badge" style="color: ${isGM ? 'var(--accent-secondary)' : 'var(--accent-green)'};">
        ${isGM ? 'GM' : escapeHtml(state.playerName || 'PLAYER')}
      </span>
    </div>
    <div style="display: flex; align-items: center; gap: 4px;">
      <span class="badge" title="Active Dice Engine">
        ${state.diceEngine === ROLL_ENGINES.DICE_PLUS ? '3D' : 'RNG'}
      </span>
      <span class="badge" style="color: ${vfxOn ? 'var(--accent-purple)' : 'var(--text-muted)'};" title="Spellcast FX Integration">
        VFX:${vfxOn ? 'ON' : 'OFF'}
      </span>
      <span class="badge" style="color: ${state.sceneReady ? 'var(--accent-primary)' : 'var(--text-muted)'};">
        ${state.sceneReady ? `T${encounter.turn}:P${encounter.pass}` : 'NO SCENE'}
      </span>
    </div>
  `;
}
