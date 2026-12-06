import OBR from 'https://esm.sh/@owlbear-rodeo/sdk@3.0.0';
import { clampInt, sanitizeDamageCode, sanitizeName } from 'https://sr3-owlbear-deck.onrender.com/src/core/validators.js';
import {
  ATTACK_SOURCES,
  ATTACK_SOURCE_LABELS,
  getEntityPlaneInfo,
  getLegalAttackSources,
  getLegalTargets,
  isMagicalEntity,
  isSpiritEntity
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/attack-legality.js';
import { renderUnifiedSpecialResolver } from 'https://sr3-owlbear-deck.onrender.com/src/ui/resolver-unified.js';
import { renderAstralTab } from 'https://sr3-owlbear-deck.onrender.com/src/ui/tab-astral.js';
import { renderMatrixTab } from 'https://sr3-owlbear-deck.onrender.com/src/ui/tab-matrix.js';
import { renderRiggingTab } from 'https://sr3-owlbear-deck.onrender.com/src/ui/tab-rigging.js';
/**
 * Combat tab UI: Initiative tracker, Resolve Attack (ranged/melee/ammo/immunity),
 * Explosives / AoE (scatter + multi-target soak), and Modifiers & Pools.
 */
import { escapeHtml } from 'https://sr3-owlbear-deck.onrender.com/src/ui/dom-utils.js';
import {
  AMMO_TYPES,
  COMBAT_SUBTABS,
  ENHANCEMENT_SOURCES,
  ENHANCEMENT_SOURCE_LABELS,
  ENTITY_TYPES,
  ENTITY_TYPE_LABELS,
  EXPLOSIVE_PRESETS,
  FIRING_MODES,
  LIGHTING_LEVELS,
  MOVEMENT_LABELS,
  RANGE_BANDS,
  RIGGING_SUBTABS,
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
  applyCrossPlaneDamage,
  canControlEntity,
  deleteEntity,
  executeSR3Roll,
  notifyError,
  getAllSceneEntities,
  getEncounterState,
  patchEntity,
  resetCombatEncounter,
  rollInitiativeForEntities,
  setActiveCombatant,
  spawnPlanarManifestation,
  startNextCombatTurn,
  updateCombatSession,
  updateDisplayConfig,
  updateSceneEnvironment
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import {
  buildInitiativeOrder,
  createEmptyActionEconomy,
  getInitiativePenalty
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/initiative.js';
import { rollSR3Die } from 'https://sr3-owlbear-deck.onrender.com/src/rules/dice.js';
import { getCombatantModifierBreakdown } from 'https://sr3-owlbear-deck.onrender.com/src/rules/modifiers.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';
import { getRiggedVehicleProfile } from 'https://sr3-owlbear-deck.onrender.com/src/rules/vehicles.js';
import {
  calculateAttackParameters,
  calculateBlastTargetDamage,
  calculateDamageAndSoak,
  calculateDefenseParameters,
  calculateExplosiveScatter,
  getImmunityToNormalWeapons,
  inferAntiVehicularAttack,
  inferMagicalAttack,
  parseDamageCode
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/combat-math.js';
import { createEnhancement } from 'https://sr3-owlbear-deck.onrender.com/src/integrations/encounter-io.js';
import {
  clearCasterSustainedAuras,
  triggerCombatAttackVfx,
  triggerExplosionVfx
} from 'https://sr3-owlbear-deck.onrender.com/src/integrations/spellcast-fx.js';


function renderConsumablePoolsStrip(entity, canControl, allEntities = []) {
  if (entity?.type === ENTITY_TYPES.VEHICLE) {
    const prof = getRiggedVehicleProfile(entity, allEntities);
    if (prof.isJumpedIn && prof.rigger && prof.controlPool.max > 0) {
      const val = prof.controlPool;
      return `
        <div class="pool-strip">
          <div class="pool-chip">
            <span class="pool-chip-label">Control (${escapeHtml(prof.rigger.name)}):</span>
            <button type="button" class="pool-mini-btn" data-pool-id="${escapeHtml(prof.rigger.id)}" data-pool-key="control" data-pool-delta="-1" ${!canControl || val.current <= 0 ? 'disabled' : ''}>-</button>
            <span class="pool-chip-val ${val.current === 0 ? 'depleted' : ''}">${val.current}/${val.max}</span>
            <button type="button" class="pool-mini-btn" data-pool-id="${escapeHtml(prof.rigger.id)}" data-pool-key="control" data-pool-delta="1" ${!canControl || val.current >= val.max ? 'disabled' : ''}>+</button>
          </div>
        </div>
      `;
    }
    return '';
  }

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
            const mods = getCombatantModifierBreakdown(c, encounter.environment, allEntities);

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

            const plane = getEntityPlaneInfo(c);
            const isSpirit = isSpiritEntity(c);
            const isMagical = isMagicalEntity(c);
            const isLockedAstralProjection = Boolean(c.linkedHostId) && c.astralState === 'projecting';

            let planarControlHtml = '';
            if (isSpirit) {
              const mat = plane.isMaterialized;
              planarControlHtml = `
                <button
                  type="button"
                  class="badge"
                  data-toggle-materialize="${escapeHtml(c.id)}"
                  style="cursor: ${canControl ? 'pointer' : 'default'}; color: ${mat ? 'var(--accent-amber)' : 'var(--accent-purple)'}; border-color: ${mat ? 'var(--accent-amber)' : 'var(--accent-purple)'};"
                  title="${mat ? 'Materialized (Dual-Natured, Physical Init, Immunity to Normal Weapons). Click to Dematerialize to Astral Space.' : 'Unmaterialized in Astral Space (INT+20+1D6 Init, Astral targets only). Click to Materialize.'}"
                  ${!canControl ? 'disabled' : ''}
                >
                  ${mat ? 'MAT [DUAL]' : 'ASTRAL'}
                </button>
              `;
            } else if (isMagical) {
              if (isLockedAstralProjection) {
                planarControlHtml = `<span class="badge" style="color: var(--accent-purple); border-color: var(--accent-purple);" title="Spawned Astral Projection (Astral Plane Only)">ASTRAL</span>`;
              } else {
                const curState = plane.mode === 'astral' ? 'projecting' : plane.mode === 'dual' ? 'perceiving' : 'physical';
                const stateColor =
                  curState === 'projecting'
                    ? 'var(--accent-purple)'
                    : curState === 'perceiving'
                      ? 'var(--accent-primary)'
                      : 'var(--text-muted)';
                planarControlHtml = `
                  <select
                    class="badge"
                    data-init-plane="${escapeHtml(c.id)}"
                    style="cursor: ${canControl ? 'pointer' : 'default'}; color: ${stateColor}; border-color: ${stateColor}; padding: 1px 4px; background: var(--bg-input);"
                    title="Planar State: PHYS (Physical Only), DUAL (Astral Perception / Dual-Natured), ASTRAL (Projecting, INT+20+1D6 Init)"
                    ${!canControl ? 'disabled' : ''}
                  >
                    <option value="physical" ${curState === 'physical' ? 'selected' : ''}>PHYS</option>
                    <option value="perceiving" ${curState === 'perceiving' ? 'selected' : ''}>DUAL</option>
                    <option value="projecting" ${curState === 'projecting' ? 'selected' : ''}>ASTRAL</option>
                  </select>
                `;
              }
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
                    ${planarControlHtml}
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

                ${renderConsumablePoolsStrip(c, canControl, allEntities)}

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
                        ? `<button type="button" class="btn btn-sm" data-quick-attack="${escapeHtml(c.id)}" title="Resolve Attack with ${escapeHtml(c.name)}">Atk</button>`
                        : ''
                    }
                    ${
                      canControl
                        ? `<button type="button" class="btn btn-sm" data-open-mods="${escapeHtml(c.id)}" title="Open Modifiers & Condition Monitor">Mods</button>`
                        : ''
                    }
                    ${
                      canControl
                        ? `<button type="button" class="btn btn-sm" data-roll-single-init="${escapeHtml(c.id)}" title="Roll Initiative for ${escapeHtml(c.name)}">Init</button>`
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
                        Phys: ${c.condition?.physical || 0}/10${c.condition?.physicalOverflow ? ` (+${c.condition.physicalOverflow} ovf)` : ''} (-${c._eff.physWoundPenalty}) • Stun: ${c.condition?.stun || 0}/10 (-${c._eff.stunWoundPenalty}) • Formula: ${initFormulaTooltip}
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

  container.querySelectorAll('[data-toggle-materialize]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.toggleMaterialize;
      await patchEntity(id, (curr) => {
        const nextState = curr.astralState === 'projecting' ? 'perceiving' : 'projecting';
        return { ...curr, astralState: nextState };
      });
    });
  });

  container.querySelectorAll('[data-init-plane]').forEach((sel) => {
    sel.addEventListener('click', (e) => e.stopPropagation());
    sel.addEventListener('change', async (e) => {
      e.stopPropagation();
      const id = sel.dataset.initPlane;
      const nextState = ['physical', 'perceiving', 'projecting'].includes(sel.value)
        ? sel.value
        : 'physical';
      await patchEntity(id, { astralState: nextState });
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

  container.querySelectorAll('[data-quick-attack]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const atkEnt = allEntities.find((ent) => ent.id === btn.dataset.quickAttack);
      const legalSrcs = getLegalAttackSources(atkEnt);
      const nextSrc = legalSrcs[0] || ATTACK_SOURCES.RANGED;
      setState({ combatSubTab: COMBAT_SUBTABS.RESOLVER });
      await updateCombatSession({
        ...state.combatResolver,
        attackerId: btn.dataset.quickAttack,
        attackSource: nextSrc,
        attackType: nextSrc === ATTACK_SOURCES.MELEE ? 'melee' : 'ranged',
        defenderMode: nextSrc === ATTACK_SOURCES.MELEE ? 'opposed' : 'dodge',
        attackerPoolDice: 0,
        defenderPoolDice: 0,
        soakPoolDice: 0,
        stage: 'setup',
        attackResult: null,
        defenseResult: null,
        soakResult: null,
        damageApplied: false
      });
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

  const ALLOWED_INIT_FIELDS = new Set(['initiativeScore', 'sustainedSpells', 'tempInitMod']);
  container.querySelectorAll('[data-field-id]').forEach((input) => {
    input.addEventListener('change', async () => {
      const id = input.dataset.fieldId;
      const field = input.dataset.fieldName;
      if (!ALLOWED_INIT_FIELDS.has(field)) return;
      const val = field === 'sustainedSpells' ? clampInt(input.value, 0, 10, 0) : field === 'tempInitMod' ? clampInt(input.value, -30, 30, 0) : clampInt(input.value, 0, 100, 0);
      await patchEntity(id, { [field]: val });
      if (field === 'sustainedSpells' && val === 0) {
        await clearCasterSustainedAuras(id);
      }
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

function renderResolverSubTab(container, state) {
  const isGM = state.playerRole === 'GM';
  const encounter = getEncounterState(state);
  const allEntities = getAllSceneEntities(state);

  const visibleEntities = isGM
    ? allEntities
    : allEntities.filter((e) => Boolean(e.isVisible) || (e.ownerId && e.ownerId === state.playerId));

  if (visibleEntities.length === 0) {
    container.innerHTML = `
      <div class="status-card" style="color: var(--text-muted); text-align: center;">
        Add combatants to the scene Roster before resolving attacks.
      </div>
    `;
    return;
  }

  const res = {
    ...state.combatResolver,
    ...(encounter.combatSession || {})
  };
  const allowPlayerRolls = encounter.displayConfig?.allowPlayerCombatRolls !== false;
  const attacker =
    visibleEntities.find((e) => e.id === res.attackerId) ||
    visibleEntities.find((e) => e.id === encounter.activeCombatantId) ||
    visibleEntities[0];

  const legalSources = getLegalAttackSources(attacker);
  const activeSource = legalSources.includes(res.attackSource)
    ? res.attackSource
    : legalSources[0] || ATTACK_SOURCES.RANGED;

  const legalTargets = getLegalTargets(attacker, activeSource, visibleEntities);
  const defender =
    legalTargets.find((e) => e.id === res.defenderId) ||
    legalTargets[0] ||
    null;

  const atkPlane = getEntityPlaneInfo(attacker);
  const canRollAttacker = isGM || (allowPlayerRolls && canControlEntity(state, attacker));
  const canRollDefender = isGM || (allowPlayerRolls && canControlEntity(state, defender));

  const updateRes = (patch) => {
    updateCombatSession({
      ...res,
      attackerId: attacker.id,
      attackSource: activeSource,
      defenderId: defender ? defender.id : '',
      ...patch
    });
  };

  // Inline Planar & Entity Operations bar (replaces separate Matrix / Astral / Rigging tabs)
  const isPhysicalBody =
    (attacker.type === ENTITY_TYPES.PC || attacker.type === ENTITY_TYPES.NPC) &&
    attacker.astralState !== 'projecting' &&
    !attacker.linkedHostId;
  const isAwakened = (Number(attacker.attributes?.magic) || 0) > 0;
  const linkedHostBody = attacker.linkedHostId
    ? allEntities.find((e) => e.id === attacker.linkedHostId)
    : null;

  const planarActionsHtml = `
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 8px; flex-wrap: wrap; padding: 6px 8px; background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 6px;">
      <div style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap;">
        <span class="badge" style="color: var(--accent-primary);">SHARED COMBAT VIEW</span>
        ${
          isGM
            ? `<button type="button" class="badge" id="btn-toggle-player-rolls" style="cursor: pointer; color: ${allowPlayerRolls ? 'var(--accent-green)' : 'var(--accent-amber)'};" title="Toggle whether players can roll Attacks, Dodges, Soak & Drain for their owned characters">
                Player Rolls: ${allowPlayerRolls ? 'ON' : 'GM ONLY'}
               </button>`
            : `<span class="badge" style="color: ${allowPlayerRolls ? 'var(--accent-green)' : 'var(--text-muted)'};">${allowPlayerRolls ? 'Your Turn Controls Active' : 'GM Rolling'}</span>`
        }
      </div>
      <div style="display: flex; gap: 4px; flex-wrap: wrap;">
        ${
          isPhysicalBody && isAwakened && canRollAttacker
            ? `<button type="button" class="btn btn-sm" id="btn-inline-project" title="Spawn Astral Form token + persistent VFX">Project Astral</button>`
            : ''
        }
        ${
          isPhysicalBody && canRollAttacker
            ? `<button type="button" class="btn btn-sm" id="btn-inline-jackin" title="Spawn Matrix Persona token centered on map object 'Node' + persistent VFX">Jack In (Node)</button>`
            : ''
        }
        ${
          linkedHostBody && (attacker.astralState === 'projecting' || attacker.type === ENTITY_TYPES.MATRIX) && canRollAttacker
            ? `<button type="button" class="btn btn-sm btn-danger" id="btn-inline-return" title="Dismiss spawned planar token & clear auras">${attacker.type === ENTITY_TYPES.MATRIX ? 'Jack Out' : 'Return to Body'}</button>`
            : ''
        }
      </div>
    </div>
  `;

  const wirePlanarActions = () => {
    container.querySelector('#btn-toggle-player-rolls')?.addEventListener('click', async () => {
      await updateDisplayConfig({ allowPlayerCombatRolls: !allowPlayerRolls });
    });
    container.querySelector('#btn-inline-project')?.addEventListener('click', async () => {
      const spawned = await spawnPlanarManifestation(attacker.id, 'astral');
      if (spawned) {
        updateRes({ attackerId: spawned.id, attackSource: ATTACK_SOURCES.ASTRAL_COMBAT, attackResult: null, defenseResult: null, soakResult: null, damageApplied: false });
      }
    });
    container.querySelector('#btn-inline-jackin')?.addEventListener('click', async () => {
      const spawned = await spawnPlanarManifestation(attacker.id, 'matrix');
      if (spawned) {
        updateRes({ attackerId: spawned.id, attackSource: ATTACK_SOURCES.MATRIX_CYBER, attackResult: null, defenseResult: null, soakResult: null, damageApplied: false });
      }
    });
    container.querySelector('#btn-inline-return')?.addEventListener('click', async () => {
      if (!linkedHostBody) return;
      await patchEntity(linkedHostBody.id, { inInitiative: true });
      await deleteEntity(attacker.id);
      updateRes({ attackerId: linkedHostBody.id, attackSource: ATTACK_SOURCES.RANGED, attackResult: null, defenseResult: null, soakResult: null, damageApplied: false });
    });
  };

  // If using a non-Ranged/Melee source (Spell, Astral, Matrix, Vehicle), render unified header + specialized wizard
  if (activeSource !== ATTACK_SOURCES.RANGED && activeSource !== ATTACK_SOURCES.MELEE) {
    container.innerHTML = `
      ${planarActionsHtml}
      <div class="status-card" style="margin-bottom: 10px;">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
          <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary);">UNIFIED ATTACK SETUP</strong>
          <button type="button" class="btn btn-sm" id="btn-reset-unified">Reset</button>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Attacker [${atkPlane.badge}]</label>
            <select class="form-control" id="u-attacker-select">
              ${visibleEntities
                .map((e) => {
                  const p = getEntityPlaneInfo(e);
                  return `<option value="${escapeHtml(e.id)}" ${attacker.id === e.id ? 'selected' : ''}>[${p.badge}] ${escapeHtml(e.name)}</option>`;
                })
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Rules-Legal Attack Source</label>
            <select class="form-control" id="u-source-select">
              ${legalSources
                .map(
                  (src) =>
                    `<option value="${src}" ${activeSource === src ? 'selected' : ''}>${escapeHtml(ATTACK_SOURCE_LABELS[src] || src)}</option>`
                )
                .join('')}
            </select>
          </div>
        </div>
        <div class="form-group" style="margin-bottom: 0;">
          <label>Rules-Legal Target (${legalTargets.length} valid)</label>
          ${
            legalTargets.length === 0
              ? `<div style="font-size: 11px; color: var(--accent-amber); padding: 6px 8px; background: var(--bg-input); border-radius: 4px;">
                  No rules-legal targets in scene for <strong>${escapeHtml(ATTACK_SOURCE_LABELS[activeSource])}</strong> from <strong>${escapeHtml(attacker.name)} [${atkPlane.badge}]</strong>.
                 </div>`
              : `<select class="form-control" id="u-defender-select">
                  ${legalTargets
                    .map((e) => {
                      const p = getEntityPlaneInfo(e);
                      return `<option value="${escapeHtml(e.id)}" ${defender?.id === e.id ? 'selected' : ''}>[${p.badge}] ${escapeHtml(e.name)}</option>`;
                    })
                    .join('')}
                </select>`
          }
        </div>
      </div>
      <div id="unified-special-mount"></div>
    `;

    container.querySelector('#btn-reset-unified')?.addEventListener('click', () => {
      updateRes({
        attackerPoolDice: 0,
        defenderPoolDice: 0,
        soakPoolDice: 0,
        spellDrainPoolDice: 0,
        attackResult: null,
        defenseResult: null,
        soakResult: null,
        damageApplied: false,
        spellDrainResult: null,
        spellDrainApplied: false
      });
    });

    container.querySelector('#u-attacker-select')?.addEventListener('change', (e) => {
      const nextAtk = visibleEntities.find((ent) => ent.id === e.target.value);
      const nextSources = getLegalAttackSources(nextAtk);
      const nextSrc = nextSources.includes(activeSource) ? activeSource : nextSources[0];
      updateRes({
        attackerId: e.target.value,
        attackSource: nextSrc,
        attackType: nextSrc === ATTACK_SOURCES.MELEE ? 'melee' : 'ranged',
        attackerPoolDice: 0,
        defenderPoolDice: 0,
        soakPoolDice: 0,
        attackResult: null,
        defenseResult: null,
        soakResult: null,
        damageApplied: false
      });
    });

    container.querySelector('#u-source-select')?.addEventListener('change', (e) => {
      const nextSrc = e.target.value;
      updateRes({
        attackSource: nextSrc,
        attackType: nextSrc === ATTACK_SOURCES.MELEE ? 'melee' : 'ranged',
        defenderMode: nextSrc === ATTACK_SOURCES.MELEE ? 'opposed' : 'dodge',
        attackerPoolDice: 0,
        defenderPoolDice: 0,
        soakPoolDice: 0,
        attackResult: null,
        defenseResult: null,
        soakResult: null,
        damageApplied: false,
        spellDrainResult: null,
        spellDrainApplied: false
      });
    });

    container.querySelector('#u-defender-select')?.addEventListener('change', (e) => {
      updateRes({
        defenderId: e.target.value,
        attackResult: null,
        defenseResult: null,
        soakResult: null,
        damageApplied: false
      });
    });

    wirePlanarActions();
    if (defender) {
      renderUnifiedSpecialResolver({
        canRollAttacker,
        canRollDefender,
        container: container.querySelector('#unified-special-mount'),
        state,
        encounter,
        allEntities,
        attacker,
        defender,
        sourceId: activeSource,
        res,
        updateRes
      });
    }
    return;
  }

  if (!defender) {
    container.innerHTML = `
      ${planarActionsHtml}
      <div class="status-card">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
          <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary);">1. ATTACK SETUP &amp; ROLL</strong>
          <select class="form-control" id="res-source-select" style="width: auto; padding: 2px 6px; font-size: 11px;">
            ${legalSources
              .map(
                (src) =>
                  `<option value="${src}" ${activeSource === src ? 'selected' : ''}>${escapeHtml(ATTACK_SOURCE_LABELS[src] || src)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Attacker [${atkPlane.badge}]</label>
          <select class="form-control" id="res-attacker">
            ${visibleEntities
              .map((e) => {
                const p = getEntityPlaneInfo(e);
                return `<option value="${escapeHtml(e.id)}" ${attacker.id === e.id ? 'selected' : ''}>[${p.badge}] ${escapeHtml(e.name)}</option>`;
              })
              .join('')}
          </select>
        </div>
        <div style="font-size: 11px; color: var(--accent-amber); padding: 8px; background: var(--bg-input); border-radius: 4px;">
          No rules-legal physical targets in scene for <strong>${escapeHtml(ATTACK_SOURCE_LABELS[activeSource])}</strong> from <strong>${escapeHtml(attacker.name)} [${atkPlane.badge}]</strong>.
        </div>
      </div>
    `;
    wirePlanarActions();
    container.querySelector('#res-source-select')?.addEventListener('change', (e) => {
      const nextSrc = e.target.value;
      updateRes({ attackSource: nextSrc, attackType: nextSrc === ATTACK_SOURCES.MELEE ? 'melee' : 'ranged' });
    });
    container.querySelector('#res-attacker')?.addEventListener('change', (e) => {
      const nextAtk = visibleEntities.find((ent) => ent.id === e.target.value);
      const nextSources = getLegalAttackSources(nextAtk);
      updateRes({ attackerId: e.target.value, attackSource: nextSources[0] || ATTACK_SOURCES.RANGED });
    });
    return;
  }

  const safeDefender = defender;

  const attackerWeapons = Array.isArray(attacker.weapons) ? attacker.weapons : [];
  const selectedWeapon = res.selectedWeaponId
    ? attackerWeapons.find((w) => w.id === res.selectedWeaponId) || null
    : null;
  const isWeaponRanged = selectedWeapon ? selectedWeapon.firingMode !== 'melee' : res.attackType === 'ranged';
  const availableAmmo = selectedWeapon && isWeaponRanged ? Number(selectedWeapon.ammoCurrent) || 0 : null;
  const outOfAmmo = selectedWeapon && isWeaponRanged && availableAmmo <= 0;

  const attackerPools = computeDerivedStats(attacker).pools || {};
  const defenderPools = computeDerivedStats(safeDefender).pools || {};
  const defVehProf = safeDefender.type === ENTITY_TYPES.VEHICLE ? getRiggedVehicleProfile(safeDefender, allEntities) : null;
  const isDefAutoVeh = Boolean(defVehProf && !defVehProf.isJumpedIn);
  const defAutoVehDice = isDefAutoVeh
    ? Math.max(Number(safeDefender.vehicle?.pilot) || 0, Number(safeDefender.vehicle?.autonav) || 0)
    : 0;
  const defDodgeAvail = defVehProf
    ? (defVehProf.isJumpedIn ? Number(defVehProf.controlPool.current) || 0 : defAutoVehDice)
    : Number(defenderPools.combat?.current) || 0;
  const defDodgePoolLabel = defVehProf
    ? (defVehProf.isJumpedIn ? `Rigger Control Pool Dice (Avail: ${defDodgeAvail})` : `Drone Pilot / Autonav Evasion (Max: ${defDodgeAvail})`)
    : `Defender Combat Pool Dice (Avail: ${defDodgeAvail})`;
  const maxAttackerPool = Math.min(
    Number(res.skillRating) || 0,
    Number(attackerPools.combat?.current) || 0
  );
  const clampedAttackerPool = Math.min(maxAttackerPool, Math.max(0, Number(res.attackerPoolDice) || 0));

  const atkParams = calculateAttackParameters(attacker, safeDefender, res, encounter.environment, allEntities, availableAmmo);
  const defParams = calculateDefenseParameters(safeDefender, res, encounter.environment, allEntities);

  const attackSuccesses = res.attackResult?.successes || 0;
  const defenseSuccesses = res.defenseResult?.successes || 0;
  const netAttackSuccesses = Math.max(0, attackSuccesses - defenseSuccesses);
  const defenderWonOpposedMelee =
    res.attackType === 'melee' &&
    res.defenderMode === 'opposed' &&
    res.defenseResult &&
    defenseSuccesses > attackSuccesses;

  const defenderImmunity = getImmunityToNormalWeapons(safeDefender);
  const soakCalc = calculateDamageAndSoak({
    defender: safeDefender,
    attackType: res.attackType,
    modifiedPower: atkParams.modeAdj.modifiedPower,
    modifiedLevelIndex: atkParams.modeAdj.modifiedLevelIndex,
    baseDamageType: res.damageType,
    armorMod: res.armorMod,
    ammoArmorMod: atkParams.modeAdj.ammoArmorMod || 0,
    forceStun: Boolean(atkParams.modeAdj.forceStun),
    calledShotBypassArmor: res.calledShot,
    isMagicalAttack: Boolean(res.isMagicalAttack),
    isAntiVehicular: Boolean(res.isAntiVehicular),
    netAttackSuccesses: Math.max(1, netAttackSuccesses),
    soakSuccesses: res.soakResult?.successes || 0
  });



  container.innerHTML = `
    ${planarActionsHtml}
    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary);">1. ATTACK SETUP &amp; ROLL</strong>
        <div style="display: flex; gap: 4px; align-items: center;">
          <select class="form-control" id="res-source-select" style="width: auto; padding: 2px 6px; font-size: 11px;">
            ${legalSources
              .map(
                (src) =>
                  `<option value="${src}" ${activeSource === src ? 'selected' : ''}>${escapeHtml(ATTACK_SOURCE_LABELS[src] || src)}</option>`
              )
              .join('')}
          </select>
          <button type="button" class="btn btn-sm" id="btn-reset-resolver" title="Reset Attack Sequence">Reset</button>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Attacker (Pool: ${attackerPools.combat?.current ?? 0}/${attackerPools.combat?.max ?? 0})</label>
          <select class="form-control" id="res-attacker">
            ${visibleEntities
              .map(
                (e) =>
                  `<option value="${escapeHtml(e.id)}" ${attacker.id === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Legal Target (Pool: ${defenderPools.combat?.current ?? 0}/${defenderPools.combat?.max ?? 0})</label>
          <select class="form-control" id="res-defender">
            ${(legalTargets.length > 0 ? legalTargets : visibleEntities)
              .map((e) => {
                const p = getEntityPlaneInfo(e);
                return `<option value="${escapeHtml(e.id)}" ${safeDefender.id === e.id ? 'selected' : ''}>[${p.badge}] ${escapeHtml(e.name)}</option>`;
              })
              .join('')}
          </select>
        </div>
      </div>

      ${
        attackerWeapons.length > 0
          ? `
        <div class="form-row" style="align-items: end;">
          <div class="form-group" style="margin-bottom: 0; flex: 2;">
            <label>Attacker Weapon Loadout (Auto-Tracks Ammo)</label>
            <select class="form-control" id="res-weapon-select">
              <option value="">-- Custom / Unlisted Weapon --</option>
              ${attackerWeapons
                .map((w) => {
                  const ammoText = w.firingMode === 'melee' ? 'Melee' : `${w.ammoCurrent}/${w.ammoMax} rds`;
                  return `<option value="${escapeHtml(w.id)}" ${selectedWeapon?.id === w.id ? 'selected' : ''}>${escapeHtml(w.name)} (${w.damageCode} • ${ammoText})</option>`;
                })
                .join('')}
            </select>
          </div>
          ${
            selectedWeapon && isWeaponRanged
              ? `
            <div style="display: flex; align-items: center; gap: 6px;">
              <span class="badge" style="padding: 5px 8px; font-size: 11px; color: ${outOfAmmo ? 'var(--accent-secondary)' : 'var(--accent-primary)'};">
                ${selectedWeapon.ammoCurrent}/${selectedWeapon.ammoMax} RDS
              </span>
              ${
                selectedWeapon.ammoCurrent < selectedWeapon.ammoMax
                  ? `<button type="button" class="btn btn-sm btn-primary" id="btn-reload-selected-wpn" title="Reload clip (${selectedWeapon.reloadMethod === 'clip' ? 'Simple Action' : 'Complex Action'})">Reload</button>`
                  : ''
              }
            </div>
          `
              : ''
          }
        </div>
      `
          : ''
      }

      <div class="form-row">
        <div class="form-group">
          <label>Weapon / Attack Name</label>
          <input type="text" class="form-control" id="res-weapon" value="${escapeHtml(res.weaponName)}" />
        </div>
        <div class="form-group">
          <label>Base Damage Code</label>
          <input type="text" class="form-control" id="res-damage-code" value="${escapeHtml(res.damageCode)}" placeholder="e.g. 9M, 7M, 10S" />
        </div>
        <div class="form-group">
          <label>Damage Track</label>
          <select class="form-control" id="res-damage-type">
            <option value="physical" ${res.damageType === 'physical' ? 'selected' : ''}>Physical</option>
            <option value="stun" ${res.damageType === 'stun' ? 'selected' : ''}>Stun</option>
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Weapon Skill Dice</label>
          <input type="number" min="1" max="20" class="form-control" id="res-skill" value="${res.skillRating}" />
        </div>
        <div class="form-group">
          <label>Spend Combat Pool (Max ${maxAttackerPool})</label>
          <input type="number" min="0" max="${maxAttackerPool}" class="form-control" id="res-atk-pool" value="${clampedAttackerPool}" />
        </div>
        <div class="form-group">
          <label>Armor Mod (AP / Bypass)</label>
          <input type="number" min="-10" max="10" class="form-control" id="res-armor-mod" value="${res.armorMod}" title="e.g. -2 for APDS / Flechette" />
        </div>
      </div>

      ${
        res.attackType === 'ranged'
          ? `
        <div class="form-row">
          <div class="form-group">
            <label>Firing Mode</label>
            <select class="form-control" id="res-firing-mode">
              ${FIRING_MODES.map(
                (m) => `<option value="${m.id}" ${res.firingMode === m.id ? 'selected' : ''}>${m.label}</option>`
              ).join('')}
            </select>
          </div>
          ${
            res.firingMode === 'fa'
              ? `
            <div class="form-group">
              <label>FA Rounds (4–10)</label>
              <input type="number" min="4" max="10" class="form-control" id="res-fa-rounds" value="${res.faRounds}" />
            </div>
          `
              : ''
          }
          <div class="form-group">
            <label>Recoil Comp (RC)</label>
            <input type="number" min="0" max="10" class="form-control" id="res-rc" value="${res.recoilComp}" />
          </div>
          <div class="form-group">
            <label>Range Band</label>
            <select class="form-control" id="res-range">
              ${RANGE_BANDS.map(
                (r) => `<option value="${r.id}" ${res.rangeBand === r.id ? 'selected' : ''}>${r.label}</option>`
              ).join('')}
            </select>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>Ammunition Type</label>
            <select class="form-control" id="res-ammo-type">
              ${AMMO_TYPES.map(
                (a) => `<option value="${a.id}" ${(res.ammoType || 'regular') === a.id ? 'selected' : ''}>${a.label}</option>`
              ).join('')}
            </select>
          </div>
          ${
            selectedWeapon && isWeaponRanged
              ? `
            <div class="form-group" style="justify-content: center;">
              <span style="font-size: 11px; color: ${atkParams.modeAdj.partialBurst ? 'var(--accent-amber)' : 'var(--text-muted)'}; margin-top: 12px;">
                ${
                  outOfAmmo
                    ? 'Magazine empty! Reload before firing.'
                    : atkParams.modeAdj.partialBurst
                      ? `Partial burst: only ${atkParams.modeAdj.roundsFired} rd${atkParams.modeAdj.roundsFired === 1 ? '' : 's'} left in clip.`
                      : `Will expend ${atkParams.modeAdj.roundsFired} rd${atkParams.modeAdj.roundsFired === 1 ? '' : 's'} (${availableAmmo - atkParams.modeAdj.roundsFired} remaining).`
                }
              </span>
            </div>
          `
              : ''
          }
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>Target Cover (+TN)</label>
            <select class="form-control" id="res-cover">
              <option value="0" ${Number(res.coverMod) === 0 ? 'selected' : ''}>None (+0)</option>
              <option value="2" ${Number(res.coverMod) === 2 ? 'selected' : ''}>Light Cover 25% (+2)</option>
              <option value="4" ${Number(res.coverMod) === 4 ? 'selected' : ''}>Partial Cover 50% (+4)</option>
              <option value="8" ${Number(res.coverMod) === 8 ? 'selected' : ''}>Blind Fire (+8)</option>
            </select>
          </div>
          <div class="form-group">
            <label>Take Aim Actions (-1 ea)</label>
            <input type="number" min="0" max="3" class="form-control" id="res-aim" value="${res.aimActions}" ${attacker.smartlinkActive ? 'disabled title="Cannot combine Take Aim with Smartlink"' : ''} />
          </div>
          <div class="form-group">
            <label>Friends in Melee (+2 ea)</label>
            <input type="number" min="0" max="6" class="form-control" id="res-friends" value="${res.friendsInMelee}" />
          </div>
        </div>
      `
          : `
        <div class="form-row">
          <div class="form-group">
            <label>Reach Diff (+Atk / -Def)</label>
            <input type="number" min="-4" max="4" class="form-control" id="res-reach" value="${res.reachDiff}" />
          </div>
          <div class="form-group" style="justify-content: center;">
            <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; margin-top: 14px;">
              <input type="checkbox" id="res-called-shot" ${res.calledShot ? 'checked' : ''} />
              Called Shot (+4 TN, Bypass Armor)
            </label>
          </div>
        </div>
      `
      }

      ${
        res.attackType === 'ranged'
          ? `
        <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; margin-bottom: 6px; cursor: pointer;">
          <input type="checkbox" id="res-called-shot" ${res.calledShot ? 'checked' : ''} />
          Called Shot (+4 TN — Bypass Armor)
        </label>
      `
          : ''
      }
      <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; margin-bottom: 4px; cursor: pointer; color: ${res.isMagicalAttack ? 'var(--accent-purple)' : 'var(--text-primary)'};">
        <input type="checkbox" id="res-magical-atk" ${res.isMagicalAttack ? 'checked' : ''} />
        Magical / Weapon Focus / Killing Hands Attack (Bypasses Spirit Immunity)
      </label>
      <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; margin-bottom: 8px; cursor: pointer; color: ${res.isAntiVehicular ? '#38bdf8' : 'var(--text-primary)'};">
        <input type="checkbox" id="res-anti-veh" ${res.isAntiVehicular ? 'checked' : ''} />
        Anti-Vehicular / Heavy Weapon (Full Power vs Vehicles — SR3 p. 149)
      </label>

      <div style="background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; padding: 6px 8px; margin-bottom: 8px; font-size: 11px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
          <span><strong>Effective Attack TN:</strong> <span style="color: var(--accent-primary); font-family: var(--font-mono); font-size: 13px;">${atkParams.effectiveTn}</span></span>
          <span><strong>Burst/Modified Damage:</strong> <span style="color: var(--accent-amber); font-family: var(--font-mono); font-size: 13px;">${atkParams.modeAdj.modifiedCode}</span></span>
        </div>
        <div style="color: var(--text-muted); font-family: var(--font-mono); font-size: 10px;">
          ${atkParams.breakdown.join(' • ')}
        </div>
      </div>

      <button type="button" class="btn btn-primary" id="btn-roll-attack" style="width: 100%;" ${state.dicePending || outOfAmmo || !canRollAttacker ? 'disabled' : ''}>
        ${
          outOfAmmo
            ? 'OUT OF AMMO — CLICK RELOAD ABOVE'
            : `ROLL ATTACK (${Number(res.skillRating) + clampedAttackerPool}D6 vs TN ${atkParams.effectiveTn}${selectedWeapon && isWeaponRanged ? ` • -${atkParams.modeAdj.roundsFired} RD${atkParams.modeAdj.roundsFired === 1 ? '' : 'S'}` : ''})`
        }
      </button>

      ${
        res.attackResult
          ? `
        <div style="margin-top: 8px; padding: 6px 8px; border-radius: 4px; background: rgba(0, 240, 255, 0.08); border: 1px solid var(--accent-primary); display: flex; justify-content: space-between; align-items: center;">
          <span style="font-size: 12px;">
            <strong>Attack Result:</strong> [${res.attackResult.dice.join(', ')}]
          </span>
          <span class="badge" style="color: ${res.attackResult.successes > 0 ? 'var(--accent-green)' : 'var(--accent-secondary)'};">
            ${res.attackResult.isGlitch ? 'CRITICAL GLITCH!' : `${res.attackResult.successes} SUCCESS${res.attackResult.successes === 1 ? '' : 'ES'}`}
          </span>
        </div>
      `
          : ''
      }
    </div>

    ${
      res.attackResult && res.attackResult.successes > 0
        ? `
      <div class="status-card" style="margin-bottom: 10px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary); display: block; margin-bottom: 8px;">
          2. DEFENDER ${res.attackType === 'ranged' ? 'DODGE' : 'MELEE DEFENSE'} TEST
        </strong>

        ${
          res.attackType === 'melee'
            ? `
          <div class="form-row">
            <div class="form-group">
              <label>Defense Mode</label>
              <select class="form-control" id="res-def-mode">
                <option value="opposed" ${res.defenderMode === 'opposed' ? 'selected' : ''}>Opposed Melee Test</option>
                <option value="full_defense" ${res.defenderMode === 'full_defense' ? 'selected' : ''}>Full Defense (Combat Pool vs TN 4)</option>
              </select>
            </div>
            ${
              res.defenderMode === 'opposed'
                ? `
              <div class="form-group">
                <label>${res.defenderDefaulting ? 'Default Attribute (STR/QCK)' : 'Defender Melee Skill'}</label>
                <input type="number" min="1" max="20" class="form-control" id="res-def-skill" value="${res.defenderSkill}" />
              </div>
            `
                : ''
            }
          </div>
          ${
            res.defenderMode === 'opposed'
              ? `
            <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; margin-bottom: 8px; cursor: pointer;">
              <input type="checkbox" id="res-def-defaulting" ${res.defenderDefaulting ? 'checked' : ''} />
              Defaulting to Attribute (+4 TN, 0 Combat Pool allowed)
            </label>
          `
              : ''
          }
        `
            : ''
        }

        <div class="form-row">
          <div class="form-group">
            <label>${defDodgePoolLabel}</label>
            <input type="number" min="0" max="${defDodgeAvail}" class="form-control" id="res-def-pool" value="${Math.min(defDodgeAvail, Number(res.defenderPoolDice) || (isDefAutoVeh ? defAutoVehDice : 0))}" ${res.attackType === 'melee' && res.defenderMode === 'opposed' && res.defenderDefaulting ? 'disabled' : ''} />
          </div>
          <div class="form-group">
            <label>Defense TN (${defParams.breakdown.join(', ')})</label>
            <input type="text" class="form-control" value="TN ${defParams.effectiveTn} (${defParams.totalDice}D6)" disabled />
          </div>
        </div>

        <button type="button" class="btn btn-primary" id="btn-roll-defense" style="width: 100%;" ${state.dicePending || !canRollDefender ? 'disabled' : ''}>
          ROLL DEFENSE (${defParams.totalDice}D6 vs TN ${defParams.effectiveTn})
        </button>

        ${
          res.defenseResult
            ? `
          <div style="margin-top: 8px; padding: 6px 8px; border-radius: 4px; background: var(--bg-input); border: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
            <span style="font-size: 12px;">
              <strong>Defense Roll:</strong> [${res.defenseResult.dice.join(', ')}] (${defenseSuccesses} succ)
            </span>
            <span class="badge" style="color: ${netAttackSuccesses > 0 ? 'var(--accent-secondary)' : 'var(--accent-green)'};">
              ${
                defenderWonOpposedMelee
                  ? `DEFENDER COUNTER-STRIKES (+${defenseSuccesses - attackSuccesses} NET)!`
                  : netAttackSuccesses > 0
                    ? `HIT! ${netAttackSuccesses} NET SUCCESS${netAttackSuccesses === 1 ? '' : 'ES'}`
                    : 'ATTACK EVADED / TIED!'
              }
            </span>
          </div>
        `
            : ''
        }
      </div>
    `
        : ''
    }

    ${
      res.attackResult && res.attackResult.successes > 0 && res.defenseResult && netAttackSuccesses > 0
        ? `
      <div class="status-card">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-secondary); display: block; margin-bottom: 8px;">
          3. DAMAGE RESISTANCE ("SOAK") &amp; STAGING
        </strong>

        ${
          soakCalc.immuneToAttack
            ? `
          <div style="padding: 10px; border-radius: 4px; background: rgba(168, 85, 247, 0.14); border: 1px solid var(--accent-purple); text-align: center;">
            <strong style="color: var(--accent-purple); display: block; margin-bottom: 4px;">
              ${escapeHtml(soakCalc.finalLevelLabel)}
            </strong>
            <span style="font-size: 11px; color: var(--text-primary);">
              ${
                soakCalc.vehicleImmuneStun
                  ? 'Vehicles have no Stun Condition Monitor and ignore Stun damage (SR3 p. 149).'
                  : soakCalc.vehicleBounce
                    ? `Non-anti-vehicular attacks halve Power and drop 1 Damage Level vs Vehicles (SR3 p. 149). Attack bounces off Hardened Vehicle Armor (${soakCalc.effectiveArmor}) with 0 damage.`
                    : `Modified Weapon Power (${atkParams.modeAdj.modifiedPower}) <= ${soakCalc.immunityRating}. The non-magical attack bounces off harmlessly (0 damage).`
              }
            </span>
          </div>
        `
            : `
          <div style="background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; padding: 6px 8px; margin-bottom: 8px; font-size: 11px;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
              <span><strong>Staged Attack:</strong> <span style="color: var(--accent-amber); font-family: var(--font-mono);">${soakCalc.stagedPower}${soakCalc.stagedLevel} (${soakCalc.finalDamageType.toUpperCase()})</span></span>
              <span><strong>Resistance TN:</strong> <span style="color: var(--accent-primary); font-family: var(--font-mono);">${soakCalc.resistanceTn}</span></span>
            </div>
            <div style="color: var(--text-muted); font-family: var(--font-mono); font-size: 10px;">
              Power ${soakCalc.stagedPower} - ${soakCalc.immunityActive ? `Hardened Immunity ${soakCalc.effectiveArmor} (+${soakCalc.autoSoakSuccesses} Auto Soak Succ)` : `Effective Armor ${soakCalc.effectiveArmor} (Base ${soakCalc.rawArmor})`} = TN ${soakCalc.resistanceTn}
              ${soakCalc.convertedToStun ? ' • ARMOR >= POWER: CONVERTED TO STUN!' : ''}
              ${defenderImmunity.hasImmunity && res.isMagicalAttack ? ' • MAGICAL ATTACK BYPASSES IMMUNITY!' : ''}
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label>Defender Body Dice</label>
              <input type="text" class="form-control" value="${soakCalc.defenderBody}D6${soakCalc.autoSoakSuccesses > 0 ? ` (+${soakCalc.autoSoakSuccesses} Auto)` : ''}" disabled />
            </div>
            <div class="form-group">
              <label>Soak Combat Pool Dice (Avail: ${defenderPools.combat?.current ?? 0})</label>
              <input type="number" min="0" max="${defenderPools.combat?.current ?? 0}" class="form-control" id="res-soak-pool" value="${Math.min(defenderPools.combat?.current ?? 0, Number(res.soakPoolDice) || 0)}" />
            </div>
          </div>

          <button type="button" class="btn btn-primary" id="btn-roll-soak" style="width: 100%;" ${state.dicePending || !canRollDefender ? 'disabled' : ''}>
            ROLL DAMAGE RESISTANCE (${soakCalc.defenderBody + Math.min(defenderPools.combat?.current ?? 0, Number(res.soakPoolDice) || 0)}D6 vs TN ${soakCalc.resistanceTn})
          </button>

          ${
            res.soakResult
              ? `
            <div style="margin-top: 8px; padding: 8px; border-radius: 4px; background: rgba(255, 42, 109, 0.1); border: 1px solid var(--accent-secondary);">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <span style="font-size: 12px;">
                  <strong>Soak Roll:</strong> [${res.soakResult.dice.join(', ')}] (${res.soakResult.successes} rolled${soakCalc.autoSoakSuccesses > 0 ? ` + ${soakCalc.autoSoakSuccesses} hardened = ${soakCalc.totalSoakSuccesses}` : ''} succ)
                </span>
                <span class="badge" style="color: ${soakCalc.boxesToApply > 0 ? 'var(--accent-secondary)' : 'var(--accent-green)'}; font-size: 11px;">
                  ${soakCalc.finalLevelLabel} (${soakCalc.finalDamageType.toUpperCase()})
                </span>
              </div>

              ${
                soakCalc.boxesToApply > 0
                  ? canRollDefender
                    ? `
                  <button type="button" class="btn btn-danger" id="btn-apply-damage" style="width: 100%;" ${res.damageApplied ? 'disabled' : ''}>
                    ${
                      res.damageApplied
                        ? `✓ APPLIED ${soakCalc.boxesToApply} ${soakCalc.finalDamageType.toUpperCase()} BOXES TO ${escapeHtml(defender.name.toUpperCase())}`
                        : `APPLY ${soakCalc.boxesToApply} ${soakCalc.finalDamageType.toUpperCase()} BOXES TO ${escapeHtml(defender.name.toUpperCase())}`
                    }
                  </button>
                `
                    : `<div style="text-align: center;"><span class="badge" style="color: var(--accent-amber);">Waiting for GM / Defender to Apply ${soakCalc.boxesToApply} ${soakCalc.finalDamageType.toUpperCase()} Boxes</span></div>`
                  : `<p style="font-size: 11px; color: var(--accent-green); text-align: center;">Target soaked all damage!</p>`
              }
              ${
                soakCalc.crashTestRequired
                  ? `
                <div style="margin-top: 8px; padding: 6px 8px; border-radius: 4px; background: rgba(245, 158, 11, 0.14); border: 1px solid var(--accent-amber); display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                  <span style="font-size: 11px; color: var(--accent-amber);"><strong>CRASH TEST REQUIRED (SR3 p. 149)</strong></span>
                  <button type="button" class="btn btn-sm btn-primary" id="btn-rm-open-crash">Roll Crash Test ▶</button>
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
      </div>
    `
        : ''
    }

    ${
      defenderWonOpposedMelee
        ? `
      <div class="status-card" style="margin-top: 10px; border-color: var(--accent-amber);">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-amber); display: block; margin-bottom: 8px;">
          3. MELEE COUNTER-STRIKE (${escapeHtml(defender.name)} +${defenseSuccesses - attackSuccesses} NET)
        </strong>
        <div class="form-row">
          <div class="form-group">
            <label>Counter-Strike Code</label>
            <input type="text" class="form-control" id="res-def-dmg-code" value="${escapeHtml(res.defenderDamageCode || '4S')}" />
          </div>
          <div class="form-group">
            <label>Track</label>
            <select class="form-control" id="res-def-dmg-type">
              <option value="physical" ${(res.defenderDamageType || 'physical') === 'physical' ? 'selected' : ''}>Physical</option>
              <option value="stun" ${res.defenderDamageType === 'stun' ? 'selected' : ''}>Stun</option>
            </select>
          </div>
          <div class="form-group" style="justify-content: flex-end;">
            <button type="button" class="btn btn-primary" id="btn-roll-counter-soak" style="margin-top: 14px;" ${state.dicePending || !canRollAttacker ? 'disabled' : ''}>
              Roll Attacker Soak (${Number(attacker.attributes?.body) || 4}D6)
            </button>
          </div>
        </div>
        ${
          res.soakResult
            ? (() => {
                const csParsed = String(res.defenderDamageCode || '4S').match(/^(\d+)([LMSD])/i);
                const csPwr = csParsed ? Number(csParsed[1]) : 4;
                const csLvlIdx = csParsed ? ['None', 'L', 'M', 'S', 'D'].indexOf(csParsed[2].toUpperCase()) : 3;
                const csCalc = calculateDamageAndSoak({
                  defender: attacker,
                  attackType: 'melee',
                  modifiedPower: csPwr,
                  modifiedLevelIndex: csLvlIdx > 0 ? csLvlIdx : 3,
                  baseDamageType: res.defenderDamageType || 'physical',
                  netAttackSuccesses: Math.max(1, defenseSuccesses - attackSuccesses),
                  soakSuccesses: res.soakResult.successes || 0
                });
                return `
                  <div style="margin-top: 6px; display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                    <span style="font-size: 11px;">Soak [${res.soakResult.dice.join(', ')}] → <strong>${csCalc.finalLevelLabel}</strong></span>
                    ${
                      csCalc.boxesToApply > 0
                        ? canRollAttacker
                          ? `<button type="button" class="btn btn-sm btn-danger" id="btn-apply-counter-dmg" ${res.damageApplied ? 'disabled' : ''}>
                              ${res.damageApplied ? '✓ Applied' : `Apply ${csCalc.boxesToApply} ${csCalc.finalDamageType.toUpperCase()} to ${escapeHtml(attacker.name)}`}
                             </button>`
                          : `<span class="badge" style="color: var(--accent-amber);">Waiting for GM / Attacker to Apply</span>`
                        : `<span class="badge" style="color: var(--accent-green);">Soaked</span>`
                    }
                  </div>
                `;
              })()
            : ''
        }
      </div>
    `
        : ''
    }
  `;

  container.querySelector('#res-source-select')?.addEventListener('change', (e) => {
    const nextSrc = e.target.value;
    updateRes({
      attackSource: nextSrc,
      attackType: nextSrc === ATTACK_SOURCES.MELEE ? 'melee' : 'ranged',
      defenderMode: nextSrc === ATTACK_SOURCES.MELEE ? 'opposed' : 'dodge',
      attackerPoolDice: 0,
      defenderPoolDice: 0,
      soakPoolDice: 0,
      attackResult: null,
      defenseResult: null,
      soakResult: null,
      damageApplied: false
    });
  });

  container.querySelector('#btn-reset-resolver')?.addEventListener('click', () => {
    updateRes({
      attackResult: null,
      defenseResult: null,
      soakResult: null,
      damageApplied: false
    });
  });

  container.querySelector('#res-attacker')?.addEventListener('change', (e) => {
    const nextAtk = visibleEntities.find((ent) => ent.id === e.target.value);
    const firstWpn = Array.isArray(nextAtk?.weapons) && nextAtk.weapons.length > 0 ? nextAtk.weapons[0] : null;
    updateRes({
      attackerId: e.target.value,
      selectedWeaponId: firstWpn ? firstWpn.id : '',
      weaponName: firstWpn ? firstWpn.name : res.weaponName,
      damageCode: firstWpn ? firstWpn.damageCode : res.damageCode,
      damageType: firstWpn ? firstWpn.damageType : res.damageType,
      attackType: firstWpn ? (firstWpn.firingMode === 'melee' ? 'melee' : 'ranged') : res.attackType,
      firingMode: firstWpn && firstWpn.firingMode !== 'melee' ? firstWpn.firingMode : res.firingMode,
      recoilComp: firstWpn ? firstWpn.recoilComp : res.recoilComp,
      ammoType: firstWpn ? firstWpn.ammoType : res.ammoType,
      isMagicalAttack: inferMagicalAttack(nextAtk, firstWpn ? firstWpn.name : res.weaponName),
      attackResult: null,
      defenseResult: null,
      soakResult: null,
      damageApplied: false
    });
  });

  container.querySelector('#res-weapon-select')?.addEventListener('change', (e) => {
    const wpnId = e.target.value;
    const wpn = attackerWeapons.find((w) => w.id === wpnId);
    if (!wpn) {
      updateRes({ selectedWeaponId: '' });
      return;
    }
    const nextType = wpn.firingMode === 'melee' ? 'melee' : 'ranged';
    updateRes({
      selectedWeaponId: wpn.id,
      weaponName: wpn.name,
      damageCode: wpn.damageCode,
      damageType: wpn.damageType,
      attackType: nextType,
      defenderMode: nextType === 'melee' ? 'opposed' : 'dodge',
      firingMode: nextType === 'ranged' ? wpn.firingMode : res.firingMode,
      recoilComp: wpn.recoilComp,
      ammoType: wpn.ammoType || 'regular',
      isMagicalAttack: inferMagicalAttack(attacker, wpn.name),
      isAntiVehicular: inferAntiVehicularAttack(wpn.name),
      attackResult: null,
      defenseResult: null,
      soakResult: null,
      damageApplied: false
    });
  });

  container.querySelector('#btn-reload-selected-wpn')?.addEventListener('click', async () => {
    if (!selectedWeapon) return;
    await patchEntity(attacker.id, (curr) => {
      const nextActions = { ...createEmptyActionEconomy(), ...(curr.actions || {}) };
      if (selectedWeapon.reloadMethod === 'clip') {
        if (!nextActions.simple1) nextActions.simple1 = true;
        else if (!nextActions.simple2) nextActions.simple2 = true;
      } else {
        nextActions.complex = true;
        nextActions.simple1 = false;
        nextActions.simple2 = false;
      }
      return {
        ...curr,
        actions: nextActions,
        weapons: (curr.weapons || []).map((w) =>
          w.id === selectedWeapon.id ? { ...w, ammoCurrent: w.ammoMax } : w
        )
      };
    });
  });

  container.querySelector('#res-ammo-type')?.addEventListener('change', async (e) => {
    const nextAmmo = e.target.value;
    updateRes({ ammoType: nextAmmo });
    if (selectedWeapon) {
      await patchEntity(attacker.id, (curr) => ({
        ...curr,
        weapons: (curr.weapons || []).map((w) =>
          w.id === selectedWeapon.id ? { ...w, ammoType: nextAmmo } : w
        )
      }));
    }
  });
  container.querySelector('#res-defender')?.addEventListener('change', (e) => {
    updateRes({ defenderId: e.target.value, attackResult: null, defenseResult: null, soakResult: null, damageApplied: false });
  });
  container.querySelector('#res-weapon')?.addEventListener('change', (e) => {
    updateRes({
      weaponName: sanitizeName(e.target.value, 'Weapon'),
      isMagicalAttack: inferMagicalAttack(attacker, e.target.value)
    });
  });
  container.querySelector('#res-damage-code')?.addEventListener('change', (e) => updateRes({ damageCode: sanitizeDamageCode(e.target.value, '9M') }));
  container.querySelector('#res-damage-type')?.addEventListener('change', (e) => updateRes({ damageType: e.target.value }));
  container.querySelector('#res-skill')?.addEventListener('change', (e) => updateRes({ skillRating: clampInt(e.target.value, 1, 20, 1) }));
  container.querySelector('#res-atk-pool')?.addEventListener('change', (e) => updateRes({ attackerPoolDice: clampInt(e.target.value, 0, 30, 0) }));
  container.querySelector('#res-armor-mod')?.addEventListener('change', (e) => updateRes({ armorMod: clampInt(e.target.value, -10, 10, 0) }));
  container.querySelector('#res-firing-mode')?.addEventListener('change', (e) => updateRes({ firingMode: e.target.value }));
  container.querySelector('#res-fa-rounds')?.addEventListener('change', (e) => updateRes({ faRounds: clampInt(e.target.value, 4, 10, 6) }));
  container.querySelector('#res-rc')?.addEventListener('change', (e) => updateRes({ recoilComp: clampInt(e.target.value, 0, 10, 0) }));
  container.querySelector('#res-range')?.addEventListener('change', (e) => updateRes({ rangeBand: e.target.value }));
  container.querySelector('#res-cover')?.addEventListener('change', (e) => updateRes({ coverMod: clampInt(e.target.value, 0, 12, 0) }));
  container.querySelector('#res-aim')?.addEventListener('change', (e) => updateRes({ aimActions: clampInt(e.target.value, 0, 3, 0) }));
  container.querySelector('#res-friends')?.addEventListener('change', (e) => updateRes({ friendsInMelee: clampInt(e.target.value, 0, 6, 0) }));
  container.querySelector('#res-reach')?.addEventListener('change', (e) => updateRes({ reachDiff: clampInt(e.target.value, -4, 4, 0) }));
  container.querySelector('#res-called-shot')?.addEventListener('change', (e) => updateRes({ calledShot: e.target.checked }));
  wirePlanarActions();
  container.querySelector('#res-magical-atk')?.addEventListener('change', (e) => updateRes({ isMagicalAttack: e.target.checked }));
  container.querySelector('#res-anti-veh')?.addEventListener('change', (e) => updateRes({ isAntiVehicular: e.target.checked }));

  container.querySelector('#btn-roll-attack')?.addEventListener('click', async () => {
    try {
    const skill = clampInt(container.querySelector('#res-skill')?.value, 1, 20, res.skillRating || 1);
    const pool = Math.min(maxAttackerPool, Math.max(0, Number(container.querySelector('#res-atk-pool')?.value) || 0));
    const totalDice = skill + pool;

    // Batch Combat Pool deduction, recoil accumulation, and ammo expenditure into a single scene metadata write
    const roundsSpent = res.attackType === 'ranged' ? atkParams.modeAdj.roundsFired || 0 : 0;
    const recoilGain = res.attackType === 'ranged' ? atkParams.modeAdj.recoilAdded || 0 : 0;
    if (pool > 0 || recoilGain > 0 || (selectedWeapon && roundsSpent > 0)) {
      await patchEntity(attacker.id, (curr) => {
        const derived = computeDerivedStats(curr);
        const combatPool = derived.pools?.combat;
        const nextPools =
          pool > 0 && combatPool
            ? {
                ...derived.pools,
                combat: {
                  current: Math.max(0, (Number(combatPool.current) || 0) - pool),
                  max: combatPool.max
                }
              }
            : curr.pools;

        return {
          ...curr,
          pools: nextPools,
          recoil: (Number(curr.recoil) || 0) + recoilGain,
          ...(selectedWeapon && roundsSpent > 0
            ? {
                weapons: (curr.weapons || []).map((w) =>
                  w.id === selectedWeapon.id
                    ? { ...w, ammoCurrent: Math.max(0, (Number(w.ammoCurrent) || 0) - roundsSpent) }
                    : w
                )
              }
            : {})
        };
      });
    }

    const result = await executeSR3Roll({
      diceCount: totalDice,
      baseTn: atkParams.effectiveTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${attacker.name} — ${res.weaponName} Attack (${atkParams.modeAdj.modifiedCode})`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    await triggerCombatAttackVfx({
      attacker,
      defender,
      attackType: res.attackType,
      firingMode: res.firingMode,
      weaponName: res.weaponName,
      hit: result.successes > 0,
      enabled: encounter.displayConfig?.enableSpellcastFx !== false
    });

    updateRes({
      skillRating: skill,
      attackerPoolDice: 0,
      attackResult: result,
      defenseResult: null,
      soakResult: null,
      damageApplied: false
    });
    } catch (err) { await notifyError(err, 'Attack roll failed.'); }
  });

  container.querySelector('#res-def-mode')?.addEventListener('change', (e) => updateRes({ defenderMode: e.target.value, defenseResult: null, soakResult: null }));
  container.querySelector('#res-def-skill')?.addEventListener('change', (e) => updateRes({ defenderSkill: clampInt(e.target.value, 1, 20, 1) }));
  container.querySelector('#res-def-defaulting')?.addEventListener('change', (e) => updateRes({ defenderDefaulting: e.target.checked }));
  container.querySelector('#res-def-pool')?.addEventListener('change', (e) => updateRes({ defenderPoolDice: clampInt(e.target.value, 0, 30, 0) }));

  container.querySelector('#btn-roll-defense')?.addEventListener('click', async () => {
    const latestDefPool = clampInt(container.querySelector('#res-def-pool')?.value, 0, defDodgeAvail, 0);
    const latestRes = {
      ...res,
      defenderPoolDice: latestDefPool,
      defenderSkill: clampInt(container.querySelector('#res-def-skill')?.value, 1, 20, res.defenderSkill || 4),
      defenderDefaulting: Boolean(container.querySelector('#res-def-defaulting')?.checked)
    };
    const latestDefParams = calculateDefenseParameters(defender, latestRes, encounter.environment, allEntities);
    const defTn = defVehProf ? Math.max(2, defVehProf.handling) : latestDefParams.effectiveTn;

    if (latestDefParams.poolDiceSpent > 0) {
      if (defVehProf && defVehProf.isJumpedIn && defVehProf.rigger) {
        await adjustCombatantPool(defVehProf.rigger.id, 'control', -latestDefParams.poolDiceSpent);
      } else if (!defVehProf) {
        await adjustCombatantPool(defender.id, 'combat', -latestDefParams.poolDiceSpent);
      }
    }

    const result = await executeSR3Roll({
      diceCount: latestDefParams.totalDice,
      baseTn: defTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${defender.name} — ${defVehProf ? 'Evasive Maneuver' : res.attackType === 'ranged' ? 'Dodge' : 'Melee Defense'}`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    updateRes({
      ...latestRes,
      defenderPoolDice: 0,
      defenseResult: result,
      soakResult: null,
      damageApplied: false
    });
  });

  container.querySelector('#res-soak-pool')?.addEventListener('change', (e) => updateRes({ soakPoolDice: clampInt(e.target.value, 0, 30, 0) }));

  container.querySelector('#btn-roll-soak')?.addEventListener('click', async () => {
    const soakPool = clampInt(container.querySelector('#res-soak-pool')?.value, 0, defenderPools.combat?.current ?? 0, 0);
    const totalSoakDice = soakCalc.defenderBody + soakPool;

    if (soakPool > 0) {
      await adjustCombatantPool(defender.id, 'combat', -soakPool);
    }

    const result = await executeSR3Roll({
      diceCount: totalSoakDice,
      baseTn: soakCalc.resistanceTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${defender.name} — Damage Resistance (${soakCalc.stagedPower}${soakCalc.stagedLevel})`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    updateRes({
      soakPoolDice: 0,
      soakResult: result,
      damageApplied: false
    });
  });

  container.querySelector('#btn-apply-damage')?.addEventListener('click', async () => {
    if (!canRollDefender || res.damageApplied || soakCalc.boxesToApply <= 0) return;
    const track = soakCalc.finalDamageType === 'stun' ? 'stun' : 'physical';
    await applyCrossPlaneDamage(defender.id, track, soakCalc.boxesToApply);
    updateRes({ damageApplied: true });
  });

  container.querySelector('#btn-rm-open-crash')?.addEventListener('click', () => {
    setState({
      combatSubTab: COMBAT_SUBTABS.ENTITY_OPS,
      selectedVehicleId: defender.id,
      riggingSubTab: RIGGING_SUBTABS.OPERATIONS,
      riggingOpForm: { ...state.riggingOpForm, testMode: 'crash', rollResult: null }
    });
  });

  container.querySelector('#res-def-dmg-code')?.addEventListener('change', (e) => {
    updateRes({ defenderDamageCode: sanitizeDamageCode(e.target.value, '4S') });
  });
  container.querySelector('#res-def-dmg-type')?.addEventListener('change', (e) => {
    updateRes({ defenderDamageType: e.target.value === 'stun' ? 'stun' : 'physical' });
  });

  container.querySelector('#btn-roll-counter-soak')?.addEventListener('click', async () => {
    const csParsed = String(res.defenderDamageCode || '4S').match(/^(\d+)([LMSD])/i);
    const csPwr = csParsed ? Number(csParsed[1]) : 4;
    const csLvlIdx = csParsed ? ['None', 'L', 'M', 'S', 'D'].indexOf(csParsed[2].toUpperCase()) : 3;
    const csCalc = calculateDamageAndSoak({
      defender: attacker,
      attackType: 'melee',
      modifiedPower: csPwr,
      modifiedLevelIndex: csLvlIdx > 0 ? csLvlIdx : 3,
      baseDamageType: res.defenderDamageType || 'physical',
      netAttackSuccesses: Math.max(1, defenseSuccesses - attackSuccesses),
      soakSuccesses: 0
    });
    const result = await executeSR3Roll({
      diceCount: csCalc.defenderBody,
      baseTn: csCalc.resistanceTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${attacker.name} — Counter-Strike Soak (${csCalc.stagedPower}${csCalc.stagedLevel})`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });
    updateRes({ soakResult: result, damageApplied: false });
  });

  container.querySelector('#btn-apply-counter-dmg')?.addEventListener('click', async () => {
    if (!canRollAttacker || res.damageApplied) return;
    const csParsed = String(res.defenderDamageCode || '4S').match(/^(\d+)([LMSD])/i);
    const csPwr = csParsed ? Number(csParsed[1]) : 4;
    const csLvlIdx = csParsed ? ['None', 'L', 'M', 'S', 'D'].indexOf(csParsed[2].toUpperCase()) : 3;
    const csCalc = calculateDamageAndSoak({
      defender: attacker,
      attackType: 'melee',
      modifiedPower: csPwr,
      modifiedLevelIndex: csLvlIdx > 0 ? csLvlIdx : 3,
      baseDamageType: res.defenderDamageType || 'physical',
      netAttackSuccesses: Math.max(1, defenseSuccesses - attackSuccesses),
      soakSuccesses: res.soakResult?.successes || 0
    });
    if (csCalc.boxesToApply > 0) {
      await applyCrossPlaneDamage(attacker.id, csCalc.finalDamageType, csCalc.boxesToApply);
      updateRes({ damageApplied: true });
    }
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

  const mods = selectedEntity ? getCombatantModifierBreakdown(selectedEntity, env, allEntities) : null;
  const initPen = selectedEntity ? getInitiativePenalty(selectedEntity, allEntities) : null;
  const enhancements = Array.isArray(selectedEntity?.enhancements) ? selectedEntity.enhancements : [];
  const physBoxes = Number(selectedEntity?.condition?.physical) || 0;
  const stunBoxes = Number(selectedEntity?.condition?.stun) || 0;
  const physOverflow = Number(selectedEntity?.condition?.physicalOverflow) || 0;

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
          ${renderConsumablePoolsStrip(selectedEntity, canControl, allEntities) || `<span style="font-size: 11px; color: var(--text-muted);">No dice pools for this entity type.</span>`}
        </div>

        <div class="status-card" style="margin-bottom: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <strong style="font-size: 11px; color: var(--accent-primary);">CONDITION MONITOR</strong>
            <span class="badge" style="color: ${mods.woundTn > 0 || mods.incapacitated ? 'var(--accent-secondary)' : 'var(--text-muted)'};">
              ${mods.incapacitated ? `INCAPACITATED${physOverflow > 0 ? ` (OVERFLOW: ${physOverflow}/${selectedEntity.attributes?.body || 4})` : ''}` : `TN: +${mods.woundTn} | INIT: -${mods.woundTn}`}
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
    await updateSceneEnvironment({ backgroundCount: clampInt(e.target.value, 0, 12, 0) });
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
          ...(curr.condition || { physical: 0, stun: 0, physicalOverflow: 0 }),
          [track]: nextVal,
          ...(track === 'physical' && nextVal < 10 ? { physicalOverflow: 0 } : {})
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
    await patchEntity(selectedEntity.id, { recoil: clampInt(e.target.value, 0, 20, 0) });
  });

  container.querySelector('#mod-sustained')?.addEventListener('change', async (e) => {
    const nextCount = clampInt(e.target.value, 0, 10, 0);
    await patchEntity(selectedEntity.id, {
      sustainedSpells: nextCount
    });
    if (nextCount === 0) {
      await clearCasterSustainedAuras(selectedEntity.id);
    }
  });

  container.querySelector('#mod-custom-tn')?.addEventListener('change', async (e) => {
    await patchEntity(selectedEntity.id, { customTnMod: clampInt(e.target.value, -20, 20, 0) });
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


function renderExplosivesSubTab(container, state) {
  const isGM = state.playerRole === 'GM';
  const encounter = getEncounterState(state);
  const allEntities = getAllSceneEntities(state);
  const visibleEntities = isGM
    ? allEntities
    : allEntities.filter((e) => Boolean(e.isVisible) || (e.ownerId && e.ownerId === state.playerId));

  if (visibleEntities.length === 0) {
    container.innerHTML = `
      <div class="status-card" style="color: var(--text-muted); text-align: center;">
        Add combatants to the scene Roster before resolving explosives.
      </div>
    `;
    return;
  }

  const form = state.explosivesForm;
  const attacker =
    visibleEntities.find((e) => e.id === form.attackerId) ||
    visibleEntities.find((e) => e.id === encounter.activeCombatantId) ||
    visibleEntities[0];
  const primaryTarget =
    visibleEntities.find((e) => e.id === form.primaryTargetId && e.id !== attacker.id) ||
    visibleEntities.find((e) => e.id !== attacker.id) ||
    visibleEntities[0];

  const preset = EXPLOSIVE_PRESETS.find((p) => p.id === form.presetId) || EXPLOSIVE_PRESETS[0];
  const rangeObj = RANGE_BANDS.find((r) => r.id === form.rangeBand) || RANGE_BANDS[1];
  const attackerPools = computeDerivedStats(attacker).pools || {};
  const maxPool = Math.min(Number(form.skillRating) || 1, Number(attackerPools.combat?.current) || 0);
  const clampedPool = Math.min(maxPool, Math.max(0, Number(form.combatPoolSpend) || 0));
  const attackerMods = getCombatantModifierBreakdown(attacker, encounter.environment, allEntities);
  const throwTn = Math.max(2, rangeObj.baseTn + attackerMods.rangedAttackTnMod);

  const aoeTargets = Array.isArray(form.aoeTargets) ? form.aoeTargets : [];

  const updateForm = (patch) => {
    setState({
      explosivesForm: {
        ...state.explosivesForm,
        attackerId: attacker.id,
        primaryTargetId: primaryTarget.id,
        ...patch
      }
    });
  };

  container.innerHTML = `
    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-amber);">1. THROW / LAUNCH EXPLOSIVE &amp; SCATTER</strong>
        <button type="button" class="btn btn-sm" id="btn-reset-exp">Reset</button>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Thrower / Launcher</label>
          <select class="form-control" id="exp-attacker">
            ${visibleEntities
              .map(
                (e) =>
                  `<option value="${escapeHtml(e.id)}" ${attacker.id === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Aim Point / Primary Token (VFX Center)</label>
          <select class="form-control" id="exp-target">
            ${visibleEntities
              .map(
                (e) =>
                  `<option value="${escapeHtml(e.id)}" ${primaryTarget.id === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group" style="flex: 2;">
          <label>Explosive Preset</label>
          <select class="form-control" id="exp-preset">
            ${EXPLOSIVE_PRESETS.map(
              (p) => `<option value="${p.id}" ${form.presetId === p.id ? 'selected' : ''}>${p.label}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Base Code</label>
          <input type="text" class="form-control" id="exp-dmg-code" value="${escapeHtml(form.damageCode)}" />
        </div>
        <div class="form-group">
          <label>Falloff / m</label>
          <input type="number" min="1" max="5" class="form-control" id="exp-falloff" value="${form.falloffPerMeter}" />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Throwing / Heavy Wpn Skill</label>
          <input type="number" min="1" max="20" class="form-control" id="exp-skill" value="${form.skillRating}" />
        </div>
        <div class="form-group">
          <label>Combat Pool (Max ${maxPool})</label>
          <input type="number" min="0" max="${maxPool}" class="form-control" id="exp-pool" value="${clampedPool}" />
        </div>
        <div class="form-group">
          <label>Range Band</label>
          <select class="form-control" id="exp-range">
            ${RANGE_BANDS.map(
              (r) => `<option value="${r.id}" ${form.rangeBand === r.id ? 'selected' : ''}>${r.label}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-group" style="max-width: 78px;">
          <label>Scatter D6</label>
          <input type="number" min="1" max="6" class="form-control" id="exp-scatter-dice" value="${form.scatterDice}" />
        </div>
      </div>

      <button type="button" class="btn btn-primary" id="btn-throw-explosive" style="width: 100%;" ${state.dicePending ? 'disabled' : ''}>
        THROW / DETONATE (${Number(form.skillRating) + clampedPool}D6 vs TN ${throwTn} + SCATTER + VFX)
      </button>

      ${
        form.throwResult && form.scatterResult
          ? `
        <div style="margin-top: 8px; padding: 8px; border-radius: 4px; background: rgba(245, 158, 11, 0.12); border: 1px solid var(--accent-amber); font-size: 11px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span><strong>Throw Roll:</strong> [${form.throwResult.dice.join(', ')}] (${form.throwResult.successes} succ)</span>
            <span class="badge" style="color: ${form.scatterResult.onTarget ? 'var(--accent-green)' : 'var(--accent-amber)'};">
              ${form.scatterResult.onTarget ? 'DIRECT HIT (0m)' : `SCATTER: ${form.scatterResult.distanceMeters}m`}
            </span>
          </div>
          <div style="color: var(--text-primary);">
            <strong>Direction:</strong> ${escapeHtml(form.scatterResult.directionLabel)}
          </div>
        </div>
      `
          : ''
      }
    </div>

    <div class="status-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-secondary);">2. MULTI-TARGET BLAST RADIUS &amp; SOAK</strong>
        <button type="button" class="btn btn-sm" id="btn-add-primary-aoe">+ Add Primary Target</button>
      </div>

      <div style="display: flex; gap: 6px; margin-bottom: 8px;">
        <select class="form-control" id="exp-add-target-select">
          <option value="">-- Add Entity Caught in Blast --</option>
          ${visibleEntities
            .filter((e) => !aoeTargets.some((t) => t.entityId === e.id))
            .map((e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.name)}</option>`)
            .join('')}
        </select>
        <button type="button" class="btn btn-sm btn-primary" id="btn-add-aoe-target">Add</button>
      </div>

      ${
        aoeTargets.length === 0
          ? `<p style="font-size: 11px; color: var(--text-muted); text-align: center;">Add targets inside the blast radius above to calculate distance falloff and roll soak.</p>`
          : aoeTargets
              .map((t, idx) => {
                const ent = visibleEntities.find((e) => e.id === t.entityId);
                if (!ent) return '';
                const blast = calculateBlastTargetDamage({
                  defender: ent,
                  baseDamageCode: form.damageCode,
                  damageType: form.damageType,
                  falloffPerMeter: form.falloffPerMeter,
                  distanceMeters: t.distanceMeters,
                  soakSuccesses: t.soakResult?.successes || 0
                });

                return `
                  <div class="enh-row" style="flex-direction: column; align-items: stretch; gap: 6px; padding: 8px; margin-bottom: 6px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                      <div>
                        <strong>${escapeHtml(ent.name)}</strong>
                        <span class="badge" style="margin-left: 4px; color: var(--accent-amber);">${blast.damageCodeLabel}</span>
                      </div>
                      <div style="display: flex; align-items: center; gap: 4px;">
                        <label style="margin: 0; font-size: 10px;">Dist (m):</label>
                        <input type="number" min="0" max="30" class="form-control" data-aoe-dist-idx="${idx}" value="${t.distanceMeters}" style="width: 54px; padding: 2px 4px; font-size: 11px;" />
                        <button type="button" class="btn btn-sm btn-danger" data-aoe-del-idx="${idx}">✕</button>
                      </div>
                    </div>

                    ${
                      blast.outOfBlast
                        ? `<span style="font-size: 11px; color: var(--text-muted);">Outside effective blast radius (Power &lt; 2).</span>`
                        : blast.immuneToAttack
                          ? `<span style="font-size: 11px; color: var(--accent-purple);"><strong>IMMUNE TO NORMAL WEAPONS</strong> (Power &le; 2×Force).</span>`
                          : `
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap;">
                          <button type="button" class="btn btn-sm btn-primary" data-aoe-soak-idx="${idx}" ${state.dicePending ? 'disabled' : ''}>
                            Roll Soak (${blast.defenderBody}D6 vs TN ${blast.resistanceTn})
                          </button>
                          ${
                            t.soakResult
                              ? `
                            <span style="font-size: 11px;">
                              [${t.soakResult.dice.join(', ')}] → <strong>${blast.finalLevelLabel}</strong>
                            </span>
                            ${
                              blast.boxesToApply > 0
                                ? `<button type="button" class="btn btn-sm btn-danger" data-aoe-apply-idx="${idx}" ${t.damageApplied ? 'disabled' : ''}>
                                    ${t.damageApplied ? `✓ Applied ${blast.boxesToApply}` : `Apply ${blast.boxesToApply} ${blast.finalDamageType.toUpperCase()}`}
                                   </button>`
                                : `<span class="badge" style="color: var(--accent-green);">Soaked</span>`
                            }
                          `
                              : ''
                          }
                        </div>
                      `
                    }
                  </div>
                `;
              })
              .join('')
      }
    </div>
  `;

  container.querySelector('#btn-reset-exp')?.addEventListener('click', () => {
    updateForm({ throwResult: null, scatterResult: null, aoeTargets: [] });
  });

  container.querySelector('#exp-attacker')?.addEventListener('change', (e) => updateForm({ attackerId: e.target.value }));
  container.querySelector('#exp-target')?.addEventListener('change', (e) => updateForm({ primaryTargetId: e.target.value }));
  container.querySelector('#exp-preset')?.addEventListener('change', (e) => {
    const nextPreset = EXPLOSIVE_PRESETS.find((p) => p.id === e.target.value) || EXPLOSIVE_PRESETS[0];
    updateForm({
      presetId: nextPreset.id,
      damageCode: nextPreset.damageCode,
      damageType: nextPreset.damageType,
      falloffPerMeter: nextPreset.falloff
    });
  });
  container.querySelector('#exp-dmg-code')?.addEventListener('change', (e) => updateForm({ damageCode: sanitizeDamageCode(e.target.value, '10S') }));
  container.querySelector('#exp-falloff')?.addEventListener('change', (e) => updateForm({ falloffPerMeter: clampInt(e.target.value, 1, 5, 1) }));
  container.querySelector('#exp-skill')?.addEventListener('change', (e) => updateForm({ skillRating: clampInt(e.target.value, 1, 20, 1) }));
  container.querySelector('#exp-pool')?.addEventListener('change', (e) => updateForm({ combatPoolSpend: clampInt(e.target.value, 0, 30, 0) }));
  container.querySelector('#exp-range')?.addEventListener('change', (e) => updateForm({ rangeBand: e.target.value }));
  container.querySelector('#exp-scatter-dice')?.addEventListener('change', (e) => updateForm({ scatterDice: clampInt(e.target.value, 1, 6, 2) }));

  container.querySelector('#btn-throw-explosive')?.addEventListener('click', async () => {
    if (clampedPool > 0) {
      await adjustCombatantPool(attacker.id, 'combat', -clampedPool);
    }

    // Deduct 1 grenade if attacker has a matching grenade/rocket weapon in loadout
    const matchingWpn = (attacker.weapons || []).find(
      (w) => /grenade|rocket|missile|bomb|smoke|flash/i.test(w.name) && (Number(w.ammoCurrent) || 0) > 0
    );
    if (matchingWpn) {
      await patchEntity(attacker.id, (curr) => ({
        ...curr,
        weapons: (curr.weapons || []).map((w) =>
          w.id === matchingWpn.id ? { ...w, ammoCurrent: Math.max(0, (Number(w.ammoCurrent) || 0) - 1) } : w
        )
      }));
    }

    const throwRes = await executeSR3Roll({
      diceCount: (Number(form.skillRating) || 1) + clampedPool,
      baseTn: throwTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${attacker.name} — Throw ${preset.label.split(' (')[0]}`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    const scatterRoll = await executeSR3Roll({
      diceCount: Math.max(1, Number(form.scatterDice) || 2),
      baseTn: 2,
      tnModifier: 0,
      testType: 'initiative',
      ruleOfSix: false,
      label: `Scatter Distance (${form.scatterDice}D6)`,
      suppressLog: true
    });

    const dirDie = rollSR3Die(false);
    const scatterInfo = calculateExplosiveScatter(scatterRoll.sumTotal, throwRes.successes, dirDie);

    // Compute scattered detonation coordinates using live OBR scene grid DPI & scale
    const itemsById = new Map(state.items.map((i) => [i.id, i]));
    const aimToken = primaryTarget?.tokenId ? itemsById.get(primaryTarget.tokenId) : null;
    let blastPos = null;
    let autoTargets = [];
    let metersPerCell = 2; // SR3 standard fallback: 1 grid cell = 2m

    try {
      const gridScale = await OBR.scene.grid.getScale();
      const mult = Number(gridScale?.parsed?.multiplier);
      const unit = String(gridScale?.parsed?.unit || '').trim().toLowerCase();
      if (Number.isFinite(mult) && mult > 0) {
        if (/^(m|meter|meters|metre|metres)$/.test(unit)) {
          metersPerCell = mult;
        } else if (/^(ft|foot|feet|')$/.test(unit)) {
          metersPerCell = mult * 0.3048;
        } else if (/^(yd|yds|yard|yards)$/.test(unit)) {
          metersPerCell = mult * 0.9144;
        } else if (/^(km|kilometer|kilometers|kilometre|kilometres)$/.test(unit)) {
          metersPerCell = mult * 1000;
        }
      }
    } catch {
      metersPerCell = 2;
    }

    if (aimToken && aimToken.position) {
      let dpi = 150;
      try {
        dpi = await OBR.scene.grid.getDpi();
      } catch {
        dpi = 150;
      }
      const pxPerMeter = dpi / metersPerCell;
      blastPos = {
        x: (Number(aimToken.position.x) || 0) + (scatterInfo.dx || 0) * scatterInfo.distanceMeters * pxPerMeter,
        y: (Number(aimToken.position.y) || 0) + (scatterInfo.dy || 0) * scatterInfo.distanceMeters * pxPerMeter
      };

      // Automatically scan all physical entities with linked tokens within effective blast radius (Power >= 2)
      const parsedBase = parseDamageCode(form.damageCode);
      const falloff = Math.max(1, Number(form.falloffPerMeter) || 1);
      const maxRadiusMeters = Math.max(0, Math.floor((parsedBase.power - 2) / falloff));

      for (const ent of visibleEntities) {
        const plane = getEntityPlaneInfo(ent);
        if (!plane.hasPhysical || !ent.tokenId) continue;
        const tok = itemsById.get(ent.tokenId);
        if (!tok || !tok.position) continue;
        const dx = (Number(tok.position.x) || 0) - blastPos.x;
        const dy = (Number(tok.position.y) || 0) - blastPos.y;
        const distMeters = Math.round(Math.hypot(dx, dy) / pxPerMeter);
        if (distMeters <= maxRadiusMeters) {
          autoTargets.push({
            entityId: ent.id,
            distanceMeters: distMeters,
            soakResult: null,
            damageApplied: false
          });
        }
      }
      autoTargets.sort((a, b) => a.distanceMeters - b.distanceMeters);
    }

    // Scale preset VFX radius (authored at 2m/cell) to the active room grid scale
    const presetMeters = (Number(preset.radiusCells) || 3) * 2;
    const scaledRadiusCells = Math.max(1, Math.round((presetMeters / metersPerCell) * 2) / 2);

    await triggerExplosionVfx({
      targetEntity: primaryTarget,
      atPosition: blastPos,
      element: preset.vfxElement,
      style: preset.vfxStyle,
      radiusCells: scaledRadiusCells,
      enabled: encounter.displayConfig?.enableSpellcastFx !== false
    });

    const nextTargets =
      autoTargets.length > 0
        ? autoTargets
        : aoeTargets.some((t) => t.entityId === primaryTarget.id)
          ? aoeTargets
          : [...aoeTargets, { entityId: primaryTarget.id, distanceMeters: scatterInfo.distanceMeters, soakResult: null, damageApplied: false }];

    updateForm({
      combatPoolSpend: 0,
      throwResult: throwRes,
      scatterResult: scatterInfo,
      aoeTargets: nextTargets
    });
  });

  container.querySelector('#btn-add-primary-aoe')?.addEventListener('click', () => {
    if (aoeTargets.some((t) => t.entityId === primaryTarget.id)) return;
    updateForm({
      aoeTargets: [
        ...aoeTargets,
        { entityId: primaryTarget.id, distanceMeters: form.scatterResult?.distanceMeters || 0, soakResult: null, damageApplied: false }
      ]
    });
  });

  container.querySelector('#btn-add-aoe-target')?.addEventListener('click', () => {
    const selId = container.querySelector('#exp-add-target-select')?.value;
    if (!selId || aoeTargets.some((t) => t.entityId === selId)) return;
    updateForm({
      aoeTargets: [
        ...aoeTargets,
        { entityId: selId, distanceMeters: 2, soakResult: null, damageApplied: false }
      ]
    });
  });

  container.querySelectorAll('[data-aoe-dist-idx]').forEach((input) => {
    input.addEventListener('change', () => {
      const idx = Number(input.dataset.aoeDistIdx);
      const next = aoeTargets.map((t, i) =>
        i === idx ? { ...t, distanceMeters: clampInt(input.value, 0, 30, 0), soakResult: null, damageApplied: false } : t
      );
      updateForm({ aoeTargets: next });
    });
  });

  container.querySelectorAll('[data-aoe-del-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.aoeDelIdx);
      updateForm({ aoeTargets: aoeTargets.filter((_, i) => i !== idx) });
    });
  });

  container.querySelectorAll('[data-aoe-soak-idx]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.aoeSoakIdx);
      const t = aoeTargets[idx];
      const ent = visibleEntities.find((e) => e.id === t?.entityId);
      if (!ent) return;

      const blast = calculateBlastTargetDamage({
        defender: ent,
        baseDamageCode: form.damageCode,
        damageType: form.damageType,
        falloffPerMeter: form.falloffPerMeter,
        distanceMeters: t.distanceMeters,
        soakSuccesses: 0
      });

      const soakRes = await executeSR3Roll({
        diceCount: blast.defenderBody,
        baseTn: blast.resistanceTn,
        tnModifier: 0,
        testType: 'success',
        ruleOfSix: true,
        label: `${ent.name} — Blast Resistance (${blast.damageCodeLabel})`,
        rollTarget: state.diceForm?.rollTarget || 'everyone'
      });

      const next = aoeTargets.map((item, i) =>
        i === idx ? { ...item, soakResult: soakRes, damageApplied: false } : item
      );
      updateForm({ aoeTargets: next });
    });
  });

  container.querySelectorAll('[data-aoe-apply-idx]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.aoeApplyIdx);
      const t = aoeTargets[idx];
      const ent = visibleEntities.find((e) => e.id === t?.entityId);
      if (!ent || t.damageApplied) return;

      const blast = calculateBlastTargetDamage({
        defender: ent,
        baseDamageCode: form.damageCode,
        damageType: form.damageType,
        falloffPerMeter: form.falloffPerMeter,
        distanceMeters: t.distanceMeters,
        soakSuccesses: t.soakResult?.successes || 0
      });

      if (blast.boxesToApply > 0) {
        await applyCrossPlaneDamage(ent.id, blast.finalDamageType, blast.boxesToApply);
      }

      const next = aoeTargets.map((item, i) =>
        i === idx ? { ...item, damageApplied: true } : item
      );
      updateForm({ aoeTargets: next });
    });
  });
}

function renderEntityOpsSubTab(container, state) {
  const encounter = getEncounterState(state);
  const allEntities = getAllSceneEntities(state);
  const activeEnt = allEntities.find((e) => e.id === encounter.activeCombatantId) || null;

  let defaultMode = 'magic';
  if (activeEnt) {
    if (activeEnt.type === ENTITY_TYPES.MATRIX || activeEnt.type === ENTITY_TYPES.IC) {
      defaultMode = 'matrix';
    } else if (activeEnt.type === ENTITY_TYPES.VEHICLE) {
      defaultMode = 'rigging';
    } else if ((Number(activeEnt.attributes?.magic) || 0) > 0 || activeEnt.type === ENTITY_TYPES.CRITTER) {
      defaultMode = 'magic';
    }
  }
  const activeMode = state.entityOpsMode || defaultMode;

  container.innerHTML = `
    <div style="display: flex; gap: 4px; margin-bottom: 8px;">
      <button type="button" class="btn btn-sm ${activeMode === 'magic' ? 'btn-primary' : ''}" data-eops-mode="magic" style="flex: 1;">Magic / Conjuring</button>
      <button type="button" class="btn btn-sm ${activeMode === 'matrix' ? 'btn-primary' : ''}" data-eops-mode="matrix" style="flex: 1;">Matrix / Host</button>
      <button type="button" class="btn btn-sm ${activeMode === 'rigging' ? 'btn-primary' : ''}" data-eops-mode="rigging" style="flex: 1;">Rigging / Crash</button>
    </div>
    <div id="entity-ops-mount"></div>
  `;

  container.querySelectorAll('[data-eops-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setState({ entityOpsMode: btn.dataset.eopsMode });
    });
  });

  const mount = container.querySelector('#entity-ops-mount');
  if (activeMode === 'matrix') {
    renderMatrixTab(mount, state);
  } else if (activeMode === 'rigging') {
    renderRiggingTab(mount, state);
  } else {
    renderAstralTab(mount, state);
  }
}

export function renderCombatTab(container, state) {
  if (!state.sceneReady) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Active Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Open or select a scene in Owlbear Rodeo to track Initiative, Resolve Attacks, and manage Modifiers.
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
      <button type="button" class="subtab-btn ${state.combatSubTab === COMBAT_SUBTABS.RESOLVER ? 'active' : ''}" data-subtab="${COMBAT_SUBTABS.RESOLVER}">
        Resolve Attack
      </button>
      <button type="button" class="subtab-btn ${state.combatSubTab === COMBAT_SUBTABS.ENTITY_OPS ? 'active' : ''}" data-subtab="${COMBAT_SUBTABS.ENTITY_OPS}">
        Entity Ops
      </button>
      <button type="button" class="subtab-btn ${state.combatSubTab === COMBAT_SUBTABS.EXPLOSIVES ? 'active' : ''}" data-subtab="${COMBAT_SUBTABS.EXPLOSIVES}">
        Explosives / AoE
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
  } else if (state.combatSubTab === COMBAT_SUBTABS.RESOLVER) {
    renderResolverSubTab(subContent, state);
  } else if (state.combatSubTab === COMBAT_SUBTABS.ENTITY_OPS) {
    renderEntityOpsSubTab(subContent, state);
  } else if (state.combatSubTab === COMBAT_SUBTABS.EXPLOSIVES) {
    renderExplosivesSubTab(subContent, state);
  } else {
    renderModifiersSubTab(subContent, state);
  }
}
