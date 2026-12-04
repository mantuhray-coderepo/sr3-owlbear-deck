/**
 * Roster tab UI: filterable scene entity list, expandable stat blocks, inline
 * weapon ammo counters/reloads, and entity edit/delete actions.
 */
import { escapeHtml } from 'https://sr3-owlbear-deck.onrender.com/src/ui/dom-utils.js';
import {
  AMMO_TYPES,
  ENTITY_TYPES,
  ENTITY_TYPE_LABELS
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { setState, toggleExpandedId } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import {
  canControlEntity,
  deleteEntity,
  getAllSceneEntities,
  getVisibleEntities,
  patchEntity
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import { createDefaultEntity } from 'https://sr3-owlbear-deck.onrender.com/src/integrations/encounter-io.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';


export function renderRosterTab(container, state) {
  if (!state.sceneReady) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Active Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Open or select a scene in Owlbear Rodeo to manage the SR3 Roster.
        </p>
      </div>
    `;
    return;
  }

  const isGM = state.playerRole === 'GM';
  const allEntities = getAllSceneEntities(state);
  const entities = getVisibleEntities(state);
  const entitiesById = new Map(allEntities.map((e) => [e.id, e]));
  const itemsById = new Map(state.items.map((i) => [i.id, i]));

  const filtered =
    state.rosterFilter === 'all'
      ? entities
      : entities.filter((e) => e.type === state.rosterFilter);

  container.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 8px; flex-wrap: wrap;">
      <select class="form-control" id="roster-filter" style="width: auto; flex: 1;">
        <option value="all" ${state.rosterFilter === 'all' ? 'selected' : ''}>All Entities (${entities.length})</option>
        ${Object.entries(ENTITY_TYPE_LABELS)
          .map(
            ([val, label]) =>
              `<option value="${val}" ${state.rosterFilter === val ? 'selected' : ''}>${label}</option>`
          )
          .join('')}
      </select>
      ${
        isGM
          ? `
        <button type="button" class="btn btn-sm btn-primary" id="btn-new-entity">+ New Entity</button>
        <button type="button" class="btn btn-sm" id="btn-import-export">JSON</button>
      `
          : ''
      }
    </div>

    ${
      filtered.length === 0
        ? `<div class="status-card" style="color: var(--text-muted); text-align: center;">
            No entities in this view. ${isGM ? 'Click "+ New Entity" or right-click a map token and choose "Add to SR3 Roster".' : ''}
           </div>`
        : filtered
            .map((entity) => {
              const isExpanded = state.expandedIds.includes(entity.id);
              const canEdit = canControlEntity(state, entity);
              const derived = computeDerivedStats(entity);
              const linkedToken = entity.tokenId ? itemsById.get(entity.tokenId) : null;
              const linkedHost = entity.linkedHostId ? entitiesById.get(entity.linkedHostId) : null;
              const weapons = Array.isArray(entity.weapons) ? entity.weapons : [];

              const phys = Number(entity.condition?.physical) || 0;
              const stun = Number(entity.condition?.stun) || 0;
              const persona = Number(entity.condition?.persona) || 0;

              return `
                <div class="entity-card">
                  <div class="entity-header" data-expand-id="${escapeHtml(entity.id)}">
                    <div class="entity-title-group">
                      <span class="entity-chevron">${isExpanded ? '▼' : '▶'}</span>
                      <span class="badge badge-${escapeHtml(entity.type)}">${escapeHtml(ENTITY_TYPE_LABELS[entity.type] || entity.type)}</span>
                      <span class="entity-name">${escapeHtml(entity.name)}</span>
                    </div>

                    <div class="entity-meta-pills">
                      ${
                        linkedHost
                          ? `<span class="badge" style="color: #38bdf8;" title="Linked Physical Body">Body: ${escapeHtml(linkedHost.name)}</span>`
                          : ''
                      }
                      <span class="badge" title="Reaction + Initiative Dice">
                        ${derived.reaction}+${derived.initiativeDice}D6
                      </span>
                      ${
                        entity.type === ENTITY_TYPES.MATRIX
                          ? `<span class="badge" style="color: #38bdf8;">Icon ${persona}/10</span>`
                          : entity.type !== ENTITY_TYPES.IC
                            ? `<span class="badge" style="color: ${phys > 0 ? 'var(--accent-secondary)' : 'var(--text-muted)'};">P:${phys}</span>
                               <span class="badge" style="color: ${stun > 0 ? 'var(--accent-amber)' : 'var(--text-muted)'};">S:${stun}</span>`
                            : ''
                      }
                      ${
                        isGM
                          ? `<button type="button" class="badge" data-toggle-init="${escapeHtml(entity.id)}" style="cursor: pointer; color: ${entity.inInitiative ? 'var(--accent-primary)' : 'var(--text-muted)'};" title="Toggle Initiative">
                              ${entity.inInitiative ? 'In Init' : '+Init'}
                             </button>`
                          : ''
                      }
                    </div>
                  </div>

                  ${
                    isExpanded
                      ? `
                    <div class="entity-body">
                      <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; font-size: 11px; color: var(--text-muted);">
                        <span>Token: <strong>${linkedToken ? escapeHtml(linkedToken.text?.plainText || linkedToken.name || 'Linked') : 'Unlinked'}</strong></span>
                        ${linkedHost ? `<span>• Meat-Body: <strong>${escapeHtml(linkedHost.name)}</strong></span>` : ''}
                        ${entity.metatype ? `<span>• Form: <strong>${escapeHtml(entity.metatype)}</strong></span>` : ''}
                        ${entity.armor ? `<span>• Armor: <strong>${entity.armor.ballistic || 0}/${entity.armor.impact || 0}</strong></span>` : ''}
                      </div>

                      ${
                        entity.attributes && entity.type !== ENTITY_TYPES.MATRIX
                          ? `
                        <div class="stat-grid">
                          <div class="stat-box"><div class="stat-label">BOD</div><div class="stat-val">${entity.attributes.body ?? 0}</div></div>
                          <div class="stat-box"><div class="stat-label">QCK</div><div class="stat-val">${entity.attributes.quickness ?? 0}</div></div>
                          <div class="stat-box"><div class="stat-label">STR</div><div class="stat-val">${entity.attributes.strength ?? 0}</div></div>
                          <div class="stat-box"><div class="stat-label">CHA</div><div class="stat-val">${entity.attributes.charisma ?? 0}</div></div>
                          <div class="stat-box"><div class="stat-label">INT</div><div class="stat-val">${entity.attributes.intelligence ?? 0}</div></div>
                          <div class="stat-box"><div class="stat-label">WIL</div><div class="stat-val">${entity.attributes.willpower ?? 0}</div></div>
                        </div>
                      `
                          : ''
                      }

                      ${
                        weapons.length > 0
                          ? `
                        <div style="margin-bottom: 6px;">
                          ${weapons
                            .map((wpn) => {
                              const isMelee = wpn.firingMode === 'melee';
                              const ammoObj = AMMO_TYPES.find((a) => a.id === wpn.ammoType) || AMMO_TYPES[0];
                              const empty = !isMelee && wpn.ammoCurrent <= 0;
                              return `
                                <div class="enh-row" style="padding: 4px 6px; margin-bottom: 3px;">
                                  <span style="font-size: 11px;">
                                    <strong>${escapeHtml(wpn.name)}</strong>
                                    <span class="badge" style="margin-left: 4px; color: var(--accent-amber);">${escapeHtml(wpn.damageCode)}</span>
                                    ${
                                      !isMelee
                                        ? `<span class="badge" style="margin-left: 4px; color: ${empty ? 'var(--accent-secondary)' : 'var(--accent-primary)'};">
                                            ${wpn.ammoCurrent}/${wpn.ammoMax} ${escapeHtml(ammoObj.label.split(' ')[0])}
                                           </span>`
                                        : ''
                                    }
                                  </span>
                                  ${
                                    !isMelee && canEdit
                                      ? `<div style="display: flex; gap: 3px; align-items: center;">
                                          <button type="button" class="pool-mini-btn" data-wpn-ent="${escapeHtml(entity.id)}" data-wpn-id="${escapeHtml(wpn.id)}" data-wpn-delta="-1" ${wpn.ammoCurrent <= 0 ? 'disabled' : ''}>-</button>
                                          <button type="button" class="pool-mini-btn" data-wpn-ent="${escapeHtml(entity.id)}" data-wpn-id="${escapeHtml(wpn.id)}" data-wpn-delta="1" ${wpn.ammoCurrent >= wpn.ammoMax ? 'disabled' : ''}>+</button>
                                          ${
                                            wpn.ammoCurrent < wpn.ammoMax
                                              ? `<button type="button" class="btn btn-sm" data-wpn-reload-ent="${escapeHtml(entity.id)}" data-wpn-reload-id="${escapeHtml(wpn.id)}">Reload</button>`
                                              : ''
                                          }
                                         </div>`
                                      : ''
                                  }
                                </div>
                              `;
                            })
                            .join('')}
                        </div>
                      `
                          : ''
                      }

                      ${entity.skills ? `<p style="font-size: 11px; margin-bottom: 4px;"><strong>Skills:</strong> ${escapeHtml(entity.skills)}</p>` : ''}
                      ${entity.powersOrSpells ? `<p style="font-size: 11px; margin-bottom: 4px;"><strong>Powers/Gear:</strong> ${escapeHtml(entity.powersOrSpells)}</p>` : ''}
                      ${entity.notes ? `<p style="font-size: 11px; color: var(--text-muted); margin-bottom: 6px;">${escapeHtml(entity.notes)}</p>` : ''}

                      <div style="display: flex; justify-content: flex-end; gap: 6px; margin-top: 6px;">
                        ${
                          canEdit
                            ? `<button type="button" class="btn btn-sm btn-primary" data-edit-id="${escapeHtml(entity.id)}">Edit</button>`
                            : ''
                        }
                        ${
                          isGM || (entity.linkedHostId && canEdit)
                            ? `<button type="button" class="btn btn-sm btn-danger" data-delete-id="${escapeHtml(entity.id)}">Delete</button>`
                            : ''
                        }
                      </div>
                    </div>
                  `
                      : ''
                  }
                </div>
              `;
            })
            .join('')
    }
  `;

  container.querySelector('#roster-filter')?.addEventListener('change', (e) => {
    setState({ rosterFilter: e.target.value });
  });

  container.querySelector('#btn-new-entity')?.addEventListener('click', () => {
    const fresh = createDefaultEntity(ENTITY_TYPES.NPC);
    fresh._isNew = true;
    setState({ modal: { type: 'edit-entity', entity: fresh } });
  });

  container.querySelector('#btn-import-export')?.addEventListener('click', () => {
    setState({ modal: { type: 'import-export' } });
  });

  container.querySelectorAll('[data-expand-id]').forEach((el) => {
    el.addEventListener('click', () => {
      toggleExpandedId(el.dataset.expandId);
    });
  });

  container.querySelectorAll('[data-toggle-init]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.toggleInit;
      await patchEntity(id, (curr) => ({ ...curr, inInitiative: !curr.inInitiative }));
    });
  });

  container.querySelectorAll('[data-wpn-ent]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const entId = btn.dataset.wpnEnt;
      const wpnId = btn.dataset.wpnId;
      const delta = Number(btn.dataset.wpnDelta);
      await patchEntity(entId, (curr) => ({
        ...curr,
        weapons: (curr.weapons || []).map((w) =>
          w.id === wpnId
            ? { ...w, ammoCurrent: Math.max(0, Math.min(w.ammoMax, (Number(w.ammoCurrent) || 0) + delta)) }
            : w
        )
      }));
    });
  });

  container.querySelectorAll('[data-wpn-reload-ent]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const entId = btn.dataset.wpnReloadEnt;
      const wpnId = btn.dataset.wpnReloadId;
      await patchEntity(entId, (curr) => ({
        ...curr,
        weapons: (curr.weapons || []).map((w) =>
          w.id === wpnId ? { ...w, ammoCurrent: w.ammoMax } : w
        )
      }));
    });
  });

  container.querySelectorAll('[data-edit-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = allEntities.find((ent) => ent.id === btn.dataset.editId);
      if (target) {
        setState({ modal: { type: 'edit-entity', entity: JSON.parse(JSON.stringify(target)) } });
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
