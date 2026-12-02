import {
  COMBAT_SUBTABS,
  ENTITY_TYPE_LABELS
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import {
  setState,
  toggleExpandedInitId
} from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import {
  advanceCombatPhase,
  getAllSceneEntities,
  getEncounterState,
  patchEntity,
  resetCombatEncounter,
  rollInitiativeForEntities,
  startNextCombatTurn
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import {
  buildInitiativeOrder,
  createEmptyActionEconomy
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/initiative.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"');
}

function renderInitiativeSubTab(container, state) {
  const isGM = state.playerRole === 'GM';
  const encounter = getEncounterState(state);
  const allEntities = getAllSceneEntities(state);

  // Filter visibility for players vs GM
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

            const modBadges = [];
            if (c._eff.woundPenalty > 0) {
              modBadges.push(`<span class="badge" style="color: var(--accent-secondary);">Wound -${c._eff.woundPenalty}</span>`);
            }
            if (c._eff.sustainPenalty > 0) {
              modBadges.push(`<span class="badge" style="color: var(--accent-purple);">Sustain -${c._eff.sustainPenalty}</span>`);
            }
            if (c._eff.tempInitMod !== 0) {
              const sign = c._eff.tempInitMod > 0 ? '+' : '';
              modBadges.push(`<span class="badge">Mod ${sign}${c._eff.tempInitMod}</span>`);
            }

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
                    <span class="badge" title="Base Reaction + Init Dice">${c._profile.base}+${c._profile.dice}D6</span>
                  </div>
                </div>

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

                  ${
                    canControl
                      ? `<button type="button" class="btn btn-sm" data-roll-single-init="${escapeHtml(c.id)}" title="Roll Initiative for ${escapeHtml(c.name)}">Roll Init</button>`
                      : ''
                  }
                </div>

                ${
                  isExpanded
                    ? `
                  <div class="init-card-details">
                    <div class="form-row">
                      <div class="form-group">
                        <label>Raw Init Total (Pass 1)</label>
                        <input type="number" class="form-control" data-field-id="${escapeHtml(c.id)}" data-field-name="initiativeScore" value="${c.initiativeScore || 0}" ${!canControl ? 'disabled' : ''} />
                      </div>
                      <div class="form-group">
                        <label>Sustained Spells (-2 ea)</label>
                        <input type="number" min="0" max="10" class="form-control" data-field-id="${escapeHtml(c.id)}" data-field-name="sustainedSpells" value="${c.sustainedSpells || 0}" ${!canControl ? 'disabled' : ''} />
                      </div>
                      <div class="form-group">
                        <label>Temp Init Mod (+/-)</label>
                        <input type="number" class="form-control" data-field-id="${escapeHtml(c.id)}" data-field-name="tempInitMod" value="${c.tempInitMod || 0}" ${!canControl ? 'disabled' : ''} />
                      </div>
                    </div>
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 4px;">
                      <span style="font-size: 11px; color: var(--text-muted);">
                        Phys Boxes: ${c.condition?.physical || 0}/10 • Stun Boxes: ${c.condition?.stun || 0}/10
                      </span>
                      ${
                        isGM
                          ? `<div style="display: flex; gap: 6px;">
                              <button type="button" class="btn btn-sm" data-set-active="${escapeHtml(c.id)}">Set Active</button>
                              <button type="button" class="btn btn-sm btn-danger" data-remove-init="${escapeHtml(c.id)}">Remove from Init</button>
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
          <button type="button" class="btn btn-sm" id="btn-next-turn" title="Advance Combat Turn & Refresh Pools">New Turn</button>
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

  // GM Turn/Pass controls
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

  // Card expand/collapse
  container.querySelectorAll('[data-init-expand]').forEach((el) => {
    el.addEventListener('click', () => {
      toggleExpandedInitId(el.dataset.initExpand);
    });
  });

  // Visibility toggle on initiative card
  container.querySelectorAll('[data-init-vis]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await patchEntity(btn.dataset.initVis, (curr) => ({ ...curr, isVisible: !curr.isVisible }));
    });
  });

  // Single combatant initiative roll
  container.querySelectorAll('[data-roll-single-init]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await rollInitiativeForEntities([btn.dataset.rollSingleInit]);
    });
  });

  // Action economy checkboxes (Free, Simple 1, Simple 2, Complex)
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

        // Enforce SR3 rule: 1 Complex OR 2 Simple actions per phase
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

  // Expanded inline numeric adjustments
  container.querySelectorAll('[data-field-id]').forEach((input) => {
    input.addEventListener('change', async () => {
      const id = input.dataset.fieldId;
      const field = input.dataset.fieldName;
      const val = Number(input.value) || 0;
      await patchEntity(id, { [field]: val });
    });
  });

  // Set Active / Remove from Initiative
  container.querySelectorAll('[data-set-active]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const encounterNow = getEncounterState();
      const OBR = (await import('https://esm.sh/@owlbear-rodeo/sdk@3.0.0')).default;
      await OBR.scene.setMetadata({
        [Object.keys(state.sceneMetadata).find((k) => k.endsWith('/encounter')) ||
        'com.sr3-tactical.deck/encounter']: {
          ...encounterNow,
          activeCombatantId: btn.dataset.setActive
        }
      });
    });
  });

  container.querySelectorAll('[data-remove-init]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await patchEntity(btn.dataset.removeInit, {
        inInitiative: false,
        initiativeRoll: 0,
        initiativeScore: 0,
        actions: createEmptyActionEconomy()
      });
    });
  });
}

export function renderCombatTab(container, state) {
  if (!state.sceneReady) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Active Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Open or select a scene in Owlbear Rodeo to track Initiative and Combat Turns.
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
      <button type="button" class="subtab-btn ${state.combatSubTab === COMBAT_SUBTABS.ACTIONS ? 'active' : ''}" data-subtab="${COMBAT_SUBTABS.ACTIONS}">
        Combat / Pools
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
    subContent.innerHTML = `
      <div class="status-card">
        <p><strong>Combat Resolution & Condition Monitors</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Ready for Condition Monitor damage/healing tracks, Dice Pool spenders, and automated attack/soak resolution.
        </p>
      </div>
    `;
  }
}
