/**
 * GM-only Display & Storage tab UI: live metadata byte usage meter, Spellcast FX
 * toggle, and token wound-bar/name attachment configuration.
 */
import { escapeHtml } from 'https://sr3-owlbear-deck.onrender.com/src/ui/dom-utils.js';
import {
  ATTACHMENT_METADATA_KEY,
  ITEM_METADATA_KEY,
  ROLL_LOG_METADATA_KEY,
  SCENE_METADATA_KEY
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import {
  clearRollLog,
  forceSyncTokenAttachments,
  getAllSceneEntities,
  getEncounterState,
  updateDisplayConfig
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';


function getUtf8ByteLength(obj) {
  try {
    return new TextEncoder().encode(JSON.stringify(obj ?? {})).length;
  } catch {
    return 0;
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(2)} KB`;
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

  const sceneMetaBytes =
    getUtf8ByteLength(state.sceneMetadata?.[SCENE_METADATA_KEY]) +
    getUtf8ByteLength(state.sceneMetadata?.[ROLL_LOG_METADATA_KEY]);

  let itemMetaBytes = 0;
  let attachmentMetaBytes = 0;
  for (const item of state.items) {
    if (item.metadata?.[ITEM_METADATA_KEY]) {
      itemMetaBytes += getUtf8ByteLength(item.metadata[ITEM_METADATA_KEY]);
    }
    if (item.metadata?.[ATTACHMENT_METADATA_KEY]) {
      attachmentMetaBytes += getUtf8ByteLength(item.metadata[ATTACHMENT_METADATA_KEY]);
    }
  }
  const totalSceneStorageBytes = sceneMetaBytes + itemMetaBytes + attachmentMetaBytes;

  container.innerHTML = `
    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary);">LIVE METADATA USAGE (ROOM: 0 B)</strong>
        ${
          encounter.rollLog.length > 0
            ? `<button type="button" class="btn btn-sm" id="btn-prune-log" title="Clear Roll Log to free scene metadata">Clear Log (${encounter.rollLog.length})</button>`
            : ''
        }
      </div>
      <div class="mod-summary-grid" style="grid-template-columns: repeat(3, 1fr); margin-bottom: 0;">
        <div class="stat-box">
          <div class="stat-label">Scene Meta</div>
          <div class="stat-val">${formatBytes(sceneMetaBytes)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Token Meta</div>
          <div class="stat-val">${formatBytes(itemMetaBytes + attachmentMetaBytes)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Total Active</div>
          <div class="stat-val" style="color: var(--accent-green);">${formatBytes(totalSceneStorageBytes)}</div>
        </div>
      </div>
    </div>

    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary);">TOKEN ATTACHMENT &amp; VFX DISPLAY (GM ONLY)</strong>
        <button type="button" class="btn btn-sm" id="btn-sync-attachments" title="Re-align all token attachments now">Sync Now</button>
      </div>

      <div style="display: flex; flex-direction: column; gap: 8px;">
        <label style="display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; cursor: pointer;">
          <span>
            <strong>Allow Players to Roll Combat Actions (Shared View)</strong>
            <span style="display: block; font-size: 11px; color: var(--text-muted);">
              Syncs Resolve Attack live to all clients so players can roll Attacks, Dodges, Soak, and Drain for their owned characters.
            </span>
          </span>
          <input type="checkbox" id="cfg-allow-player-rolls" ${cfg.allowPlayerCombatRolls !== false ? 'checked' : ''} />
        </label>

        <label style="display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; cursor: pointer;">
          <span>
            <strong>Auto-Focus Camera on PC / Linked Initiative</strong>
            <span style="display: block; font-size: 11px; color: var(--text-muted);">
              Automatically centers the map on the active PC, drone, astral form, or Matrix persona (for GM and owner only).
            </span>
          </span>
          <input type="checkbox" id="cfg-auto-focus" ${cfg.autoFocusCamera !== false ? 'checked' : ''} />
        </label>

        <label style="display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; cursor: pointer;">
          <span>
            <strong>Enable Spellcast FX Visual Effects</strong>
            <span style="display: block; font-size: 11px; color: var(--text-muted);">
              Triggers gunshots, bursts, melee slashes, spell projectiles, and lasting sustained/planar auras via Spellcast FX.
            </span>
          </span>
          <input type="checkbox" id="cfg-enable-vfx" ${cfg.enableSpellcastFx !== false ? 'checked' : ''} />
        </label>

        <label style="display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; cursor: pointer;">
          <span>
            <strong>Enable Token Status Attachments</strong>
            <span style="display: block; font-size: 11px; color: var(--text-muted);">
              Attaches stacked wound bars &amp; name beneath linked tokens; auto-scales on resize and hides when token is hidden.
            </span>
          </span>
          <input type="checkbox" id="cfg-show-status" ${cfg.showTokenStatus ? 'checked' : ''} />
        </label>

        <label style="display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; cursor: pointer; opacity: ${cfg.showTokenStatus ? '1' : '0.5'};">
          <span>
            <strong>Display Token Name</strong>
            <span style="display: block; font-size: 11px; color: var(--text-muted);">
              Shows the roster entity's name centered below the condition bars.
            </span>
          </span>
          <input type="checkbox" id="cfg-show-name" ${cfg.showTokenName ? 'checked' : ''} ${!cfg.showTokenStatus ? 'disabled' : ''} />
        </label>

        <label style="display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; cursor: pointer; opacity: ${cfg.showTokenStatus ? '1' : '0.5'};">
          <span>
            <strong>Display Physical (Red) &amp; Stun (Orange) Bars</strong>
            <span style="display: block; font-size: 11px; color: var(--text-muted);">
              Bars start empty at 0 wounds and fill from left to right as Physical and Stun boxes accumulate.
            </span>
          </span>
          <input type="checkbox" id="cfg-show-wound" ${cfg.showWoundStun ? 'checked' : ''} ${!cfg.showTokenStatus ? 'disabled' : ''} />
        </label>

        <label style="display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; cursor: pointer; opacity: ${cfg.showTokenStatus && cfg.showWoundStun ? '1' : '0.5'};">
          <span>
            <strong>Show Empty Bar Frames When Uninjured</strong>
            <span style="display: block; font-size: 11px; color: var(--text-muted);">
              Uncheck to hide the bar tracks until a token takes at least 1 box of Physical or Stun damage.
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

  container.querySelector('#btn-prune-log')?.addEventListener('click', async () => {
    await clearRollLog();
  });

  container.querySelector('#btn-sync-attachments')?.addEventListener('click', async () => {
    await forceSyncTokenAttachments();
  });

  container.querySelector('#cfg-allow-player-rolls')?.addEventListener('change', async (e) => {
    await updateDisplayConfig({ allowPlayerCombatRolls: e.target.checked });
  });

  container.querySelector('#cfg-auto-focus')?.addEventListener('change', async (e) => {
    await updateDisplayConfig({ autoFocusCamera: e.target.checked });
  });

  container.querySelector('#cfg-enable-vfx')?.addEventListener('change', async (e) => {
    await updateDisplayConfig({ enableSpellcastFx: e.target.checked });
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
