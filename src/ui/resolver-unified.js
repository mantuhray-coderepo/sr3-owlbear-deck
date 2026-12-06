/**
 * Unified Resolve Attack wizard for Combat Spells (Mana/Physical), Astral Combat,
 * Matrix Cybercombat / IC, and Vehicle Gunnery / Ramming.
 * Enforces SR3 planar legality, split Attacker/Defender agency steps, auto-resets
 * pool spend inputs after rolling, and routes all damage through applyCrossPlaneDamage().
 */
import { escapeHtml } from 'https://sr3-owlbear-deck.onrender.com/src/ui/dom-utils.js';
import { COMBAT_SUBTABS, ENTITY_TYPES, RIGGING_SUBTABS } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import { clampInt, sanitizeDamageCode, sanitizeName } from 'https://sr3-owlbear-deck.onrender.com/src/core/validators.js';
import {
  adjustCombatantPool,
  applyCrossPlaneDamage,
  executeSR3Roll,
  notifyError,
  patchEntity,
  updateMatrixHost
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import {
  ATTACK_SOURCES,
  calculateCombatSpellDamage
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/attack-legality.js';
import {
  calculateAstralDamage,
  calculateSpellDrainOutcome,
  calculateSpellcastingParameters,
  getAstralProfile
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/magic.js';
import {
  calculateCybercombatOutcome,
  getMatrixProfile
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/matrix.js';
import {
  calculateRamDamageOutcome,
  calculateSensorGunneryParameters,
  getRiggedVehicleProfile
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/vehicles.js';
import { calculateDamageAndSoak, getFiringModeAdjustments } from 'https://sr3-owlbear-deck.onrender.com/src/rules/combat-math.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';
import { getCombatantModifierBreakdown } from 'https://sr3-owlbear-deck.onrender.com/src/rules/modifiers.js';
import {
  triggerCombatAttackVfx,
  triggerSorceryCastVfx
} from 'https://sr3-owlbear-deck.onrender.com/src/integrations/spellcast-fx.js';

function renderApplyButton({ id, applied, canApply, label, appliedLabel }) {
  if (!canApply) {
    return `<span class="badge" style="color: var(--accent-amber);">Waiting for GM / Defender to Apply</span>`;
  }
  return `<button type="button" class="btn btn-sm btn-danger" id="${id}" ${applied ? 'disabled' : ''}>${applied ? appliedLabel : label}</button>`;
}

export function renderUnifiedSpecialResolver({
  container,
  state,
  encounter,
  allEntities,
  attacker,
  defender,
  sourceId,
  res,
  updateRes,
  canRollAttacker = true,
  canRollDefender = true
}) {
  const atkPools = computeDerivedStats(attacker).pools || {};
  const defPools = computeDerivedStats(defender).pools || {};
  const vfxEnabled = encounter.displayConfig?.enableSpellcastFx !== false;

  // =========================================================================
  // 1. COMBAT SPELLS (MANA & PHYSICAL)
  // =========================================================================
  if (sourceId === ATTACK_SOURCES.SPELL_MANA || sourceId === ATTACK_SOURCES.SPELL_PHYSICAL) {
    const spellType = sourceId === ATTACK_SOURCES.SPELL_MANA ? 'mana' : 'physical';
    const availSpellPool = Number(atkPools.spell?.current) || 0;
    const maxCastPool = Math.min(Number(res.skillRating) || 1, availSpellPool);
    const clampedCastPool = Math.min(maxCastPool, Math.max(0, Number(res.attackerPoolDice) || 0));

    const spellParams = calculateSpellcastingParameters(
      attacker,
      defender,
      {
        spellName: res.spellName || (spellType === 'mana' ? 'Manabolt' : 'Powerbolt'),
        category: 'combat',
        spellType,
        force: Number(res.spellForce) || 5,
        sorcerySkill: Number(res.skillRating) || 6,
        focusBonus: Number(res.spellFocusBonus) || 0,
        spellPoolCast: clampedCastPool,
        baseTnMode: 'target_attr',
        fixedTn: 4,
        drainLevel: res.spellDrainLevel || 'M',
        drainTnMod: Number(res.spellDrainTnMod) || 0
      },
      encounter.environment,
      allEntities
    );

    const castSucc = res.attackResult?.successes || 0;
    const defSucc = res.defenseResult?.successes || 0;
    const netSucc = Math.max(0, castSucc - defSucc);

    const spellDamage = calculateCombatSpellDamage({
      defender,
      spellType,
      force: spellParams.force,
      baseDamageLevel: res.spellDamageLevel || 'M',
      damageTrack: res.spellDamageTrack || 'physical',
      applyImpactArmor: Boolean(res.spellApplyImpactArmor),
      netAttackSuccesses: Math.max(1, netSucc),
      soakSuccesses: res.soakResult?.successes || 0
    });

    const casterWil = Number(attacker.attributes?.willpower) || 1;
    const clampedDrainPool = Math.min(availSpellPool, Math.max(0, Number(res.spellDrainPoolDice) || 0));
    const drainOutcome = calculateSpellDrainOutcome(
      attacker,
      spellParams,
      res.spellDrainResult?.successes || 0,
      encounter.environment,
      allEntities
    );

    const defAvailSpellPool = Number(defPools.spell?.current) || 0;

    container.innerHTML = `
      <div class="status-card" style="margin-bottom: 10px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-purple); display: block; margin-bottom: 8px;">
          1. ${spellType === 'mana' ? 'MANA' : 'PHYSICAL'} COMBAT SPELL CASTING
        </strong>

        <div class="form-row">
          <div class="form-group" style="flex: 2;">
            <label>Spell Name</label>
            <input type="text" class="form-control" id="u-spell-name" value="${escapeHtml(res.spellName || 'Manabolt')}" />
          </div>
          <div class="form-group">
            <label>Force (Mag ${attacker.attributes?.magic || 0})</label>
            <input type="number" min="1" max="12" class="form-control" id="u-spell-force" value="${res.spellForce || 5}" />
          </div>
          <div class="form-group">
            <label>Base Dmg</label>
            <select class="form-control" id="u-spell-dmg-lvl">
              ${['L', 'M', 'S', 'D'].map((l) => `<option value="${l}" ${(res.spellDamageLevel || 'M') === l ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Track</label>
            <select class="form-control" id="u-spell-track">
              <option value="physical" ${(res.spellDamageTrack || 'physical') === 'physical' ? 'selected' : ''}>Physical</option>
              <option value="stun" ${res.spellDamageTrack === 'stun' ? 'selected' : ''}>Stun</option>
            </select>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>Sorcery Skill</label>
            <input type="number" min="1" max="20" class="form-control" id="u-skill" value="${res.skillRating}" />
          </div>
          <div class="form-group">
            <label>Focus (+Dice)</label>
            <input type="number" min="0" max="12" class="form-control" id="u-spell-focus" value="${res.spellFocusBonus || 0}" />
          </div>
          <div class="form-group">
            <label>Spell Pool (Max ${maxCastPool})</label>
            <input type="number" min="0" max="${maxCastPool}" class="form-control" id="u-atk-pool" value="${clampedCastPool}" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>Drain Level</label>
            <select class="form-control" id="u-drain-lvl">
              ${['L', 'M', 'S', 'D'].map((l) => `<option value="${l}" ${(res.spellDrainLevel || 'M') === l ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Drain TN Mod</label>
            <input type="number" min="-4" max="6" class="form-control" id="u-drain-mod" value="${res.spellDrainTnMod || 0}" />
          </div>
          ${
            spellType === 'physical'
              ? `
            <div class="form-group" style="justify-content: center;">
              <label style="display: flex; align-items: center; gap: 6px; margin-top: 14px; cursor: pointer;">
                <input type="checkbox" id="u-spell-impact" ${res.spellApplyImpactArmor ? 'checked' : ''} />
                Elemental (Half Impact Armor)
              </label>
            </div>
          `
              : ''
          }
        </div>

        <div style="background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; padding: 6px 8px; margin-bottom: 8px; font-size: 11px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
            <span><strong>Casting TN:</strong> <span style="color: var(--accent-primary); font-family: var(--font-mono);">${spellParams.effectiveTn}</span></span>
            <span><strong>Drain:</strong> <span style="color: ${spellParams.isPhysicalDrain ? 'var(--accent-secondary)' : 'var(--accent-amber)'}; font-family: var(--font-mono);">${spellParams.drainTn}${spellParams.baseLevel} (${spellParams.isPhysicalDrain ? 'PHYS' : 'STUN'})</span></span>
          </div>
          <div style="color: var(--text-muted); font-family: var(--font-mono); font-size: 10px;">${spellParams.breakdown.join(' • ')}</div>
        </div>

        <button type="button" class="btn btn-primary" id="btn-u-cast" style="width: 100%;" ${state.dicePending || !canRollAttacker ? 'disabled' : ''}>
          CAST ${escapeHtml((res.spellName || 'SPELL').toUpperCase())} (${spellParams.totalCastDice}D6 vs TN ${spellParams.effectiveTn})
        </button>

        ${
          res.attackResult
            ? `
          <div style="margin-top: 8px; padding: 6px 8px; border-radius: 4px; background: rgba(168, 85, 247, 0.12); border: 1px solid var(--accent-purple); display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 12px;"><strong>Cast Roll:</strong> [${res.attackResult.dice.join(', ')}]</span>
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
            2. TARGET SPELL DEFENSE (OPTIONAL)
          </strong>
          <div class="form-row">
            <div class="form-group">
              <label>Spell Defense Dice (Target Pool: ${defAvailSpellPool})</label>
              <input type="number" min="0" max="20" class="form-control" id="u-def-pool" value="${Math.max(0, Number(res.defenderPoolDice) || 0)}" />
            </div>
            <div class="form-group" style="justify-content: flex-end;">
              <button type="button" class="btn btn-primary" id="btn-u-spell-def" style="margin-top: 14px;" ${state.dicePending || !canRollDefender ? 'disabled' : ''}>
                ${Number(res.defenderPoolDice) > 0 ? `Roll Spell Defense (${res.defenderPoolDice}D6 vs TN ${spellParams.force})` : 'Skip Defense (0 Dice)'}
              </button>
            </div>
          </div>
          ${
            res.defenseResult
              ? `
            <div style="font-size: 11px; display: flex; justify-content: space-between; align-items: center;">
              <span><strong>Defense:</strong> [${res.defenseResult.dice.join(', ')}] (${defSucc} succ)</span>
              <span class="badge" style="color: ${netSucc > 0 ? 'var(--accent-secondary)' : 'var(--accent-green)'};">
                ${netSucc > 0 ? `SPELL HITS! ${netSucc} NET SUCCESS${netSucc === 1 ? '' : 'ES'}` : 'SPELL COMPLETELY COUNTERED'}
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
        res.attackResult && res.attackResult.successes > 0 && res.defenseResult && netSucc > 0
          ? `
        <div class="status-card" style="margin-bottom: 10px;">
          <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-secondary); display: block; margin-bottom: 8px;">
            3. TARGET SPELL DAMAGE RESISTANCE &amp; STAGING
          </strong>
          <div style="background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px; padding: 6px 8px; margin-bottom: 8px; font-size: 11px;">
            <strong>Staged Damage:</strong> <span style="color: var(--accent-amber); font-family: var(--font-mono);">${spellDamage.force}${spellDamage.stagedLevel} (${spellDamage.finalDamageType.toUpperCase()})</span>
            • <strong>Resist:</strong> ${spellDamage.resistanceDice}D6 (${spellDamage.resistanceAttrLabel}) vs TN ${spellDamage.resistanceTn}
          </div>

          <button type="button" class="btn btn-primary" id="btn-u-spell-soak" style="width: 100%;" ${state.dicePending || !canRollDefender ? 'disabled' : ''}>
            ROLL TARGET RESISTANCE (${spellDamage.resistanceDice}D6 vs TN ${spellDamage.resistanceTn})
          </button>

          ${
            res.soakResult
              ? `
            <div style="margin-top: 8px; padding: 8px; border-radius: 4px; background: rgba(255, 42, 109, 0.1); border: 1px solid var(--accent-secondary);">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <span style="font-size: 12px;"><strong>Resistance:</strong> [${res.soakResult.dice.join(', ')}] (${res.soakResult.successes} succ)</span>
                <span class="badge" style="color: ${spellDamage.boxesToApply > 0 ? 'var(--accent-secondary)' : 'var(--accent-green)'};">${spellDamage.finalLevelLabel} (${spellDamage.finalDamageType.toUpperCase()})</span>
              </div>
              <div style="display: flex; justify-content: flex-end;">
                ${
                  spellDamage.boxesToApply > 0
                    ? renderApplyButton({
                        id: 'btn-u-apply-dmg',
                        applied: res.damageApplied,
                        canApply: canRollDefender,
                        label: `APPLY ${spellDamage.boxesToApply} ${spellDamage.finalDamageType.toUpperCase()} BOXES TO ${escapeHtml(defender.name.toUpperCase())}`,
                        appliedLabel: `✓ APPLIED ${spellDamage.boxesToApply} ${spellDamage.finalDamageType.toUpperCase()} BOXES`
                      })
                    : `<p style="font-size: 11px; color: var(--accent-green); text-align: center; width: 100%;">Target resisted all spell damage!</p>`
                }
              </div>
            </div>
          `
              : ''
          }
        </div>
      `
          : ''
      }

      ${
        res.attackResult
          ? `
        <div class="status-card">
          <strong style="font-size: 11px; letter-spacing: 0.04em; color: ${spellParams.isPhysicalDrain ? 'var(--accent-secondary)' : 'var(--accent-amber)'}; display: block; margin-bottom: 8px;">
            4. CASTER DRAIN RESISTANCE (${spellParams.drainTn}${spellParams.baseLevel} ${spellParams.isPhysicalDrain ? 'PHYSICAL' : 'STUN'})
          </strong>
          <div class="form-row">
            <div class="form-group">
              <label>Willpower</label>
              <input type="text" class="form-control" value="${casterWil}D6" disabled />
            </div>
            <div class="form-group">
              <label>Spell Pool for Drain (Avail ${availSpellPool})</label>
              <input type="number" min="0" max="${availSpellPool}" class="form-control" id="u-drain-pool" value="${clampedDrainPool}" />
            </div>
          </div>
          <button type="button" class="btn btn-primary" id="btn-u-drain" style="width: 100%;" ${state.dicePending || !canRollAttacker ? 'disabled' : ''}>
            ROLL DRAIN RESISTANCE (${casterWil + clampedDrainPool}D6 vs TN ${drainOutcome.effectiveDrainTn})
          </button>
          ${
            res.spellDrainResult
              ? `
            <div style="margin-top: 8px; display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <span style="font-size: 11px;">Drain [${res.spellDrainResult.dice.join(', ')}] → <strong>${drainOutcome.finalLevelLabel}</strong></span>
              ${
                drainOutcome.boxesToApply > 0
                  ? renderApplyButton({
                      id: 'btn-u-apply-drain',
                      applied: res.spellDrainApplied,
                      canApply: canRollAttacker,
                      label: `Apply ${drainOutcome.boxesToApply} ${drainOutcome.drainTrack.toUpperCase()} Drain`,
                      appliedLabel: '✓ Drain Applied'
                    })
                  : `<span class="badge" style="color: var(--accent-green);">Drain Resisted</span>`
              }
            </div>
          `
              : ''
          }
        </div>
      `
          : ''
      }
    `;

    container.querySelector('#u-spell-name')?.addEventListener('change', (e) => updateRes({ spellName: sanitizeName(e.target.value, 'Spell') }));
    container.querySelector('#u-spell-force')?.addEventListener('change', (e) => updateRes({ spellForce: clampInt(e.target.value, 1, 12, 5) }));
    container.querySelector('#u-spell-dmg-lvl')?.addEventListener('change', (e) => updateRes({ spellDamageLevel: e.target.value }));
    container.querySelector('#u-spell-track')?.addEventListener('change', (e) => updateRes({ spellDamageTrack: e.target.value }));
    container.querySelector('#u-skill')?.addEventListener('change', (e) => updateRes({ skillRating: clampInt(e.target.value, 1, 20, 6) }));
    container.querySelector('#u-spell-focus')?.addEventListener('change', (e) => updateRes({ spellFocusBonus: clampInt(e.target.value, 0, 12, 0) }));
    container.querySelector('#u-atk-pool')?.addEventListener('change', (e) => updateRes({ attackerPoolDice: clampInt(e.target.value, 0, maxCastPool, 0) }));
    container.querySelector('#u-drain-lvl')?.addEventListener('change', (e) => updateRes({ spellDrainLevel: e.target.value }));
    container.querySelector('#u-drain-mod')?.addEventListener('change', (e) => updateRes({ spellDrainTnMod: clampInt(e.target.value, -4, 6, 0) }));
    container.querySelector('#u-spell-impact')?.addEventListener('change', (e) => updateRes({ spellApplyImpactArmor: e.target.checked }));
    container.querySelector('#u-def-pool')?.addEventListener('change', (e) => updateRes({ defenderPoolDice: clampInt(e.target.value, 0, 20, 0) }));
    container.querySelector('#u-drain-pool')?.addEventListener('change', (e) => updateRes({ spellDrainPoolDice: clampInt(e.target.value, 0, availSpellPool, 0) }));

    container.querySelector('#btn-u-cast')?.addEventListener('click', async () => {
      try {
        if (clampedCastPool > 0) {
          await adjustCombatantPool(attacker.id, 'spell', -clampedCastPool);
        }
        const castRes = await executeSR3Roll({
          diceCount: spellParams.totalCastDice,
          baseTn: spellParams.effectiveTn,
          tnModifier: 0,
          testType: 'success',
          ruleOfSix: true,
          label: `${attacker.name} — Cast ${res.spellName || 'Spell'} (F${spellParams.force}) vs ${defender.name}`,
          rollTarget: state.diceForm?.rollTarget || 'everyone'
        });
        await triggerSorceryCastVfx({
          caster: attacker,
          target: defender,
          spellName: res.spellName || 'Spell',
          category: 'combat',
          spellType,
          force: spellParams.force,
          enabled: vfxEnabled
        });
        updateRes({
          attackerPoolDice: 0,
          attackResult: castRes,
          defenseResult: null,
          soakResult: null,
          damageApplied: false,
          spellDrainResult: null,
          spellDrainApplied: false
        });
      } catch (err) {
        await notifyError(err, 'Spellcasting roll failed.');
      }
    });

    container.querySelector('#btn-u-spell-def')?.addEventListener('click', async () => {
      try {
        const defDice = clampInt(container.querySelector('#u-def-pool')?.value, 0, 20, 0);
        if (defDice === 0) {
          updateRes({
            defenderPoolDice: 0,
            defenseResult: { dice: [], successes: 0, isGlitch: false },
            soakResult: null,
            damageApplied: false
          });
          return;
        }
        if (defAvailSpellPool > 0) {
          await adjustCombatantPool(defender.id, 'spell', -Math.min(defDice, defAvailSpellPool));
        }
        const defRes = await executeSR3Roll({
          diceCount: defDice,
          baseTn: spellParams.force,
          tnModifier: 0,
          testType: 'success',
          ruleOfSix: true,
          label: `${defender.name} — Spell Defense vs ${res.spellName || 'Spell'}`,
          rollTarget: state.diceForm?.rollTarget || 'everyone'
        });
        updateRes({ defenderPoolDice: 0, defenseResult: defRes, soakResult: null, damageApplied: false });
      } catch (err) {
        await notifyError(err, 'Spell Defense roll failed.');
      }
    });

    container.querySelector('#btn-u-spell-soak')?.addEventListener('click', async () => {
      try {
        const soakRes = await executeSR3Roll({
          diceCount: spellDamage.resistanceDice,
          baseTn: spellDamage.resistanceTn,
          tnModifier: 0,
          testType: 'success',
          ruleOfSix: true,
          label: `${defender.name} — Spell Resistance (${spellDamage.force}${spellDamage.stagedLevel})`,
          rollTarget: state.diceForm?.rollTarget || 'everyone'
        });
        updateRes({ soakResult: soakRes, damageApplied: false });
      } catch (err) {
        await notifyError(err, 'Spell resistance roll failed.');
      }
    });

    container.querySelector('#btn-u-apply-dmg')?.addEventListener('click', async () => {
      if (!canRollDefender || res.damageApplied || spellDamage.boxesToApply <= 0) return;
      await applyCrossPlaneDamage(defender.id, spellDamage.finalDamageType, spellDamage.boxesToApply);
      updateRes({ damageApplied: true });
    });

    container.querySelector('#btn-u-drain')?.addEventListener('click', async () => {
      try {
        const latestAvail = Number(computeDerivedStats(attacker).pools?.spell?.current) || 0;
        const drainPool = clampInt(container.querySelector('#u-drain-pool')?.value, 0, latestAvail, 0);
        if (drainPool > 0) {
          await adjustCombatantPool(attacker.id, 'spell', -drainPool);
        }
        const drainRes = await executeSR3Roll({
          diceCount: casterWil + drainPool,
          baseTn: drainOutcome.effectiveDrainTn,
          tnModifier: 0,
          testType: 'success',
          ruleOfSix: true,
          label: `${attacker.name} — Drain Resistance (${spellParams.drainTn}${spellParams.baseLevel})`,
          rollTarget: state.diceForm?.rollTarget || 'everyone'
        });
        updateRes({ spellDrainPoolDice: 0, spellDrainResult: drainRes, spellDrainApplied: false });
      } catch (err) {
        await notifyError(err, 'Drain resistance roll failed.');
      }
    });

    container.querySelector('#btn-u-apply-drain')?.addEventListener('click', async () => {
      if (!canRollAttacker || res.spellDrainApplied || drainOutcome.boxesToApply <= 0) return;
      await applyCrossPlaneDamage(attacker.id, drainOutcome.drainTrack, drainOutcome.boxesToApply);
      updateRes({ spellDrainApplied: true });
    });
    return;
  }

  // =========================================================================
  // 2. ASTRAL COMBAT (SPLIT STEP 1: ATTACKER / STEP 2: DEFENDER / STEP 3: SOAK)
  // =========================================================================
  if (sourceId === ATTACK_SOURCES.ASTRAL_COMBAT) {
    const atkAstral = getAstralProfile(attacker);
    const defAstral = getAstralProfile(defender);
    const atkMods = getCombatantModifierBreakdown(attacker, encounter.environment, allEntities);
    const defMods = getCombatantModifierBreakdown(defender, encounter.environment, allEntities);
    const astAtkTn = Math.max(2, 4 + atkMods.generalTnMod);
    const astDefTn = Math.max(2, 4 + defMods.generalTnMod);
    const availAtkPool = Number(atkPools.astral?.current) || 0;
    const maxAtkPool = Math.min(Number(res.skillRating) || 1, availAtkPool);
    const clampedAtkPool = Math.min(maxAtkPool, Math.max(0, Number(res.attackerPoolDice) || 0));
    const availDefPool = Number(defPools.astral?.current) || 0;
    const clampedDefPool = Math.min(availDefPool, Math.max(0, Number(res.defenderPoolDice) || 0));

    const atkSucc = res.attackResult?.successes || 0;
    const defSucc = res.defenseResult?.successes || 0;
    const netSucc = Math.max(0, atkSucc - defSucc);

    const astralDmg = calculateAstralDamage({
      attacker,
      defender,
      weaponFocusRating: Number(res.astralWeaponFocus) || 0,
      netAttackSuccesses: Math.max(1, netSucc),
      soakSuccesses: res.soakResult?.successes || 0
    });

    container.innerHTML = `
      <div class="status-card" style="margin-bottom: 10px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-purple); display: block; margin-bottom: 8px;">
          1. ASTRAL ATTACK (Base Dmg: ${atkAstral.baseAstralDamagePower + (Number(res.astralWeaponFocus) || 0)}M)
        </strong>
        <div class="form-row">
          <div class="form-group">
            <label>Sorcery / Astral Skill</label>
            <input type="number" min="1" max="20" class="form-control" id="u-skill" value="${res.skillRating}" />
          </div>
          <div class="form-group">
            <label>Astral Pool (Max ${maxAtkPool})</label>
            <input type="number" min="0" max="${maxAtkPool}" class="form-control" id="u-atk-pool" value="${clampedAtkPool}" />
          </div>
          <div class="form-group">
            <label>Weapon Focus (+Dice/Pwr)</label>
            <input type="number" min="0" max="10" class="form-control" id="u-ast-focus" value="${res.astralWeaponFocus || 0}" />
          </div>
        </div>
        <button type="button" class="btn btn-primary" id="btn-u-ast-atk" style="width: 100%;" ${state.dicePending || !canRollAttacker ? 'disabled' : ''}>
          ROLL ASTRAL ATTACK (${(Number(res.skillRating) || 1) + (Number(res.astralWeaponFocus) || 0) + clampedAtkPool}D6 vs TN ${astAtkTn})
        </button>
        ${
          res.attackResult
            ? `
          <div style="margin-top: 8px; padding: 6px 8px; border-radius: 4px; background: rgba(168, 85, 247, 0.12); border: 1px solid var(--accent-purple); display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 12px;"><strong>Attacker:</strong> [${res.attackResult.dice.join(', ')}]</span>
            <span class="badge" style="color: ${atkSucc > 0 ? 'var(--accent-green)' : 'var(--accent-secondary)'};">${atkSucc} SUCCESS${atkSucc === 1 ? '' : 'ES'}</span>
          </div>
        `
            : ''
        }
      </div>

      ${
        res.attackResult && atkSucc > 0
          ? `
        <div class="status-card" style="margin-bottom: 10px;">
          <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary); display: block; margin-bottom: 8px;">
            2. DEFENDER ASTRAL DEFENSE
          </strong>
          <div class="form-row">
            <div class="form-group">
              <label>Defender Skill / Willpower</label>
              <input type="number" min="1" max="20" class="form-control" id="u-def-skill" value="${res.defenderSkill || Number(defender.attributes?.willpower) || 4}" />
            </div>
            <div class="form-group">
              <label>Defender Astral Pool (Avail ${availDefPool})</label>
              <input type="number" min="0" max="${availDefPool}" class="form-control" id="u-def-pool" value="${clampedDefPool}" />
            </div>
          </div>
          <button type="button" class="btn btn-primary" id="btn-u-ast-def" style="width: 100%;" ${state.dicePending || !canRollDefender ? 'disabled' : ''}>
            ROLL ASTRAL DEFENSE (${Math.max(1, (Number(res.defenderSkill) || Number(defender.attributes?.willpower) || 4) + clampedDefPool)}D6 vs TN ${astDefTn})
          </button>
          ${
            res.defenseResult
              ? `
            <div style="margin-top: 8px; font-size: 11px; display: flex; justify-content: space-between; align-items: center;">
              <span><strong>Defense:</strong> [${res.defenseResult.dice.join(', ')}] (${defSucc} succ)</span>
              <span class="badge" style="color: ${netSucc > 0 ? 'var(--accent-secondary)' : 'var(--accent-green)'};">
                ${netSucc > 0 ? `HIT! ${netSucc} NET SUCCESS${netSucc === 1 ? '' : 'ES'}` : 'ASTRAL ATTACK EVADED / TIED'}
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
        res.attackResult && res.defenseResult && netSucc > 0
          ? `
        <div class="status-card">
          <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-secondary); display: block; margin-bottom: 8px;">
            3. ASTRAL DAMAGE RESISTANCE (${astralDmg.stagedPower}${astralDmg.stagedLevel})
          </strong>
          <button type="button" class="btn btn-primary" id="btn-u-ast-soak" style="width: 100%;" ${state.dicePending || !canRollDefender ? 'disabled' : ''}>
            ROLL ASTRAL RESISTANCE (${defAstral.astralBody}D6 vs TN ${astralDmg.resistanceTn})
          </button>
          ${
            res.soakResult
              ? `
            <div style="margin-top: 8px; display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <span style="font-size: 11px;">Soak [${res.soakResult.dice.join(', ')}] → <strong>${astralDmg.finalLevelLabel}</strong></span>
              ${
                astralDmg.boxesToApply > 0
                  ? renderApplyButton({
                      id: 'btn-u-apply-dmg',
                      applied: res.damageApplied,
                      canApply: canRollDefender,
                      label: `Apply ${astralDmg.boxesToApply} Phys Boxes`,
                      appliedLabel: '✓ Applied'
                    })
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
    `;

    container.querySelector('#u-skill')?.addEventListener('change', (e) => updateRes({ skillRating: clampInt(e.target.value, 1, 20, 6) }));
    container.querySelector('#u-atk-pool')?.addEventListener('change', (e) => updateRes({ attackerPoolDice: clampInt(e.target.value, 0, maxAtkPool, 0) }));
    container.querySelector('#u-ast-focus')?.addEventListener('change', (e) => updateRes({ astralWeaponFocus: clampInt(e.target.value, 0, 10, 0) }));
    container.querySelector('#u-def-skill')?.addEventListener('change', (e) => updateRes({ defenderSkill: clampInt(e.target.value, 1, 20, 4) }));
    container.querySelector('#u-def-pool')?.addEventListener('change', (e) => updateRes({ defenderPoolDice: clampInt(e.target.value, 0, availDefPool, 0) }));

    container.querySelector('#btn-u-ast-atk')?.addEventListener('click', async () => {
      try {
        if (clampedAtkPool > 0) await adjustCombatantPool(attacker.id, 'astral', -clampedAtkPool);
        const atkRes = await executeSR3Roll({
          diceCount: (Number(res.skillRating) || 1) + (Number(res.astralWeaponFocus) || 0) + clampedAtkPool,
          baseTn: astAtkTn,
          tnModifier: 0,
          testType: 'success',
          ruleOfSix: true,
          label: `${attacker.name} — Astral Attack vs ${defender.name}`,
          rollTarget: state.diceForm?.rollTarget || 'everyone'
        });
        updateRes({ attackerPoolDice: 0, attackResult: atkRes, defenseResult: null, soakResult: null, damageApplied: false });
      } catch (err) {
        await notifyError(err, 'Astral attack roll failed.');
      }
    });

    container.querySelector('#btn-u-ast-def')?.addEventListener('click', async () => {
      try {
        const defSkill = clampInt(container.querySelector('#u-def-skill')?.value, 1, 20, Number(defender.attributes?.willpower) || 4);
        const defPool = clampInt(container.querySelector('#u-def-pool')?.value, 0, availDefPool, 0);
        if (defPool > 0) await adjustCombatantPool(defender.id, 'astral', -defPool);
        const defRes = await executeSR3Roll({
          diceCount: Math.max(1, defSkill + defPool),
          baseTn: astDefTn,
          tnModifier: 0,
          testType: 'success',
          ruleOfSix: true,
          label: `${defender.name} — Astral Defense`,
          rollTarget: state.diceForm?.rollTarget || 'everyone'
        });
        updateRes({ defenderSkill: defSkill, defenderPoolDice: 0, defenseResult: defRes, soakResult: null, damageApplied: false });
      } catch (err) {
        await notifyError(err, 'Astral defense roll failed.');
      }
    });

    container.querySelector('#btn-u-ast-soak')?.addEventListener('click', async () => {
      try {
        const soakRes = await executeSR3Roll({
          diceCount: defAstral.astralBody,
          baseTn: astralDmg.resistanceTn,
          tnModifier: 0,
          testType: 'success',
          ruleOfSix: true,
          label: `${defender.name} — Astral Resistance (${astralDmg.stagedPower}${astralDmg.stagedLevel})`,
          rollTarget: state.diceForm?.rollTarget || 'everyone'
        });
        updateRes({ soakResult: soakRes, damageApplied: false });
      } catch (err) {
        await notifyError(err, 'Astral resistance roll failed.');
      }
    });

    container.querySelector('#btn-u-apply-dmg')?.addEventListener('click', async () => {
      if (!canRollDefender || res.damageApplied || astralDmg.boxesToApply <= 0) return;
      await applyCrossPlaneDamage(defender.id, 'physical', astralDmg.boxesToApply);
      updateRes({ damageApplied: true });
    });
    return;
  }

  // =========================================================================
  // 3. MATRIX CYBERCOMBAT / IC (SPLIT STEP 1 / STEP 2 / STEP 3)
  // =========================================================================
  if (sourceId === ATTACK_SOURCES.MATRIX_CYBER) {
    const atkProf = getMatrixProfile(attacker);
    const defProf = getMatrixProfile(defender);
    const availAtkPool = Number(atkPools.hacking?.current) || 0;
    const maxAtkPool = atkProf.isIC ? 0 : Math.min(Number(res.skillRating) || 1, availAtkPool);
    const clampedAtkPool = Math.min(maxAtkPool, Math.max(0, Number(res.attackerPoolDice) || 0));
    const availDefPool = defProf.isIC ? 0 : Number(defPools.hacking?.current) || 0;
    const clampedDefPool = Math.min(availDefPool, Math.max(0, Number(res.defenderPoolDice) || 0));

    const atkDice = atkProf.isIC ? atkProf.rating : (Number(res.skillRating) || 1) + clampedAtkPool;
    const atkTn = Math.max(2, defProf.detectionFactor);
    const defBaseEv = defProf.isIC ? defProf.rating : Math.max(1, (Number(res.defenderSkill) || defProf.evasion || 4) + (defProf.shieldUtility || 0));
    const defDice = defProf.isIC ? defProf.rating : defBaseEv + clampedDefPool;
    const defTn = Math.max(2, Number(res.matrixUtilityRating) || atkProf.detectionFactor);

    const atkSucc = res.attackResult?.successes || 0;
    const defSucc = res.defenseResult?.successes || 0;
    const netSucc = Math.max(0, atkSucc - defSucc);

    const effectiveMatCat =
      atkProf.isIC && atkProf.damageCategory === 'special' && (!res.matrixDamageCategory || res.matrixDamageCategory === 'persona')
        ? 'special'
        : res.matrixDamageCategory || (atkProf.isIC ? atkProf.damageCategory : 'persona');

    const outcome = calculateCybercombatOutcome({
      attacker,
      defender,
      damageCode: res.damageCode || '6M',
      damageCategory: effectiveMatCat,
      netAttackSuccesses: Math.max(1, netSucc),
      soakSuccesses: res.soakResult?.successes || 0
    });

    const clampedSoakPool = outcome.allowHackingPool
      ? Math.min(availDefPool, Math.max(0, Number(res.soakPoolDice) || 0))
      : 0;

    container.innerHTML = `
      <div class="status-card" style="margin-bottom: 10px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: #38bdf8; display: block; margin-bottom: 8px;">
          1. MATRIX CYBERCOMBAT ATTACK ${!defProf.isIC ? `(Target Bod ${defProf.bod} • Eva ${defProf.evasion}${defProf.armorUtility ? ` • Armor +${defProf.armorUtility}` : ''}${defProf.shieldUtility ? ` • Shield +${defProf.shieldUtility}` : ''})` : ''}
        </strong>
        ${
          Array.isArray(attacker.programs) && attacker.programs.filter((p) => p.active !== false && p.category === 'attack').length > 0
            ? `
          <div class="form-group">
            <label>Saved Attack Program</label>
            <select class="form-control" id="u-mat-prog-select">
              <option value="">-- Custom Program --</option>
              ${attacker.programs
                .filter((p) => p.active !== false && p.category === 'attack')
                .map((p) => `<option value="${escapeHtml(p.id)}" ${res.selectedProgramId === p.id ? 'selected' : ''}>${escapeHtml(p.name)} (R${p.rating} • ${escapeHtml(p.damageCode || '6M')})</option>`)
                .join('')}
            </select>
          </div>
        `
            : ''
        }
        <div class="form-row">
          <div class="form-group">
            <label>Program / IC</label>
            <input type="text" class="form-control" id="u-mat-util" value="${escapeHtml(res.matrixUtilityName || 'Attack Utility')}" />
          </div>
          <div class="form-group">
            <label>Damage Code</label>
            <input type="text" class="form-control" id="u-dmg-code" value="${escapeHtml(res.damageCode || '6M')}" />
          </div>
          <div class="form-group">
            <label>Target Track</label>
            <select class="form-control" id="u-mat-cat">
              <option value="persona" ${effectiveMatCat === 'persona' ? 'selected' : ''}>Persona (White)</option>
              <option value="stun" ${effectiveMatCat === 'stun' ? 'selected' : ''}>Stun Biofeedback (Gray)</option>
              <option value="physical" ${effectiveMatCat === 'physical' ? 'selected' : ''}>Phys Biofeedback (Black)</option>
              <option value="special" ${effectiveMatCat === 'special' ? 'selected' : ''}>Special Effect (Trace / Tar IC)</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${atkProf.isIC ? 'IC Rating' : 'Computer Skill'}</label>
            <input type="number" min="1" max="20" class="form-control" id="u-skill" value="${atkProf.isIC ? atkProf.rating : res.skillRating}" ${atkProf.isIC ? 'disabled' : ''} />
          </div>
          <div class="form-group">
            <label>Utility Rating</label>
            <input type="number" min="1" max="15" class="form-control" id="u-mat-rat" value="${res.matrixUtilityRating || 6}" />
          </div>
          <div class="form-group">
            <label>Hack Pool (Max ${maxAtkPool})</label>
            <input type="number" min="0" max="${maxAtkPool}" class="form-control" id="u-atk-pool" value="${clampedAtkPool}" ${atkProf.isIC ? 'disabled' : ''} />
          </div>
        </div>
        <button type="button" class="btn btn-primary" id="btn-u-mat-atk" style="width: 100%;" ${state.dicePending || !canRollAttacker ? 'disabled' : ''}>
          ROLL CYBERCOMBAT ATTACK (${atkDice}D6 vs TN ${atkTn})
        </button>
        ${
          res.attackResult
            ? `
          <div style="margin-top: 8px; padding: 6px 8px; border-radius: 4px; background: rgba(56, 189, 248, 0.12); border: 1px solid #38bdf8; display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 12px;"><strong>Attacker:</strong> [${res.attackResult.dice.join(', ')}]</span>
            <span class="badge" style="color: ${atkSucc > 0 ? 'var(--accent-green)' : 'var(--accent-secondary)'};">${atkSucc} SUCCESS${atkSucc === 1 ? '' : 'ES'}</span>
          </div>
        `
            : ''
        }
      </div>

      ${
        res.attackResult && atkSucc > 0
          ? `
        <div class="status-card" style="margin-bottom: 10px;">
          <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary); display: block; margin-bottom: 8px;">
            2. DEFENDER MATRIX EVASION
          </strong>
          <div class="form-row">
            <div class="form-group">
              <label>${defProf.isIC ? 'IC Rating' : `Evasion / Skill${defProf.shieldUtility ? ` (+Shield ${defProf.shieldUtility})` : ''}`}</label>
              <input type="number" min="1" max="20" class="form-control" id="u-def-skill" value="${defProf.isIC ? defProf.rating : (res.defenderSkill || defProf.evasion || 4)}" ${defProf.isIC ? 'disabled' : ''} />
            </div>
            <div class="form-group">
              <label>Defender Hack Pool (Avail ${availDefPool})</label>
              <input type="number" min="0" max="${availDefPool}" class="form-control" id="u-def-pool" value="${clampedDefPool}" ${defProf.isIC ? 'disabled' : ''} />
            </div>
          </div>
          <button type="button" class="btn btn-primary" id="btn-u-mat-def" style="width: 100%;" ${state.dicePending || !canRollDefender ? 'disabled' : ''}>
            ROLL MATRIX EVASION (${defDice}D6 vs TN ${defTn})
          </button>
          ${
            res.defenseResult
              ? `
            <div style="margin-top: 8px; font-size: 11px; display: flex; justify-content: space-between; align-items: center;">
              <span><strong>Evasion:</strong> [${res.defenseResult.dice.join(', ')}] (${defSucc} succ)</span>
              <span class="badge" style="color: ${netSucc > 0 ? 'var(--accent-secondary)' : 'var(--accent-green)'};">
                ${netSucc > 0 ? `HIT! ${netSucc} NET SUCCESS${netSucc === 1 ? '' : 'ES'}` : 'EVADED / TIED'}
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
        res.attackResult && res.defenseResult && netSucc > 0
          ? outcome.damageCategory === 'special'
            ? (() => {
                const isTrace = atkProf.icClass === 'Trace' || /trace/i.test(String(res.matrixUtilityName || attacker.name || ''));
                const activeProgs = Array.isArray(defender.programs) ? defender.programs.filter((p) => p && p.active !== false) : [];
                return `
                  <div class="status-card" style="border-color: var(--accent-amber);">
                    <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-amber); display: block; margin-bottom: 6px;">
                      3. ${isTrace ? 'TRACE IC — LOCATION LOCK (SR3 p. 221)' : 'TAR IC — PROGRAM CRASH / LOCKOUT (SR3 p. 222)'}
                    </strong>
                    ${
                      isTrace
                        ? `
                      <p style="font-size: 11px; color: var(--text-primary); margin-bottom: 8px;">
                        Trace IC achieved <strong>${netSucc} net success${netSucc === 1 ? '' : 'es'}</strong> against ${escapeHtml(defender.name)}.
                        Physical jackpoint location traced / Host security alerted (0 Persona damage boxes).
                      </p>
                      ${
                        canRollAttacker
                          ? `<button type="button" class="btn btn-sm btn-danger" id="btn-u-trace-tally" style="width: 100%;" ${res.damageApplied ? 'disabled' : ''}>
                              ${res.damageApplied ? `✓ Security Tally Escalated (+${netSucc})` : `Escalate Host Security Tally (+${netSucc})`}
                             </button>`
                          : `<span class="badge" style="color: var(--accent-amber);">Waiting for GM to Escalate Tally</span>`
                      }
                    `
                        : `
                      <p style="font-size: 11px; color: var(--text-primary); margin-bottom: 8px;">
                        Tar IC latched onto ${escapeHtml(defender.name)} with <strong>${netSucc} net success${netSucc === 1 ? '' : 'es'}</strong> (0 Persona damage boxes).
                        Select an active program to crash:
                      </p>
                      ${
                        activeProgs.length === 0
                          ? `<span class="badge" style="color: var(--text-muted);">No active programs loaded on ${escapeHtml(defender.name)}</span>`
                          : `
                        <div class="form-row" style="align-items: end; margin-bottom: 0;">
                          <div class="form-group" style="margin-bottom: 0; flex: 2;">
                            <label>Active Program</label>
                            <select class="form-control" id="u-tar-prog">
                              ${activeProgs.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (R${p.rating})</option>`).join('')}
                            </select>
                          </div>
                          ${
                            canRollDefender
                              ? `<button type="button" class="btn btn-sm btn-danger" id="btn-u-tar-crash" ${res.damageApplied ? 'disabled' : ''}>${res.damageApplied ? '✓ Crashed' : 'Crash Program'}</button>`
                              : `<span class="badge" style="color: var(--accent-amber);">Waiting for GM / Defender</span>`
                          }
                        </div>
                      `
                      }
                    `
                    }
                  </div>
                `;
              })()
            : `
        <div class="status-card">
          <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-secondary); display: block; margin-bottom: 8px;">
            3. MATRIX RESISTANCE (${outcome.stagedPower}${outcome.stagedLevel})
          </strong>
          <div class="form-row" style="margin-bottom: 6px;">
            <div class="form-group" style="margin-bottom: 0;">
              <label>Resist Dice</label>
              <input type="text" class="form-control" value="${outcome.baseResistanceDice + clampedSoakPool}D6 vs TN ${outcome.resistanceTn}" disabled />
            </div>
            <div class="form-group" style="margin-bottom: 0;">
              <label>${outcome.allowHackingPool ? `Soak Hack Pool (Avail ${availDefPool})` : 'Hack Pool Blocked'}</label>
              <input type="number" min="0" max="${availDefPool}" class="form-control" id="u-soak-pool" value="${clampedSoakPool}" ${!outcome.allowHackingPool ? 'disabled' : ''} />
            </div>
          </div>
          <button type="button" class="btn btn-primary" id="btn-u-mat-soak" style="width: 100%;" ${state.dicePending || !canRollDefender ? 'disabled' : ''}>
            ROLL MATRIX RESISTANCE (${outcome.baseResistanceDice + clampedSoakPool}D6 vs TN ${outcome.resistanceTn})
          </button>
          ${
            res.soakResult
              ? `
            <div style="margin-top: 8px; display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <span style="font-size: 11px;">Soak [${res.soakResult.dice.join(', ')}] → <strong>${outcome.finalLevelLabel}</strong></span>
              ${
                outcome.boxesToApply > 0
                  ? renderApplyButton({
                      id: 'btn-u-apply-dmg',
                      applied: res.damageApplied,
                      canApply: canRollDefender,
                      label: `Apply ${outcome.boxesToApply} ${outcome.damageCategory.toUpperCase()} Boxes`,
                      appliedLabel: '✓ Applied'
                    })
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
    `;

    container.querySelector('#u-mat-prog-select')?.addEventListener('change', (e) => {
      const prg = (attacker.programs || []).find((p) => p.id === e.target.value);
      if (!prg) return updateRes({ selectedProgramId: '' });
      updateRes({
        selectedProgramId: prg.id,
        matrixUtilityName: prg.name,
        matrixUtilityRating: prg.rating,
        damageCode: prg.damageCode || '6M'
      });
    });
    container.querySelector('#u-mat-util')?.addEventListener('change', (e) => updateRes({ matrixUtilityName: sanitizeName(e.target.value, 'Utility') }));
    container.querySelector('#u-dmg-code')?.addEventListener('change', (e) => updateRes({ damageCode: sanitizeDamageCode(e.target.value, '6M') }));
    container.querySelector('#u-mat-cat')?.addEventListener('change', (e) => updateRes({ matrixDamageCategory: e.target.value }));
    container.querySelector('#u-skill')?.addEventListener('change', (e) => updateRes({ skillRating: clampInt(e.target.value, 1, 20, 6) }));
    container.querySelector('#u-mat-rat')?.addEventListener('change', (e) => updateRes({ matrixUtilityRating: clampInt(e.target.value, 1, 15, 6) }));
    container.querySelector('#u-atk-pool')?.addEventListener('change', (e) => updateRes({ attackerPoolDice: clampInt(e.target.value, 0, maxAtkPool, 0) }));
    container.querySelector('#u-def-skill')?.addEventListener('change', (e) => updateRes({ defenderSkill: clampInt(e.target.value, 1, 20, 4) }));
    container.querySelector('#u-def-pool')?.addEventListener('change', (e) => updateRes({ defenderPoolDice: clampInt(e.target.value, 0, availDefPool, 0) }));
    container.querySelector('#u-soak-pool')?.addEventListener('change', (e) => updateRes({ soakPoolDice: clampInt(e.target.value, 0, availDefPool, 0) }));

    container.querySelector('#btn-u-mat-atk')?.addEventListener('click', async () => {
      try {
        if (clampedAtkPool > 0) await adjustCombatantPool(attacker.id, 'hacking', -clampedAtkPool);
        const atkRes = await executeSR3Roll({
          diceCount: atkDice,
          baseTn: atkTn,
          tnModifier: 0,
          testType: 'success',
          ruleOfSix: true,
          label: `${attacker.name} — ${res.matrixUtilityName || 'Attack'} vs ${defender.name}`,
          rollTarget: state.diceForm?.rollTarget || 'everyone'
        });
        updateRes({ attackerPoolDice: 0, attackResult: atkRes, defenseResult: null, soakResult: null, damageApplied: false });
      } catch (err) {
        await notifyError(err, 'Cybercombat attack roll failed.');
      }
    });

    container.querySelector('#btn-u-mat-def')?.addEventListener('click', async () => {
      try {
        const defPool = defProf.isIC ? 0 : clampInt(container.querySelector('#u-def-pool')?.value, 0, availDefPool, 0);
        const defSkill = defProf.isIC ? defProf.rating : clampInt(container.querySelector('#u-def-skill')?.value, 1, 20, defProf.evasion || 4);
        const defShield = defProf.isIC ? 0 : (defProf.shieldUtility || 0);
        if (defPool > 0) await adjustCombatantPool(defender.id, 'hacking', -defPool);
        const defRes = await executeSR3Roll({
          diceCount: Math.max(1, defSkill + defShield + defPool),
          baseTn: defTn,
          tnModifier: 0,
          testType: 'success',
          ruleOfSix: true,
          label: `${defender.name} — Matrix Evasion${defShield ? ` (+Shield ${defShield})` : ''}`,
          rollTarget: state.diceForm?.rollTarget || 'everyone'
        });
        updateRes({ defenderSkill: defSkill, defenderPoolDice: 0, defenseResult: defRes, soakResult: null, damageApplied: false });
      } catch (err) {
        await notifyError(err, 'Matrix evasion roll failed.');
      }
    });

    container.querySelector('#btn-u-mat-soak')?.addEventListener('click', async () => {
      try {
        if (clampedSoakPool > 0) await adjustCombatantPool(defender.id, 'hacking', -clampedSoakPool);
        const soakRes = await executeSR3Roll({
          diceCount: outcome.baseResistanceDice + clampedSoakPool,
          baseTn: outcome.resistanceTn,
          tnModifier: 0,
          testType: 'success',
          ruleOfSix: true,
          label: `${defender.name} — Matrix Resistance (${outcome.stagedPower}${outcome.stagedLevel})`,
          rollTarget: state.diceForm?.rollTarget || 'everyone'
        });
        updateRes({ soakPoolDice: 0, soakResult: soakRes, damageApplied: false });
      } catch (err) {
        await notifyError(err, 'Matrix resistance roll failed.');
      }
    });

    container.querySelector('#btn-u-apply-dmg')?.addEventListener('click', async () => {
      if (!canRollDefender || res.damageApplied || outcome.boxesToApply <= 0) return;
      const track = outcome.damageCategory === 'physical' ? 'physical' : outcome.damageCategory === 'stun' ? 'stun' : 'persona';
      await applyCrossPlaneDamage(defender.id, track, outcome.boxesToApply);
      updateRes({ damageApplied: true });
    });

    container.querySelector('#btn-u-trace-tally')?.addEventListener('click', async () => {
      if (!canRollAttacker || res.damageApplied) return;
      const currentTally = Number(encounter.matrixHost?.securityTally) || 0;
      await updateMatrixHost({ securityTally: currentTally + netSucc });
      updateRes({ damageApplied: true });
    });

    container.querySelector('#btn-u-tar-crash')?.addEventListener('click', async () => {
      if (!canRollDefender || res.damageApplied) return;
      const progId = container.querySelector('#u-tar-prog')?.value;
      if (!progId) return;
      await patchEntity(defender.id, (curr) => ({
        ...curr,
        programs: (curr.programs || []).map((p) => (p.id === progId ? { ...p, active: false } : p))
      }));
      updateRes({ damageApplied: true });
    });
    return;
  }

  // =========================================================================
  // 4. VEHICLE SENSOR GUNNERY & VEHICLE RAM (SPLIT STEP 1 / STEP 2 / STEP 3)
  // =========================================================================
  if (sourceId === ATTACK_SOURCES.VEHICLE_GUNNERY || sourceId === ATTACK_SOURCES.VEHICLE_RAM) {
    const isRam = sourceId === ATTACK_SOURCES.VEHICLE_RAM;
    const gunCalc = calculateSensorGunneryParameters(
      attacker,
      defender,
      { gunnerySkill: res.skillRating, controlPoolAtk: res.attackerPoolDice },
      encounter.environment,
      allEntities
    );
    const availCtrlPool = gunCalc.prof.isJumpedIn ? Number(gunCalc.prof.controlPool.current) || 0 : 0;
    const maxCtrlPool = gunCalc.prof.isJumpedIn ? Math.min(Number(res.skillRating) || 1, availCtrlPool) : 0;

    const defProf = defender.type === ENTITY_TYPES.VEHICLE ? getRiggedVehicleProfile(defender, allEntities) : null;
    const isDefAutonomous = Boolean(defProf && !defProf.isJumpedIn);
    const defAutoDice = isDefAutonomous
      ? Math.max(Number(defender.vehicle?.pilot) || 0, Number(defender.vehicle?.autonav) || 0)
      : 0;
    const defAvailPool = defProf
      ? (defProf.isJumpedIn ? Number(defProf.controlPool.current) || 0 : defAutoDice)
      : Number(defPools.combat?.current) || 0;
    const defPoolSpend = Math.min(defAvailPool, Math.max(0, Number(res.defenderPoolDice) || (isDefAutonomous ? defAutoDice : 0)));
    const defEvasionTn = defProf ? Math.max(2, defProf.handling) : 4;
    const vehWeapons = Array.isArray(attacker.weapons) ? attacker.weapons : [];
    const selectedVehWpn = res.selectedWeaponId ? vehWeapons.find((w) => w.id === res.selectedWeaponId) || null : null;

    const atkSucc = res.attackResult?.successes || 0;
    const defSucc = res.defenseResult?.successes || 0;
    const netSucc = Math.max(0, atkSucc - defSucc);

    const vehModeAdj = getFiringModeAdjustments({
      attackType: 'ranged',
      firingMode: selectedVehWpn ? selectedVehWpn.firingMode : 'sa',
      faRounds: 6,
      recoilComp: selectedVehWpn ? selectedVehWpn.recoilComp : 0,
      baseDamageCode: res.damageCode || '10S',
      ammoType: selectedVehWpn ? selectedVehWpn.ammoType || 'regular' : 'regular',
      availableAmmo: selectedVehWpn ? Number(selectedVehWpn.ammoCurrent) || 0 : null
    });

    const gunDmg = calculateDamageAndSoak({
      defender,
      attackType: 'ranged',
      modifiedPower: vehModeAdj.modifiedPower,
      modifiedLevelIndex: vehModeAdj.modifiedLevelIndex,
      baseDamageType: 'physical',
      ammoArmorMod: vehModeAdj.ammoArmorMod || 0,
      forceStun: Boolean(vehModeAdj.forceStun),
      isAntiVehicular: true,
      netAttackSuccesses: Math.max(1, netSucc),
      soakSuccesses: res.soakResult?.successes || 0
    });

    const ramDmg = calculateRamDamageOutcome({
      attackerVehicle: attacker,
      defender,
      ramSpeed: res.ramSpeed || 80,
      ramType: res.ramType || 't_bone',
      netAttackSuccesses: Math.max(1, netSucc),
      soakSuccesses: res.soakResult?.successes || 0
    });

    const activeTn = isRam ? ramDmg.resistanceTn : gunDmg.resistanceTn;
    const activeBoxes = isRam ? ramDmg.boxesToApply : gunDmg.boxesToApply;
    const activeLabel = isRam ? ramDmg.finalLevelLabel : gunDmg.finalLevelLabel;
    const activeTrack = isRam ? 'physical' : gunDmg.finalDamageType;
    const crashReq =
      defender.type === ENTITY_TYPES.VEHICLE &&
      activeBoxes > 0 &&
      (activeBoxes >= 6 || (Number(defender.condition?.physical) || 0) + activeBoxes >= 10);
    const defBody = defender.type === ENTITY_TYPES.VEHICLE
      ? Math.max(1, Number(defender.vehicle?.body) || 3)
      : Math.max(1, Number(defender.attributes?.body) || 4);

    container.innerHTML = `
      <div class="status-card" style="margin-bottom: 10px;">
        <strong style="font-size: 11px; letter-spacing: 0.04em; color: #38bdf8; display: block; margin-bottom: 8px;">
          1. ${isRam ? 'VEHICLE RAMMING ATTACK' : 'VEHICLE SENSOR GUNNERY ATTACK'}
        </strong>
        ${
          !isRam
            ? `
          ${
            vehWeapons.length > 0
              ? `
            <div class="form-group">
              <label>Saved Turret / Mounted Weapon</label>
              <select class="form-control" id="u-veh-wpn-select">
                <option value="">-- Custom Turret Weapon --</option>
                ${vehWeapons
                  .map(
                    (w) =>
                      `<option value="${escapeHtml(w.id)}" ${selectedVehWpn?.id === w.id ? 'selected' : ''}>${escapeHtml(w.name)} (${escapeHtml(w.damageCode)} • ${w.ammoCurrent}/${w.ammoMax} rds)</option>`
                  )
                  .join('')}
              </select>
            </div>
          `
              : ''
          }
          <div class="form-row">
            <div class="form-group">
              <label>Mounted Weapon</label>
              <input type="text" class="form-control" id="u-veh-wpn" value="${escapeHtml(res.weaponName || 'Vehicle Turret')}" />
            </div>
            <div class="form-group">
              <label>Damage Code</label>
              <input type="text" class="form-control" id="u-dmg-code" value="${escapeHtml(res.damageCode || '10S')}" />
            </div>
          </div>
          ${
            selectedVehWpn && (selectedVehWpn.firingMode === 'bf' || selectedVehWpn.firingMode === 'fa')
              ? `<div style="font-size: 10px; font-family: var(--font-mono); color: var(--accent-amber); margin-bottom: 6px;">Burst/Auto Adjusted Damage: <strong>${vehModeAdj.modifiedCode}</strong> (${selectedVehWpn.firingMode.toUpperCase()} • ${vehModeAdj.roundsFired} rds)</div>`
              : ''
          }
        `
            : `
          <div class="form-row">
            <div class="form-group">
              <label>Impact Speed</label>
              <input type="number" min="10" max="500" class="form-control" id="u-ram-speed" value="${res.ramSpeed || 80}" />
            </div>
            <div class="form-group">
              <label>Collision Angle</label>
              <select class="form-control" id="u-ram-type">
                <option value="t_bone" ${(res.ramType || 't_bone') === 't_bone' ? 'selected' : ''}>T-Bone / Sideswipe (Moderate)</option>
                <option value="head_on" ${res.ramType === 'head_on' ? 'selected' : ''}>Head-On Collision (Serious)</option>
              </select>
            </div>
          </div>
        `
        }
        <div class="form-row">
          <div class="form-group">
            <label>${gunCalc.prof.isJumpedIn ? (isRam ? 'Vehicle Skill' : 'Gunnery Skill') : 'Pilot / Autonav'}</label>
            <input type="number" min="1" max="20" class="form-control" id="u-skill" value="${gunCalc.gunnerySkill}" ${!gunCalc.prof.isJumpedIn ? 'disabled' : ''} />
          </div>
          <div class="form-group">
            <label>Control Pool (Max ${maxCtrlPool})</label>
            <input type="number" min="0" max="${maxCtrlPool}" class="form-control" id="u-atk-pool" value="${gunCalc.poolSpent}" ${!gunCalc.prof.isJumpedIn ? 'disabled' : ''} />
          </div>
        </div>

        <button type="button" class="btn btn-primary" id="btn-u-veh-atk" style="width: 100%;" ${state.dicePending || !canRollAttacker ? 'disabled' : ''}>
          ${isRam ? `ROLL RAM ATTACK (${gunCalc.totalDice}D6 vs TN ${Math.max(2, gunCalc.prof.handling)})` : `ROLL SENSOR GUNNERY (${gunCalc.totalDice}D6 vs TN ${gunCalc.effectiveTn})`}
        </button>

        ${
          res.attackResult
            ? `
          <div style="margin-top: 8px; padding: 6px 8px; border-radius: 4px; background: rgba(56, 189, 248, 0.12); border: 1px solid #38bdf8; display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 12px;"><strong>Attacker:</strong> [${res.attackResult.dice.join(', ')}]</span>
            <span class="badge" style="color: ${atkSucc > 0 ? 'var(--accent-green)' : 'var(--accent-secondary)'};">${atkSucc} SUCCESS${atkSucc === 1 ? '' : 'ES'}</span>
          </div>
        `
            : ''
        }
      </div>

      ${
        res.attackResult && atkSucc > 0
          ? `
        <div class="status-card" style="margin-bottom: 10px;">
          <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-primary); display: block; margin-bottom: 8px;">
            2. DEFENDER EVASION / DODGE
          </strong>
          <div class="form-row">
            <div class="form-group">
              <label>${defProf ? (defProf.isJumpedIn ? `Control Pool (Avail ${defAvailPool})` : `Pilot / Autonav Evasion (Max ${defAvailPool})`) : `Combat Pool (Avail ${defAvailPool})`}</label>
              <input type="number" min="0" max="${defAvailPool}" class="form-control" id="u-def-pool" value="${defPoolSpend}" />
            </div>
            <div class="form-group" style="justify-content: flex-end;">
              <button type="button" class="btn btn-primary" id="btn-u-veh-def" style="margin-top: 14px;" ${state.dicePending || !canRollDefender ? 'disabled' : ''}>
                ${defPoolSpend > 0 ? `Roll Evasion (${defPoolSpend}D6 vs TN ${defEvasionTn})` : 'Skip Evasion (0 Dice)'}
              </button>
            </div>
          </div>
          ${
            res.defenseResult
              ? `
            <div style="font-size: 11px; display: flex; justify-content: space-between; align-items: center;">
              <span><strong>Evasion:</strong> [${res.defenseResult.dice.join(', ')}] (${defSucc} succ)</span>
              <span class="badge" style="color: ${netSucc > 0 ? 'var(--accent-secondary)' : 'var(--accent-green)'};">
                ${netSucc > 0 ? `HIT! ${netSucc} NET SUCCESS${netSucc === 1 ? '' : 'ES'}` : 'EVADED / MISSED'}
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
        res.attackResult && res.defenseResult && netSucc > 0
          ? (() => {
              const defSoakAvail = !defProf ? Number(defPools.combat?.current) || 0 : 0;
              const clampedVehSoakPool = Math.min(defSoakAvail, Math.max(0, Number(res.soakPoolDice) || 0));
              return `
        <div class="status-card">
          <strong style="font-size: 11px; letter-spacing: 0.04em; color: var(--accent-secondary); display: block; margin-bottom: 8px;">
            3. HULL / DAMAGE RESISTANCE (${isRam ? `${ramDmg.stagedPower}${ramDmg.stagedLevel}` : `${gunDmg.stagedPower}${gunDmg.stagedLevel}`})
          </strong>
          ${
            !defProf
              ? `
            <div class="form-row" style="margin-bottom: 6px;">
              <div class="form-group" style="margin-bottom: 0;">
                <label>Defender Body</label>
                <input type="text" class="form-control" value="${defBody}D6" disabled />
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label>Soak Combat Pool (Avail ${defSoakAvail})</label>
                <input type="number" min="0" max="${defSoakAvail}" class="form-control" id="u-veh-soak-pool" value="${clampedVehSoakPool}" />
              </div>
            </div>
          `
              : ''
          }
          <button type="button" class="btn btn-primary" id="btn-u-veh-soak" style="width: 100%;" ${state.dicePending || !canRollDefender ? 'disabled' : ''}>
            ROLL TARGET RESISTANCE (${defBody + clampedVehSoakPool}D6 vs TN ${activeTn})
          </button>`;
            })()
          ${
            res.soakResult
              ? `
            <div style="margin-top: 8px; display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap;">
              <span style="font-size: 11px;">Soak [${res.soakResult.dice.join(', ')}] → <strong>${activeLabel}</strong></span>
              ${
                activeBoxes > 0
                  ? renderApplyButton({
                      id: 'btn-u-apply-dmg',
                      applied: res.damageApplied,
                      canApply: canRollDefender,
                      label: `Apply ${activeBoxes} ${activeTrack.toUpperCase()} Boxes`,
                      appliedLabel: '✓ Applied'
                    })
                  : `<span class="badge" style="color: var(--accent-green);">Soaked</span>`
              }
            </div>
            ${
              crashReq
                ? `
              <div style="margin-top: 8px; padding: 6px 8px; border-radius: 4px; background: rgba(245, 158, 11, 0.14); border: 1px solid var(--accent-amber); display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <span style="font-size: 11px; color: var(--accent-amber);"><strong>CRASH TEST REQUIRED (SR3 p. 149)</strong></span>
                <button type="button" class="btn btn-sm btn-primary" id="btn-u-open-crash">Roll Crash Test ▶</button>
              </div>
            `
                : ''
            }
            ${
              isRam
                ? `
              <div style="margin-top: 6px; padding: 6px 8px; border-radius: 4px; background: var(--bg-input); border: 1px solid var(--border-color); font-size: 11px; color: var(--text-muted);">
                <strong>Ramming Self-Damage (${escapeHtml(attacker.name)}):</strong>
                ${
                  ramDmg.selfBounce
                    ? `Bounced off attacker Hardened Armor (Self ${ramDmg.selfPower}${ramDmg.selfLevel} &le; Armor).`
                    : `${ramDmg.selfPower}${ramDmg.selfLevel} (Resist ${ramDmg.atkBody}D6 + ${ramDmg.selfAutoSoak} Auto vs TN ${ramDmg.selfResistanceTn}).`
                }
              </div>
            `
                : ''
            }
          `
              : ''
          }
        </div>
      `
          : ''
      }
    `;

    container.querySelector('#u-veh-wpn-select')?.addEventListener('change', (e) => {
      const wpn = vehWeapons.find((w) => w.id === e.target.value);
      if (!wpn) return updateRes({ selectedWeaponId: '' });
      updateRes({
        selectedWeaponId: wpn.id,
        weaponName: wpn.name,
        damageCode: wpn.damageCode || '10S'
      });
    });
    container.querySelector('#u-veh-wpn')?.addEventListener('change', (e) => updateRes({ weaponName: sanitizeName(e.target.value, 'Turret') }));
    container.querySelector('#u-dmg-code')?.addEventListener('change', (e) => updateRes({ damageCode: sanitizeDamageCode(e.target.value, '10S') }));
    container.querySelector('#u-skill')?.addEventListener('change', (e) => updateRes({ skillRating: clampInt(e.target.value, 1, 20, 5) }));
    container.querySelector('#u-atk-pool')?.addEventListener('change', (e) => updateRes({ attackerPoolDice: clampInt(e.target.value, 0, maxCtrlPool, 0) }));
    container.querySelector('#u-ram-speed')?.addEventListener('change', (e) => updateRes({ ramSpeed: clampInt(e.target.value, 10, 500, 80) }));
    container.querySelector('#u-ram-type')?.addEventListener('change', (e) => updateRes({ ramType: e.target.value }));
    container.querySelector('#u-def-pool')?.addEventListener('change', (e) => updateRes({ defenderPoolDice: clampInt(e.target.value, 0, defAvailPool, 0) }));

    container.querySelector('#btn-u-veh-atk')?.addEventListener('click', async () => {
      try {
        if (gunCalc.poolSpent > 0 && gunCalc.prof.isJumpedIn && gunCalc.prof.rigger) {
          await adjustCombatantPool(gunCalc.prof.rigger.id, 'control', -gunCalc.poolSpent);
        }
        if (!isRam && selectedVehWpn && (Number(selectedVehWpn.ammoCurrent) || 0) > 0) {
          const rds = selectedVehWpn.firingMode === 'fa' ? 6 : selectedVehWpn.firingMode === 'bf' ? 3 : 1;
          await patchEntity(attacker.id, (curr) => ({
            ...curr,
            weapons: (curr.weapons || []).map((w) =>
              w.id === selectedVehWpn.id ? { ...w, ammoCurrent: Math.max(0, (Number(w.ammoCurrent) || 0) - rds) } : w
            )
          }));
        }
        const atkTn = isRam ? Math.max(2, gunCalc.prof.handling) : gunCalc.effectiveTn;
        const atkRes = await executeSR3Roll({
          diceCount: gunCalc.totalDice,
          baseTn: atkTn,
          tnModifier: 0,
          testType: 'success',
          ruleOfSix: true,
          label: `${attacker.name} — ${isRam ? `Ram (${res.ramSpeed || 80} km/h)` : res.weaponName || 'Turret'} vs ${defender.name}`,
          rollTarget: state.diceForm?.rollTarget || 'everyone'
        });
        if (!isRam) {
          await triggerCombatAttackVfx({
            attacker,
            defender,
            attackType: 'ranged',
            firingMode: 'fa',
            weaponName: res.weaponName || 'Turret',
            hit: atkRes.successes > 0,
            enabled: vfxEnabled
          });
        }
        updateRes({ attackerPoolDice: 0, attackResult: atkRes, defenseResult: null, soakResult: null, damageApplied: false });
      } catch (err) {
        await notifyError(err, 'Vehicle attack roll failed.');
      }
    });

    container.querySelector('#btn-u-veh-def')?.addEventListener('click', async () => {
      try {
        const pool = clampInt(container.querySelector('#u-def-pool')?.value, 0, defAvailPool, 0);
        if (pool === 0) {
          updateRes({ defenderPoolDice: 0, defenseResult: { dice: [], successes: 0, isGlitch: false }, soakResult: null, damageApplied: false });
          return;
        }
        if (defProf && defProf.isJumpedIn && defProf.rigger) {
          await adjustCombatantPool(defProf.rigger.id, 'control', -pool);
        } else if (!defProf) {
          await adjustCombatantPool(defender.id, 'combat', -pool);
        }
        const defRes = await executeSR3Roll({
          diceCount: pool,
          baseTn: defEvasionTn,
          tnModifier: 0,
          testType: 'success',
          ruleOfSix: true,
          label: `${defender.name} — Evasive Maneuver`,
          rollTarget: state.diceForm?.rollTarget || 'everyone'
        });
        updateRes({ defenderPoolDice: 0, defenseResult: defRes, soakResult: null, damageApplied: false });
      } catch (err) {
        await notifyError(err, 'Vehicle evasion roll failed.');
      }
    });

    container.querySelector('#u-veh-soak-pool')?.addEventListener('change', (e) => {
      const avail = !defProf ? Number(defPools.combat?.current) || 0 : 0;
      updateRes({ soakPoolDice: clampInt(e.target.value, 0, avail, 0) });
    });

    container.querySelector('#btn-u-veh-soak')?.addEventListener('click', async () => {
      try {
        const avail = !defProf ? Number(defPools.combat?.current) || 0 : 0;
        const soakPool = !defProf ? clampInt(container.querySelector('#u-veh-soak-pool')?.value, 0, avail, 0) : 0;
        if (soakPool > 0) {
          await adjustCombatantPool(defender.id, 'combat', -soakPool);
        }
        const soakRes = await executeSR3Roll({
          diceCount: defBody + soakPool,
          baseTn: activeTn,
          tnModifier: 0,
          testType: 'success',
          ruleOfSix: true,
          label: `${defender.name} — Hull / Damage Resistance`,
          rollTarget: state.diceForm?.rollTarget || 'everyone'
        });
        updateRes({ soakPoolDice: 0, soakResult: soakRes, damageApplied: false });
      } catch (err) {
        await notifyError(err, 'Vehicle resistance roll failed.');
      }
    });

    container.querySelector('#btn-u-apply-dmg')?.addEventListener('click', async () => {
      if (!canRollDefender || res.damageApplied || activeBoxes <= 0) return;
      await applyCrossPlaneDamage(defender.id, activeTrack, activeBoxes);
      updateRes({ damageApplied: true });
    });

    container.querySelector('#btn-u-open-crash')?.addEventListener('click', () => {
      setState({
        combatSubTab: COMBAT_SUBTABS.ENTITY_OPS,
        selectedVehicleId: defender.id,
        riggingSubTab: RIGGING_SUBTABS.OPERATIONS,
        riggingOpForm: { ...state.riggingOpForm, testMode: 'crash', rollResult: null }
      });
    });
  }
}
