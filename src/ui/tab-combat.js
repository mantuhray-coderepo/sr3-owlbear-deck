import {
  COMBAT_SUBTABS,
  ENHANCEMENT_SOURCES,
  ENHANCEMENT_SOURCE_LABELS,
  ENTITY_TYPE_LABELS,
  LIGHTING_LEVELS,
  MOVEMENT_LABELS,
  VISION_LABELS,
  WEATHER_LEVELS
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import {
  setState,
  toggleExpandedInitId
} from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import {
  adjustCombatantPool,
  advanceCombatPhase,
  getAllSceneEntities,
  getEncounterState,
  patchEntity,
  resetCombatEncounter,
  rollInitiativeForEntities,
  setActiveCombatant,
  startNextCombatTurn,
  updateSceneEnvironment
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import {
  buildInitiativeOrder,
  createEmptyActionEconomy,
  getInitiativePenalty
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/initiative.js';
import { getCombatantModifierBreakdown } from 'https://sr3-owlbear-deck.onrender.com/src/rules/modifiers.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';
import { createEnhancement } from 'https://sr3-owlbear-deck.onrender.com/src/integrations/encounter-io.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderConsumablePoolsStrip(entity, canControl) {
  const derived = computeDerivedStats(entity);
  const pools = derived.pools || {};
  const poolOrder = [
    { key: 'combat', label: 'Combat' },
    { key: 'spell', label: 'Spell' },
    { key: 'astral', label: 'Astral' },
    { key: 'control', label: 'Control' },
    { key: 'hacking', label: 'Hacking' }
  ];

  const activePools = poolOrder.filter((p) => pools[p.key] && pools[p.key].max > 0);
  if (activePools.length === 0) return '';

  return `
    <div class="pool-strip">
      ${activePools
        .map((p) => {
          const val = pools[p.key];
          return `
            <div class="pool-chip">
              <span class="pool-chip-label">${p.label}:</span>
              <button type="button" class="pool-mini-btn" data-pool-id="${escapeHtml(entity.id)}" data-pool-key="${p.key}" data-pool-delta="-1" ${!canControl || val.current <= 0 ? 'disabled' : ''}>-</button>
              <span class="pool-chip-val ${val.current === 0 ? 'depleted' : ''}">${val.current}/${val.max}</span>
              <button type="button" class="pool-mini-btn" data-pool-id="${escapeHtml(entity.id)}" data-pool-key="${p.key}" data-pool-delta="1" ${!canControl || val.current >= val.max ? 'disabled' : ''}>+</button>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderInitiativeSubTab(container, state) {
  const isGM = state.playerRole === 'GM';
  const encounter = getEncounterState(state);
  const allEntities = getAllSceneEntities(state);

  const visiblePool = isGM
    ? allEntities
    : allEntities.filter((e) => Boolean(e.isVisible) || (e.ownerId && e.ownerId === state.playerId));

  const orderedCombatants = buildInitiativeOrder(visiblePool, encounter.pass);
  const notInInitiative = allEntities.filter((e) => !e.inInitiative);

  const cardsHtml =
    orderedCombatants.length === 0
      ? `<div class="status-card" style="color: var(--text-muted); text-align: center;">
          No combatants currently in Initiative.
          ${isGM ? 'Select an entity below or right-click a token on the map and choose "Add to SR3 Initiative".' : ''}
         </div>`
      : orderedCombatants
          .map((c) => {
            const isActive = encounter.activeCombatantId === c.id && c._eff.canActInPass;
            const isExpanded = state.expandedInitIds.includes(c.id);
            const canControl = isGM || (c.ownerId && c.ownerId === state.playerId);
            const actions = c.actions || createEmptyActionEconomy();
            const simpleDisabled = actions.complex || !canControl;
            const complexDisabled = actions.simple1 || actions.simple2 || !canControl;
            const mods = getCombatantModifierBreakdown(c, encounter.environment);

            const modBadges = [];
            if (c._eff.incapacitated) {
              modBadges.push(`<span class="badge" style="color: var(--accent-secondary);">DOWN</span>`);
            } else {
              if (c._eff.physWoundPenalty > 0) {
                modBadges.push(`<span class="badge" style="color: var(--accent-secondary);" title="Physical Wound Modifier">Phys -${c._eff.physWoundPenalty}</span>`);
              }
              if (c._eff.stunWoundPenalty > 0) {
                modBadges.push(`<span class="badge" style="color: var(--accent-amber);" title="Stun Wound Modifier">Stun -${c._eff.stunWoundPenalty}</span>`);
              }
            }
            if (mods.sustainTn > 0) {
              modBadges.push(`<span class="badge" style="color: var(--accent-purple);">Sust -${mods.sustainTn}</span>`);
            }
            if (mods.movementTn > 0) {
              modBadges.push(`<span class="badge" style="color: var(--accent-amber);">Move +${mods.movementTn}</span>`);
            }
            if (mods.recoilTn > 0) {
              modBadges.push(`<span class="badge" style="color: var(--accent-amber);">Rec +${mods.recoilTn}</span>`);
            }
            if (mods.env.totalVisualTn > 0) {
              modBadges.push(`<span class="badge">Env +${mods.env.totalVisualTn}</span>`);
            }

            const initDiceFormula = `${c._profile.effectiveBase}+${c._profile.dice}D6`;
            const initFormulaTooltip =
              c._profile.effectiveBase !== c._profile.base
                ? `Base Reaction ${c._profile.base} - ${c._profile.base - c._profile.effectiveBase} Mod = ${c._profile.effectiveBase} + ${c._profile.dice}D6`
                : `Reaction ${c._profile.base} + ${c._profile.dice}D6`;

            return `
              <div class="init-card ${isActive ? 'active-turn' : ''} ${!c._eff.canActInPass ? 'pass-exhausted' : ''}">
                <div class="init-card-top" data-init-expand="${escapeHtml(c.id)}">
                  <div class="entity-title-group">
                    <span class="init-score-box" title="Pass ${encounter.pass} Effective Initiative">
                      ${c._eff.incapacitated ? 'X' : c._eff.passScore > 0 ? c._eff.passScore : 0}
                    </span>
                    <span class="entity-chevron">${isExpanded ? '▼' : '▶'}</span>
                    <span class="badge badge-${escapeHtml(c.type)}">${escapeHtml(ENTITY_TYPE_LABELS[c.type] || c.type)}</span>
                    <span class="entity-name">${escapeHtml(c.name)}</span>
                  </div>

                  <div class="entity-meta-pills">
                    ${modBadges.join('')}
                    ${
                      isGM
                        ? `<button type="button" class="badge" data-init-vis="${escapeHtml(c.id)}" title="Toggle Player Visibility" style="cursor: pointer; color: ${c.isVisible ? 'var(--accent-green)' : 'var(--text-muted)'};">
                            ${c.isVisible ? 'Vis' : 'Hid'}
                           </button>`
                        : ''
                    }
                    <span class="badge" title="${initFormulaTooltip}">${initDiceFormula}</span>
                  </div>
                </div>

                ${renderConsumablePoolsStrip(c, canControl)}

                <div class="action-economy-strip">
                  <div class="action-check-group">
                    <label class="action-check-label ${actions.free ? 'checked' : ''} ${!canControl ? 'disabled' : ''}">
                      <input type="checkbox" data-act-id="${escapeHtml(c.id)}" data-act-key="free" ${actions.free ? 'checked' : ''} ${!canControl ? 'disabled' : ''} />
                      Free
                    </label>
                    <label class="action-check-label ${actions.simple1 ? 'checked' : ''} ${simpleDisabled ? 'disabled' : ''}">
                      <input type="checkbox" data-act-id="${escapeHtml(c.id)}" data-act-key="simple1" ${actions.simple1 ? 'checked' : ''} ${simpleDisabled ? 'disabled' : ''} />
                      Simple 1
                    </label>
                    <label class="action-check-label ${actions.simple2 ? 'checked' : ''} ${simpleDisabled ? 'disabled' : ''}">
                      <input type="checkbox" data-act-id="${escapeHtml(c.id)}" data-act-key="simple2" ${actions.simple2 ? 'checked' : ''} ${simpleDisabled ? 'disabled' : ''} />
                      Simple 2
                    </label>
                    <label class="action-check-label ${actions.complex ? 'checked' : ''} ${complexDisabled ? 'disabled' : ''}">
                      <input type="checkbox" data-act-id="${escapeHtml(c.id)}" data-act-key="complex" ${actions.complex ? 'checked' : ''} ${complexDisabled ? 'disabled' : ''} />
                      Complex
                    </label>
                  </div>

                  <div style="display: flex; gap: 4px;">
                    ${
                      canControl
                        ? `<button type="button" class="btn btn-sm" data-open-mods="${escapeHtml(c.id)}" title="Open Modifiers & Condition Monitor">Mods</button>`
                        : ''
                    }
                    ${
                      canControl
                        ? `<button type="button" class="btn btn-sm" data-roll-single-init="${escapeHtml(c.id)}" title="Roll Initiative for ${escapeHtml(c.name)}">Roll Init</button>`
                        : ''
                    }
                  </div>
                </div>

                ${
                  isExpanded
                    ? `
                  <div class="init-card-details">
                    <div class="form-row">
                      <div class="form-group">
                        <label>Stored Pass 1 Total</label>
                        <input type="number" class="form-control" data-field-id="${escapeHtml(c.id)}" data-field-name="initiativeScore" value="${c.initiativeScore || 0}" ${!canControl ? 'disabled' : ''} />
                      </div>
                      <div class="form-group">
                        <label>Sustained Spells (-2 Init / +2 TN)</label>
                        <input type="number" min="0" max="10" class="form-control" data-field-id="${escapeHtml(c.id)}" data-field-name="sustainedSpells" value="${c.sustainedSpells || 0}" ${!canControl ? 'disabled' : ''} />
                      </div>
                      <div class="form-group">
                        <label>Temp Init Mod (+/-)</label>
                        <input type="number" class="form-control" data-field-id="${escapeHtml(c.id)}" data-field-name="tempInitMod" value="${c.tempInitMod || 0}" ${!canControl ? 'disabled' : ''} />
                      </div>
                    </div>
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 4px; flex-wrap: wrap; gap: 6px;">
                      <span style="font-size: 11px; color: var(--text-muted);">
                        Phys: ${c.condition?.physical || 0}/10 (-${c._eff.physWoundPenalty}) • Stun: ${c.condition?.stun || 0}/10 (-${c._eff.stunWoundPenalty}) • Formula: ${initFormulaTooltip}
                      </span>
                      ${
                        isGM
                          ? `<div style="display: flex; gap: 6px;">
                              <button type="button" class="btn btn-sm" data-set-active="${escapeHtml(c.id)}">Set Active</button>
                              <button type="button" class="btn btn-sm btn-danger" data-remove-init="${escapeHtml(c.id)}">Remove</button>
                             </div>`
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
          .join('');

  container.innerHTML = `
    <div class="turn-banner">
      <div class="turn-counters">
        <div class="counter-pill">TURN <strong>${encounter.turn}</strong></div>
        <div class="counter-pill">PASS <strong>${encounter.pass}</strong></div>
      </div>

      ${
        isGM
          ? `
        <div style="display: flex; flex-wrap: wrap; gap: 5px;">
          <button type="button" class="btn btn-sm btn-primary" id="btn-roll-all-init">Roll All Init</button>
          <button type="button" class="btn btn-sm btn-primary" id="btn-next-phase">Next Phase ▶</button>
          <button type="button" class="btn btn-sm" id="btn-next-turn" title="Advance Combat Turn & Refresh All Pools">New Turn</button>
          <button type="button" class="btn btn-sm btn-danger" id="btn-reset-combat" title="Reset to Turn 1, Pass 1">Reset</button>
        </div>
      `
          : `<span class="badge">GM Controls Turn Progression</span>`
      }
    </div>

    ${
      isGM && notInInitiative.length > 0
        ? `
      <div style="display: flex; gap: 6px; margin-bottom: 10px;">
        <select class="form-control" id="select-add-to-init">
          <option value="">-- Add Roster Entity to Initiative --</option>
          ${notInInitiative
            .map(
              (e) =>
                `<option value="${escapeHtml(e.id)}">${escapeHtml(e.name)} (${ENTITY_TYPE_LABELS[e.type] || e.type})</option>`
            )
            .join('')}
        </select>
        <button type="button" class="btn btn-sm btn-primary" id="btn-add-selected-init">Add</button>
      </div>
    `
        : ''
    }

    <div id="initiative-list">
      ${cardsHtml}
    </div>
  `;

  container.querySelector('#btn-roll-all-init')?.addEventListener('click', async () => {
    await rollInitiativeForEntities(null);
  });

  container.querySelector('#btn-next-phase')?.addEventListener('click', async () => {
    await advanceCombatPhase();
  });

  container.querySelector('#btn-next-turn')?.addEventListener('click', async () => {
    await startNextCombatTurn();
  });

  container.querySelector('#btn-reset-combat')?.addEventListener('click', async () => {
    await resetCombatEncounter();
  });

  container.querySelector('#btn-add-selected-init')?.addEventListener('click', async () => {
    const sel = container.querySelector('#select-add-to-init');
    if (!sel || !sel.value) return;
    await patchEntity(sel.value, {
      inInitiative: true,
      actions: createEmptyActionEconomy()
    });
  });

  container.querySelectorAll('[data-init-expand]').forEach((el) => {
    el.addEventListener('click', () => {
      toggleExpandedInitId(el.dataset.initExpand);
    });
  });

  container.querySelectorAll('[data-init-vis]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await patchEntity(btn.dataset.initVis, (curr) => ({ ...curr, isVisible: !curr.isVisible }));
    });
  });

  container.querySelectorAll('[data-pool-id]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await adjustCombatantPool(
        btn.dataset.poolId,
        btn.dataset.poolKey,
        Number(btn.dataset.poolDelta)
      );
    });
  });

  container.querySelectorAll('[data-open-mods]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setState({
        combatSubTab: COMBAT_SUBTABS.MODIFIERS,
        selectedCombatantId: btn.dataset.openMods
      });
    });
  });

  container.querySelectorAll('[data-roll-single-init]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await rollInitiativeForEntities([btn.dataset.rollSingleInit]);
    });
  });

  container.querySelectorAll('[data-act-id]').forEach((chk) => {
    chk.addEventListener('change', async (e) => {
      e.stopPropagation();
      const id = chk.dataset.actId;
      const key = chk.dataset.actKey;
      const checked = chk.checked;

      await patchEntity(id, (curr) => {
        const nextActions = {
          ...createEmptyActionEconomy(),
          ...(curr.actions || {}),
          [key]: checked
        };

        if (key === 'complex' && checked) {
          nextActions.simple1 = false;
          nextActions.simple2 = false;
        } else if ((key === 'simple1' || key === 'simple2') && checked) {
          nextActions.complex = false;
        }

        return { ...curr, actions: nextActions };
      });
    });
  });

  container.querySelectorAll('[data-field-id]').forEach((input) => {
    input.addEventListener('change', async () => {
      const id = input.dataset.fieldId;
      const field = input.dataset.fieldName;
      const val = Number(input.value) || 0;
      await patchEntity(id, { [field]: val });
    });
  });

  container.querySelectorAll('[data-set-active]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await setActiveCombatant(btn.dataset.setActive);
    });
  });

  container.querySelectorAll('[data-remove-init]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await patchEntity(btn.dataset.removeInit, {
        inInitiative: false,
        initiativeRoll: 0,
        initiativeScore: 0,
        rolledPenalty: 0,
        actions: createEmptyActionEconomy()
      });
    });
  });
}

function renderModifiersSubTab(container, state) {
  const isGM = state.playerRole === 'GM';
  const encounter = getEncounterState(state);
  const env = encounter.environment;
  const allEntities = getAllSceneEntities(state);

  const visibleEntities = isGM
    ? allEntities
    : allEntities.filter((e) => Boolean(e.isVisible) || (e.ownerId && e.ownerId === state.playerId));

  const selectedEntity =
    visibleEntities.find((e) => e.id === state.selectedCombatantId) ||
    visibleEntities.find((e) => e.id === encounter.activeCombatantId) ||
    visibleEntities.find((e) => e.ownerId === state.playerId) ||
    visibleEntities[0] ||
    null;

  const canControl =
    selectedEntity && (isGM || (selectedEntity.ownerId && selectedEntity.ownerId === state.playerId));

  const mods = selectedEntity ? getCombatantModifierBreakdown(selectedEntity, env) : null;
  const initPen = selectedEntity ? getInitiativePenalty(selectedEntity) : null;
  const enhancements = Array.isArray(selectedEntity?.enhancements) ? selectedEntity.enhancements : [];
  const physBoxes = Number(selectedEntity?.condition?.physical) || 0;
  const stunBoxes = Number(selectedEntity?.condition?.stun) || 0;

  const initModDisplay = initPen
    ? initPen.incapacitated
      ? 'DOWN'
      : initPen.penalty === 0
        ? '0'
        : initPen.penalty > 0
          ? `-${initPen.penalty}`
          : `+${Math.abs(initPen.penalty)}`
    : '0';

  container.innerHTML = `
    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary);">GLOBAL SCENE ENVIRONMENT</strong>
        ${!isGM ? `<span class="badge">GM Controlled</span>` : ''}
      </div>
      <div class="form-row" style="margin-bottom: 0;">
        <div class="form-group" style="margin-bottom: 0;">
          <label>Lighting</label>
          <select class="form-control" id="env-lighting" ${!isGM ? 'disabled' : ''}>
            ${LIGHTING_LEVELS.map(
              (l) => `<option value="${l.id}" ${env.lighting === l.id ? 'selected' : ''}>${l.label}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-group" style="margin-bottom: 0;">
          <label>Weather / Visibility</label>
          <select class="form-control" id="env-weather" ${!isGM ? 'disabled' : ''}>
            ${WEATHER_LEVELS.map(
              (w) => `<option value="${w.id}" ${env.weather === w.id ? 'selected' : ''}>${w.label}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-group" style="margin-bottom: 0;">
          <label>Astral BG Count</label>
          <input type="number" min="0" max="12" class="form-control" id="env-bg-count" value="${env.backgroundCount || 0}" ${!isGM ? 'disabled' : ''} />
        </div>
      </div>
    </div>

    ${
      visibleEntities.length === 0
        ? `<div class="status-card" style="color: var(--text-muted); text-align: center;">No entities available in this scene.</div>`
        : `
      <div class="form-group">
        <label>Inspect / Configure Combatant</label>
        <select class="form-control" id="mod-entity-select">
          ${visibleEntities
            .map(
              (e) =>
                `<option value="${escapeHtml(e.id)}" ${selectedEntity?.id === e.id ? 'selected' : ''}>${escapeHtml(e.name)} (${ENTITY_TYPE_LABELS[e.type] || e.type})</option>`
            )
            .join('')}
        </select>
      </div>

      ${
        selectedEntity && mods && initPen
          ? `
        <div class="mod-summary-grid" style="grid-template-columns: repeat(4, 1fr);">
          <div class="stat-box">
            <div class="stat-label">Init Mod</div>
            <div class="stat-val" style="color: ${initPen.penalty > 0 || initPen.incapacitated ? 'var(--accent-secondary)' : 'var(--accent-green)'};">
              ${initModDisplay}
            </div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Ranged TN</div>
            <div class="stat-val" style="color: ${mods.rangedAttackTnMod > 0 ? 'var(--accent-amber)' : 'var(--accent-green)'};">
              ${mods.rangedAttackTnMod >= 0 ? `+${mods.rangedAttackTnMod}` : mods.rangedAttackTnMod}
            </div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Melee TN</div>
            <div class="stat-val" style="color: ${mods.meleeAttackTnMod > 0 ? 'var(--accent-amber)' : 'var(--accent-primary)'};">
              ${mods.meleeAttackTnMod >= 0 ? `+${mods.meleeAttackTnMod}` : mods.meleeAttackTnMod}
            </div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Sorcery TN</div>
            <div class="stat-val" style="color: ${mods.spellcastingTnMod > 0 ? 'var(--accent-purple)' : 'var(--accent-primary)'};">
              ${mods.spellcastingTnMod >= 0 ? `+${mods.spellcastingTnMod}` : mods.spellcastingTnMod}
            </div>
          </div>
        </div>

        <div class="status-card" style="margin-bottom: 10px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <strong style="font-size: 11px; color: var(--accent-primary);">CONSUMABLE DICE POOLS</strong>
            ${
              canControl
                ? `<button type="button" class="btn btn-sm" id="btn-refill-single-pools">Refill Pools</button>`
                : ''
            }
          </div>
          ${renderConsumablePoolsStrip(selectedEntity, canControl) || `<span style="font-size: 11px; color: var(--text-muted);">No dice pools for this entity type.</span>`}
        </div>

        <div class="status-card" style="margin-bottom: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <strong style="font-size: 11px; color: var(--accent-primary);">CONDITION MONITOR</strong>
            <span class="badge" style="color: ${mods.woundTn > 0 || mods.incapacitated ? 'var(--accent-secondary)' : 'var(--text-muted)'};">
              ${mods.incapacitated ? 'INCAPACITATED' : `TN: +${mods.woundTn} | INIT: -${mods.woundTn}`}
            </span>
          </div>
          <div class="cm-track-row">
            <span style="font-size: 11px; font-weight: 700; width: 42px; color: var(--accent-secondary);">PHYS</span>
            <div class="cm-boxes">
              ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
                .map((n) => {
                  const tag = n === 1 ? '+1' : n === 3 ? '+2' : n === 6 ? '+3' : n === 10 ? 'D' : '';
                  return `<button type="button" class="cm-box ${n <= physBoxes ? 'filled-phys' : ''}" data-cm-track="physical" data-cm-val="${n}" ${!canControl ? 'disabled' : ''}>${tag}</button>`;
                })
                .join('')}
            </div>
          </div>
          <div class="cm-track-row" style="margin-bottom: 0;">
            <span style="font-size: 11px; font-weight: 700; width: 42px; color: var(--accent-amber);">STUN</span>
            <div class="cm-boxes">
              ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
                .map((n) => {
                  const tag = n === 1 ? '+1' : n === 3 ? '+2' : n === 6 ? '+3' : n === 10 ? 'KO' : '';
                  return `<button type="button" class="cm-box ${n <= stunBoxes ? 'filled-stun' : ''}" data-cm-track="stun" data-cm-val="${n}" ${!canControl ? 'disabled' : ''}>${tag}</button>`;
                })
                .join('')}
            </div>
          </div>
        </div>

        <div class="status-card" style="margin-bottom: 10px;">
          <strong style="font-size: 11px; color: var(--accent-primary); display: block; margin-bottom: 6px;">PERSISTENT &amp; TOGGLEABLE MODIFIERS</strong>
          <div class="form-row">
            <div class="form-group">
              <label>Vision Mode (Env +${mods.env.totalVisualTn} TN)</label>
              <select class="form-control" id="mod-vision" ${!canControl ? 'disabled' : ''}>
                ${Object.entries(VISION_LABELS)
                  .map(
                    ([val, label]) =>
                      `<option value="${val}" ${(selectedEntity.vision || 'normal') === val ? 'selected' : ''}>${label}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="form-group">
              <label>Movement</label>
              <select class="form-control" id="mod-movement" ${!canControl ? 'disabled' : ''}>
                ${Object.entries(MOVEMENT_LABELS)
                  .map(
                    ([val, label]) =>
                      `<option value="${val}" ${(selectedEntity.movement || 'stationary') === val ? 'selected' : ''}>${label}</option>`
                  )
                  .join('')}
              </select>
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label>Recoil (+TN)</label>
              <input type="number" min="0" max="20" class="form-control" id="mod-recoil" value="${selectedEntity.recoil || 0}" ${!canControl ? 'disabled' : ''} />
            </div>
            <div class="form-group">
              <label>Sustained Spells (-2 Init / +2 TN)</label>
              <input type="number" min="0" max="10" class="form-control" id="mod-sustained" value="${selectedEntity.sustainedSpells || 0}" ${!canControl ? 'disabled' : ''} />
            </div>
            <div class="form-group">
              <label>Custom TN Mod (+/-)</label>
              <input type="number" class="form-control" id="mod-custom-tn" value="${selectedEntity.customTnMod || 0}" ${!canControl ? 'disabled' : ''} />
            </div>
          </div>

          <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer;">
            <input type="checkbox" id="mod-smartlink" ${selectedEntity.smartlinkActive ? 'checked' : ''} ${!canControl ? 'disabled' : ''} />
            Smartlink / Induction Link Active (-2 Ranged TN)
          </label>
        </div>

        <div class="status-card">
          <strong style="font-size: 11px; color: var(--accent-primary); display: block; margin-bottom: 6px;">REFLEX &amp; INITIATIVE ENHANCEMENTS</strong>
          ${
            enhancements.length === 0
              ? `<p style="font-size: 11px; color: var(--text-muted); margin-bottom: 6px;">No reflex or initiative enhancements configured.</p>`
              : enhancements
                  .map(
                    (enh, idx) => `
                  <div class="enh-row ${enh.active === false ? 'inactive' : ''}">
                    <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
                      <input type="checkbox" data-enh-toggle-idx="${idx}" ${enh.active !== false ? 'checked' : ''} ${!canControl ? 'disabled' : ''} />
                      <span>
                        <strong>${escapeHtml(enh.name)}</strong>
                        <span class="badge" style="margin-left: 4px;">${escapeHtml(ENHANCEMENT_SOURCE_LABELS[enh.source] || enh.source)}</span>
                        <span style="font-family: var(--font-mono); font-size: 11px; color: var(--accent-primary); margin-left: 4px;">
                          ${enh.reactionMod ? `${enh.reactionMod >= 0 ? `+${enh.reactionMod}` : enh.reactionMod} Rea` : ''}
                          ${enh.initDiceMod ? `${enh.initDiceMod >= 0 ? `+${enh.initDiceMod}` : enh.initDiceMod}D6` : ''}
                        </span>
                      </span>
                    </label>
                    ${
                      canControl
                        ? `<button type="button" class="btn btn-sm btn-danger" data-enh-del-idx="${idx}">✕</button>`
                        : ''
                    }
                  </div>
                `
                  )
                  .join('')
          }

          ${
            canControl
              ? `
            <div class="form-row" style="align-items: end; margin-top: 8px; margin-bottom: 0;">
              <div class="form-group" style="margin-bottom: 0;">
                <label>Enhancement Label</label>
                <input type="text" class="form-control" id="quick-enh-name" placeholder="e.g. Reflex Boost" />
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label>Source</label>
                <select class="form-control" id="quick-enh-source">
                  ${Object.entries(ENHANCEMENT_SOURCE_LABELS)
                    .map(([val, label]) => `<option value="${val}">${label}</option>`)
                    .join('')}
                </select>
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label>+Rea / +D6</label>
                <div style="display: flex; gap: 4px;">
                  <input type="number" class="form-control" id="quick-enh-rea" value="0" />
                  <input type="number" class="form-control" id="quick-enh-dice" value="1" />
                </div>
              </div>
              <button type="button" class="btn btn-sm btn-primary" id="btn-quick-add-enh">+ Add</button>
            </div>
          `
              : ''
          }
        </div>
      `
          : ''
      }
    `
    }
  `;

  container.querySelector('#env-lighting')?.addEventListener('change', async (e) => {
    await updateSceneEnvironment({ lighting: e.target.value });
  });

  container.querySelector('#env-weather')?.addEventListener('change', async (e) => {
    await updateSceneEnvironment({ weather: e.target.value });
  });

  container.querySelector('#env-bg-count')?.addEventListener('change', async (e) => {
    await updateSceneEnvironment({ backgroundCount: Number(e.target.value) || 0 });
  });

  container.querySelector('#mod-entity-select')?.addEventListener('change', (e) => {
    setState({ selectedCombatantId: e.target.value });
  });

  if (!selectedEntity) return;

  container.querySelectorAll('[data-pool-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await adjustCombatantPool(
        btn.dataset.poolId,
        btn.dataset.poolKey,
        Number(btn.dataset.poolDelta)
      );
    });
  });

  container.querySelector('#btn-refill-single-pools')?.addEventListener('click', async () => {
    await patchEntity(selectedEntity.id, (curr) => {
      const derived = computeDerivedStats(curr);
      const refreshed = {};
      for (const [k, v] of Object.entries(derived.pools)) {
        refreshed[k] = { current: v.max, max: v.max };
      }
      return { ...curr, pools: refreshed };
    });
  });

  container.querySelectorAll('[data-cm-track]').forEach((box) => {
    box.addEventListener('click', async () => {
      const track = box.dataset.cmTrack;
      const clickedVal = Number(box.dataset.cmVal);
      const currentVal = Number(selectedEntity.condition?.[track]) || 0;
      const nextVal = currentVal === clickedVal ? clickedVal - 1 : clickedVal;

      await patchEntity(selectedEntity.id, (curr) => ({
        ...curr,
        condition: {
          ...(curr.condition || { physical: 0, stun: 0 }),
          [track]: nextVal
        }
      }));
    });
  });

  container.querySelector('#mod-vision')?.addEventListener('change', async (e) => {
    await patchEntity(selectedEntity.id, { vision: e.target.value });
  });

  container.querySelector('#mod-movement')?.addEventListener('change', async (e) => {
    await patchEntity(selectedEntity.id, { movement: e.target.value });
  });

  container.querySelector('#mod-recoil')?.addEventListener('change', async (e) => {
    await patchEntity(selectedEntity.id, { recoil: Math.max(0, Number(e.target.value) || 0) });
  });

  container.querySelector('#mod-sustained')?.addEventListener('change', async (e) => {
    await patchEntity(selectedEntity.id, {
      sustainedSpells: Math.max(0, Number(e.target.value) || 0)
    });
  });

  container.querySelector('#mod-custom-tn')?.addEventListener('change', async (e) => {
    await patchEntity(selectedEntity.id, { customTnMod: Number(e.target.value) || 0 });
  });

  container.querySelector('#mod-smartlink')?.addEventListener('change', async (e) => {
    await patchEntity(selectedEntity.id, { smartlinkActive: e.target.checked });
  });

  container.querySelectorAll('[data-enh-toggle-idx]').forEach((chk) => {
    chk.addEventListener('change', async () => {
      const idx = Number(chk.dataset.enhToggleIdx);
      await patchEntity(selectedEntity.id, (curr) => {
        const list = [...(curr.enhancements || [])];
        if (list[idx]) {
          list[idx] = { ...list[idx], active: chk.checked };
        }
        return { ...curr, enhancements: list };
      });
    });
  });

  container.querySelectorAll('[data-enh-del-idx]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.enhDelIdx);
      await patchEntity(selectedEntity.id, (curr) => ({
        ...curr,
        enhancements: (curr.enhancements || []).filter((_, i) => i !== idx)
      }));
    });
  });

  container.querySelector('#btn-quick-add-enh')?.addEventListener('click', async () => {
    const nameEl = container.querySelector('#quick-enh-name');
    const sourceEl = container.querySelector('#quick-enh-source');
    const reaEl = container.querySelector('#quick-enh-rea');
    const diceEl = container.querySelector('#quick-enh-dice');

    const newEnh = createEnhancement({
      name: nameEl.value.trim() || 'Reflex Enhancement',
      source: sourceEl.value || ENHANCEMENT_SOURCES.CYBERWARE,
      reactionMod: Number(reaEl.value) || 0,
      initDiceMod: Number(diceEl.value) || 0,
      active: true
    });

    await patchEntity(selectedEntity.id, (curr) => ({
      ...curr,
      enhancements: [...(curr.enhancements || []), newEnh]
    }));
  });
}

export function renderCombatTab(container, state) {
  if (!state.sceneReady) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Active Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Open or select a scene in Owlbear Rodeo to track Initiative, Modifiers, and Combat Turns.
        </p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="subtab-bar">
      <button type="button" class="subtab-btn ${state.combatSubTab === COMBAT_SUBTABS.INITIATIVE ? 'active' : ''}" data-subtab="${COMBAT_SUBTABS.INITIATIVE}">
        Initiative
      </button>
      <button type="button" class="subtab-btn ${state.combatSubTab === COMBAT_SUBTABS.MODIFIERS ? 'active' : ''}" data-subtab="${COMBAT_SUBTABS.MODIFIERS}">
        Modifiers &amp; Pools
      </button>
    </div>
    <div id="combat-subtab-content"></div>
  `;

  container.querySelectorAll('[data-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setState({ combatSubTab: btn.dataset.subtab });
    });
  });

  const subContent = container.querySelector('#combat-subtab-content');
  if (state.combatSubTab === COMBAT_SUBTABS.INITIATIVE) {
    renderInitiativeSubTab(subContent, state);
  } else {
    renderModifiersSubTab(subContent, state);
  }
}
