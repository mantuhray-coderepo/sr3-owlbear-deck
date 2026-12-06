import { clampInt, sanitizeDamageCode, sanitizeName } from 'https://sr3-owlbear-deck.onrender.com/src/core/validators.js';
/**
 * Astral & Magic tab UI: Sorcery & Drain, Conjuring & Spirits (with 1-click spawn),
 * and Astral Space (with Project Astral Form / Return to Body and Astral Combat).
 */
import { escapeHtml } from 'https://sr3-owlbear-deck.onrender.com/src/ui/dom-utils.js';
import {
  ASTRAL_SUBTABS,
  DRAIN_LEVELS,
  ENTITY_TYPES,
  SPELL_CATEGORIES,
  SPIRIT_TYPES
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
  saveEntity,
  spawnPlanarManifestation
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import {
  calculateAstralDamage,
  calculateConjuringDrainOutcome,
  calculateConjuringParameters,
  calculateSpellDrainOutcome,
  calculateSpellcastingParameters,
  getAstralProfile
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/magic.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';
import { createDefaultEntity } from 'https://sr3-owlbear-deck.onrender.com/src/integrations/encounter-io.js';
import {
  VFX_ELEMENT_OPTIONS,
  VFX_STYLE_OPTIONS,
  attachSustainedSpellAura,
  clearCasterSustainedAuras,
  triggerSorceryCastVfx
} from 'https://sr3-owlbear-deck.onrender.com/src/integrations/spellcast-fx.js';


function getMagicianEntities(entities) {
  return entities.filter(
    (e) =>
      (Number(e.attributes?.magic) || 0) > 0 ||
      e.type === ENTITY_TYPES.CRITTER
  );
}

function renderSorcerySubTab(container, state, caster, allEntities, encounter) {
  const form = state.sorceryForm;
  const vfxEnabled = encounter.displayConfig?.enableSpellcastFx !== false;
  const casterPools = computeDerivedStats(caster).pools || {};
  const availSpellPool = Number(casterPools.spell?.current) || 0;
  const maxCastPool = Math.min(Number(form.sorcerySkill) || 0, availSpellPool);
  const clampedCastPool = Math.min(maxCastPool, Math.max(0, Number(form.spellPoolCast) || 0));

  const target =
    allEntities.find((e) => e.id === form.targetId) ||
    allEntities.find((e) => e.id !== caster.id) ||
    caster;

  const spellParams = calculateSpellcastingParameters(
    caster,
    target,
    { ...form, spellPoolCast: clampedCastPool },
    encounter.environment,
    allEntities
  );

  const castSuccesses = form.castResult?.successes || 0;
  const defSuccesses = form.defenseResult?.successes || 0;
  const netSpellSuccesses = Math.max(0, castSuccesses - defSuccesses);

  const clampedDrainPool = Math.min(availSpellPool, Math.max(0, Number(form.spellPoolDrain) || 0));
  const casterWil = Number(caster.attributes?.willpower) || 1;
  const drainOutcome = calculateSpellDrainOutcome(
    caster,
    spellParams,
    form.drainResult?.successes || 0,
    encounter.environment,
    allEntities
  );

  const updateForm = (patch) => {
    setState({
      sorceryForm: {
        ...state.sorceryForm,
        targetId: target.id,
        ...patch
      }
    });
  };

  container.innerHTML = `
    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-purple);">1. SPELLCASTING &amp; FORCE</strong>
        <button type="button" class="btn btn-sm" id="btn-reset-sorcery">Reset</button>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Spell Name</label>
          <input type="text" class="form-control" id="sorc-spell-name" value="${escapeHtml(form.spellName)}" />
        </div>
        <div class="form-group">
          <label>Category</label>
          <select class="form-control" id="sorc-category">
            ${SPELL_CATEGORIES.map(
              (c) => `<option value="${c.id}" ${form.category === c.id ? 'selected' : ''}>${c.label}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Mana / Physical</label>
          <select class="form-control" id="sorc-type">
            <option value="mana" ${form.spellType === 'mana' ? 'selected' : ''}>Mana</option>
            <option value="physical" ${form.spellType === 'physical' ? 'selected' : ''}>Physical</option>
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Spell Force (Mag: ${caster.attributes?.magic || 0})</label>
          <input type="number" min="1" max="12" class="form-control" id="sorc-force" value="${form.force}" />
        </div>
        <div class="form-group">
          <label>Sorcery Skill</label>
          <input type="number" min="1" max="20" class="form-control" id="sorc-skill" value="${form.sorcerySkill}" />
        </div>
        <div class="form-group">
          <label>Focus Bonus (+Dice)</label>
          <input type="number" min="0" max="12" class="form-control" id="sorc-focus" value="${form.focusBonus}" />
        </div>
        <div class="form-group">
          <label>Spell Pool (Max ${maxCastPool})</label>
          <input type="number" min="0" max="${maxCastPool}" class="form-control" id="sorc-pool-cast" value="${clampedCastPool}" />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Base TN Rule</label>
          <select class="form-control" id="sorc-tn-mode">
            <option value="target_attr" ${form.baseTnMode === 'target_attr' ? 'selected' : ''}>Target Attribute (WIL / BOD)</option>
            <option value="fixed_4" ${form.baseTnMode === 'fixed_4' ? 'selected' : ''}>Fixed TN (e.g. 4)</option>
            <option value="object_res" ${form.baseTnMode === 'object_res' ? 'selected' : ''}>Object Resistance</option>
          </select>
        </div>
        <div class="form-group">
          <label>Target Token (TN &amp; VFX)</label>
          <select class="form-control" id="sorc-target">
            ${allEntities
              .map(
                (e) =>
                  `<option value="${escapeHtml(e.id)}" ${target.id === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`
              )
              .join('')}
          </select>
        </div>
        ${
          form.baseTnMode !== 'target_attr'
            ? `
          <div class="form-group">
            <label>Base TN Value</label>
            <input type="number" min="2" max="20" class="form-control" id="sorc-fixed-tn" value="${form.fixedTn}" />
          </div>
        `
            : ''
        }
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Base Drain Level</label>
          <select class="form-control" id="sorc-drain-level">
            ${['L', 'M', 'S', 'D']
              .map(
                (lvl) => `<option value="${lvl}" ${form.drainLevel === lvl ? 'selected' : ''}>${lvl}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Drain TN Mod (+/-)</label>
          <input type="number" min="-4" max="6" class="form-control" id="sorc-drain-mod" value="${form.drainTnMod}" title="e.g. +2 for Elemental Manipulations, -1 for Fetish/Exclusive" />
        </div>
        <div class="form-group">
          <label>Target Spell Defense</label>
          <input type="number" min="0" max="20" class="form-control" id="sorc-spell-def" value="${form.spellDefenseDice}" />
        </div>
      </div>

      ${
        vfxEnabled
          ? `
        <div class="form-row">
          <div class="form-group">
            <label>Spellcast FX Element</label>
            <select class="form-control" id="sorc-vfx-element">
              ${VFX_ELEMENT_OPTIONS.map(
                (el) => `<option value="${el.id}" ${(form.vfxElement || 'auto') === el.id ? 'selected' : ''}>${el.label}</option>`
              ).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Spellcast FX Style</label>
            <select class="form-control" id="sorc-vfx-style">
              ${VFX_STYLE_OPTIONS.map(
                (st) => `<option value="${st.id}" ${(form.vfxStyle || 'auto') === st.id ? 'selected' : ''}>${st.label}</option>`
              ).join('')}
            </select>
          </div>
        </div>
      `
          : ''
      }

      <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px;">
        <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer;">
          <input type="checkbox" id="sorc-sustained-chk" ${form.sustained ? 'checked' : ''} />
          Sustained Spell (Attaches Lasting Aura + Adds +2 TN / -2 Init on Hit)
        </label>
        ${
          (Number(caster.sustainedSpells) || 0) > 0
            ? `<button type="button" class="btn btn-sm btn-danger" id="btn-clear-auras" title="Clear sustained spells and remove lasting Spellcast FX auras">Clear Auras (${caster.sustainedSpells})</button>`
            : ''
        }
      </div>

      <div style="background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; padding: 6px 8px; margin-bottom: 8px; font-size: 11px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
          <span><strong>Casting TN:</strong> <span style="color: var(--accent-primary); font-family: var(--font-mono); font-size: 13px;">${spellParams.effectiveTn}</span></span>
          <span>
            <strong>Base Drain:</strong>
            <span style="color: ${spellParams.isPhysicalDrain ? 'var(--accent-secondary)' : 'var(--accent-amber)'}; font-family: var(--font-mono); font-size: 13px;">
              ${spellParams.drainTn}${spellParams.baseLevel} (${spellParams.isPhysicalDrain ? 'PHYSICAL' : 'STUN'})
            </span>
          </span>
        </div>
        <div style="color: var(--text-muted); font-family: var(--font-mono); font-size: 10px;">
          ${spellParams.breakdown.join(' • ')}
        </div>
      </div>

      <button type="button" class="btn btn-primary" id="btn-cast-spell" style="width: 100%;" ${state.dicePending ? 'disabled' : ''}>
        CAST ${escapeHtml(form.spellName.toUpperCase())} (${spellParams.totalCastDice}D6 vs TN ${spellParams.effectiveTn})
      </button>

      ${
        form.castResult
          ? `
        <div style="margin-top: 8px; padding: 6px 8px; border-radius: 4px; background: rgba(168, 85, 247, 0.12); border: 1px solid var(--accent-purple); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
          <span style="font-size: 12px;">
            <strong>Cast Roll:</strong> [${form.castResult.dice.join(', ')}]
          </span>
          <span class="badge" style="color: ${form.castResult.successes > 0 ? 'var(--accent-green)' : 'var(--accent-secondary)'};">
            ${form.castResult.isGlitch ? 'CRITICAL GLITCH!' : `${netSpellSuccesses} NET SUCCESS${netSpellSuccesses === 1 ? '' : 'ES'}`}
          </span>
        </div>
      `
          : ''
      }
    </div>

    <div class="status-card">
      <strong style="font-size: 11px; letter-spacing: 0.04em; color: ${spellParams.isPhysicalDrain ? 'var(--accent-secondary)' : 'var(--accent-amber)'}; display: block; margin-bottom: 8px;">
        2. DRAIN RESISTANCE (${spellParams.isPhysicalDrain ? 'PHYSICAL DRAIN — FORCE > MAGIC' : 'STUN DRAIN'})
      </strong>

      <div class="form-row">
        <div class="form-group">
          <label>Willpower Dice</label>
          <input type="text" class="form-control" value="${casterWil}D6" disabled />
        </div>
        <div class="form-group">
          <label>Spell Pool for Drain (Avail: ${availSpellPool})</label>
          <input type="number" min="0" max="${availSpellPool}" class="form-control" id="sorc-pool-drain" value="${clampedDrainPool}" />
        </div>
        <div class="form-group">
          <label>Drain TN</label>
          <input type="text" class="form-control" value="TN ${drainOutcome.effectiveDrainTn}" disabled />
        </div>
      </div>

      <button type="button" class="btn btn-primary" id="btn-roll-spell-drain" style="width: 100%;" ${state.dicePending ? 'disabled' : ''}>
        ROLL DRAIN RESISTANCE (${casterWil + clampedDrainPool}D6 vs TN ${drainOutcome.effectiveDrainTn})
      </button>

      ${
        form.drainResult
          ? `
        <div style="margin-top: 8px; padding: 8px; border-radius: 4px; background: var(--bg-input); border: 1px solid var(--border-color);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <span style="font-size: 12px;">
              <strong>Drain Roll:</strong> [${form.drainResult.dice.join(', ')}] (${form.drainResult.successes} succ)
            </span>
            <span class="badge" style="color: ${drainOutcome.boxesToApply > 0 ? 'var(--accent-secondary)' : 'var(--accent-green)'};">
              ${drainOutcome.finalLevelLabel} (${drainOutcome.drainTrack.toUpperCase()})
            </span>
          </div>

          <div style="display: flex; gap: 6px;">
            ${
              drainOutcome.boxesToApply > 0
                ? `
              <button type="button" class="btn btn-danger" id="btn-apply-spell-drain" style="flex: 1;" ${form.drainApplied ? 'disabled' : ''}>
                ${
                  form.drainApplied
                    ? `✓ APPLIED ${drainOutcome.boxesToApply} ${drainOutcome.drainTrack.toUpperCase()} BOXES`
                    : `APPLY ${drainOutcome.boxesToApply} ${drainOutcome.drainTrack.toUpperCase()} DRAIN`
                }
              </button>
            `
                : `<span style="font-size: 11px; color: var(--accent-green); align-self: center; flex: 1;">All Drain resisted!</span>`
            }
            <button type="button" class="btn btn-sm" id="btn-add-sustained" title="Increment Sustained Spells (+2 TN / -2 Init) & Attach Aura">
              +1 Sustained &amp; Aura
            </button>
          </div>
        </div>
      `
          : ''
      }
    </div>
  `;

  container.querySelector('#btn-reset-sorcery')?.addEventListener('click', () => {
    updateForm({
      castResult: null,
      defenseResult: null,
      drainResult: null,
      drainApplied: false
    });
  });

  container.querySelector('#sorc-spell-name')?.addEventListener('change', (e) => updateForm({ spellName: sanitizeName(e.target.value, 'Spell') }));
  container.querySelector('#sorc-category')?.addEventListener('change', (e) => updateForm({ category: e.target.value }));
  container.querySelector('#sorc-type')?.addEventListener('change', (e) => updateForm({ spellType: e.target.value }));
  container.querySelector('#sorc-force')?.addEventListener('change', (e) => updateForm({ force: clampInt(e.target.value, 1, 12, 1) }));
  container.querySelector('#sorc-skill')?.addEventListener('change', (e) => updateForm({ sorcerySkill: clampInt(e.target.value, 1, 20, 1) }));
  container.querySelector('#sorc-focus')?.addEventListener('change', (e) => updateForm({ focusBonus: clampInt(e.target.value, 0, 12, 0) }));
  container.querySelector('#sorc-pool-cast')?.addEventListener('change', (e) => updateForm({ spellPoolCast: clampInt(e.target.value, 0, 30, 0) }));
  container.querySelector('#sorc-tn-mode')?.addEventListener('change', (e) => updateForm({ baseTnMode: e.target.value }));
  container.querySelector('#sorc-target')?.addEventListener('change', (e) => updateForm({ targetId: e.target.value }));
  container.querySelector('#sorc-fixed-tn')?.addEventListener('change', (e) => updateForm({ fixedTn: clampInt(e.target.value, 2, 20, 4) }));
  container.querySelector('#sorc-drain-level')?.addEventListener('change', (e) => updateForm({ drainLevel: e.target.value }));
  container.querySelector('#sorc-drain-mod')?.addEventListener('change', (e) => updateForm({ drainTnMod: clampInt(e.target.value, -4, 6, 0) }));
  container.querySelector('#sorc-spell-def')?.addEventListener('change', (e) => updateForm({ spellDefenseDice: clampInt(e.target.value, 0, 20, 0) }));
  container.querySelector('#sorc-pool-drain')?.addEventListener('change', (e) => updateForm({ spellPoolDrain: clampInt(e.target.value, 0, 30, 0) }));
  container.querySelector('#sorc-vfx-element')?.addEventListener('change', (e) => updateForm({ vfxElement: e.target.value }));
  container.querySelector('#sorc-vfx-style')?.addEventListener('change', (e) => updateForm({ vfxStyle: e.target.value }));
  container.querySelector('#sorc-sustained-chk')?.addEventListener('change', (e) => updateForm({ sustained: e.target.checked }));

  container.querySelector('#btn-clear-auras')?.addEventListener('click', async () => {
    await patchEntity(caster.id, { sustainedSpells: 0 });
    await clearCasterSustainedAuras(caster.id);
  });

  container.querySelector('#btn-cast-spell')?.addEventListener('click', async () => {
    const pool = Math.min(maxCastPool, Math.max(0, Number(container.querySelector('#sorc-pool-cast')?.value) || 0));
    const isSustained = Boolean(container.querySelector('#sorc-sustained-chk')?.checked);
    const vfxElement = container.querySelector('#sorc-vfx-element')?.value || form.vfxElement || 'auto';
    const vfxStyle = container.querySelector('#sorc-vfx-style')?.value || form.vfxStyle || 'auto';

    if (pool > 0) {
      await adjustCombatantPool(caster.id, 'spell', -pool);
    }

    const castRes = await executeSR3Roll({
      diceCount: (Number(form.sorcerySkill) || 1) + (Number(form.focusBonus) || 0) + pool,
      baseTn: spellParams.effectiveTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${caster.name} — Cast ${form.spellName} (F${spellParams.force})`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    let defRes = null;
    const spellDef = clampInt(container.querySelector('#sorc-spell-def')?.value, 0, 20, 0);
    if (spellDef > 0 && castRes.successes > 0) {
      defRes = await executeSR3Roll({
        diceCount: spellDef,
        baseTn: spellParams.force,
        tnModifier: 0,
        testType: 'success',
        ruleOfSix: true,
        label: `${target.name} — Spell Defense vs ${form.spellName}`,
        rollTarget: state.diceForm?.rollTarget || 'everyone'
      });
    }

    const netSucc = Math.max(0, castRes.successes - (defRes?.successes || 0));

    await triggerSorceryCastVfx({
      caster,
      target,
      spellName: form.spellName,
      category: form.category,
      spellType: form.spellType,
      force: spellParams.force,
      elementOverride: vfxElement,
      styleOverride: vfxStyle,
      enabled: vfxEnabled
    });

    if (isSustained && netSucc > 0) {
      await patchEntity(caster.id, (curr) => ({
        ...curr,
        sustainedSpells: (Number(curr.sustainedSpells) || 0) + 1
      }));
      await attachSustainedSpellAura({
        caster,
        target,
        spellName: form.spellName,
        category: form.category,
        spellType: form.spellType,
        force: spellParams.force,
        elementOverride: vfxElement,
        enabled: vfxEnabled
      });
    }

    updateForm({
      spellPoolCast: 0,
      spellDefenseDice: spellDef,
      sustained: isSustained,
      vfxElement,
      vfxStyle,
      castResult: castRes,
      defenseResult: defRes,
      drainResult: null,
      drainApplied: false
    });
  });

  container.querySelector('#btn-roll-spell-drain')?.addEventListener('click', async () => {
    const latestAvail = Number(computeDerivedStats(caster).pools?.spell?.current) || 0;
    const drainPool = Math.min(latestAvail, Math.max(0, Number(container.querySelector('#sorc-pool-drain')?.value) || 0));
    if (drainPool > 0) {
      await adjustCombatantPool(caster.id, 'spell', -drainPool);
    }

    const drainRes = await executeSR3Roll({
      diceCount: casterWil + drainPool,
      baseTn: drainOutcome.effectiveDrainTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${caster.name} — Drain Resistance (${spellParams.drainTn}${spellParams.baseLevel})`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    updateForm({
      spellPoolDrain: 0,
      drainResult: drainRes,
      drainApplied: false
    });
  });

  container.querySelector('#btn-apply-spell-drain')?.addEventListener('click', async () => {
    if (form.drainApplied || drainOutcome.boxesToApply <= 0) return;
    await applyCrossPlaneDamage(caster.id, drainOutcome.drainTrack, drainOutcome.boxesToApply);
    updateForm({ drainApplied: true });
  });

  container.querySelector('#btn-add-sustained')?.addEventListener('click', async () => {
    await patchEntity(caster.id, (curr) => ({
      ...curr,
      sustainedSpells: (Number(curr.sustainedSpells) || 0) + 1
    }));
    await attachSustainedSpellAura({
      caster,
      target,
      spellName: form.spellName,
      category: form.category,
      spellType: form.spellType,
      force: spellParams.force,
      elementOverride: form.vfxElement || 'auto',
      enabled: vfxEnabled
    });
  });
}

function renderConjuringSubTab(container, state, caster, encounter) {
  const form = state.conjuringForm;
  const conjParams = calculateConjuringParameters(caster, form, encounter.environment, getAllSceneEntities(state));
  const casterWil = Number(caster.attributes?.willpower) || 1;
  const drainOutcome = calculateConjuringDrainOutcome(conjParams, form.drainResult?.successes || 0);
  const spirits = Array.isArray(caster.spirits) ? caster.spirits : [];

  const updateForm = (patch) => {
    setState({
      conjuringForm: {
        ...state.conjuringForm,
        ...patch
      }
    });
  };

  container.innerHTML = `
    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-purple);">1. SUMMON SPIRIT / ELEMENTAL</strong>
        <button type="button" class="btn btn-sm" id="btn-reset-conjuring">Reset</button>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Spirit / Elemental Type</label>
          <select class="form-control" id="conj-spirit-type">
            ${SPIRIT_TYPES.map(
              (s) => `<option value="${escapeHtml(s)}" ${form.spiritType === s ? 'selected' : ''}>${escapeHtml(s)}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Tradition</label>
          <select class="form-control" id="conj-tradition">
            <option value="hermetic" ${form.tradition === 'hermetic' ? 'selected' : ''}>Hermetic Elemental (TN = Force × 2)</option>
            <option value="shamanic" ${form.tradition === 'shamanic' ? 'selected' : ''}>Shamanic Nature Spirit (TN = Force)</option>
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Spirit Force (CHA: ${caster.attributes?.charisma || 3} | MAG: ${caster.attributes?.magic || 0})</label>
          <input type="number" min="1" max="12" class="form-control" id="conj-force" value="${form.force}" />
        </div>
        <div class="form-group">
          <label>Conjuring Skill</label>
          <input type="number" min="1" max="20" class="form-control" id="conj-skill" value="${form.conjuringSkill}" />
        </div>
        <div class="form-group">
          <label>Spirit Focus (+Dice)</label>
          <input type="number" min="0" max="12" class="form-control" id="conj-focus" value="${form.focusBonus}" />
        </div>
      </div>

      <div style="background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; padding: 6px 8px; margin-bottom: 8px; font-size: 11px; display: flex; justify-content: space-between;">
        <span><strong>Summoning TN:</strong> <span style="color: var(--accent-primary); font-family: var(--font-mono);">${conjParams.effectiveTn}</span></span>
        <span>
          <strong>Conjuring Drain:</strong>
          <span style="color: ${conjParams.isPhysicalDrain ? 'var(--accent-secondary)' : 'var(--accent-amber)'}; font-family: var(--font-mono);">
            ${conjParams.drainTn}${conjParams.drainLevel} (${conjParams.isPhysicalDrain ? 'PHYSICAL' : 'STUN'})
          </span>
        </span>
      </div>

      <button type="button" class="btn btn-primary" id="btn-roll-conjure" style="width: 100%;" ${state.dicePending ? 'disabled' : ''}>
        SUMMON ${escapeHtml(form.spiritType.toUpperCase())} (${conjParams.totalDice}D6 vs TN ${conjParams.effectiveTn})
      </button>

      ${
        form.summonResult
          ? `
        <div style="margin-top: 8px; padding: 8px; border-radius: 4px; background: rgba(168, 85, 247, 0.12); border: 1px solid var(--accent-purple);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <span style="font-size: 12px;">
              <strong>Summon Roll:</strong> [${form.summonResult.dice.join(', ')}]
            </span>
            <span class="badge" style="color: ${form.summonResult.successes > 0 ? 'var(--accent-green)' : 'var(--accent-secondary)'};">
              ${form.summonResult.successes} SERVICE${form.summonResult.successes === 1 ? '' : 'S'} OWED
            </span>
          </div>

          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            ${
              form.summonResult.successes > 0
                ? `<button type="button" class="btn btn-sm btn-primary" id="btn-save-spirit-to-caster">+ Bind to ${escapeHtml(caster.name)}</button>`
                : ''
            }
            <button type="button" class="btn btn-sm" id="btn-roll-conjure-drain" ${state.dicePending ? 'disabled' : ''}>
              Roll Drain (${casterWil}D6 vs TN ${conjParams.drainTn})
            </button>
          </div>

          ${
            form.drainResult
              ? `
            <div style="margin-top: 8px; padding-top: 6px; border-top: 1px dashed var(--border-color); display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <span style="font-size: 11px;">
                Drain [${form.drainResult.dice.join(', ')}] → <strong>${drainOutcome.finalLevelLabel}</strong>
              </span>
              ${
                drainOutcome.boxesToApply > 0
                  ? `<button type="button" class="btn btn-sm btn-danger" id="btn-apply-conjure-drain" ${form.drainApplied ? 'disabled' : ''}>
                      ${form.drainApplied ? '✓ Applied' : `Apply ${drainOutcome.boxesToApply} ${drainOutcome.drainTrack.toUpperCase()}`}
                     </button>`
                  : `<span class="badge" style="color: var(--accent-green);">Resisted</span>`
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

    <div class="status-card">
      <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary); display: block; margin-bottom: 6px;">
        2. ACTIVE SPIRITS &amp; SERVICES (${spirits.length})
      </strong>
      ${
        spirits.length === 0
          ? `<p style="font-size: 11px; color: var(--text-muted);">No active spirits or elementals bound to ${escapeHtml(caster.name)}.</p>`
          : spirits
              .map(
                (sp, idx) => `
              <div class="enh-row" style="flex-wrap: wrap; gap: 6px;">
                <div>
                  <strong>${escapeHtml(sp.spiritType)}</strong>
                  <span class="badge" style="margin-left: 4px;">Force ${sp.force}</span>
                  <span class="badge" style="margin-left: 4px; color: var(--accent-amber);">Services: ${sp.services}</span>
                </div>
                <div style="display: flex; gap: 4px; align-items: center;">
                  <button type="button" class="pool-mini-btn" data-sp-svc-idx="${idx}" data-sp-delta="-1" title="Spend 1 Service">-</button>
                  <button type="button" class="pool-mini-btn" data-sp-svc-idx="${idx}" data-sp-delta="1" title="Add 1 Service">+</button>
                  <button type="button" class="btn btn-sm btn-primary" data-sp-spawn-idx="${idx}" title="Spawn Spirit onto Scene Roster & Initiative">Spawn</button>
                  <button type="button" class="btn btn-sm btn-danger" data-sp-del-idx="${idx}" title="Dismiss Spirit">✕</button>
                </div>
              </div>
            `
              )
              .join('')
      }
    </div>
  `;

  container.querySelector('#btn-reset-conjuring')?.addEventListener('click', () => {
    updateForm({ summonResult: null, drainResult: null, drainApplied: false });
  });

  container.querySelector('#conj-spirit-type')?.addEventListener('change', (e) => {
    const val = e.target.value;
    const inferredTrad = val.includes('Elemental') ? 'hermetic' : 'shamanic';
    updateForm({ spiritType: val, tradition: inferredTrad });
  });
  container.querySelector('#conj-tradition')?.addEventListener('change', (e) => updateForm({ tradition: e.target.value }));
  container.querySelector('#conj-force')?.addEventListener('change', (e) => updateForm({ force: clampInt(e.target.value, 1, 12, 1) }));
  container.querySelector('#conj-skill')?.addEventListener('change', (e) => updateForm({ conjuringSkill: clampInt(e.target.value, 1, 20, 1) }));
  container.querySelector('#conj-focus')?.addEventListener('change', (e) => updateForm({ focusBonus: clampInt(e.target.value, 0, 12, 0) }));

  container.querySelector('#btn-roll-conjure')?.addEventListener('click', async () => {
    const res = await executeSR3Roll({
      diceCount: conjParams.totalDice,
      baseTn: conjParams.effectiveTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${caster.name} — Conjure ${form.spiritType} (F${conjParams.force})`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });
    updateForm({ summonResult: res, drainResult: null, drainApplied: false });
  });

  container.querySelector('#btn-roll-conjure-drain')?.addEventListener('click', async () => {
    const res = await executeSR3Roll({
      diceCount: casterWil,
      baseTn: conjParams.drainTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${caster.name} — Conjuring Drain (${conjParams.drainTn}${conjParams.drainLevel})`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });
    updateForm({ drainResult: res, drainApplied: false });
  });

  container.querySelector('#btn-apply-conjure-drain')?.addEventListener('click', async () => {
    if (form.drainApplied || drainOutcome.boxesToApply <= 0) return;
    await applyCrossPlaneDamage(caster.id, drainOutcome.drainTrack, drainOutcome.boxesToApply);
    updateForm({ drainApplied: true });
  });

  container.querySelector('#btn-save-spirit-to-caster')?.addEventListener('click', async () => {
    const services = form.summonResult?.successes || 1;
    const newSpirit = {
      id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      spiritType: form.spiritType,
      force: conjParams.force,
      services
    };
    await patchEntity(caster.id, (curr) => ({
      ...curr,
      spirits: [...(curr.spirits || []), newSpirit]
    }));
  });

  container.querySelectorAll('[data-sp-svc-idx]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.spSvcIdx);
      const delta = Number(btn.dataset.spDelta);
      await patchEntity(caster.id, (curr) => {
        const next = [...(curr.spirits || [])];
        if (next[idx]) {
          next[idx] = { ...next[idx], services: Math.max(0, (Number(next[idx].services) || 0) + delta) };
        }
        return { ...curr, spirits: next };
      });
    });
  });

  container.querySelectorAll('[data-sp-del-idx]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.spDelIdx);
      await patchEntity(caster.id, (curr) => ({
        ...curr,
        spirits: (curr.spirits || []).filter((_, i) => i !== idx)
      }));
    });
  });

  container.querySelectorAll('[data-sp-spawn-idx]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.spSpawnIdx);
      const sp = spirits[idx];
      if (!sp) return;

      const f = Number(sp.force) || 4;
      const spiritEntity = createDefaultEntity(ENTITY_TYPES.CRITTER);
      spiritEntity.name = `${sp.spiritType} (F${f}) [${caster.name}]`;
      spiritEntity.ownerId = caster.ownerId || '';
      spiritEntity.isVisible = caster.isVisible !== false;
      spiritEntity.inInitiative = true;
      spiritEntity.astralState = 'projecting';
      spiritEntity.attributes = {
        body: f,
        quickness: f,
        strength: f,
        charisma: f,
        intelligence: f,
        willpower: f,
        essence: f,
        magic: f,
        reactionMod: 0
      };
      spiritEntity.powersOrSpells = `Manifestation, Astral Form, Immunity to Normal Weapons (${f * 2})`;
      await saveEntity(spiritEntity);
    });
  });
}

function renderAstralSpaceSubTab(container, state, caster, allEntities) {
  const astral = getAstralProfile(caster);
  const pools = computeDerivedStats(caster).pools || {};
  const form = state.astralCombatForm;

  const isPhysicalBody =
    (caster.type === ENTITY_TYPES.PC || caster.type === ENTITY_TYPES.NPC) &&
    caster.astralState !== 'projecting' &&
    !caster.linkedHostId;

  const linkedAstralForm = isPhysicalBody
    ? allEntities.find((e) => e.linkedHostId === caster.id && e.astralState === 'projecting')
    : null;

  const linkedHostBody =
    caster.linkedHostId
      ? allEntities.find((e) => e.id === caster.linkedHostId)
      : null;

  const astralEntities = allEntities.filter(
    (e) =>
      (Number(e.attributes?.magic) || 0) > 0 ||
      e.type === ENTITY_TYPES.CRITTER ||
      e.astralState === 'perceiving' ||
      e.astralState === 'projecting'
  );

  const defender =
    astralEntities.find((e) => e.id === form.defenderId && e.id !== caster.id) ||
    astralEntities.find((e) => e.id !== caster.id) ||
    caster;

  const defAstral = getAstralProfile(defender);
  const defPools = computeDerivedStats(defender).pools || {};

  const availAtkPool = Number(pools.astral?.current) || 0;
  const maxAtkPool = Math.min(Number(form.sorcerySkill) || 0, availAtkPool);
  const clampedAtkPool = Math.min(maxAtkPool, Math.max(0, Number(form.astralPoolAtk) || 0));

  const atkSucc = form.atkResult?.successes || 0;
  const defSucc = form.defResult?.successes || 0;
  const netAstralSucc = Math.max(0, atkSucc - defSucc);

  const astralDamage = calculateAstralDamage({
    attacker: caster,
    defender,
    weaponFocusRating: form.weaponFocusRating,
    netAttackSuccesses: Math.max(1, netAstralSucc),
    soakSuccesses: form.soakResult?.successes || 0
  });

  const updateForm = (patch) => {
    setState({
      astralCombatForm: {
        ...state.astralCombatForm,
        attackerId: caster.id,
        defenderId: defender.id,
        ...patch
      }
    });
  };

  container.innerHTML = `
    <div class="status-card" style="margin-bottom: 10px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; flex-wrap: wrap; gap: 6px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-purple);">ASTRAL PRESENCE &amp; PLANAR LINK</strong>
        <div style="display: flex; gap: 4px; flex-wrap: wrap;">
          ${
            isPhysicalBody
              ? `<button type="button" class="btn btn-sm btn-primary" id="btn-spawn-astral-form" title="Spawn a separate Astral Form entity linked to this physical body">
                  ${linkedAstralForm ? 'Select Astral Form' : 'Project Astral Form'}
                 </button>`
              : ''
          }
          ${
            linkedHostBody
              ? `<button type="button" class="btn btn-sm btn-danger" id="btn-return-to-body" title="Dismiss Astral Form and return consciousness to physical body">
                  Return to Body
                 </button>`
              : ''
          }
          <button type="button" class="btn btn-sm btn-primary" id="btn-roll-astral-init">Roll Astral Init</button>
        </div>
      </div>

      ${
        linkedHostBody
          ? `<div style="font-size: 11px; color: var(--accent-primary); margin-bottom: 8px; padding: 5px 8px; background: rgba(0, 240, 255, 0.08); border-radius: 4px;">
              Linked to Physical Body: <strong>${escapeHtml(linkedHostBody.name)}</strong> (Phys: ${linkedHostBody.condition?.physical || 0}/10, Stun: ${linkedHostBody.condition?.stun || 0}/10 — Damage &amp; wounds sync automatically)
             </div>`
          : linkedAstralForm
            ? `<div style="font-size: 11px; color: var(--accent-purple); margin-bottom: 8px; padding: 5px 8px; background: rgba(168, 85, 247, 0.12); border-radius: 4px;">
                Active Astral Form: <strong>${escapeHtml(linkedAstralForm.name)}</strong> (Meat body is unguarded in physical space)
               </div>`
            : ''
      }

      <div class="form-group">
        <label>Active Plane / Astral State</label>
        <select class="form-control" id="astral-state-select" ${linkedHostBody ? 'disabled' : ''}>
          <option value="physical" ${(caster.astralState || 'physical') === 'physical' ? 'selected' : ''}>Physical Plane Only</option>
          <option value="perceiving" ${caster.astralState === 'perceiving' ? 'selected' : ''}>Astral Perception (Dual-Natured — Physical Init)</option>
          <option value="projecting" ${caster.astralState === 'projecting' ? 'selected' : ''}>Astral Projection (Astral Form — INT+20+1D6 Init)</option>
        </select>
      </div>

      <div class="stat-grid" style="margin-bottom: 0;">
        <div class="stat-box"><div class="stat-label">Ast Bod</div><div class="stat-val">${astral.astralBody}</div></div>
        <div class="stat-box"><div class="stat-label">Ast Qck</div><div class="stat-val">${astral.astralQuickness}</div></div>
        <div class="stat-box"><div class="stat-label">Ast Str</div><div class="stat-val">${astral.astralStrength}</div></div>
        <div class="stat-box"><div class="stat-label">Ast Init</div><div class="stat-val">${astral.effectiveAstralInitBase}+1D6</div></div>
        <div class="stat-box"><div class="stat-label">Ast Pool</div><div class="stat-val">${pools.astral?.current ?? 0}/${pools.astral?.max ?? 0}</div></div>
        <div class="stat-box"><div class="stat-label">Base Dmg</div><div class="stat-val">${astral.baseAstralDamageCode}</div></div>
      </div>
    </div>

    <div class="status-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary);">ASTRAL COMBAT RESOLVER</strong>
        <button type="button" class="btn btn-sm" id="btn-reset-astral-combat">Reset</button>
      </div>

      <div class="form-group">
        <label>Astral Target</label>
        <select class="form-control" id="ast-defender">
          ${astralEntities
            .map(
              (e) =>
                `<option value="${escapeHtml(e.id)}" ${defender.id === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`
            )
            .join('')}
        </select>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Sorcery / Astral Skill</label>
          <input type="number" min="1" max="20" class="form-control" id="ast-skill" value="${form.sorcerySkill}" />
        </div>
        <div class="form-group">
          <label>Astral Pool (Max ${maxAtkPool})</label>
          <input type="number" min="0" max="${maxAtkPool}" class="form-control" id="ast-atk-pool" value="${clampedAtkPool}" />
        </div>
        <div class="form-group">
          <label>Weapon Focus (+Power/Dice)</label>
          <input type="number" min="0" max="10" class="form-control" id="ast-focus" value="${form.weaponFocusRating}" />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Defender Astral Pool (Avail: ${defPools.astral?.current ?? 0})</label>
          <input type="number" min="0" max="${defPools.astral?.current ?? 0}" class="form-control" id="ast-def-pool" value="${Math.min(defPools.astral?.current ?? 0, Number(form.defenderAstralPool) || 0)}" />
        </div>
        <div class="form-group">
          <label>Astral Base Damage</label>
          <input type="text" class="form-control" value="${astral.baseAstralDamagePower + (Number(form.weaponFocusRating) || 0)}M" disabled />
        </div>
      </div>

      <button type="button" class="btn btn-primary" id="btn-roll-astral-combat" style="width: 100%;" ${state.dicePending ? 'disabled' : ''}>
        RESOLVE ASTRAL STRIKE (${(Number(form.sorcerySkill) || 1) + (Number(form.weaponFocusRating) || 0) + clampedAtkPool}D6 vs TN 4)
      </button>

      ${
        form.atkResult && form.defResult
          ? `
        <div style="margin-top: 8px; padding: 8px; border-radius: 4px; background: var(--bg-input); border: 1px solid var(--border-color);">
          <div style="font-size: 11px; margin-bottom: 4px;">
            <strong>Attacker:</strong> [${form.atkResult.dice.join(', ')}] (${atkSucc} succ) vs <strong>Defender:</strong> [${form.defResult.dice.join(', ')}] (${defSucc} succ)
          </div>
          ${
            netAstralSucc > 0
              ? `
            <div style="margin-top: 6px;">
              <button type="button" class="btn btn-sm btn-primary" id="btn-roll-astral-soak" style="width: 100%;" ${state.dicePending ? 'disabled' : ''}>
                Roll Astral Damage Resistance (${defAstral.astralBody}D6 vs TN ${astralDamage.resistanceTn})
              </button>
            </div>
          `
              : `<span class="badge" style="color: var(--accent-green);">Astral Attack Evaded / Tied</span>`
          }

          ${
            form.soakResult
              ? `
            <div style="margin-top: 8px; padding-top: 6px; border-top: 1px dashed var(--border-color); display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <span style="font-size: 11px;">
                Soak [${form.soakResult.dice.join(', ')}] → <strong>${astralDamage.finalLevelLabel}</strong>
              </span>
              ${
                astralDamage.boxesToApply > 0
                  ? `<button type="button" class="btn btn-sm btn-danger" id="btn-apply-astral-dmg" ${form.damageApplied ? 'disabled' : ''}>
                      ${form.damageApplied ? '✓ Applied' : `Apply ${astralDamage.boxesToApply} Phys Boxes`}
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

  container.querySelector('#btn-spawn-astral-form')?.addEventListener('click', async () => {
    const spawned = await spawnPlanarManifestation(caster.id, 'astral');
    if (spawned) {
      setState({ selectedMageId: spawned.id });
    }
  });

  container.querySelector('#btn-return-to-body')?.addEventListener('click', async () => {
    if (!linkedHostBody) return;
    await patchEntity(linkedHostBody.id, { inInitiative: true });
    await deleteEntity(caster.id);
    setState({ selectedMageId: linkedHostBody.id });
  });

  container.querySelector('#astral-state-select')?.addEventListener('change', async (e) => {
    await patchEntity(caster.id, { astralState: e.target.value });
  });

  container.querySelector('#btn-roll-astral-init')?.addEventListener('click', async () => {
    if (caster.astralState !== 'projecting') {
      await patchEntity(caster.id, { astralState: 'projecting', inInitiative: true });
    }
    await rollInitiativeForEntities([caster.id]);
  });

  container.querySelector('#btn-reset-astral-combat')?.addEventListener('click', () => {
    updateForm({ atkResult: null, defResult: null, soakResult: null, damageApplied: false });
  });

  container.querySelector('#ast-defender')?.addEventListener('change', (e) => updateForm({ defenderId: e.target.value, atkResult: null, defResult: null, soakResult: null, damageApplied: false }));
  container.querySelector('#ast-skill')?.addEventListener('change', (e) => updateForm({ sorcerySkill: clampInt(e.target.value, 1, 20, 1) }));
  container.querySelector('#ast-atk-pool')?.addEventListener('change', (e) => updateForm({ astralPoolAtk: clampInt(e.target.value, 0, 30, 0) }));
  container.querySelector('#ast-focus')?.addEventListener('change', (e) => updateForm({ weaponFocusRating: clampInt(e.target.value, 0, 10, 0) }));
  container.querySelector('#ast-def-pool')?.addEventListener('change', (e) => updateForm({ defenderAstralPool: clampInt(e.target.value, 0, 30, 0) }));

  container.querySelector('#btn-roll-astral-combat')?.addEventListener('click', async () => {
    const atkPool = Math.min(maxAtkPool, Math.max(0, Number(container.querySelector('#ast-atk-pool')?.value) || 0));
    const defPool = Math.min(defPools.astral?.current ?? 0, Math.max(0, Number(container.querySelector('#ast-def-pool')?.value) || 0));

    if (atkPool > 0) await adjustCombatantPool(caster.id, 'astral', -atkPool);
    if (defPool > 0) await adjustCombatantPool(defender.id, 'astral', -defPool);

    const atkRes = await executeSR3Roll({
      diceCount: (Number(form.sorcerySkill) || 1) + (Number(form.weaponFocusRating) || 0) + atkPool,
      baseTn: 4,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${caster.name} — Astral Attack vs ${defender.name}`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    const defRes = await executeSR3Roll({
      diceCount: Math.max(1, (Number(defender.attributes?.willpower) || 1) + defPool),
      baseTn: 4,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${defender.name} — Astral Defense`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });

    updateForm({
      astralPoolAtk: 0,
      defenderAstralPool: 0,
      atkResult: atkRes,
      defResult: defRes,
      soakResult: null,
      damageApplied: false
    });
  });

  container.querySelector('#btn-roll-astral-soak')?.addEventListener('click', async () => {
    const soakRes = await executeSR3Roll({
      diceCount: defAstral.astralBody,
      baseTn: astralDamage.resistanceTn,
      tnModifier: 0,
      testType: 'success',
      ruleOfSix: true,
      label: `${defender.name} — Astral Resistance (${astralDamage.stagedPower}${astralDamage.stagedLevel})`,
      rollTarget: state.diceForm?.rollTarget || 'everyone'
    });
    updateForm({ soakResult: soakRes, damageApplied: false });
  });

  container.querySelector('#btn-apply-astral-dmg')?.addEventListener('click', async () => {
    if (form.damageApplied || astralDamage.boxesToApply <= 0) return;
    await applyCrossPlaneDamage(defender.id, 'physical', astralDamage.boxesToApply);
    updateForm({ damageApplied: true });
  });
}

export function renderAstralTab(container, state) {
  if (!state.sceneReady) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Active Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Open or select a scene in Owlbear Rodeo to manage Sorcery, Conjuring, and Astral Space.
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

  const magicians = getMagicianEntities(visibleEntities);
  const caster =
    magicians.find((m) => m.id === state.selectedMageId) ||
    magicians.find((m) => m.ownerId === state.playerId) ||
    magicians[0] ||
    null;

  if (!caster) {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>No Awakened Entities in Scene</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          Add a Magician, Shaman, Adept, or Spirit with Magic &ge; 1 in the Roster tab to use Sorcery, Conjuring, and Astral Space tools.
        </p>
      </div>
    `;
    return;
  }

  const pools = computeDerivedStats(caster).pools || {};

  container.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px;">
      <select class="form-control" id="astral-caster-select" style="flex: 1;">
        ${magicians
          .map(
            (m) =>
              `<option value="${escapeHtml(m.id)}" ${caster.id === m.id ? 'selected' : ''}>${escapeHtml(m.name)} (Mag ${m.attributes?.magic || 0})</option>`
          )
          .join('')}
      </select>
      <button type="button" class="btn btn-sm btn-primary" id="btn-astral-open-unified" title="Resolve Combat Spells or Astral Combat in Unified Resolver">Resolve Attack ▶</button>
      <span class="badge" style="color: var(--accent-purple);">
        Spell: ${pools.spell?.current ?? 0}/${pools.spell?.max ?? 0} • Astral: ${pools.astral?.current ?? 0}/${pools.astral?.max ?? 0}
      </span>
    </div>

    <div class="subtab-bar">
      <button type="button" class="subtab-btn ${state.astralSubTab === ASTRAL_SUBTABS.SORCERY ? 'active' : ''}" data-astral-subtab="${ASTRAL_SUBTABS.SORCERY}">
        Sorcery &amp; Drain
      </button>
      <button type="button" class="subtab-btn ${state.astralSubTab === ASTRAL_SUBTABS.CONJURING ? 'active' : ''}" data-astral-subtab="${ASTRAL_SUBTABS.CONJURING}">
        Conjuring &amp; Spirits
      </button>
      <button type="button" class="subtab-btn ${state.astralSubTab === ASTRAL_SUBTABS.ASTRAL_SPACE ? 'active' : ''}" data-astral-subtab="${ASTRAL_SUBTABS.ASTRAL_SPACE}">
        Astral Space
      </button>
    </div>

    <div id="astral-subtab-content"></div>
  `;

  container.querySelector('#astral-caster-select')?.addEventListener('change', (e) => {
    setState({ selectedMageId: e.target.value });
  });
  container.querySelector('#btn-astral-open-unified')?.addEventListener('click', () => {
    const nextSrc = state.astralSubTab === ASTRAL_SUBTABS.ASTRAL_SPACE ? 'astral_combat' : 'spell_mana';
    setState({
      activeTab: 'combat',
      combatSubTab: 'resolver',
      combatResolver: {
        ...state.combatResolver,
        attackerId: caster.id,
        attackSource: nextSrc,
        attackerPoolDice: 0,
        defenderPoolDice: 0,
        soakPoolDice: 0,
        attackResult: null,
        defenseResult: null,
        soakResult: null,
        damageApplied: false
      }
    });
  });

  container.querySelectorAll('[data-astral-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setState({ astralSubTab: btn.dataset.astralSubtab });
    });
  });

  const subContent = container.querySelector('#astral-subtab-content');
  if (state.astralSubTab === ASTRAL_SUBTABS.SORCERY) {
    renderSorcerySubTab(subContent, state, caster, visibleEntities, encounter);
  } else if (state.astralSubTab === ASTRAL_SUBTABS.CONJURING) {
    renderConjuringSubTab(subContent, state, caster, encounter);
  } else {
    renderAstralSpaceSubTab(subContent, state, caster, visibleEntities);
  }
}
