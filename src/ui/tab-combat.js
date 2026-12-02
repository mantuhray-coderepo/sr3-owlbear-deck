import { getAllSceneEntities } from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';

export function renderCombatTab(container, state) {
  const entities = getAllSceneEntities(state);
  container.innerHTML = `
    <div class="status-card">
      <p><strong>Physical Combat Tracker</strong></p>
      <p style="color: var(--text-muted); margin-top: 6px;">
        Scene roster ready with ${entities.length} configured entit${entities.length === 1 ? 'y' : 'ies'}. Initiative & combat turn automation will wire into this roster next.
      </p>
    </div>
  `;
}
