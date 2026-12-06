import { clampInt, sanitizeDamageCode, sanitizeName } from 'https://sr3-owlbear-deck.onrender.com/src/core/validators.js';
/**
 * Matrix tab UI: Host Security Tally & Alerts, Jack In / Jack Out persona spawning,
 * Dump Shock resistance, System Operations, and Cybercombat vs White/Gray/Black IC.
 */
import { escapeHtml } from 'https://sr3-owlbear-deck.onrender.com/src/ui/dom-utils.js';
import {
  ALERT_STATES,
  ENTITY_TYPES,
  HOST_SECURITY_CODES,
  MATRIX_OPERATIONS,
  MATRIX_SUBTABS
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import {
  adjustCombatantPool,
  applyCrossPlaneDamage,
  deleteEntity,
  executeSR3Roll,
  notifyError,
  getAllSceneEntities,
  getEncounterState,
  patchEntity,
  rollInitiativeForEntities,
  spawnPlanarManifestation,
  updateMatrixHost
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import {
  calculateCybercombatOutcome,
  calculateSecurityTallyGain,
  calculateSystemOperation,
  getMatrixProfile
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/matrix.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';


function getMatrixEntities(entities) {
  return entities.filter(
    (e) =>
      e.type === ENTITY_TYPES.MATRIX ||
      e.type === ENTITY_TYPES.IC ||
      (Number(e.deck?.mpcp) || 0) > 0
  );
}

function renderOperationsSubTab(container, state, decker, host, allEntities) {
  const isGM = state.playerRole === 'GM';
  const profile = getMatrixProfile(decker);
  const pools = computeDerivedStats(decker).pools || {};
  const availHackingPool = Number(pools.hacking?.current) || 0;
  const form = state.matrixOpForm;

  const linkedHostBody = decker.linkedHostId
    ? allEntities.find((e) => e.id === decker.linkedHostId)
    : null;

  const maxPool = Math.min(Number(form.computerSkill) || 0, availHackingPool);
  const clampedPool = Math.min(maxPool, Math.max(0, Number(form.hackingPoolSpend) || 0));

  const opCalc = calculateSystemOperation(decker, host, {
    ...form,
    hackingPoolSpend: clampedPool
  });

  const tallyVal = Number(host.securityTally) || 0;
  const sheafVal = Math.max(1, Number(host.sheafThreshold) || 12);
  const sheafTriggered = tallyVal >= sheafVal;
  const personaBoxes = Number(decker.condition?.persona) || 0;

  const updateForm = (patch) => {
    setState({
      matrixOpForm: {
        ...state.matrixOpForm,
        ...patch
      }
    });
  };

  container.innerHTML = `
    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary);">ACTIVE MATRIX HOST &amp; SECURITY TALLY</strong>
        <span class="badge" style="color: ${sheafTriggered ? 'var(--accent-secondary)' : 'var(--accent-amber)'};">
          TALLY: ${tallyVal} / ${sheafVal} ${sheafTriggered ? '(SHEAF TRIGGERED!)' : ''}
        </span>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Host Name</label>
          <input type="text" class="form-control" id="host-name" value="${escapeHtml(host.name)}" ${!isGM ? 'disabled' : ''} />
        </div>
        <div class="form-group">
          <label>Sec Code</label>
          <select class="form-control" id="host-sec-code" ${!isGM ? 'disabled' : ''}>
            ${HOST_SECURITY_CODES.map(
              (c) => `<option value="${c}" ${host.securityCode === c ? 'selected' : ''}>${c}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Sec Rating</label>
          <input type="number" min="1" max="15" class="form-control" id="host-sec-rating" value="${host.securityRating}" ${!isGM ? 'disabled' : ''} />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group"><label>Access</label><input type="number" min="1" max="15" class="form-control" id="host-access" value="${host.access}" ${!isGM ? 'disabled' : ''} /></div>
        <div class="form-group"><label>Control</label><input type="number" min="1" max="15" class="form-control" id="host-control" value="${host.control}" ${!isGM ? 'disabled' : ''} /></div>
        <div class="form-group"><label>Index</label><input type="number" min="1" max="15" class="form-control" id="host-index" value="${host.index}" ${!isGM ? 'disabled' : ''} /></div>
        <div class="form-group"><label>Files</label><input type="number" min="1" max="15" class="form-control" id="host-files" value="${host.files}" ${!isGM ? 'disabled' : ''} /></div>
        <div class="form-group"><label>Slave</label><input type="number" min="1" max="15" class="form-control" id="host-slave" value="${host.slave}" ${!isGM ? 'disabled' : ''} /></div>
      </div>

      <div class="form-row" style="align-items: end; margin-bottom: 0;">
        <div class="form-group" style="margin-bottom: 0;">
          <label>Alert State</label>
          <select class="form-control" id="host-alert" ${!isGM ? 'disabled' : ''}>
            ${ALERT_STATES.map(
              (a) => `<option value="${a.id}" ${host.alertState === a.id ? 'selected' : ''}>${a.label}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-group" style="margin-bottom: 0;">
          <label>Sheaf Step</label>
          <input type="number" min="1" max="50" class="form-control" id="host-sheaf" value="${host.sheafThreshold}" ${!isGM ? 'disabled' : ''} />
        </div>
        ${
          isGM
            ? `<div style="display: flex; gap: 4px;">
                <button type="button" class="btn btn-sm" id="btn-tally-minus">-1 Tally</button>
                <button type="button" class="btn btn-sm" id="btn-tally-plus">+1 Tally</button>
                <button type="button" class="btn btn-sm btn-danger" id="btn-tally-reset">Reset</button>
               </div>`
            : ''
        }
      </div>
    </div>

    ${
      !profile.isIC
        ? `
      <div class="status-card" style="margin-bottom: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; flex-wrap: wrap; gap: 4px;">
          <strong style="font-size: 11px; color: var(--accent-primary);">PERSONA CONDITION MONITOR (${personaBoxes}/10)</strong>
          <div style="display: flex; gap: 4px;">
            ${
              linkedHostBody
                ? `<button type="button" class="btn btn-sm btn-danger" id="btn-jack-out" title="Jack out, dismiss Persona icon, and return to meatspace body">Jack Out</button>`
                : ''
            }
            <button type="button" class="btn btn-sm btn-primary" id="btn-roll-matrix-init">Roll Matrix Init (${profile.reaction}+${profile.initDice}D6)</button>
          </div>
        </div>
        ${
          linkedHostBody
            ? `<div style="font-size: 11px; color: #38bdf8; margin-bottom: 6px; padding: 4px 8px; background: rgba(56, 189, 248, 0.08); border-radius: 4px;">
                Meat-Body Link: <strong>${escapeHtml(linkedHostBody.name)}</strong> (Phys: ${linkedHostBody.condition?.physical || 0}/10, Stun: ${linkedHostBody.condition?.stun || 0}/10 — Gray/Black IC &amp; Dump Shock route to body)
               </div>`
            : ''
        }
        ${
          personaBoxes >= 10
            ? `<div style="margin-bottom: 6px; padding: 6px 8px; background: rgba(255, 42, 109, 0.14); border: 1px solid var(--accent-secondary); border-radius: 4px; display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <span style="font-size: 11px; color: var(--accent-secondary);"><strong>DUMP SHOCK!</strong> Persona crashed (10/10).</span>
                <button type="button" class="btn btn-sm btn-danger" id="btn-resolve-dumpshock">Resist Dump Shock (WIL ${Number(linkedHostBody?.attributes?.willpower || decker.attributes?.willpower || 4)}D6 vs TN ${host.securityRating})</button>
               </div>`
            : ''
        }
        <div class="cm-track-row" style="margin-bottom: 0;">
          <span style="font-size: 11px; font-weight: 700; width: 52px; color: #38bdf8;">ICON</span>
          <div class="cm-boxes">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
              .map((n) => {
                const tag = n === 1 ? '+1' : n === 3 ? '+2' : n === 6 ? '+3' : n === 10 ? 'DS' : '';
                return `<button type="button" class="cm-box ${n <= personaBoxes ? 'filled-phys' : ''}" data-persona-box="${n}">${tag}</button>`;
              })
              .join('')}
          </div>
        </div>
      </div>
    `
        : ''
    }

    <div class="status-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary);">SYSTEM OPERATION RESOLVER</strong>
        <button type="button" class="btn btn-sm" id="btn-reset-mat-op">Reset</button>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Operation</label>
          <select class="form-control" id="mat-op-select">
            ${MATRIX_OPERATIONS.map(
              (o) => `<option value="${o.id}" ${form.operationId === o.id ? 'selected' : ''}>${o.label} (${o.subsystem.toUpperCase()})</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Computer Skill</label>
          <input type="number" min="1" max="20" class="form-control" id="mat-comp-skill" value="${form.computerSkill}" />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Utility Rating (e.g. Browse/Decrypt)</label>
          <input type="number" min="0" max="15" class="form-control" id="mat-util-rating" value="${form.utilityRating}" />
        </div>
        <div class="form-group">
          <label>Spend Hacking Pool (Max ${maxPool})</label>
          <input type="number" min="0" max="${maxPool}" class="form-control" id="mat-hack-pool" value="${clampedPool}" />
        </div>
      </div>

      <div style="background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; padding: 6px 8px; margin-bottom: 8px; font-size: 11px; display: flex; justify-content: space-between;">
        <span><strong>Decker Roll:</strong> <span style="color: var(--accent-primary); font-family: var(--font-mono);">${opCalc.totalDeckerDice}D6 vs TN ${opCalc.effectiveTn}</span></span>
        <span><strong>Host Security:</strong> <span style="color: var(--accent-amber); font-family: var(--font-mono);">${opCalc.hostRollDice}D6 vs TN ${opCalc.hostTn}</span></span>
      </div>

      <button type="button" class="btn btn-primary" id="btn-exec-mat-op" style="width: 100%;" ${state.dicePending ? 'disabled' : ''}>
        EXECUTE ${escapeHtml(opCalc.operation.label.toUpperCase())}
      </button>

      ${
        form.deckerResult && form.hostResult
          ? `
        <div style="margin-top: 8px; padding: 8px; border-radius: 4px; background: var(--bg-input); border: 1px solid var(--border-color); font-size: 11px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span><strong>Decker:</strong> [${form.deckerResult.dice.join(', ')}] (${form.deckerResult.successes} succ)</span>
            <span><strong>Host:</strong> [${form.hostResult.dice.join(', ')}] (${form.hostResult.successes} succ)</span>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="badge" style="color: ${form.deckerResult.successes > form.hostResult.successes ? 'var(--accent-green)' : 'var(--accent-secondary)'};">
              ${
                form.deckerResult.successes > form.hostResult.successes
                  ? `OPERATION SUCCEEDS (+${form.deckerResult.successes - form.hostResult.successes} NET)`
                  : 'OPERATION CONTESTED / FAILED'
              }
            </span>
            <span style="color: var(--accent-amber); font-family: var(--font-mono);">
              Tally Added: +${form.tallyAdded}
            </span>
          </div>
        </div>
      `
          : ''
      }
    </div>
  `;

  container.querySelector('#host-name')?.addEventListener('change', async (e) => updateMatrixHost({ name: sanitizeName(e.target.value, 'Matrix Host') }));
  container.querySelector('#host-sec-code')?.addEventListener('change', async (e) => updateMatrixHost({ securityCode: e.target.value }));
  container.querySelector('#host-sec-rating')?.addEventListener('change', async (e) => updateMatrixHost({ securityRating: clampInt(e.target.value, 1, 15, 6) }));
  container.querySelector('#host-access')?.addEventListener('change', async (e) => updateMatrixHost({ access: clampInt(e.target.value, 1, 15, 6) }));
  container.querySelector('#host-control')?.addEventListener('change', async (e) => updateMatrixHost({ control: clampInt(e.target.value, 1, 15, 7) }));
  container.querySelector('#host-index')?.addEventListener('change', async (e) => updateMatrixHost({ index: clampInt(e.target.value, 1, 15, 5) }));
  container.querySelector('#host-files')?.addEventListener('change', async (e) => updateMatrixHost({ files: clampInt(e.target.value, 1, 15, 6) }));
  container.querySelector('#host-slave')?.addEventListener('change', async (e) => updateMatrixHost({ slave: clampInt(e.target.value, 1, 15, 6) }));
  container.querySelector('#host-alert')?.addEventListener('change', async (e) => updateMatrixHost({ alertState: e.target.value }));
  container.querySelector('#host-sheaf')?.addEventListener('change', async (e) => updateMatrixHost({ sheafThreshold: clampInt(e.target.value, 1, 50, 12) }));

  container.querySelector('#btn-tally-minus')?.addEventListener('click', async () => updateMatrixHost({ securityTally: Math.max(0, tallyVal - 1) }));
  container.querySelector('#btn-tally-plus')?.addEventListener('click', async () => updateMatrixHost({ securityTally: tallyVal + 1 }));
  container.querySelector('#btn-tally-reset')?.addEventListener('click', async () => updateMatrixHost({ securityTally: 0, alertState: 'none' }));

  container.querySelector('#btn-jack-out')?.addEventListener('click', async () => {
    if (!linkedHostBody) return;
    await patchEntity(linkedHostBody.id, { inInitiative: true });
    await deleteEntity(decker.id);
    setState({ selectedDeckerId: '' });
  });

  container.querySelector('#btn-resolve-dumpshock')?.addEventListener('click', async () => {
    const wil = Number(linkedHostBody?.attributes?.willpower || decker.attributes?.willpower || 4);
    const secRating = Math.max(2, Number(host.securityRating) || 4);
    const res = await executeSR3Roll({
      diceCount: wil,
      baseTn: secRating,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${linkedHostBody?.name || decker.name} — Dump Shock Resistance (${secRating}S)`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });
    // Serious Stun (6 boxes), staged down by 1 level per 2 successes
    const stageDown = Math.floor((res.successes || 0) / 2);
    const boxes = stageDown === 0 ? 6 : stageDown === 1 ? 3 : stageDown === 2 ? 1 : 0;
    if (boxes > 0) {
      await applyCrossPlaneDamage(decker.id, 'stun', boxes);
    }
    if (linkedHostBody) {
      await patchEntity(linkedHostBody.id, { inInitiative: true });
      await deleteEntity(decker.id);
      setState({ selectedDeckerId: '' });
    }
  });

  container.querySelectorAll('[data-persona-box]').forEach((box) => {
    box.addEventListener('click', async () => {
      const clicked = Number(box.dataset.personaBox);
      const next = personaBoxes === clicked ? clicked - 1 : clicked;
      await patchEntity(decker.id, (curr) => ({
        ...curr,
        condition: {
          ...(curr.condition || { physical: 0, stun: 0, persona: 0 }),
          persona: next
        }
      }));
    });
  });

  container.querySelector('#btn-roll-matrix-init')?.addEventListener('click', async () => {
    await rollInitiativeForEntities([decker.id]);
  });

  container.querySelector('#btn-reset-mat-op')?.addEventListener('click', () => {
    updateForm({ deckerResult: null, hostResult: null, tallyAdded: 0 });
  });
  container.querySelector('#mat-op-select')?.addEventListener('change', (e) => updateForm({ operationId: e.target.value }));
  container.querySelector('#mat-comp-skill')?.addEventListener('change', (e) => updateForm({ computerSkill: clampInt(e.target.value, 1, 20, 1) }));
  container.querySelector('#mat-util-rating')?.addEventListener('change', (e) => updateForm({ utilityRating: clampInt(e.target.value, 0, 15, 0) }));
  container.querySelector('#mat-hack-pool')?.addEventListener('change', (e) => updateForm({ hackingPoolSpend: clampInt(e.target.value, 0, 30, 0) }));

  container.querySelector('#btn-exec-mat-op')?.addEventListener('click', async () => {
    const pool = Math.min(maxPool, Math.max(0, Number(container.querySelector('#mat-hack-pool')?.value) || 0));
    if (pool > 0 && !profile.isIC) {
      await adjustCombatantPool(decker.id, 'hacking', -pool);
    }

    const deckerRes = await executeSR3Roll({
      diceCount: (Number(form.computerSkill) || 1) + pool,
      baseTn: opCalc.effectiveTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${decker.name} — ${opCalc.operation.label}`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    const hostRes = await executeSR3Roll({
      diceCount: opCalc.hostRollDice,
      baseTn: opCalc.hostTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${host.name} — Security Test`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    const tallyAdded = calculateSecurityTallyGain(
      opCalc.operation,
      deckerRes.successes,
      hostRes.successes
    );

    if (tallyAdded > 0) {
      await updateMatrixHost({ securityTally: tallyVal + tallyAdded });
    }

    updateForm({
      hackingPoolSpend: pool,
      deckerResult: deckerRes,
      hostResult: hostRes,
      tallyAdded
    });
  });
}

function renderCybercombatSubTab(container, state, activeEntity, matrixEntities) {
  const form = state.cybercombatForm;
  const attacker =
    matrixEntities.find((e) => e.id === form.attackerId) || activeEntity;
  const defender =
    matrixEntities.find((e) => e.id === form.defenderId && e.id !== attacker.id) ||
    matrixEntities.find((e) => e.id !== attacker.id) ||
    attacker;

  const atkProf = getMatrixProfile(attacker);
  const defProf = getMatrixProfile(defender);
  const atkPools = computeDerivedStats(attacker).pools || {};
  const defPools = computeDerivedStats(defender).pools || {};

  const availAtkPool = Number(atkPools.hacking?.current) || 0;
  const maxAtkPool = atkProf.isIC ? 0 : Math.min(Number(form.attackSkill) || 0, availAtkPool);
  const clampedAtkPool = Math.min(maxAtkPool, Math.max(0, Number(form.hackingPoolAtk) || 0));

  const availDefPool = defProf.isIC ? 0 : Number(defPools.hacking?.current) || 0;
  const clampedDefPool = Math.min(availDefPool, Math.max(0, Number(form.defenderHackingPool) || 0));

  const atkDice = atkProf.isIC
    ? atkProf.rating
    : (Number(form.attackSkill) || 1) + clampedAtkPool;
  const atkTn = Math.max(2, defProf.detectionFactor);

  const defDice = defProf.isIC
    ? defProf.rating
    : (Number(form.defenderSkill) || 1) + clampedDefPool;
  const defTn = Math.max(2, Number(form.utilityRating) || atkProf.detectionFactor);

  const atkSucc = form.atkResult?.successes || 0;
  const defSucc = form.defResult?.successes || 0;
  const netSucc = Math.max(0, atkSucc - defSucc);

  const outcome = calculateCybercombatOutcome({
    attacker,
    defender,
    damageCode: form.damageCode,
    damageCategory: form.damageCategory,
    netAttackSuccesses: Math.max(1, netSucc),
    soakSuccesses: form.soakResult?.successes || 0
  });

  const clampedSoakPool = outcome.allowHackingPool
    ? Math.min(availDefPool, Math.max(0, Number(form.defenderSoakPool) || 0))
    : 0;

  const updateForm = (patch) => {
    setState({
      cybercombatForm: {
        ...state.cybercombatForm,
        attackerId: attacker.id,
        defenderId: defender.id,
        ...patch
      }
    });
  };

  container.innerHTML = `
    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-secondary);">CYBERCOMBAT &amp; IC RESOLVER</strong>
        <button type="button" class="btn btn-sm" id="btn-reset-cybercombat">Reset</button>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Attacker (Persona / IC)</label>
          <select class="form-control" id="cc-attacker">
            ${matrixEntities
              .map(
                (e) =>
                  `<option value="${escapeHtml(e.id)}" ${attacker.id === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Target (IC / Persona)</label>
          <select class="form-control" id="cc-defender">
            ${matrixEntities
              .map(
                (e) =>
                  `<option value="${escapeHtml(e.id)}" ${defender.id === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Program / IC Name</label>
          <input type="text" class="form-control" id="cc-util-name" value="${escapeHtml(form.utilityName)}" />
        </div>
        <div class="form-group">
          <label>Damage Code</label>
          <input type="text" class="form-control" id="cc-dmg-code" value="${escapeHtml(form.damageCode)}" />
        </div>
        <div class="form-group">
          <label>Damage Target</label>
          <select class="form-control" id="cc-dmg-cat">
            <option value="persona" ${form.damageCategory === 'persona' ? 'selected' : ''}>Persona (White IC / Utility)</option>
            <option value="stun" ${form.damageCategory === 'stun' ? 'selected' : ''}>Stun Biofeedback (Gray IC)</option>
            <option value="physical" ${form.damageCategory === 'physical' ? 'selected' : ''}>Physical Biofeedback (Black IC)</option>
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>${atkProf.isIC ? 'IC Rating' : 'Computer Skill'}</label>
          <input type="number" min="1" max="20" class="form-control" id="cc-atk-skill" value="${atkProf.isIC ? atkProf.rating : form.attackSkill}" ${atkProf.isIC ? 'disabled' : ''} />
        </div>
        <div class="form-group">
          <label>Program Rating</label>
          <input type="number" min="1" max="15" class="form-control" id="cc-util-rating" value="${form.utilityRating}" />
        </div>
        <div class="form-group">
          <label>Atk Hack Pool (Max ${maxAtkPool})</label>
          <input type="number" min="0" max="${maxAtkPool}" class="form-control" id="cc-atk-pool" value="${clampedAtkPool}" ${atkProf.isIC ? 'disabled' : ''} />
        </div>
      </div>

      <button type="button" class="btn btn-primary" id="btn-roll-cyber-atk" style="width: 100%;" ${state.dicePending ? 'disabled' : ''}>
        ROLL CYBERCOMBAT (${atkDice}D6 vs TN ${atkTn} | Def ${defDice}D6 vs TN ${defTn})
      </button>

      ${
        form.atkResult && form.defResult
          ? `
        <div style="margin-top: 8px; padding: 8px; border-radius: 4px; background: var(--bg-input); border: 1px solid var(--border-color); font-size: 11px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span><strong>Attacker:</strong> [${form.atkResult.dice.join(', ')}] (${atkSucc} succ)</span>
            <span><strong>Defender:</strong> [${form.defResult.dice.join(', ')}] (${defSucc} succ)</span>
          </div>
          <div style="margin-bottom: 6px;">
            <span class="badge" style="color: ${netSucc > 0 ? 'var(--accent-secondary)' : 'var(--accent-green)'};">
              ${netSucc > 0 ? `HIT! ${netSucc} NET SUCCESS${netSucc === 1 ? '' : 'ES'} (${outcome.stagedPower}${outcome.stagedLevel})` : 'EVADED / TIED'}
            </span>
          </div>

          ${
            netSucc > 0
              ? `
            <div class="form-row" style="margin-bottom: 6px;">
              <div class="form-group" style="margin-bottom: 0;">
                <label>Resist Dice (${outcome.baseResistanceDice} base)</label>
                <input type="text" class="form-control" value="${outcome.baseResistanceDice + clampedSoakPool}D6 vs TN ${outcome.resistanceTn}" disabled />
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label>${outcome.allowHackingPool ? `Soak Hack Pool (Avail ${availDefPool})` : 'Hack Pool Blocked (Biofeedback)'}</label>
                <input type="number" min="0" max="${availDefPool}" class="form-control" id="cc-soak-pool" value="${clampedSoakPool}" ${!outcome.allowHackingPool ? 'disabled' : ''} />
              </div>
            </div>
            <button type="button" class="btn btn-sm btn-primary" id="btn-roll-cyber-soak" style="width: 100%;" ${state.dicePending ? 'disabled' : ''}>
              Roll Resistance (${outcome.baseResistanceDice + clampedSoakPool}D6 vs TN ${outcome.resistanceTn})
            </button>
          `
              : ''
          }

          ${
            form.soakResult
              ? `
            <div style="margin-top: 8px; padding-top: 6px; border-top: 1px dashed var(--border-color); display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <span>
                Soak [${form.soakResult.dice.join(', ')}] → <strong>${outcome.finalLevelLabel}</strong>
              </span>
              ${
                outcome.boxesToApply > 0
                  ? `<button type="button" class="btn btn-sm btn-danger" id="btn-apply-cyber-dmg" ${form.damageApplied ? 'disabled' : ''}>
                      ${
                        form.damageApplied
                          ? `✓ Applied ${outcome.boxesToApply} ${outcome.damageCategory.toUpperCase()}`
                          : `Apply ${outcome.boxesToApply} ${outcome.damageCategory.toUpperCase()} Boxes`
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

  container.querySelector('#btn-reset-cybercombat')?.addEventListener('click', () => {
    updateForm({ atkResult: null, defResult: null, soakResult: null, damageApplied: false });
  });

  container.querySelector('#cc-attacker')?.addEventListener('change', (e) => {
    const nextAtk = matrixEntities.find((m) => m.id === e.target.value);
    const prof = nextAtk ? getMatrixProfile(nextAtk) : null;
    updateForm({
      attackerId: e.target.value,
      damageCategory: prof?.isIC ? prof.damageCategory : 'persona',
      atkResult: null,
      defResult: null,
      soakResult: null,
      damageApplied: false
    });
  });

  container.querySelector('#cc-defender')?.addEventListener('change', (e) => updateForm({ defenderId: e.target.value, atkResult: null, defResult: null, soakResult: null, damageApplied: false }));
  container.querySelector('#cc-util-name')?.addEventListener('change', (e) => updateForm({ utilityName: sanitizeName(e.target.value, 'Utility') }));
  container.querySelector('#cc-dmg-code')?.addEventListener('change', (e) => updateForm({ damageCode: sanitizeDamageCode(e.target.value, '6M') }));
  container.querySelector('#cc-dmg-cat')?.addEventListener('change', (e) => updateForm({ damageCategory: e.target.value }));
  container.querySelector('#cc-atk-skill')?.addEventListener('change', (e) => updateForm({ attackSkill: clampInt(e.target.value, 1, 20, 1) }));
  container.querySelector('#cc-util-rating')?.addEventListener('change', (e) => updateForm({ utilityRating: clampInt(e.target.value, 1, 15, 1) }));
  container.querySelector('#cc-atk-pool')?.addEventListener('change', (e) => updateForm({ hackingPoolAtk: clampInt(e.target.value, 0, 30, 0) }));
  container.querySelector('#cc-soak-pool')?.addEventListener('change', (e) => updateForm({ defenderSoakPool: clampInt(e.target.value, 0, 30, 0) }));

  container.querySelector('#btn-roll-cyber-atk')?.addEventListener('click', async () => {
    const atkPool = atkProf.isIC
      ? 0
      : Math.min(maxAtkPool, Math.max(0, Number(container.querySelector('#cc-atk-pool')?.value) || 0));

    if (atkPool > 0) {
      await adjustCombatantPool(attacker.id, 'hacking', -atkPool);
    }

    const atkRes = await executeSR3Roll({
      diceCount: atkProf.isIC ? atkProf.rating : (Number(form.attackSkill) || 1) + atkPool,
      baseTn: atkTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${attacker.name} — ${form.utilityName} vs ${defender.name}`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    const defRes = await executeSR3Roll({
      diceCount: defDice,
      baseTn: defTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${defender.name} — Matrix Evasion`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    updateForm({
      hackingPoolAtk: atkPool,
      atkResult: atkRes,
      defResult: defRes,
      soakResult: null,
      damageApplied: false
    });
  });

  container.querySelector('#btn-roll-cyber-soak')?.addEventListener('click', async () => {
    const soakPool = outcome.allowHackingPool
      ? Math.min(availDefPool, Math.max(0, Number(container.querySelector('#cc-soak-pool')?.value) || 0))
      : 0;

    if (soakPool > 0) {
      await adjustCombatantPool(defender.id, 'hacking', -soakPool);
    }

    const soakRes = await executeSR3Roll({
      diceCount: outcome.baseResistanceDice + soakPool,
      baseTn: outcome.resistanceTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${defender.name} — Matrix Resistance (${outcome.stagedPower}${outcome.stagedLevel})`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    updateForm({
      defenderSoakPool: soakPool,
      soakResult: soakRes,
      damageApplied: false
    });
  });

  container.querySelector('#btn-apply-cyber-dmg')?.addEventListener('click', async () => {
    if (form.damageApplied || outcome.boxesToApply <= 0) return;
    const track =
      outcome.damageCategory === 'physical'
        ? 'physical'
        : outcome.damageCategory === 'stun'
          ? 'stun'
          : 'persona';

    await applyCrossPlaneDamage(defender.id, track, outcome.boxesToApply);
    updateForm({ damageApplied: true });
  });
}

export function renderMatrixTab(container, state) {
  if (!state.sceneReady) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Active Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Open or select a scene in Owlbear Rodeo to manage Matrix Hosts, Security Tallies, and Cybercombat.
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

  const matrixEntities = getMatrixEntities(visibleEntities);
  const potentialDeckers = visibleEntities.filter(
    (e) =>
      (e.type === ENTITY_TYPES.PC || e.type === ENTITY_TYPES.NPC) &&
      !e.linkedHostId &&
      e.astralState !== 'projecting'
  );

  const activeDecker =
    matrixEntities.find((m) => m.id === state.selectedDeckerId) ||
    matrixEntities.find((m) => m.type === ENTITY_TYPES.MATRIX && m.ownerId === state.playerId) ||
    matrixEntities.find((m) => m.type === ENTITY_TYPES.MATRIX) ||
    matrixEntities[0] ||
    null;

  if (!activeDecker) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Matrix Personas or IC in Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Add a Matrix Persona in the Roster tab, or spawn a linked Matrix Persona directly from a physical character below:
        </p>
        ${
          potentialDeckers.length > 0
            ? `
          <div style="display: flex; gap: 6px; margin-top: 10px;">
            <select class="form-control" id="jack-in-host-select">
              ${potentialDeckers
                .map(
                  (p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`
                )
                .join('')}
            </select>
            <button type="button" class="btn btn-primary" id="btn-jack-in-spawn">Jack In (Spawn Persona)</button>
          </div>
        `
            : ''
        }
      </div>
    `;

    container.querySelector('#btn-jack-in-spawn')?.addEventListener('click', async () => {
      const hostId = container.querySelector('#jack-in-host-select')?.value;
      if (!hostId) return;
      const spawned = await spawnPlanarManifestation(hostId, 'matrix');
      if (spawned) {
        setState({ selectedDeckerId: spawned.id });
      }
    });
    return;
  }

  const pools = computeDerivedStats(activeDecker).pools || {};
  const prof = getMatrixProfile(activeDecker);

  container.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 8px; flex-wrap: wrap;">
      <select class="form-control" id="matrix-decker-select" style="flex: 1; min-width: 150px;">
        ${matrixEntities
          .map(
            (m) =>
              `<option value="${escapeHtml(m.id)}" ${activeDecker.id === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`
          )
          .join('')}
      </select>
      ${
        potentialDeckers.length > 0
          ? `<button type="button" class="btn btn-sm" id="btn-jack-in-another" title="Spawn a linked Matrix Persona from a physical runner">+ Jack In</button>`
          : ''
      }
      <span class="badge" style="color: #38bdf8;">
        ${
          prof.isIC
            ? `${prof.icClass} IC • Rating ${prof.rating}`
            : `MPCP ${prof.mpcp} • Hack Pool: ${pools.hacking?.current ?? 0}/${pools.hacking?.max ?? 0}`
        }
      </span>
    </div>

    <div class="subtab-bar">
      <button type="button" class="subtab-btn ${state.matrixSubTab === MATRIX_SUBTABS.OPERATIONS ? 'active' : ''}" data-matrix-subtab="${MATRIX_SUBTABS.OPERATIONS}">
        Host &amp; Operations
      </button>
      <button type="button" class="subtab-btn ${state.matrixSubTab === MATRIX_SUBTABS.CYBERCOMBAT ? 'active' : ''}" data-matrix-subtab="${MATRIX_SUBTABS.CYBERCOMBAT}">
        Cybercombat &amp; IC
      </button>
    </div>

    <div id="matrix-subtab-content"></div>
  `;

  container.querySelector('#matrix-decker-select')?.addEventListener('change', (e) => {
    setState({ selectedDeckerId: e.target.value });
  });

  container.querySelector('#btn-jack-in-another')?.addEventListener('click', async () => {
    const candidate =
      potentialDeckers.find((p) => p.ownerId === state.playerId) || potentialDeckers[0];
    if (!candidate) return;
    const spawned = await spawnPlanarManifestation(candidate.id, 'matrix');
    if (spawned) {
      setState({ selectedDeckerId: spawned.id });
    }
  });

  container.querySelectorAll('[data-matrix-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setState({ matrixSubTab: btn.dataset.matrixSubtab });
    });
  });

  const subContent = container.querySelector('#matrix-subtab-content');
  if (state.matrixSubTab === MATRIX_SUBTABS.OPERATIONS) {
    renderOperationsSubTab(subContent, state, activeDecker, encounter.matrixHost, visibleEntities);
  } else {
    renderCybercombatSubTab(subContent, state, activeDecker, matrixEntities);
  }
}
