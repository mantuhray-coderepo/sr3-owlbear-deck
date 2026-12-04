/**
 * SR3 Magic & Astral rules engine.
 * Calculates Sorcery casting TNs, Spell Drain (Stun vs Physical when Force > Magic),
 * Conjuring TNs/Drain, Astral attributes, and Astral Combat damage resistance.
 */
import { getCombatantModifierBreakdown } from 'https://sr3-owlbear-deck.onrender.com/src/rules/modifiers.js';

const DRAIN_LEVELS = ['None', 'L', 'M', 'S', 'D'];
const DRAIN_BOXES = { None: 0, L: 1, M: 3, S: 6, D: 10 };
const DRAIN_LABELS = {
  None: 'No Drain',
  L: 'Light (1 Box)',
  M: 'Moderate (3 Boxes)',
  S: 'Serious (6 Boxes)',
  D: 'Deadly (10 Boxes)'
};

export function calculateSpellcastingParameters(caster, target, form, environment, allEntities = []) {
  const casterMods = getCombatantModifierBreakdown(caster, environment, allEntities);
  const force = Math.max(1, Number(form.force) || 1);
  const casterMagic = Number(caster?.attributes?.magic) || 0;

  let baseTn = 4;
  if (form.baseTnMode === 'target_attr' && target) {
    baseTn =
      form.spellType === 'physical'
        ? Number(target?.attributes?.body) || Number(target?.vehicle?.body) || 4
        : Number(target?.attributes?.willpower) || 4;
  } else if (form.baseTnMode === 'object_res') {
    baseTn = Math.max(2, Number(form.fixedTn) || 4);
  } else {
    baseTn = Math.max(2, Number(form.fixedTn) || 4);
  }

  const effectiveTn = Math.max(2, baseTn + casterMods.spellcastingTnMod);
  const totalCastDice =
    (Number(form.sorcerySkill) || 1) +
    (Number(form.focusBonus) || 0) +
    Math.max(0, Number(form.spellPoolCast) || 0);

  const baseDrainTn = Math.max(2, Math.floor(force / 2) + (Number(form.drainTnMod) || 0));
  const baseLevelIdx = Math.max(1, DRAIN_LEVELS.indexOf(form.drainLevel || 'M'));
  const isPhysicalDrain = force > casterMagic;

  return {
    force,
    baseTn,
    effectiveTn,
    totalCastDice,
    drainTn: baseDrainTn,
    baseLevel: DRAIN_LEVELS[baseLevelIdx],
    baseLevelIdx,
    isPhysicalDrain,
    drainTrack: isPhysicalDrain ? 'physical' : 'stun',
    breakdown: [
      `Base ${baseTn}`,
      casterMods.woundTn ? `Wound +${casterMods.woundTn}` : null,
      casterMods.sustainTn ? `Sustain +${casterMods.sustainTn}` : null,
      casterMods.backgroundCount ? `BG Count +${casterMods.backgroundCount}` : null,
      casterMods.customTnMod ? `Custom ${casterMods.customTnMod >= 0 ? `+${casterMods.customTnMod}` : casterMods.customTnMod}` : null
    ].filter(Boolean)
  };
}

export function calculateSpellDrainOutcome(caster, spellParams, drainSuccesses = 0, environment = null, allEntities = []) {
  const casterMods = getCombatantModifierBreakdown(caster, environment, allEntities);
  const effectiveDrainTn = Math.max(2, spellParams.drainTn + casterMods.woundTn + casterMods.sustainTn);
  const stageDown = Math.floor((Number(drainSuccesses) || 0) / 2);
  const finalIdx = Math.max(0, spellParams.baseLevelIdx - stageDown);
  const finalLevel = DRAIN_LEVELS[finalIdx];

  return {
    effectiveDrainTn,
    finalLevel,
    finalLevelLabel: DRAIN_LABELS[finalLevel] || 'No Drain',
    boxesToApply: DRAIN_BOXES[finalLevel] || 0,
    drainTrack: spellParams.drainTrack
  };
}

export function calculateConjuringParameters(caster, form, environment, allEntities = []) {
  const casterMods = getCombatantModifierBreakdown(caster, environment, allEntities);
  const force = Math.max(1, Number(form.force) || 1);
  const charisma = Math.max(1, Number(caster?.attributes?.charisma) || 1);
  const magic = Number(caster?.attributes?.magic) || 0;

  const baseTn = form.tradition === 'hermetic' ? force * 2 : force;
  const effectiveTn = Math.max(2, baseTn + casterMods.spellcastingTnMod);
  const totalDice = (Number(form.conjuringSkill) || 1) + (Number(form.focusBonus) || 0);

  let baseLevelIdx = 1;
  if (force > charisma * 2) baseLevelIdx = 4;
  else if (force > Math.floor(charisma * 1.5)) baseLevelIdx = 3;
  else if (force > charisma) baseLevelIdx = 2;

  const isPhysicalDrain = force > magic;

  return {
    force,
    baseTn,
    effectiveTn,
    totalDice,
    drainTn: Math.max(2, force),
    drainLevel: DRAIN_LEVELS[baseLevelIdx],
    baseLevelIdx,
    isPhysicalDrain,
    drainTrack: isPhysicalDrain ? 'physical' : 'stun'
  };
}

export function calculateConjuringDrainOutcome(conjParams, drainSuccesses = 0) {
  const stageDown = Math.floor((Number(drainSuccesses) || 0) / 2);
  const finalIdx = Math.max(0, conjParams.baseLevelIdx - stageDown);
  const finalLevel = DRAIN_LEVELS[finalIdx];

  return {
    finalLevel,
    finalLevelLabel: DRAIN_LABELS[finalLevel] || 'No Drain',
    boxesToApply: DRAIN_BOXES[finalLevel] || 0,
    drainTrack: conjParams.drainTrack
  };
}

export function getAstralProfile(entity) {
  const attr = entity?.attributes || {};
  const intelligence = Number(attr.intelligence) || 1;
  const charisma = Number(attr.charisma) || 1;
  const willpower = Number(attr.willpower) || 1;
  const isProjecting = entity?.astralState === 'projecting';

  const astralInitBase = isProjecting ? intelligence + 20 : intelligence;
  const sustainPenalty = (Number(entity?.sustainedSpells) || 0) * 2;

  return {
    astralBody: willpower,
    astralQuickness: intelligence,
    astralStrength: charisma,
    astralReaction: intelligence,
    astralInitBase,
    effectiveAstralInitBase: Math.max(0, astralInitBase - sustainPenalty),
    baseAstralDamagePower: charisma,
    baseAstralDamageCode: `${charisma}M`
  };
}

export function calculateAstralDamage({
  attacker,
  defender,
  weaponFocusRating = 0,
  netAttackSuccesses = 1,
  soakSuccesses = 0
}) {
  const atkProfile = getAstralProfile(attacker);
  const defProfile = getAstralProfile(defender);
  const basePower = atkProfile.baseAstralDamagePower + (Number(weaponFocusRating) || 0);

  const stageUp = Math.floor(Math.max(0, netAttackSuccesses - 1) / 2);
  const virtualIdx = 2 + stageUp;
  const overflow = Math.max(0, virtualIdx - 4);
  const stagedPower = basePower + overflow;
  const stagedLevel = DRAIN_LEVELS[Math.min(4, virtualIdx)];

  const stageDown = Math.floor((Number(soakSuccesses) || 0) / 2);
  const finalVirtual = Math.max(0, virtualIdx - stageDown);
  const finalLevel = DRAIN_LEVELS[Math.min(4, finalVirtual)];

  return {
    stagedPower,
    stagedLevel,
    resistanceTn: Math.max(2, stagedPower),
    defenderBody: defProfile.astralBody,
    finalLevel,
    finalLevelLabel: DRAIN_LABELS[finalLevel] || 'No Damage',
    boxesToApply: DRAIN_BOXES[finalLevel] || 0
  };
}
