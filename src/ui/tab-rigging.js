/**
 * Rigging / Vehicle Operations panel (used in Combat -> Entity Ops).
 * Handles Vehicle Chassis stats, VCR Rigger Link, Maneuver Open Tests, and
 * Crash Resistance Tests. Sensor Gunnery and Ramming are unified under
 * Combat -> Resolve Attack.
 */
import { escapeHtml } from 'https://sr3-owlbear-deck.onrender.com/src/ui/dom-utils.js';
import { COMBAT_SUBTABS, ENTITY_TYPES, TABS } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import { clampInt } from 'https://sr3-owlbear-deck.onrender.com/src/core/validators.js';
import {
  adjustCombatantPool,
  canControlEntity,
  executeSR3Roll,
  getAllSceneEntities,
  getEncounterState,
  notifyError,
  patchEntity,
  updateCombatSession
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import {
  calculateVehicleManeuverOrCrash,
  getRiggedVehicleProfile
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/vehicles.js';

export function renderRiggingTab(container, state) {
  if (!state.sceneReady) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Active Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">Open a scene in Owlbear Rodeo to manage Vehicles and Rigging.</p>
      </div>
    `;
    return;
  }

  const isGM = state.playerRole === 'GM';
  const encounter = getEncounterState(state);
  const allEntities = getAllSceneEntities(state);
  const visibleEntities = isGM
    ? allEntities
    : allEntities.filter((e) => Boolean(e.isVisible) || (e.ownerId && e.ownerId === state.playerId));

  const vehicles = visibleEntities.filter((e) => e.type === ENTITY_TYPES.VEHICLE);
  const vehicle =
    vehicles.find((v) => v.id === state.selectedVehicleId) ||
    vehicles.find((v) => v.ownerId === state.playerId) ||
    vehicles[0] ||
    null;

  if (!vehicle) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Vehicles or Drones in Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">Add a Vehicle / Drone entity in the Roster tab to use Rigging and Crash Test controls.</p>
      </div>
    `;
    return;
  }

  const canControl = canControlEntity(state, vehicle);
  const prof = getRiggedVehicleProfile(vehicle, allEntities);
  const riggers = visibleEntities.filter(
    (e) => (e.type === ENTITY_TYPES.PC || e.type === ENTITY_TYPES.NPC) && (Number(e.rigging?.vcrRating) || 0) > 0
  );
  const form = state.riggingOpForm;
  const calc = calculateVehicleManeuverOrCrash(vehicle, form, encounter.environment, allEntities);
  const availCtrl = prof.isJumpedIn ? Number(prof.controlPool.current) || 0 : 0;
  const maxCtrl = prof.isJumpedIn ? Math.min(Number(form.vehicleSkill) || 1, availCtrl) : 0;

  const updateForm = (patch) => {
    setState({ riggingOpForm: { ...state.riggingOpForm, ...patch } });
  };

  container.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 8px; flex-wrap: wrap;">
      <select class="form-control" id="rig-veh-select" style="flex: 1;">
        ${vehicles.map((v) => `<option value="${escapeHtml(v.id)}" ${vehicle.id === v.id ? 'selected' : ''}>${escapeHtml(v.name)}</option>`).join('')}
      </select>
      <button type="button" class="btn btn-sm btn-primary" id="btn-rig-open-combat">Resolve Gunnery / Ram ▶</button>
    </div>

    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; gap: 6px; flex-wrap: wrap;">
        <strong style="font-size: 11px; color: #38bdf8;">CHASSIS &amp; VCR RIGGER LINK</strong>
        <div style="display: flex; align-items: center; gap: 4px;">
          <button type="button" class="btn btn-sm ${(vehicle.vehicleControlMode || 'jumped_in') === 'jumped_in' ? 'btn-primary' : ''}" data-veh-ctrl-mode="jumped_in" ${!canControl ? 'disabled' : ''}>Jumped In</button>
          <button type="button" class="btn btn-sm ${vehicle.vehicleControlMode === 'autopilot' ? 'btn-primary' : ''}" data-veh-ctrl-mode="autopilot" ${!canControl ? 'disabled' : ''}>Autopilot</button>
          <span class="badge" style="color: ${prof.isJumpedIn ? 'var(--accent-green)' : 'var(--text-muted)'};">
            ${prof.isJumpedIn ? `VCR-${prof.vcrRating} (${prof.reaction}+${prof.initDice}D6)` : `Autopilot (${prof.reaction}+${prof.initDice}D6)`}
          </span>
        </div>
      </div>

      <div class="form-group">
        <label>Linked Rigger (VCR Reaction, Handling -VCR &amp; Control Pool)</label>
        <select class="form-control" id="rig-host-select" ${!canControl ? 'disabled' : ''}>
          <option value="">-- Unlinked (Pilot / Autonav) --</option>
          ${riggers
            .map((r) => `<option value="${escapeHtml(r.id)}" ${vehicle.linkedHostId === r.id ? 'selected' : ''}>${escapeHtml(r.name)} (VCR-${r.rigging?.vcrRating || 0})</option>`)
            .join('')}
        </select>
      </div>

      <div class="stat-grid" style="margin-bottom: 0;">
        <div class="stat-box"><div class="stat-label">HND</div><div class="stat-val">${prof.handling}</div></div>
        <div class="stat-box"><div class="stat-label">SPD</div><div class="stat-val">${prof.speed}</div></div>
        <div class="stat-box"><div class="stat-label">BOD</div><div class="stat-val">${prof.body}</div></div>
        <div class="stat-box"><div class="stat-label">ARM</div><div class="stat-val">${prof.armor}</div></div>
        <div class="stat-box"><div class="stat-label">SEN</div><div class="stat-val">${prof.sensor}</div></div>
        <div class="stat-box"><div class="stat-label">CTRL</div><div class="stat-val">${availCtrl}/${prof.controlPool.max || 0}</div></div>
      </div>
    </div>

    <div class="status-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <strong style="font-size: 11px; color: var(--accent-amber);">HANDLING MANEUVER / CRASH TEST (SR3 p. 149)</strong>
        <select class="form-control" id="rig-test-mode" style="width: auto; padding: 2px 6px; font-size: 11px;">
          <option value="maneuver" ${form.testMode === 'maneuver' ? 'selected' : ''}>Maneuver Score (Open)</option>
          <option value="crash" ${form.testMode === 'crash' ? 'selected' : ''}>Crash Resistance Test</option>
        </select>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>${prof.isJumpedIn ? 'Vehicle Skill' : 'Pilot / Autonav'}</label>
          <input type="number" min="1" max="20" class="form-control" id="rig-skill" value="${form.vehicleSkill}" ${!prof.isJumpedIn ? 'disabled' : ''} />
        </div>
        <div class="form-group">
          <label>Control Pool (Max ${maxCtrl})</label>
          <input type="number" min="0" max="${maxCtrl}" class="form-control" id="rig-ctrl-pool" value="${calc.poolSpent}" ${!prof.isJumpedIn ? 'disabled' : ''} />
        </div>
        <div class="form-group">
          <label>Terrain Mod</label>
          <input type="number" min="-4" max="10" class="form-control" id="rig-terrain" value="${form.terrainMod}" />
        </div>
        <div class="form-group">
          <label>Speed Mod</label>
          <input type="number" min="-4" max="10" class="form-control" id="rig-speed-mod" value="${form.speedMod}" />
        </div>
      </div>

      <div style="font-size: 10px; font-family: var(--font-mono); color: var(--text-muted); margin-bottom: 8px;">
        ${calc.breakdown.join(' • ')}
      </div>

      <button type="button" class="btn btn-primary" id="btn-roll-rig-op" style="width: 100%;" ${state.dicePending || !canControl ? 'disabled' : ''}>
        ${
          form.testMode === 'crash'
            ? `ROLL CRASH TEST (${calc.totalDice}D6 vs TN ${calc.effectiveTn})`
            : `ROLL MANEUVER SCORE (${calc.totalDice}D6 Open, Mod ${calc.openMod})`
        }
      </button>

      ${
        form.rollResult
          ? `
        <div style="margin-top: 8px; padding: 6px 8px; border-radius: 4px; background: var(--bg-input); border: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center;">
          <span style="font-size: 11px;"><strong>Roll:</strong> [${form.rollResult.dice.join(', ')}]</span>
          <span class="badge" style="color: ${form.rollResult.successes > 0 ? 'var(--accent-green)' : 'var(--accent-secondary)'};">
            ${form.testMode === 'crash' ? `${form.rollResult.successes} SUCCESS${form.rollResult.successes === 1 ? '' : 'ES'}` : `SCORE: ${form.rollResult.successes}`}
          </span>
        </div>
      `
          : ''
      }
    </div>
  `;

  container.querySelector('#rig-veh-select')?.addEventListener('change', (e) => setState({ selectedVehicleId: e.target.value }));
  container.querySelector('#btn-rig-open-combat')?.addEventListener('click', async () => {
    setState({ activeTab: TABS.COMBAT, combatSubTab: COMBAT_SUBTABS.RESOLVER });
    await updateCombatSession({
      ...state.combatResolver,
      attackerId: vehicle.id,
      attackSource: 'vehicle_gunnery',
      attackerPoolDice: 0,
      defenderPoolDice: 0,
      soakPoolDice: 0,
      attackResult: null,
      defenseResult: null,
      soakResult: null,
      damageApplied: false
    });
  });

  container.querySelector('#rig-host-select')?.addEventListener('change', async (e) => {
    await patchEntity(vehicle.id, { linkedHostId: e.target.value });
  });

  container.querySelectorAll('[data-veh-ctrl-mode]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextMode = btn.dataset.vehCtrlMode === 'autopilot' ? 'autopilot' : 'jumped_in';
      await patchEntity(vehicle.id, { vehicleControlMode: nextMode });
    });
  });

  container.querySelector('#rig-test-mode')?.addEventListener('change', (e) => updateForm({ testMode: e.target.value, rollResult: null }));
  container.querySelector('#rig-skill')?.addEventListener('change', (e) => updateForm({ vehicleSkill: clampInt(e.target.value, 1, 20, 5) }));
  container.querySelector('#rig-ctrl-pool')?.addEventListener('change', (e) => updateForm({ controlPoolSpend: clampInt(e.target.value, 0, maxCtrl, 0) }));
  container.querySelector('#rig-terrain')?.addEventListener('change', (e) => updateForm({ terrainMod: clampInt(e.target.value, -4, 10, 0) }));
  container.querySelector('#rig-speed-mod')?.addEventListener('change', (e) => updateForm({ speedMod: clampInt(e.target.value, -4, 10, 0) }));

  container.querySelector('#btn-roll-rig-op')?.addEventListener('click', async () => {
    try {
      if (calc.poolSpent > 0 && prof.isJumpedIn && prof.rigger) {
        await adjustCombatantPool(prof.rigger.id, 'control', -calc.poolSpent);
      }
      const res = await executeSR3Roll({
        diceCount: calc.totalDice,
        baseTn: calc.testMode === 'crash' ? calc.effectiveTn : 2,
        tnModifier: calc.testMode === 'crash' ? 0 : calc.openMod,
        testType: calc.testMode === 'crash' ? 'success' : 'open',
        ruleOfSix: true,
        label: `${vehicle.name} — ${calc.testMode === 'crash' ? 'Crash Resistance Test' : 'Maneuver Open Test'}`,
        rollTarget: state.diceForm?.rollTarget || 'everyone'
      });
      updateForm({ controlPoolSpend: 0, rollResult: res });
    } catch (err) {
      await notifyError(err, 'Vehicle test failed.');
    }
  });
}
