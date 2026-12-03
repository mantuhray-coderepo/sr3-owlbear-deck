import {
  COMBAT_SUBTABS,
  ENHANCEMENT_SOURCES,
  ENHANCEMENT_SOURCE_LABELS,
  ENTITY_TYPE_LABELS,
  FIRING_MODES,
  LIGHTING_LEVELS,
  MOVEMENT_LABELS,
  RANGE_BANDS,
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
  executeSR3Roll,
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
import { applyConditionDamage } from 'https://sr3-owlbear-deck.onrender.com/src/rules/conditions.js';
import { getCombatantModifierBreakdown } from 'https://sr3-owlbear-deck.onrender.com/src/rules/modifiers.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';
import {
  calculateAttackParameters,
  calculateDamageAndSoak,
  calculateDefenseParameters
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/combat-math.js';
import { createEnhancement } from 'https://sr3-owlbear-deck.onrender.com/src/integrations/encounter-io.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"');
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
              <span class="pool-chip-label">\${p.label}:</span>
              <button type="button" class="pool-mini-btn" data-pool-id="\${escapeHtml(entity.id)}" data-pool-key="${p.key}" data-pool-delta="-1" ${!canControl || val.current <= 0 ? 'disabled' : ''}>-</button>
              <span class="pool-chip-val \${val.current === 0 ? 'depleted' : ''}">${val.current}/${val.max}</span>
              <button type="button" class="pool-mini-btn" data-pool-id="\${escapeHtml(entity.id)}" data-pool-key="${p.key}" data-pool-delta="1" ${!canControl || val.current >= val.max ? 'disabled' : ''}>+</button>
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
                        ? `<button type="button" class="badge" data-init-vis="\${escapeHtml(c.id)}" title="Toggle Player Visibility" style="cursor: pointer; color: \${c.isVisible ? 'var(--accent-green)' : 'var(--text-muted)'};">
                            \${c.isVisible ? 'Vis' : 'Hid'}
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
                        ? `<button type="button" class="btn btn-sm" data-quick-attack="\${escapeHtml(c.id)}" title="Resolve Attack with \${escapeHtml(c.name)}">Atk</button>`
                        : ''
                    }
                    ${
                      canControl
                        ? `<button type="button" class="btn btn-sm" data-open-mods="\${escapeHtml(c.id)}" title="Open Modifiers & Condition Monitor">Mods</button>`
                        : ''
                    }
                    ${
                      canControl
                        ? `<button type="button" class="btn btn-sm" data-roll-single-init="\${escapeHtml(c.id)}" title="Roll Initiative for \${escapeHtml(c.name)}">Init</button>`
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
                        <input type="number" class="form-control" data-field-id="\${escapeHtml(c.id)}" data-field-name="initiativeScore" value="${c.initiativeScore \vert{}\vert{} 0}" ${!canControl ? 'disabled' : ''} />
                      </div>
                      <div class="form-group">
                        <label>Sustained Spells (-2 Init / +2 TN)</label>
                        <input type="number" min="0" max="10" class="form-control" data-field-id="\${escapeHtml(c.id)}" data-field-name="sustainedSpells" value="${c.sustainedSpells \vert{}\vert{} 0}" ${!canControl ? 'disabled' : ''} />
                      </div>
                      <div class="form-group">
                        <label>Temp Init Mod (+/-)</label>
                        <input type="number" class="form-control" data-field-id="\${escapeHtml(c.id)}" data-field-name="tempInitMod" value="${c.tempInitMod \vert{}\vert{} 0}" ${!canControl ? 'disabled' : ''} />
                      </div>
                    </div>
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 4px; flex-wrap: wrap; gap: 6px;">
                      <span style="font-size: 11px; color: var(--text-muted);">
                        Phys: ${c.condition?.physical \vert{}\vert{} 0}/10${c.condition?.physicalOverflow ? ` (+${c.condition.physicalOverflow} ovf)` : ''} (-${c._eff.physWoundPenalty}) • Stun: ${c.condition?.stun || 0}/10 (-${c._eff.stunWoundPenalty}) • Formula: ${initFormulaTooltip}
                      </span>
                      \${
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
          \${notInInitiative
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

  container.querySelectorAll('[data-quick-attack]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setState({
        combatSubTab: COMBAT_SUBTABS.RESOLVER,
        combatResolver: {
          ...state.combatResolver,
          attackerId: btn.dataset.quickAttack,
          stage: 'setup',
          attackResult: null,
          defenseResult: null,
          soakResult: null,
          damageApplied: false
        }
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
      e.stop
