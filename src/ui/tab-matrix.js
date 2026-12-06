/**
 * Matrix / Host Operations panel (used in Combat -> Entity Ops).
 * Handles Matrix Host settings, Alert States, Security Tally, Jack In / Jack Out,
 * Persona Condition Monitor, Dump Shock resistance, and SR3 System Operations.
 * Cybercombat is unified under Combat -> Resolve Attack.
 */
import { escapeHtml } from 'https://sr3-owlbear-deck.onrender.com/src/ui/dom-utils.js';
import {
  ALERT_STATES,
  COMBAT_SUBTABS,
  ENTITY_TYPES,
  HOST_SECURITY_CODES,
  MATRIX_OPERATIONS,
  TABS
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import { clampInt, sanitizeName } from 'https://sr3-owlbear-deck.onrender.com/src/core/validators.js';
import {
  adjustCombatantPool,
  applyCrossPlaneDamage,
  canControlEntity,
  deleteEntity,
  executeSR3Roll,
  getAllSceneEntities,
  getEncounterState,
  notifyError,
  patchEntity,
  spawnPlanarManifestation,
  updateCombatSession,
  updateMatrixHost
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import {
  calculateSecurityTallyGain,
  calculateSystemOperation,
  getMatrixProfile
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/matrix.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';

function getMatrixEntities(entities) {
  return entities.filter((e) => e.type === ENTITY_TYPES.MATRIX || e.type === ENTITY_TYPES.IC);
}

export function renderMatrixTab(container, state) {
  if (!state.sceneReady) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Active Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">Open a scene in Owlbear Rodeo to manage Matrix Host operations.</p>
      </div>
    `;
    return;
  }

  const isGM = state.playerRole === 'GM';
  const encounter = getEncounterState(state);
  const host = encounter.matrixHost;
  const allEntities = getAllSceneEntities(state);
  const visibleEntities = isGM
    ? allEntities
    : allEntities.filter((e) => Boolean(e.isVisible) || (e.ownerId && e.ownerId === state.playerId));

  const matrixEntities = getMatrixEntities(visibleEntities);
  const physicalCandidates = visibleEntities.filter(
    (e) => (e.type === ENTITY_TYPES.PC || e.type === ENTITY_TYPES.NPC) && e.astralState !== 'projecting' && !e.linkedHostId
  );

  const activeEntity =
    matrixEntities.find((e) => e.id === state.selectedDeckerId) ||
    matrixEntities.find((e) => e.type === ENTITY_TYPES.MATRIX && e.ownerId === state.playerId) ||
    matrixEntities.find((e) => e.type === ENTITY_TYPES.MATRIX) ||
    matrixEntities[0] ||
    null;

  if (!activeEntity) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Matrix Personas in Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px; margin-bottom: 8px;">
          Spawn a linked Matrix Persona from a physical runner or add a Matrix Persona in the Roster tab.
        </p>
        ${
          physicalCandidates.length > 0
            ? `
          <div style="display: flex; gap: 6px;">
            <select class="form-control" id="mat-jackin-host">
              ${physicalCandidates.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-sm btn-primary" id="btn-mat-quick-jackin">Jack In (Node)</button>
          </div>
        `
            : ''
        }
      </div>
    `;
    container.querySelector('#btn-mat-quick-jackin')?.addEventListener('click', async () => {
      const hostId = container.querySelector('#mat-jackin-host')?.value;
      if (!hostId) return;
      const spawned = await spawnPlanarManifestation(hostId, 'matrix');
      if (spawned) setState({ selectedDeckerId: spawned.id });
    });
    return;
  }

  const canControl = canControlEntity(state, activeEntity);
  const prof = getMatrixProfile(activeEntity);
  const pools = computeDerivedStats(activeEntity).pools || {};
  const availHack = Number(pools.hacking?.current) || 0;
  const form = state.matrixOpForm;
  const linkedBody = activeEntity.linkedHostId ? allEntities.find((e) => e.id === activeEntity.linkedHostId) : null;
  const personaBoxes = Number(activeEntity.condition?.persona) || 0;
  const opCalc = calculateSystemOperation(activeEntity, host, form);
  const maxHackSpend = Math.min(opCalc.effectiveSkill, availHack);
  const clampedHack = Math.min(maxHackSpend, Math.max(0, Number(form.hackingPoolSpend) || 0));
  const opProgs = Array.isArray(activeEntity.programs)
    ? activeEntity.programs.filter((p) => p && p.active !== false && p.category === 'operational')
    : [];

  const updateOpForm = (patch) => {
    setState({ matrixOpForm: { ...state.matrixOpForm, ...patch } });
  };

  container.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 8px; flex-wrap: wrap;">
      <select class="form-control" id="mat-entity-select" style="flex: 1;">
        ${matrixEntities.map((m) => `<option value="${escapeHtml(m.id)}" ${activeEntity.id === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('')}
      </select>
      <button type="button" class="btn btn-sm btn-primary" id="btn-mat-open-combat">Resolve Cybercombat ▶</button>
      ${
        linkedBody && canControl
          ? `<button type="button" class="btn btn-sm btn-danger" id="btn-mat-jackout">Jack Out</button>`
          : ''
      }
    </div>

    ${
      !prof.isIC
        ? `
      <div class="stat-grid" style="margin-bottom: 8px;">
        <div class="stat-box"><div class="stat-label">MPCP</div><div class="stat-val">${prof.mpcp}</div></div>
        <div class="stat-box"><div class="stat-label">BOD</div><div class="stat-val">${prof.bod}</div></div>
        <div class="stat-box"><div class="stat-label">EVA</div><div class="stat-val">${prof.evasion}</div></div>
        <div class="stat-box"><div class="stat-label">MSK</div><div class="stat-val">${prof.masking}</div></div>
        <div class="stat-box"><div class="stat-label">DF</div><div class="stat-val" style="color: var(--accent-primary);">${prof.detectionFactor}</div></div>
        <div class="stat-box"><div class="stat-label">HACK</div><div class="stat-val">${availHack}/${pools.hacking?.max ?? 0}</div></div>
      </div>

      <div class="status-card" style="margin-bottom: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
          <strong style="font-size: 11px; color: #38bdf8;">PERSONA ICON MONITOR (${personaBoxes}/10)</strong>
          ${
            personaBoxes >= 10 && canControl
              ? `<button type="button" class="btn btn-sm btn-danger" id="btn-dump-shock" ${state.dicePending ? 'disabled' : ''}>Resist Dump Shock (${prof.willpower}D6 vs TN ${host.securityRating})</button>`
              : `<span class="badge">Hardening ${prof.hardening}${prof.armorUtility ? ` + Armor ${prof.armorUtility}` : ''}</span>`
          }
        </div>
        <div class="cm-boxes">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
            .map((n) => {
              const tag = n === 1 ? '+1' : n === 3 ? '+2' : n === 6 ? '+3' : n === 10 ? 'DS' : '';
              return `<button type="button" class="cm-box ${n <= personaBoxes ? 'filled-phys' : ''}" data-persona-box="${n}" ${!canControl ? 'disabled' : ''}>${tag}</button>`;
            })
            .join('')}
        </div>
      </div>
    `
        : ''
    }

    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
        <strong style="font-size: 11px; color: var(--accent-primary);">ACTIVE MATRIX HOST</strong>
        <span class="badge" style="color: ${host.securityTally >= host.sheafThreshold ? 'var(--accent-secondary)' : 'var(--accent-amber)'};">
          Tally: ${host.securityTally} / ${host.sheafThreshold}
        </span>
      </div>
      <div class="form-row">
        <div class="form-group" style="flex: 2;">
          <label>Host Name</label>
          <input type="text" class="form-control" id="host-name" value="${escapeHtml(host.name)}" ${!isGM ? 'disabled' : ''} />
        </div>
        <div class="form-group">
          <label>Sec Code</label>
          <select class="form-control" id="host-code" ${!isGM ? 'disabled' : ''}>
            ${HOST_SECURITY_CODES.map((c) => `<option value="${c}" ${host.securityCode === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="max-width: 68px;">
          <label>Sec Rtg</label>
          <input type="number" min="1" max="15" class="form-control" id="host-sec-rtg" value="${host.securityRating}" ${!isGM ? 'disabled' : ''} />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Access</label><input type="number" min="1" max="15" class="form-control" id="host-access" value="${host.access}" ${!isGM ? 'disabled' : ''} /></div>
        <div class="form-group"><label>Control</label><input type="number" min="1" max="15" class="form-control" id="host-control" value="${host.control}" ${!isGM ? 'disabled' : ''} /></div>
        <div class="form-group"><label>Index</label><input type="number" min="1" max="15" class="form-control" id="host-index" value="${host.index}" ${!isGM ? 'disabled' : ''} /></div>
        <div class="form-group"><label>Files</label><input type="number" min="1" max="15" class="form-control" id="host-files" value="${host.files}" ${!isGM ? 'disabled' : ''} /></div>
        <div class="form-group"><label>Slave</label><input type="number" min="1" max="15" class="form-control" id="host-slave" value="${host.slave}" ${!isGM ? 'disabled' : ''} /></div>
      </div>
      <div class="form-row" style="margin-bottom: 0;">
        <div class="form-group" style="flex: 2; margin-bottom: 0;">
          <label>Alert State</label>
          <select class="form-control" id="host-alert" ${!isGM ? 'disabled' : ''}>
            ${ALERT_STATES.map((a) => `<option value="${a.id}" ${host.alertState === a.id ? 'selected' : ''}>${a.label}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="margin-bottom: 0;">
          <label>Security Tally</label>
          <input type="number" min="0" max="100" class="form-control" id="host-tally" value="${host.securityTally}" />
        </div>
        <div class="form-group" style="margin-bottom: 0;">
          <label>Sheaf Trigger</label>
          <input type="number" min="1" max="50" class="form-control" id="host-sheaf" value="${host.sheafThreshold}" ${!isGM ? 'disabled' : ''} />
        </div>
      </div>
    </div>

    ${
      !prof.isIC
        ? `
      <div class="status-card">
        <strong style="font-size: 11px; color: #38bdf8; display: block; margin-bottom: 8px;">SYSTEM OPERATION TEST (SR3 p. 213)</strong>
        <div class="form-row">
          <div class="form-group" style="flex: 2;">
            <label>Operation</label>
            <select class="form-control" id="mat-op-id">
              ${MATRIX_OPERATIONS.map((o) => `<option value="${o.id}" ${form.operationId === o.id ? 'selected' : ''}>${o.label} (${o.subsystem.toUpperCase()})</option>`).join('')}
            </select>
          </div>
          ${
            opProgs.length > 0
              ? `
            <div class="form-group">
              <label>Saved Utility</label>
              <select class="form-control" id="mat-op-prog">
                <option value="">-- Manual --</option>
                ${opProgs.map((p) => `<option value="${p.rating}">${escapeHtml(p.name)} (R${p.rating})</option>`).join('')}
              </select>
            </div>
          `
              : ''
          }
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Computer Skill</label>
            <input type="number" min="1" max="20" class="form-control" id="mat-op-skill" value="${form.computerSkill}" />
          </div>
          <div class="form-group">
            <label>Utility Rating (Caps Skill)</label>
            <input type="number" min="0" max="15" class="form-control" id="mat-op-util" value="${form.utilityRating}" />
          </div>
          <div class="form-group">
            <label>Hack Pool (Max ${maxHackSpend})</label>
            <input type="number" min="0" max="${maxHackSpend}" class="form-control" id="mat-op-pool" value="${clampedHack}" />
          </div>
        </div>
        <button type="button" class="btn btn-primary" id="btn-roll-mat-op" style="width: 100%;" ${state.dicePending || !canControl ? 'disabled' : ''}>
          EXECUTE OPERATION (${opCalc.effectiveSkill + clampedHack}D6 vs TN ${opCalc.effectiveTn} | Host ${opCalc.hostRollDice}D6 vs DF ${opCalc.hostTn})
        </button>
        ${
          form.deckerResult && form.hostResult
            ? `
          <div style="margin-top: 8px; padding: 6px 8px; border-radius: 4px; background: var(--bg-input); border: 1px solid var(--border-color); font-size: 11px;">
            <div><strong>Decker:</strong> [${form.deckerResult.dice.join(', ')}] (${form.deckerResult.successes} succ) vs <strong>Host:</strong> [${form.hostResult.dice.join(', ')}] (${form.hostResult.successes} succ)</div>
            <div style="margin-top: 4px; color: ${form.tallyAdded > 0 ? 'var(--accent-amber)' : 'var(--accent-green)'};">
              ${form.tallyAdded > 0 ? `Security Tally increased by +${form.tallyAdded}` : 'Operation clean (+0 Security Tally)'}
            </div>
          </div>
        `
            : ''
        }
      </div>
    `
        : ''
    }
  `;

  container.querySelector('#mat-entity-select')?.addEventListener('change', (e) => setState({ selectedDeckerId: e.target.value }));
  container.querySelector('#btn-mat-open-combat')?.addEventListener('click', async () => {
    setState({ activeTab: TABS.COMBAT, combatSubTab: COMBAT_SUBTABS.RESOLVER });
    await updateCombatSession({
      ...state.combatResolver,
      attackerId: activeEntity.id,
      attackSource: 'matrix_cyber',
      attackerPoolDice: 0,
      defenderPoolDice: 0,
      soakPoolDice: 0,
      attackResult: null,
      defenseResult: null,
      soakResult: null,
      damageApplied: false
    });
  });

  container.querySelector('#btn-mat-jackout')?.addEventListener('click', async () => {
    if (!linkedBody) return;
    await patchEntity(linkedBody.id, { inInitiative: true });
    await deleteEntity(activeEntity.id);
    setState({ selectedDeckerId: '' });
  });

  container.querySelectorAll('[data-persona-box]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const val = clampInt(btn.dataset.personaBox, 1, 10, 1);
      const next = personaBoxes === val ? val - 1 : val;
      await patchEntity(activeEntity.id, (curr) => ({
        ...curr,
        condition: { ...(curr.condition || {}), persona: next }
      }));
    });
  });

  container.querySelector('#btn-dump-shock')?.addEventListener('click', async () => {
    try {
      const dsRes = await executeSR3Roll({
        diceCount: prof.willpower,
        baseTn: Math.max(2, Number(host.securityRating) || 4),
        tnModifier: 0,
        testType: 'success',
        ruleOfSix: true,
        label: `${activeEntity.name} — Resist Dump Shock (Serious Stun)`,
        rollTarget: state.diceForm?.rollTarget || 'everyone'
      });
      const stageDown = Math.floor((dsRes.successes || 0) / 2);
      const boxes = [0, 1, 3, 6][Math.max(0, 3 - stageDown)] || 0;
      if (boxes > 0) {
        await applyCrossPlaneDamage(activeEntity.id, 'stun', boxes);
      }
      if (linkedBody) {
        await patchEntity(linkedBody.id, { inInitiative: true });
        await deleteEntity(activeEntity.id);
        setState({ selectedDeckerId: '' });
      }
    } catch (err) {
      await notifyError(err, 'Dump Shock roll failed.');
    }
  });

  // Host editors
  container.querySelector('#host-name')?.addEventListener('change', (e) => updateMatrixHost({ name: sanitizeName(e.target.value, 'Host') }));
  container.querySelector('#host-code')?.addEventListener('change', (e) => updateMatrixHost({ securityCode: e.target.value }));
  container.querySelector('#host-sec-rtg')?.addEventListener('change', (e) => updateMatrixHost({ securityRating: clampInt(e.target.value, 1, 15, 6) }));
  container.querySelector('#host-access')?.addEventListener('change', (e) => updateMatrixHost({ access: clampInt(e.target.value, 1, 15, 6) }));
  container.querySelector('#host-control')?.addEventListener('change', (e) => updateMatrixHost({ control: clampInt(e.target.value, 1, 15, 7) }));
  container.querySelector('#host-index')?.addEventListener('change', (e) => updateMatrixHost({ index: clampInt(e.target.value, 1, 15, 5) }));
  container.querySelector('#host-files')?.addEventListener('change', (e) => updateMatrixHost({ files: clampInt(e.target.value, 1, 15, 6) }));
  container.querySelector('#host-slave')?.addEventListener('change', (e) => updateMatrixHost({ slave: clampInt(e.target.value, 1, 15, 6) }));
  container.querySelector('#host-alert')?.addEventListener('change', (e) => updateMatrixHost({ alertState: e.target.value }));
  container.querySelector('#host-tally')?.addEventListener('change', (e) => updateMatrixHost({ securityTally: clampInt(e.target.value, 0, 100, 0) }));
  container.querySelector('#host-sheaf')?.addEventListener('change', (e) => updateMatrixHost({ sheafThreshold: clampInt(e.target.value, 1, 50, 12) }));

  // System op editors
  container.querySelector('#mat-op-id')?.addEventListener('change', (e) => updateOpForm({ operationId: e.target.value }));
  container.querySelector('#mat-op-prog')?.addEventListener('change', (e) => {
    const r = clampInt(e.target.value, 0, 15, 0);
    if (r > 0) updateOpForm({ utilityRating: r });
  });
  container.querySelector('#mat-op-skill')?.addEventListener('change', (e) => updateOpForm({ computerSkill: clampInt(e.target.value, 1, 20, 6) }));
  container.querySelector('#mat-op-util')?.addEventListener('change', (e) => updateOpForm({ utilityRating: clampInt(e.target.value, 0, 15, 5) }));
  container.querySelector('#mat-op-pool')?.addEventListener('change', (e) => updateOpForm({ hackingPoolSpend: clampInt(e.target.value, 0, maxHackSpend, 0) }));

  container.querySelector('#btn-roll-mat-op')?.addEventListener('click', async () => {
    try {
      if (clampedHack > 0) await adjustCombatantPool(activeEntity.id, 'hacking', -clampedHack);
      const deckerRes = await executeSR3Roll({
        diceCount: opCalc.effectiveSkill + clampedHack,
        baseTn: opCalc.effectiveTn,
        tnModifier: 0,
        testType: 'success',
        ruleOfSix: true,
        label: `${activeEntity.name} — ${opCalc.operation.label}`,
        rollTarget: state.diceForm?.rollTarget || 'everyone'
      });
      const hostRes = await executeSR3Roll({
        diceCount: opCalc.hostRollDice,
        baseTn: opCalc.hostTn,
        tnModifier: 0,
        testType: 'success',
        ruleOfSix: true,
        label: `${host.name} — Security Check vs ${activeEntity.name}`,
        rollTarget: state.diceForm?.rollTarget || 'everyone'
      });
      const gain = calculateSecurityTallyGain(opCalc.operation, deckerRes.successes, hostRes.successes);
      if (gain > 0) {
        await updateMatrixHost({ securityTally: (Number(host.securityTally) || 0) + gain });
      }
      updateOpForm({ hackingPoolSpend: 0, deckerResult: deckerRes, hostResult: hostRes, tallyAdded: gain });
    } catch (err) {
      await notifyError(err, 'Matrix operation failed.');
    }
  });
}
