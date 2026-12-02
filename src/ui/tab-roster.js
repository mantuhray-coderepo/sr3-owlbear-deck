import {
  ENTITY_TYPES,
  ENTITY_TYPE_LABELS
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { setState, toggleExpandedId } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import {
  deleteEntity,
  getVisibleEntities,
  patchEntity
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import {
  createDefaultEntity,
  exportEncounterJSON
} from 'https://sr3-owlbear-deck.onrender.com/src/integrations/encounter-io.js';
import {
  createEmptyActionEconomy,
  getInitiativeProfile
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/initiative.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"');
}

function renderStatGrid(entity) {
  if (entity.type === ENTITY_TYPES.VEHICLE) {
    const v = entity.vehicle || {};
    return `
      <div class="stat-grid">
        <div class="stat-box"><div class="stat-label">Hand</div><div class="stat-val">${v.handling ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">Speed</div><div class="stat-val">${v.speed ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">Accel</div><div class="stat-val">${v.accel ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">Body</div><div class="stat-val">${v.body ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">Armor</div><div class="stat-val">${v.armor ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">Sig</div><div class="stat-val">${v.sig ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">Auto</div><div class="stat-val">${v.autonav ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">Pilot</div><div class="stat-val">${v.pilot ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">Sens</div><div class="stat-val">${v.sensor ?? 0}</div></div>
      </div>
    `;
  }

  if (entity.type === ENTITY_TYPES.MATRIX) {
    const d = entity.deck || {};
    const hp = entity.pools?.hacking?.max ?? 0;
    return `
      <div class="stat-grid">
        <div class="stat-box"><div class="stat-label">MPCP</div><div class="stat-val">${d.mpcp ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">Hard</div><div class="stat-val">${d.hardening ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">ActMem</div><div class="stat-val">${d.activeMem ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">I/O</div><div class="stat-val">${d.ioSpeed ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">Resp</div><div class="stat-val">+${d.responseIncrease ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">DetFac</div><div class="stat-val">${d.detectionFactor ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">HackPool</div><div class="stat-val">${hp}</div></div>
      </div>
    `;
  }

  if (entity.type === ENTITY_TYPES.IC) {
    const ic = entity.ic || {};
    return `
      <div class="stat-grid">
        <div class="stat-box"><div class="stat-label">Class</div><div class="stat-val">${escapeHtml(ic.icClass || 'White')}</div></div>
        <div class="stat-box"><div class="stat-label">Type</div><div class="stat-val">${escapeHtml(ic.icType || 'Probe')}</div></div>
        <div class="stat-box"><div class="stat-label">Rating</div><div class="stat-val">${ic.rating ?? 1}</div></div>
      </div>
    `;
  }

  const a = entity.attributes || {};
  const ar = entity.armor || {};
  const init = getInitiativeProfile(entity);
  const pools = entity.pools || {};

  return `
    <div class="stat-grid">
      <div class="stat-box"><div class="stat-label">Bod</div><div class="stat-val">${a.body ?? 1}</div></div>
      <div class="stat-box"><div class="stat-label">Qck</div><div class="stat-val">${a.quickness ?? 1}</div></div>
      <div class="stat-box"><div class="stat-label">Str</div><div class="stat-val">${a.strength ?? 1}</div></div>
      <div class="stat-box"><div class="stat-label">Cha</div><div class="stat-val">${a.charisma ?? 1}</div></div>
      <div class="stat-box"><div class="stat-label">Int</div><div class="stat-val">${a.intelligence ?? 1}</div></div>
      <div class="stat-box"><div class="stat-label">Wil</div><div class="stat-val">${a.willpower ?? 1}</div></div>
      <div class="stat-box"><div class="stat-label">Ess</div><div class="stat-val">${a.essence ?? 6}</div></div>
      <div class="stat-box"><div class="stat-label">Mag</div><div class="stat-val">${a.magic ?? 0}</div></div>
      <div class="stat-box"><div class="stat-label">Rea</div><div class="stat-val">${init.base}</div></div>
      <div class="stat-box"><div class="stat-label">Init</div><div class="stat-val">${init.base}+${init.dice}D6</div></div>
      <div class="stat-box"><div class="stat-label">Armor</div><div class="stat-val">${ar.ballistic ?? 0}/${ar.impact ?? 0}</div></div>
      <div class="stat-box"><div class="stat-label">CmbPool</div><div class="stat-val">${pools.combat?.max ?? 0}</div></div>
      ${pools.spell?.max ? `<div class="stat-box"><div class="stat-label">SplPool</div><div class="stat-val">${pools.spell.max}</div></div>` : ''}
      ${pools.astral?.max ? `<div class="stat-box"><div class="stat-label">AstPool</div><div class="stat-val">${pools.astral.max}</div></div>` : ''}
      ${pools.control?.max ? `<div class="stat-box"><div class="stat-label">CtlPool</div><div class="stat-val">${pools.control.max}</div></div>` : ''}
    </div>
  `;
}

export function renderRosterTab(container, state) {
  if (!state.sceneReady) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Active Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Open or select a scene in Owlbear Rodeo to configure characters, vehicles, critters, spirits, and Matrix constructs.
        </p>
      </div>
    `;
    return;
  }

  const isGM = state.playerRole === 'GM';
  const visibleEntities = getVisibleEntities(state);
  const itemsById = new Map(state.items.map((item) => [item.id, item]));
  const playersById = new Map(state.players.map((p) => [p.id, p]));

  const filtered =
    state.rosterFilter === 'all'
      ? visibleEntities
      : visibleEntities.filter((e) => e.type === state.rosterFilter);

  const filterOptions = [
    { id: 'all', label: `All (${visibleEntities.length})` },
    { id: ENTITY_TYPES.PC, label: 'PCs' },
    { id: ENTITY_TYPES.NPC, label: 'NPCs' },
    { id: ENTITY_TYPES.VEHICLE, label: 'Vehicles' },
    { id: ENTITY_TYPES.CRITTER, label: 'Critters/Spirits' },
    { id: ENTITY_TYPES.MATRIX, label: 'Matrix' },
    { id: ENTITY_TYPES.IC, label: 'IC' }
  ];

  const cardsHtml =
    filtered.length === 0
      ? `<div class="status-card" style="color: var(--text-muted); text-align: center;">
          No visible entities in this category. ${isGM ? 'Use "+ Add Entity", "Import JSON", or right-click a map token.' : ''}
         </div>`
      : filtered
          .map((entity) => {
            const expanded = state.expandedIds.includes(entity.id);
            const init = getInitiativeProfile(entity);
            const linkedToken = entity.tokenId ? itemsById.get(entity.tokenId) : null;
            const owner = entity.ownerId ? playersById.get(entity.ownerId) : null;
            const canEdit = isGM || (entity.ownerId && entity.ownerId === state.playerId);

            return `
              <div class="entity-card" style="${!entity.isVisible ? 'opacity: 0.72;' : ''}">
                <div class="entity-header" data-toggle-id="${escapeHtml(entity.id)}">
                  <div class="entity-title-group">
                    <span class="entity-chevron">${expanded ? '▼' : '▶'}</span>
                    <span class="badge badge-${escapeHtml(entity.type)}">${escapeHtml(ENTITY_TYPE_LABELS[entity.type] || entity.type)}</span>
                    <span class="entity-name">${escapeHtml(entity.name)}</span>
                  </div>
                  <div class="entity-meta-pills">
                    ${
                      isGM
                        ? `<button type="button" class="badge" data-vis-id="${escapeHtml(entity.id)}" title="Toggle Player Visibility" style="cursor: pointer; color: ${entity.isVisible ? 'var(--accent-green)' : 'var(--text-muted)'};">
                            ${entity.isVisible ? 'Visible' : 'Hidden'}
                           </button>`
                        : ''
                    }
                    ${
                      isGM
                        ? `<button type="button" class="badge" data-init-toggle-id="${escapeHtml(entity.id)}" title="Add/Remove from Initiative" style="cursor: pointer; color: ${entity.inInitiative ? 'var(--accent-amber)' : 'var(--text-muted)'}; border-color: ${entity.inInitiative ? 'var(--accent-amber)' : 'var(--border-color)'};">
                            ${entity.inInitiative ? 'In Init ✓' : '+ Init'}
                           </button>`
                        : entity.inInitiative
                          ? `<span class="badge" style="color: var(--accent-amber);">In Init</span>`
                          : ''
                    }
                    ${owner ? `<span class="badge" title="Assigned Player">${escapeHtml(owner.name)}</span>` : ''}
                    ${linkedToken ? `<span class="badge" style="color: var(--accent-green);" title="Linked Map Token">Token ✓</span>` : ''}
                    <span class="badge">${init.base}+${init.dice}D6</span>
                  </div>
                </div>
                ${
                  expanded
                    ? `
                  <div class="entity-body">
                    ${renderStatGrid(entity)}
                    ${entity.skills ? `<div class="entity-notes"><strong>Skills:</strong> ${escapeHtml(entity.skills)}</div>` : ''}
                    ${entity.powersOrSpells ? `<div class="entity-notes"><strong>Powers / Spells / Gear:</strong> ${escapeHtml(entity.powersOrSpells)}</div>` : ''}
                    ${entity.notes ? `<div class="entity-notes">${escapeHtml(entity.notes)}</div>` : ''}
                    <div class="entity-footer-actions">
                      <span style="font-size: 11px; color: var(--text-muted);">
                        Token: ${linkedToken ? escapeHtml(linkedToken.name || linkedToken.id) : 'Unlinked'}
                        • Control: ${owner ? escapeHtml(owner.name) : 'GM'}
                      </span>
                      <div style="display: flex; gap: 6px;">
                        ${
                          canEdit
                            ? `<button class="btn btn-sm" data-edit-id="${escapeHtml(entity.id)}">Configure</button>`
                            : ''
                        }
                        ${
                          isGM
                            ? `<button class="btn btn-sm btn-danger" data-delete-id="${escapeHtml(entity.id)}">Delete</button>`
                            : ''
                        }
                      </div>
                    </div>
                  </div>
                `
                    : ''
                }
              </div>
            `;
          })
          .join('');

  container.innerHTML = `
    <div class="roster-toolbar">
      <div style="display: flex; gap: 6px;">
        ${isGM ? `<button class="btn btn-primary" id="btn-add-entity">+ Add Entity</button>` : ''}
        ${isGM ? `<button class="btn" id="btn-import-json">Import JSON</button>` : ''}
      </div>
      <div style="display: flex; gap: 6px;">
        <button class="btn btn-sm" id="btn-expand-all">Expand All</button>
        <button class="btn btn-sm" id="btn-collapse-all">Collapse All</button>
        <button class="btn btn-sm" id="btn-export-json">Export JSON</button>
      </div>
    </div>

    <div class="roster-filters">
      ${filterOptions
        .map(
          (f) => `
          <button class="filter-pill ${state.rosterFilter === f.id ? 'active' : ''}" data-filter="${f.id}">
            ${f.label}
          </button>
        `
        )
        .join('')}
    </div>

    <div id="roster-list">
      ${cardsHtml}
    </div>
  `;

  container.querySelector('#btn-add-entity')?.addEventListener('click', () => {
    setState({ modal: { type: 'edit', entity: createDefaultEntity(ENTITY_TYPES.PC) } });
  });

  container.querySelector('#btn-import-json')?.addEventListener('click', () => {
    setState({ modal: { type: 'import' } });
  });

  container.querySelector('#btn-expand-all')?.addEventListener('click', () => {
    setState({ expandedIds: filtered.map((e) => e.id) });
  });

  container.querySelector('#btn-collapse-all')?.addEventListener('click', () => {
    setState({ expandedIds: [] });
  });

  container.querySelector('#btn-export-json')?.addEventListener('click', () => {
    const jsonStr = exportEncounterJSON(visibleEntities);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sr3-roster-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  container.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      setState({ rosterFilter: btn.dataset.filter });
    });
  });

  container.querySelectorAll('.entity-header').forEach((header) => {
    header.addEventListener('click', () => {
      toggleExpandedId(header.dataset.toggleId);
    });
  });

  // Quick visibility toggle
  container.querySelectorAll('[data-vis-id]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await patchEntity(btn.dataset.visId, (curr) => ({ ...curr, isVisible: !curr.isVisible }));
    });
  });

  // Quick initiative membership toggle
  container.querySelectorAll('[data-init-toggle-id]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await patchEntity(btn.dataset.initToggleId, (curr) => {
        const next = !curr.inInitiative;
        return {
          ...curr,
          inInitiative: next,
          initiativeRoll: next ? curr.initiativeRoll : 0,
          initiativeScore: next ? curr.initiativeScore : 0,
          actions: createEmptyActionEconomy()
        };
      });
    });
  });

  container.querySelectorAll('[data-edit-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = visibleEntities.find((item) => item.id === btn.dataset.editId);
      if (target) {
        setState({ modal: { type: 'edit', entity: JSON.parse(JSON.stringify(target)) } });
      }
    });
  });

  container.querySelectorAll('[data-delete-id]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await deleteEntity(btn.dataset.deleteId);
    });
  });
}
