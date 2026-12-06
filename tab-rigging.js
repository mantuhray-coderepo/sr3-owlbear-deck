import { clampInt, sanitizeDamageCode, sanitizeName } from 'https://sr3-owlbear-deck.onrender.com/src/core/validators.js';
/**
 * Rigging & Vehicles tab UI: VCR Jump-In linking, Handling/Maneuver Open Tests,
 * Crash Tests, Sensor-Enhanced Gunnery, and Vehicle Ramming.
 */
import { escapeHtml } from 'https://sr3-owlbear-deck.onrender.com/src/ui/dom-utils.js';
import {
  ENTITY_TYPES,
  RIGGING_SUBTABS
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import {
  adjustCombatantPool,
  applyCrossPlaneDamage,
  executeSR3Roll,
  notifyError,
  getAllSceneEntities,
  getEncounterState,
  patchEntity,
  rollInitiativeForEntities
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import {
  calculateRamDamageOutcome,
  calculateSensorGunneryParameters,
  calculateVehicleManeuverOrCrash,
  getRiggedVehicleProfile
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/vehicles.js';
import { calculateDamageAndSoak } from 'https://sr3-owlbear-deck.onrender.com/src/rules/combat-math.js';
import { triggerCombatAttackVfx } from 'https://sr3-owlbear-deck.onrender.com/src/integrations/spellcast-fx.js';


function getVehicleEntities(entities) {
  return entities.filter((e) => e.type === ENTITY_TYPES.VEHICLE);
}

function renderOperationsSubTab(container, state, vehicle, allEntities, encounter) {
  const prof = getRiggedVehicleProfile(vehicle, allEntities);
  const form = state.riggingOpForm;
  const calc = calculateVehicleManeuverOrCrash(vehicle, form, encounter.environment, allEntities);
  const riggers = allEntities.filter(
    (e) =>
      (e.type === ENTITY_TYPES.PC || e.type === ENTITY_TYPES.NPC) &&
      (Number(e.rigging?.vcrRating) || 0) > 0
  );

  const availControlPool = prof.isJumpedIn ? Number(prof.controlPool.current) || 0 : 0;
  const maxSpend = prof.isJumpedIn ? Math.min(Number(form.vehicleSkill) || 1, availControlPool) : 0;

  const updateForm = (patch) => {
    setState({
      riggingOpForm: {
        ...state.riggingOpForm,
        ...patch
      }
    });
  };

  container.innerHTML = `
    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; flex-wrap: wrap; gap: 6px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: #38bdf8;">1. VEHICLE CHASSIS &amp; RIGGER JUMP-IN LINK</strong>
        <button type="button" class="btn btn-sm btn-primary" id="btn-roll-veh-init">Roll Vehicle Init (${prof.reaction}+${prof.initDice}D6)</button>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Controlling Rigger (VCR Link)</label>
          <select class="form-control" id="rig-linked-rigger">
            <option value="">-- Unlinked (Pilot / Autonav Mode) --</option>
            ${riggers
              .map(
                (r) =>
                  `<option value="${escapeHtml(r.id)}" ${vehicle.linkedHostId === r.id ? 'selected' : ''}>${escapeHtml(r.name)} (VCR ${r.rigging?.vcrRating || 0})</option>`
              )
              .join('')}
          </select>
        </div>
        ${
          prof.isJumpedIn
            ? `
          <div class="form-group" style="justify-content: center;">
            <span style="font-size: 11px; color: #38bdf8; margin-top: 12px;">
              <strong>Jumped-In Active:</strong> VCR ${prof.vcrRating} • Control Pool ${prof.controlPool.current}/${prof.controlPool.max} (Damage routes 50% Stun biofeedback to Rigger)
            </span>
          </div>
        `
            : `
          <div class="form-group" style="justify-content: center;">
            <span style="font-size: 11px; color: var(--text-muted); margin-top: 12px;">
              Autonomous Pilot/Autonav mode (No Control Pool).
            </span>
          </div>
        `
        }
      </div>

      <div class="stat-grid" style="margin-bottom: 0;">
        <div class="stat-box"><div class="stat-label">Handl</div><div class="stat-val">${prof.handling}</div></div>
        <div class="stat-box"><div class="stat-label">Speed</div><div class="stat-val">${prof.speed}</div></div>
        <div class="stat-box"><div class="stat-label">Body</div><div class="stat-val">${prof.body}</div></div>
        <div class="stat-box"><div class="stat-label">Armor</div><div class="stat-val">${prof.armor}</div></div>
        <div class="stat-box"><div class="stat-label">Sig</div><div class="stat-val">${prof.sig}</div></div>
        <div class="stat-box"><div class="stat-label">Sensor</div><div class="stat-val">${prof.sensor}</div></div>
      </div>
    </div>

    <div class="status-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary);">2. HANDLING, MANEUVER &amp; CRASH TESTS</strong>
        <div style="display: flex; gap: 4px;">
          <button type="button" class="btn btn-sm ${form.testMode === 'maneuver' ? 'btn-primary' : ''}" data-rig-mode="maneuver">Maneuver (Open)</button>
          <button type="button" class="btn btn-sm ${form.testMode === 'crash' ? 'btn-primary' : ''}" data-rig-mode="crash">Crash Test</button>
          <button type="button" class="btn btn-sm" id="btn-reset-rig-op">Reset</button>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>${prof.isJumpedIn ? 'Vehicle Skill' : 'Pilot / Autonav Rating'}</label>
          <input type="number" min="1" max="20" class="form-control" id="rig-veh-skill" value="${prof.isJumpedIn ? form.vehicleSkill : Math.max(1, Number(vehicle.vehicle?.pilot) || Number(vehicle.vehicle?.autonav) || 2)}" ${!prof.isJumpedIn ? 'disabled' : ''} />
        </div>
        <div class="form-group">
          <label>Spend Control Pool (Max ${maxSpend})</label>
          <input type="number" min="0" max="${maxSpend}" class="form-control" id="rig-ctrl-pool" value="${calc.poolSpent}" ${!prof.isJumpedIn ? 'disabled' : ''} />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Terrain / Road Mod</label>
          <select class="form-control" id="rig-terrain">
            <option value="0" ${Number(form.terrainMod) === 0 ? 'selected' : ''}>Open Street / Paved (+0)</option>
            <option value="1" ${Number(form.terrainMod) === 1 ? 'selected' : ''}>Light Traffic / Wet Road (+1)</option>
            <option value="2" ${Number(form.terrainMod) === 2 ? 'selected' : ''}>Heavy Traffic / Off-Road (+2)</option>
            <option value="4" ${Number(form.terrainMod) === 4 ? 'selected' : ''}>Tight Alley / Ice / Wreckage (+4)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Speed / Stunt Mod</label>
          <select class="form-control" id="rig-speed-mod">
            <option value="0" ${Number(form.speedMod) === 0 ? 'selected' : ''}>Cruising Speed (+0)</option>
            <option value="1" ${Number(form.speedMod) === 1 ? 'selected' : ''}>High Speed (+1)</option>
            <option value="2" ${Number(form.speedMod) === 2 ? 'selected' : ''}>Max Speed / Sharp Turn (+2)</option>
            <option value="4" ${Number(form.speedMod) === 4 ? 'selected' : ''}>Extreme Stunt / Bootleg (+4)</option>
          </select>
        </div>
        ${
          form.testMode === 'crash'
            ? `
          <div class="form-group">
            <label>Crash Base TN (Handling)</label>
            <input type="number" min="2" max="20" class="form-control" id="rig-crash-tn" value="${form.crashBaseTn || prof.handling}" />
          </div>
        `
            : ''
        }
      </div>

      <div style="background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; padding: 6px 8px; margin-bottom: 8px; font-size: 11px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
          <span><strong>Test Pool:</strong> <span style="color: var(--accent-primary); font-family: var(--font-mono);">${calc.totalDice}D6</span></span>
          <span>
            <strong>${form.testMode === 'crash' ? 'Crash Target Number:' : 'Maneuver Net Mod:'}</strong>
            <span style="color: var(--accent-amber); font-family: var(--font-mono);">
              ${form.testMode === 'crash' ? `TN ${calc.effectiveTn}` : `${calc.openMod >= 0 ? `+${calc.openMod}` : calc.openMod}`}
            </span>
          </span>
        </div>
        <div style="color: var(--text-muted); font-family: var(--font-mono); font-size: 10px;">
          ${calc.breakdown.join(' • ')}
        </div>
      </div>

      <button type="button" class="btn btn-primary" id="btn-roll-rig-op" style="width: 100%;" ${state.dicePending ? 'disabled' : ''}>
        ${
          form.testMode === 'crash'
            ? `ROLL CRASH RESISTANCE (${calc.totalDice}D6 vs TN ${calc.effectiveTn})`
            : `ROLL MANEUVER OPEN TEST (${calc.totalDice}D6)`
        }
      </button>

      ${
        form.rollResult
          ? `
        <div style="margin-top: 8px; padding: 8px; border-radius: 4px; background: var(--bg-input); border: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center;">
          <span style="font-size: 12px;">
            <strong>Dice:</strong> [${form.rollResult.dice.join(', ')}]
          </span>
          <span class="badge" style="color: ${form.rollResult.successes > 0 ? 'var(--accent-green)' : 'var(--accent-secondary)'};">
            ${
              form.testMode === 'crash'
                ? form.rollResult.successes > 0
                  ? `CONTROL RECOVERED (${form.rollResult.successes} SUCC)`
                  : 'CRASH! VEHICLE LOSES CONTROL!'
                : `MANEUVER SCORE: ${form.rollResult.successes}`
            }
          </span>
        </div>
      `
          : ''
      }
    </div>
  `;

  container.querySelector('#rig-linked-rigger')?.addEventListener('change', async (e) => {
    const riggerId = e.target.value;
    await patchEntity(vehicle.id, { linkedHostId: riggerId });
  });

  container.querySelector('#btn-roll-veh-init')?.addEventListener('click', async () => {
    await patchEntity(vehicle.id, { inInitiative: true });
    await rollInitiativeForEntities([vehicle.id]);
  });

  container.querySelectorAll('[data-rig-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      updateForm({
        testMode: btn.dataset.rigMode,
        crashBaseTn: prof.handling,
        rollResult: null
      });
    });
  });

  container.querySelector('#btn-reset-rig-op')?.addEventListener('click', () => {
    updateForm({ rollResult: null });
  });

  container.querySelector('#rig-veh-skill')?.addEventListener('change', (e) => updateForm({ vehicleSkill: clampInt(e.target.value, 1, 20, 1) }));
  container.querySelector('#rig-ctrl-pool')?.addEventListener('change', (e) => updateForm({ controlPoolSpend: clampInt(e.target.value, 0, 30, 0) }));
  container.querySelector('#rig-terrain')?.addEventListener('change', (e) => updateForm({ terrainMod: clampInt(e.target.value, 0, 10, 0) }));
  container.querySelector('#rig-speed-mod')?.addEventListener('change', (e) => updateForm({ speedMod: clampInt(e.target.value, 0, 10, 0) }));
  container.querySelector('#rig-crash-tn')?.addEventListener('change', (e) => updateForm({ crashBaseTn: clampInt(e.target.value, 2, 20, 4) }));

  container.querySelector('#btn-roll-rig-op')?.addEventListener('click', async () => {
    if (calc.poolSpent > 0 && prof.isJumpedIn && prof.rigger) {
      await adjustCombatantPool(prof.rigger.id, 'control', -calc.poolSpent);
    }

    const res = await executeSR3Roll({
      diceCount: calc.totalDice,
      baseTn: form.testMode === 'crash' ? calc.effectiveTn : 2,
      tnModifier: form.testMode === 'crash' ? 0 : calc.openMod,
      testType: form.testMode === 'crash' ? 'success' : 'open',
      ruleOfSix: true,
      label: `${vehicle.name} — ${form.testMode === 'crash' ? 'Crash Resistance' : 'Maneuver Score'}`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    updateForm({
      controlPoolSpend: calc.poolSpent,
      rollResult: res
    });
  });
}

function renderGunneryRamSubTab(container, state, activeVehicle, allEntities, encounter) {
  const form = state.vehicleCombatForm;
  const attacker = activeVehicle;
  const defender =
    allEntities.find((e) => e.id === form.defenderId && e.id !== attacker.id) ||
    allEntities.find((e) => e.id !== attacker.id) ||
    attacker;

  const gunCalc = calculateSensorGunneryParameters(attacker, defender, form, encounter.environment, allEntities);
  const availCtrlPool = gunCalc.prof.isJumpedIn ? Number(gunCalc.prof.controlPool.current) || 0 : 0;
  const maxCtrlPool = gunCalc.prof.isJumpedIn ? Math.min(Number(form.gunnerySkill) || 1, availCtrlPool) : 0;

  const atkSucc = form.atkResult?.successes || 0;
  const defSucc = form.defResult?.successes || 0;
  const netSucc = Math.max(0, atkSucc - defSucc);

  const isRam = form.mode === 'ram';

  const gunDamage = calculateDamageAndSoak({
    defender,
    attackType: 'ranged',
    modifiedPower: Number(String(form.damageCode).match(/^(\d+)/)?.[1]) || 10,
    modifiedLevelIndex: ['None', 'L', 'M', 'S', 'D'].indexOf((String(form.damageCode).match(/([LMSD])/i)?.[1] || 'S').toUpperCase()),
    baseDamageType: 'physical',
    netAttackSuccesses: Math.max(1, netSucc),
    soakSuccesses: form.soakResult?.successes || 0
  });

  const ramDamage = calculateRamDamageOutcome({
    attackerVehicle: attacker,
    defender,
    ramSpeed: form.ramSpeed,
    ramType: form.ramType,
    netAttackSuccesses: Math.max(1, netSucc),
    soakSuccesses: form.soakResult?.successes || 0
  });

  const activeSoakResTn = isRam ? ramDamage.resistanceTn : gunDamage.resistanceTn;
  const activeBoxes = isRam ? ramDamage.boxesToApply : gunDamage.boxesToApply;
  const activeLabel = isRam ? ramDamage.finalLevelLabel : gunDamage.finalLevelLabel;
  const activeTrack = isRam ? 'physical' : gunDamage.finalDamageType;
  const defBody =
    defender.type === ENTITY_TYPES.VEHICLE
      ? Math.max(1, Number(defender.vehicle?.body) || 3)
      : Math.max(1, Number(defender.attributes?.body) || 4);

  const updateForm = (patch) => {
    setState({
      vehicleCombatForm: {
        ...state.vehicleCombatForm,
        attackerId: attacker.id,
        defenderId: defender.id,
        ...patch
      }
    });
  };

  container.innerHTML = `
    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary);">1. SENSOR GUNNERY &amp; RAMMING</strong>
        <div style="display: flex; gap: 4px;">
          <button type="button" class="btn btn-sm ${!isRam ? 'btn-primary' : ''}" data-vc-mode="gunnery">Sensor Gunnery</button>
          <button type="button" class="btn btn-sm ${isRam ? 'btn-primary' : ''}" data-vc-mode="ram">Vehicle Ram</button>
          <button type="button" class="btn btn-sm" id="btn-reset-vc">Reset</button>
        </div>
      </div>

      <div class="form-group">
        <label>Target Entity / Vehicle</label>
        <select class="form-control" id="vc-defender">
          ${allEntities
            .map(
              (e) =>
                `<option value="${escapeHtml(e.id)}" ${defender.id === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`
            )
            .join('')}
        </select>
      </div>

      ${
        !isRam
          ? `
        <div class="form-row">
          <div class="form-group">
            <label>Mounted Weapon</label>
            <input type="text" class="form-control" id="vc-wpn-name" value="${escapeHtml(form.weaponName)}" />
          </div>
          <div class="form-group">
            <label>Damage Code</label>
            <input type="text" class="form-control" id="vc-dmg-code" value="${escapeHtml(form.damageCode)}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${gunCalc.prof.isJumpedIn ? 'Gunnery Skill' : 'Pilot / Autonav'}</label>
            <input type="number" min="1" max="20" class="form-control" id="vc-gun-skill" value="${gunCalc.gunnerySkill}" ${!gunCalc.prof.isJumpedIn ? 'disabled' : ''} />
          </div>
          <div class="form-group">
            <label>Spend Control Pool (Max ${maxCtrlPool})</label>
            <input type="number" min="0" max="${maxCtrlPool}" class="form-control" id="vc-ctrl-atk" value="${gunCalc.poolSpent}" ${!gunCalc.prof.isJumpedIn ? 'disabled' : ''} />
          </div>
        </div>
        <div style="background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; padding: 6px 8px; margin-bottom: 8px; font-size: 11px;">
          <strong>Sensor Lock TN:</strong> <span style="color: var(--accent-primary); font-family: var(--font-mono);">${gunCalc.effectiveTn}</span>
          <span style="color: var(--text-muted); font-family: var(--font-mono); font-size: 10px; margin-left: 6px;">(${gunCalc.breakdown.join(' • ')})</span>
        </div>
      `
          : `
        <div class="form-row">
          <div class="form-group">
            <label>Impact Speed</label>
            <input type="number" min="10" max="500" class="form-control" id="vc-ram-speed" value="${form.ramSpeed}" />
          </div>
          <div class="form-group">
            <label>Collision Angle</label>
            <select class="form-control" id="vc-ram-type">
              <option value="t_bone" ${form.ramType === 't_bone' ? 'selected' : ''}>T-Bone / Sideswipe (Moderate Base)</option>
              <option value="head_on" ${form.ramType === 'head_on' ? 'selected' : ''}>Head-On Collision (Serious Base)</option>
            </select>
          </div>
        </div>
        <div style="background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; padding: 6px 8px; margin-bottom: 8px; font-size: 11px;">
          <strong>Ram Base Damage:</strong> <span style="color: var(--accent-amber); font-family: var(--font-mono);">${ramDamage.stagedPower}${ramDamage.stagedLevel}</span>
          <span style="color: var(--text-muted); font-family: var(--font-mono); font-size: 10px; margin-left: 6px;">(Speed/10 = ${ramDamage.basePower}, Body Diff +${ramDamage.attackerBonusPower})</span>
        </div>
      `
      }

      <button type="button" class="btn btn-primary" id="btn-roll-vc-atk" style="width: 100%;" ${state.dicePending ? 'disabled' : ''}>
        ${
          isRam
            ? `ROLL RAM ATTACK (${gunCalc.totalDice}D6 vs TN ${Math.max(2, gunCalc.prof.handling)})`
            : `ROLL SENSOR GUNNERY (${gunCalc.totalDice}D6 vs TN ${gunCalc.effectiveTn})`
        }
      </button>

      ${
        form.atkResult && form.defResult
          ? `
        <div style="margin-top: 8px; padding: 8px; border-radius: 4px; background: var(--bg-input); border: 1px solid var(--border-color); font-size: 11px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span><strong>Attacker:</strong> [${form.atkResult.dice.join(', ')}] (${atkSucc} succ)</span>
            <span><strong>Defender Evasion:</strong> [${form.defResult.dice.join(', ')}] (${defSucc} succ)</span>
          </div>
          <div style="margin-bottom: 6px;">
            <span class="badge" style="color: ${netSucc > 0 ? 'var(--accent-secondary)' : 'var(--accent-green)'};">
              ${netSucc > 0 ? `HIT! ${netSucc} NET SUCCESS${netSucc === 1 ? '' : 'ES'}` : 'EVADED / MISSED'}
            </span>
          </div>

          ${
            netSucc > 0
              ? `
            <button type="button" class="btn btn-sm btn-primary" id="btn-roll-vc-soak" style="width: 100%;" ${state.dicePending ? 'disabled' : ''}>
              Roll Target Damage Resistance (${defBody}D6 vs TN ${activeSoakResTn})
            </button>
          `
              : ''
          }

          ${
            form.soakResult
              ? `
            <div style="margin-top: 8px; padding-top: 6px; border-top: 1px dashed var(--border-color); display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <span>
                Soak [${form.soakResult.dice.join(', ')}] → <strong>${activeLabel}</strong>
              </span>
              ${
                activeBoxes > 0
                  ? `<button type="button" class="btn btn-sm btn-danger" id="btn-apply-vc-dmg" ${form.damageApplied ? 'disabled' : ''}>
                      ${
                        form.damageApplied
                          ? `✓ Applied ${activeBoxes} ${activeTrack.toUpperCase()}`
                          : `Apply ${activeBoxes} ${activeTrack.toUpperCase()} Boxes`
                      }
                     </button>`
                  : `<span class="badge" style="color: var(--accent-green);">Soaked</span>`
              }
            </div>
          `
              : ''
          }
        </div>
      `
          : ''
      }
    </div>
  `;

  container.querySelectorAll('[data-vc-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      updateForm({
        mode: btn.dataset.vcMode,
        atkResult: null,
        defResult: null,
        soakResult: null,
        damageApplied: false
      });
    });
  });

  container.querySelector('#btn-reset-vc')?.addEventListener('click', () => {
    updateForm({ atkResult: null, defResult: null, soakResult: null, damageApplied: false });
  });

  container.querySelector('#vc-defender')?.addEventListener('change', (e) => updateForm({ defenderId: e.target.value, atkResult: null, defResult: null, soakResult: null, damageApplied: false }));
  container.querySelector('#vc-wpn-name')?.addEventListener('change', (e) => updateForm({ weaponName: sanitizeName(e.target.value, 'Turret') }));
  container.querySelector('#vc-dmg-code')?.addEventListener('change', (e) => updateForm({ damageCode: sanitizeDamageCode(e.target.value, '10S') }));
  container.querySelector('#vc-gun-skill')?.addEventListener('change', (e) => updateForm({ gunnerySkill: clampInt(e.target.value, 1, 20, 1) }));
  container.querySelector('#vc-ctrl-atk')?.addEventListener('change', (e) => updateForm({ controlPoolAtk: clampInt(e.target.value, 0, 30, 0) }));
  container.querySelector('#vc-ram-speed')?.addEventListener('change', (e) => updateForm({ ramSpeed: clampInt(e.target.value, 10, 500, 60) }));
  container.querySelector('#vc-ram-type')?.addEventListener('change', (e) => updateForm({ ramType: e.target.value }));

  container.querySelector('#btn-roll-vc-atk')?.addEventListener('click', async () => {
    if (gunCalc.poolSpent > 0 && gunCalc.prof.isJumpedIn && gunCalc.prof.rigger) {
      await adjustCombatantPool(gunCalc.prof.rigger.id, 'control', -gunCalc.poolSpent);
    }

    const atkTn = isRam ? Math.max(2, gunCalc.prof.handling) : gunCalc.effectiveTn;
    const atkRes = await executeSR3Roll({
      diceCount: gunCalc.totalDice,
      baseTn: atkTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${attacker.name} — ${isRam ? `Ram (${form.ramSpeed} km/h)` : form.weaponName} vs ${defender.name}`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    const defProf = defender.type === ENTITY_TYPES.VEHICLE ? getRiggedVehicleProfile(defender, allEntities) : null;
    const defDice = defProf ? Math.max(1, Number(defProf.controlPool.current) || 2) : Math.max(1, Number(defender.pools?.combat?.current) || 2);
    const defTn = defProf ? Math.max(2, defProf.handling) : 4;

    const defRes = await executeSR3Roll({
      diceCount: defDice,
      baseTn: defTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${defender.name} — Evasive Maneuver`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    if (!isRam) {
      await triggerCombatAttackVfx({
        attacker,
        defender,
        attackType: 'ranged',
        firingMode: 'fa',
        weaponName: form.weaponName,
        hit: atkRes.successes > defRes.successes,
        enabled: encounter.displayConfig?.enableSpellcastFx !== false
      });
    }

    updateForm({
      controlPoolAtk: gunCalc.poolSpent,
      atkResult: atkRes,
      defResult: defRes,
      soakResult: null,
      damageApplied: false
    });
  });

  container.querySelector('#btn-roll-vc-soak')?.addEventListener('click', async () => {
    const soakRes = await executeSR3Roll({
      diceCount: defBody,
      baseTn: activeSoakResTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${defender.name} — Hull / Damage Resistance`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });
    updateForm({ soakResult: soakRes, damageApplied: false });
  });

  container.querySelector('#btn-apply-vc-dmg')?.addEventListener('click', async () => {
    if (form.damageApplied || activeBoxes <= 0) return;
    await applyCrossPlaneDamage(defender.id, activeTrack, activeBoxes);
    updateForm({ damageApplied: true });
  });
}

export function renderRiggingTab(container, state) {
  if (!state.sceneReady) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Active Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Open or select a scene in Owlbear Rodeo to manage Vehicles, Drones, and Rigging.
        </p>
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

  const vehicles = getVehicleEntities(visibleEntities);
  const activeVehicle =
    vehicles.find((v) => v.id === state.selectedVehicleId) ||
    vehicles.find((v) => v.ownerId === state.playerId) ||
    vehicles[0] ||
    null;

  if (!activeVehicle) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Vehicles or Drones in Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Add a Vehicle / Drone entity in the Roster tab to use Handling, Crash Tests, Sensor Gunnery, and Jumped-In Rigger links.
        </p>
      </div>
    `;
    return;
  }

  const prof = getRiggedVehicleProfile(activeVehicle, allEntities);

  container.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 8px; flex-wrap: wrap;">
      <select class="form-control" id="rigging-vehicle-select" style="flex: 1; min-width: 150px;">
        ${vehicles
          .map(
            (v) =>
              `<option value="${escapeHtml(v.id)}" ${activeVehicle.id === v.id ? 'selected' : ''}>${escapeHtml(v.name)} (Body ${v.vehicle?.body || 3})</option>`
          )
          .join('')}
      </select>
      <span class="badge" style="color: #38bdf8;">
        ${
          prof.isJumpedIn
            ? `VCR ${prof.vcrRating} • Ctrl Pool: ${prof.controlPool.current}/${prof.controlPool.max}`
            : `Pilot / Autonav • Init ${prof.reaction}+${prof.initDice}D6`
        }
      </span>
    </div>

    <div class="subtab-bar">
      <button type="button" class="subtab-btn ${state.riggingSubTab === RIGGING_SUBTABS.OPERATIONS ? 'active' : ''}" data-rig-subtab="${RIGGING_SUBTABS.OPERATIONS}">
        Handling &amp; Crash
      </button>
      <button type="button" class="subtab-btn ${state.riggingSubTab === RIGGING_SUBTABS.GUNNERY_RAM ? 'active' : ''}" data-rig-subtab="${RIGGING_SUBTABS.GUNNERY_RAM}">
        Gunnery &amp; Ram
      </button>
    </div>

    <div id="rigging-subtab-content"></div>
  `;

  container.querySelector('#rigging-vehicle-select')?.addEventListener('change', (e) => {
    setState({ selectedVehicleId: e.target.value });
  });

  container.querySelectorAll('[data-rig-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setState({ riggingSubTab: btn.dataset.rigSubtab });
    });
  });

  const subContent = container.querySelector('#rigging-subtab-content');
  if (state.riggingSubTab === RIGGING_SUBTABS.OPERATIONS) {
    renderOperationsSubTab(subContent, state, activeVehicle, allEntities, encounter);
  } else {
    renderGunneryRamSubTab(subContent, state, activeVehicle, visibleEntities, encounter);
  }
}
