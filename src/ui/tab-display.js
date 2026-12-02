import {
  forceSyncTokenAttachments,
  getAllSceneEntities,
  getEncounterState,
  updateDisplayConfig
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderDisplayTab(container, state) {
  if (state.playerRole !== 'GM') {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>GM Access Only</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Token display configuration is restricted to the Game Master.
        </p>
      </div>
    `;
    return;
  }

  if (!state.sceneReady) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Active Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Open or select a scene in Owlbear Rodeo to configure token display attachments.
        </p>
      </div>
    `;
    return;
  }

  const encounter = getEncounterState(state);
  const cfg = encounter.displayConfig;
  const entities = getAllSceneEntities(state);
  const linkedEntities = entities.filter((e) => Boolean(e.tokenId));
  const itemsById = new Map(state.items.map((i) => [i.id, i]));

  container.innerHTML = `
    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary);">TOKEN ATTACHMENT DISPLAY (GM ONLY)</strong>
        <button type="button" class="btn btn-sm" id="btn-sync-attachments" title="Re-align all token attachments now">Sync Now</button>
      </div>

      <div style="display: flex; flex-direction: column; gap: 8px;">
        <label style="display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; cursor: pointer;">
          <span>
            <strong>Enable Token Status Attachments</strong>
            <span style="display: block; font-size: 11px; color: var(--text-muted);">
              Attaches name &amp; wound/stun bar beneath linked tokens; auto-scales on resize and hides when token is hidden.
            </span>
          </span>
          <input type="checkbox" id="cfg-show-status" ${cfg.showTokenStatus ? 'checked' : ''} />
        </label>

        <label style="display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; cursor: pointer; opacity: ${cfg.showTokenStatus ? '1' : '0.5'};">
          <span>
            <strong>Display Token Name</strong>
            <span style="display: block; font-size: 11px; color: var(--text-muted);">
              Shows the roster entity's name above the condition line.
            </span>
          </span>
          <input type="checkbox" id="cfg-show-name" ${cfg.showTokenName ? 'checked' : ''} ${!cfg.showTokenStatus ? 'disabled' : ''} />
        </label>

        <label style="display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; cursor: pointer; opacity: ${cfg.showTokenStatus ? '1' : '0.5'};">
          <span>
            <strong>Display Physical &amp; Stun Status</strong>
            <span style="display: block; font-size: 11px; color: var(--text-muted);">
              Shows live Physical &amp; Stun boxes and wound severity (e.g., P: 3/10 (M +2) | S: 0).
            </span>
          </span>
          <input type="checkbox" id="cfg-show-wound" ${cfg.showWoundStun ? 'checked' : ''} ${!cfg.showTokenStatus ? 'disabled' : ''} />
        </label>

        <label style="display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; cursor: pointer; opacity: ${cfg.showTokenStatus && cfg.showWoundStun ? '1' : '0.5'};">
          <span>
            <strong>Show Status When Uninjured (P: 0 | S: 0)</strong>
            <span style="display: block; font-size: 11px; color: var(--text-muted);">
              Uncheck to display the wound/stun line only after a token takes damage.
            </span>
          </span>
          <input type="checkbox" id="cfg-show-uninjured" ${cfg.showWhenUninjured ? 'checked' : ''} ${!cfg.showTokenStatus || !cfg.showWoundStun ? 'disabled' : ''} />
        </label>
      </div>
    </div>

    <div class="status-card">
      <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary); display: block; margin-bottom: 6px;">
        LINKED MAP TOKENS (${linkedEntities.length})
      </strong>
      ${
        linkedEntities.length === 0
          ? `<p style="font-size: 11px; color: var(--text-muted);">No roster entities are currently linked to map tokens.</p>`
          : linkedEntities
              .map((e) => {
                const token = itemsById.get(e.tokenId);
                const hidden = !token || token.visible === false || e.isVisible === false;
                return `
                  <div class="enh-row" style="margin-bottom: 4px;">
                    <span>
                      <strong>${escapeHtml(e.name)}</strong>
                      <span style="font-size: 11px; color: var(--text-muted); margin-left: 6px;">
                        P: ${e.condition?.physical || 0}/10 • S: ${e.condition?.stun || 0}/10
                      </span>
                    </span>
                    <span class="badge" style="color: ${hidden ? 'var(--text-muted)' : 'var(--accent-green)'};">
                      ${!token ? 'Token Missing' : hidden ? 'Hidden (Attachment Hidden)' : 'Visible'}
                    </span>
                  </div>
                `;
              })
              .join('')
      }
    </div>
  `;

  container.querySelector('#btn-sync-attachments')?.addEventListener('click', async () => {
    await forceSyncTokenAttachments();
  });

  container.querySelector('#cfg-show-status')?.addEventListener('change', async (e) => {
    await updateDisplayConfig({ showTokenStatus: e.target.checked });
  });

  container.querySelector('#cfg-show-name')?.addEventListener('change', async (e) => {
    await updateDisplayConfig({ showTokenName: e.target.checked });
  });

  container.querySelector('#cfg-show-wound')?.addEventListener('change', async (e) => {
    await updateDisplayConfig({ showWoundStun: e.target.checked });
  });

  container.querySelector('#cfg-show-uninjured')?.addEventListener('change', async (e) => {
    await updateDisplayConfig({ showWhenUninjured: e.target.checked });
  });
}
