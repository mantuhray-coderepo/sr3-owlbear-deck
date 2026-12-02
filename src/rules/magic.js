import { DRAIN_LEVELS } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getCombatantModifierBreakdown, getDefaultEnvironment } from 'https://sr3-owlbear-deck.onrender.com/src/rules/modifiers.js';
import { getInitiativePenalty } from 'https://sr3-owlbear-deck.onrender.com/src/rules/initiative.js';

const DRAIN_BOXES = {
  None: 0,
  L: 1,
  M: 3,
  S: 6,
  D: 10
};

const DRAIN_LABELS = {
  None: 'No Drain',
  L: 'Light (1 Box)',
  M: 'Moderate (3 Boxes)',
  S: 'Serious (6 Boxes)',
  D: 'Deadly (10 Boxes)'
};

/**
 * Calculates SR3 Spellcasting Target Number, dice pool, and base Drain code.
 */
export function calculateSpellcastingParameters(caster, target, form, environment = getDefaultEnvironment()) {
  const casterMods = getCombatantModifierBreakdown(caster, environment);
  const bgCount = Number(environment.backgroundCount) || 0;
  const force = Math.max(1, Math.min(12, Number(form.force) || 4));
  const spellType = form.spellType || 'mana';

  let baseTn = 4;
  let baseTnLabel = 'Base TN 4';

  if (form.baseTnMode === 'target_attr' && target) {
    if (spellType === 'mana') {
      baseTn = Number(target.attributes?.willpower) || 4;
      baseTnLabel = `Target Willpower (${baseTn})`;
    } else {
      baseTn = Number(target.attributes?.body) || Number(target.vehicle?.body) || 4;
      baseTnLabel = `Target Body (${baseTn})`;
    }
  } else if (form.baseTnMode === 'object_res') {
    baseTn = Math.max(4, Number(form.fixedTn) || 6);
    baseTnLabel = `Object Resistance (${baseTn})`;
  } else {
    baseTn = Math.max(2, Number(form.fixedTn) || 4);
    baseTnLabel = `Fixed TN (${baseTn})`;
  }

  // Mana spells do not suffer visual lighting/weather penalties; Physical spells do
  const visualMod = spellType === 'physical' ? casterMods.env.totalVisualTn : 0;
  const totalMod = casterMods.generalTnMod + visualMod + bgCount;
  const effectiveTn = Math.max(2, baseTn + totalMod);

  const skill = Math.max(1, Number(form.sorcerySkill) || 1);
  const focus = Math.max(0, Number(form.focusBonus) || 0);
  const poolCast = Math.max(0, Number(form.spellPoolCast) || 0);
  const totalCastDice = skill + focus + poolCast;

  // Drain Calculation: TN = floor(Force / 2) + drainTnMod + bgCount (min 2)
  const drainTnMod = Number(form.drainTnMod) || 0;
  const drainTn = Math.max(2, Math.floor(force / 2) + drainTnMod + bgCount);
  const baseLevelIdx = Math.max(1, DRAIN_LEVELS.indexOf(form.drainLevel || 'M'));
  const magicAttr = Number(caster.attributes?.magic) || 6;
  const isPhysicalDrain = force > magicAttr;

  return {
    force,
    baseTn,
    effectiveTn,
    totalCastDice,
    drainTn,
    drainTnMod,
    baseLevelIdx,
    baseLevel: DRAIN_LEVELS[baseLevelIdx],
    isPhysicalDrain,
    drainTrack: isPhysicalDrain ? 'physical' : 'stun',
    breakdown: [
      baseTnLabel,
      casterMods.woundTn ? `Wound +${casterMods.woundTn}` : null,
      casterMods.sustainTn ? `Sustain +${casterMods.sustainTn}` : null,
      visualMod ? `Env +${visualMod}` : null,
      bgCount ? `BG Count +${bgCount}` : null,
      casterMods.customTnMod ? `Custom ${casterMods.customTnMod >= 0 ? `+${casterMods.customTnMod}` : casterMods.customTnMod}` : null
    ].filter(Boolean)
  };
}

/**
 * Stages Spellcasting Drain down by -1 level per 2 Drain Resistance successes.
 * Note: Sustaining penalties (+2 TN) apply to Drain Resistance tests in SR3!
 */
export function calculateSpellDrainOutcome(caster, spellParams, drainSuccesses = 0, environment = getDefaultEnvironment()) {
  const casterMods = getCombatantModifierBreakdown(caster, environment);
  const effectiveDrainTn = Math.max(2, spellParams.drainTn + casterMods.generalTnMod);
  const stageDown = Math.floor((Number(drainSuccesses) || 0) / 2);
  const finalLevelIdx = Math.max(0, spellParams.baseLevelIdx - stageDown);
  const finalLevel = DRAIN_LEVELS[finalLevelIdx];

  return {
    effectiveDrainTn,
    finalLevel,
    finalLevelLabel: DRAIN_LABELS[finalLevel] || 'No Drain',
    boxesToApply: DRAIN_BOXES[finalLevel] || 0,
    drainTrack: spellParams.drainTrack
  };
}

/**
 * Calculates SR3 Spirit Conjuring parameters & Conjuring Drain.
 * Hermetic Elementals (rapid/non-ritual) use TN = Force * 2; Shamanic Nature Spirits use TN = Force.
 */
export function calculateConjuringParameters(caster, form, environment = getDefaultEnvironment()) {
  const casterMods = getCombatantModifierBreakdown(caster, environment);
  const bgCount = Number(environment.backgroundCount) || 0;
  const force = Math.max(1, Math.min(12, Number(form.force) || 4));
  const tradition = form.tradition || 'hermetic';

  const baseTn = tradition === 'hermetic' ? force * 2 : force;
  const effectiveTn = Math.max(2, baseTn + casterMods.generalTnMod + bgCount);

  const skill = Math.max(1, Number(form.conjuringSkill) || 1);
  const focus = Math.max(0, Number(form.focusBonus) || 0);
  const totalDice = skill + focus;

  // Conjuring Drain: TN = Force (+ general mods + BG), Damage Level based on Force vs Charisma
  const charisma = Math.max(1, Number(caster.attributes?.charisma) || 3);
  const magicAttr = Number(caster.attributes?.magic) || 6;

  let drainLevelIdx = 1; // Light
  if (force > charisma * 2) {
    drainLevelIdx = 4; // Deadly
  } else if (force > charisma * 1.5) {
    drainLevelIdx = 3; // Serious
  } else if (force > charisma) {
    drainLevelIdx = 2; // Moderate
  }

  const drainTn = Math.max(2, force + casterMods.generalTnMod + bgCount);
  const isPhysicalDrain = force > magicAttr;

  return {
    force,
    baseTn,
    effectiveTn,
    totalDice,
    drainTn,
    drainLevelIdx,
    drainLevel: DRAIN_LEVELS[drainLevelIdx],
    isPhysicalDrain,
    drainTrack: isPhysicalDrain ? 'physical' : 'stun'
  };
}

export function calculateConjuringDrainOutcome(conjuringParams, drainSuccesses = 0) {
  const stageDown = Math.floor((Number(drainSuccesses) || 0) / 2);
  const finalLevelIdx = Math.max(0, conjuringParams.drainLevelIdx - stageDown);
  const finalLevel = DRAIN_LEVELS[finalLevelIdx];

  return {
    finalLevel,
    finalLevelLabel: DRAIN_LABELS[finalLevel] || 'No Drain',
    boxesToApply: DRAIN_BOXES[finalLevel] || 0,
    drainTrack: conjuringParams.drainTrack
  };
}

/**
 * Computes SR3 Astral Space profile:
 * Astral Body = Willpower, Astral Quickness = Intelligence, Astral Strength = Charisma,
 * Astral Reaction = Intelligence, Astral Initiative = (Intelligence + 20) + 1D6.
 */
export function getAstralProfile(entity) {
  const a = entity.attributes || {};
  const intAttr = Number(a.intelligence) || 1;
  const wilAttr = Number(a.willpower) || 1;
  const chaAttr = Number(a.charisma) || 1;
  const magAttr = Number(a.magic) || 0;
  const modInfo = getInitiativePenalty(entity);

  const astralReaction = intAttr;
  const astralInitBase = intAttr + 20;
  const effectiveAstralInitBase = Math.max(0, astralInitBase - (modInfo.incapacitated ? 0 : modInfo.penalty));
  const astralCombatPoolMax = magAttr > 0 ? Math.floor((intAttr + wilAttr + chaAttr) / 2) : 0;

  return {
    isAwakened: magAttr > 0 || entity.type === 'critter',
    astralBody: wilAttr,
    astralQuickness: intAttr,
    astralStrength: chaAttr,
    astralReaction,
    astralInitBase,
    effectiveAstralInitBase,
    astralInitDice: 1,
    astralCombatPoolMax,
    baseAstralDamagePower: chaAttr,
    baseAstralDamageCode: `${chaAttr}M`
  };
}

/**
 * Resolves SR3 Astral Combat damage staging (Base Power = Charisma + Weapon Focus, Base Level = M).
 */
export function calculateAstralDamage({
  attacker,
  defender,
  weaponFocusRating = 0,
  netAttackSuccesses = 1,
  soakSuccesses = 0
}) {
  const atkAstral = getAstralProfile(attacker);
  const defAstral = getAstralProfile(defender);

  const basePower = atkAstral.baseAstralDamagePower + (Number(weaponFocusRating) || 0);
  const extraNet = Math.max(0, netAttackSuccesses - 1);
  const stageUp = Math.floor(extraNet / 2);

  let stagedLevelIdx = 2 + stageUp; // Base Moderate (2)
  let stagedPower = basePower;
  if (stagedLevelIdx > 4) {
    stagedPower += stagedLevelIdx - 4;
    stagedLevelIdx = 4;
  }

  // Astral Armor (e.g., spirits/dragons) reduces Power if present, otherwise TN = stagedPower (min 2)
  const astralArmor = Number(defender.astralArmor) || 0;
  const resistanceTn = Math.max(2, stagedPower - astralArmor);
  const stageDown = Math.floor((Number(soakSuccesses) || 0) / 2);
  const finalLevelIdx = Math.max(0, stagedLevelIdx - stageDown);
  const finalLevel = DRAIN_LEVELS[finalLevelIdx];

  return {
    stagedPower,
    stagedLevel: DRAIN_LEVELS[stagedLevelIdx],
    resistanceTn,
    defenderAstralBody: defAstral.astralBody,
    finalLevel,
    finalLevelLabel: DRAIN_LABELS[finalLevel] || 'No Damage',
    boxesToApply: DRAIN_BOXES[finalLevel] || 0
  };
}
