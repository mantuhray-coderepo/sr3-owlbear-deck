import { MOVEMENT_MODES, RANGE_BANDS } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getCombatantModifierBreakdown } from 'https://sr3-owlbear-deck.onrender.com/src/rules/modifiers.js';

const DAMAGE_LEVELS = ['None', 'L', 'M', 'S', 'D'];
const DAMAGE_BOXES = {
  None: 0,
  L: 1,
  M: 3,
  S: 6,
  D: 10
};

const DAMAGE_LABELS = {
  None: 'No Damage',
  L: 'Light (1 Box)',
  M: 'Moderate (3 Boxes)',
  S: 'Serious (6 Boxes)',
  D: 'Deadly (10 Boxes)'
};

export function parseDamageCode(codeStr = '6M') {
  const clean = String(codeStr || '6M').trim().toUpperCase();
  const match = clean.match(/^(\d+)\s*([LMSD])/);
  if (!match) {
    return { power: 6, level: 'M', levelIndex: 2 };
  }
  const power = Math.max(1, Number(match[1]) || 6);
  const level = match[2];
  const levelIndex = DAMAGE_LEVELS.indexOf(level);
  return {
    power,
    level,
    levelIndex: levelIndex > 0 ? levelIndex : 2
  };
}

export function getFiringModeAdjustments({
  attackType = 'ranged',
  firingMode = 'sa',
  faRounds = 6,
  recoilComp = 0,
  baseDamageCode = '9M'
}) {
  const base = parseDamageCode(baseDamageCode);

  if (attackType === 'melee') {
    return {
      roundsFired: 0,
      recoilAdded: 0,
      modifiedPower: base.power,
      modifiedLevelIndex: base.levelIndex,
      modifiedLevel: base.level,
      modifiedCode: `${base.power}${base.level}`
    };
  }

  let roundsFired = 1;
  let powerBonus = 0;
  let levelBonus = 0;

  if (firingMode === 'bf') {
    roundsFired = 3;
    powerBonus = 3;
    levelBonus = 1;
  } else if (firingMode === 'fa') {
    roundsFired = Math.max(4, Math.min(10, Number(faRounds) || 6));
    powerBonus = roundsFired;
    levelBonus = Math.floor(roundsFired / 3);
  }

  const recoilAdded = Math.max(0, roundsFired - (Number(recoilComp) || 0));
  const modifiedPower = base.power + powerBonus;
  const rawLevelIdx = base.levelIndex + levelBonus;
  const overflowSteps = Math.max(0, rawLevelIdx - 4);
  const finalPower = modifiedPower + overflowSteps;
  const modifiedLevelIndex = Math.min(4, rawLevelIdx);
  const modifiedLevel = DAMAGE_LEVELS[modifiedLevelIndex];

  return {
    roundsFired,
    recoilAdded,
    modifiedPower: finalPower,
    modifiedLevelIndex,
    modifiedLevel,
    modifiedCode: `${finalPower}${modifiedLevel}`
  };
}

export function calculateAttackParameters(attacker, defender, resolver, environment) {
  const attackerMods = getCombatantModifierBreakdown(attacker, environment);
  const modeAdj = getFiringModeAdjustments({
    attackType: resolver.attackType,
    firingMode: resolver.firingMode,
    faRounds: resolver.faRounds,
    recoilComp: resolver.recoilComp,
    baseDamageCode: resolver.damageCode
  });

  if (resolver.attackType === 'melee') {
    const baseTn = 4;
    const reachMod = Number(resolver.reachDiff) > 0 ? -Number(resolver.reachDiff) : 0;
    const calledShotMod = resolver.calledShot ? 4 : 0;
    const totalMod = attackerMods.meleeAttackTnMod + reachMod + calledShotMod;
    const effectiveTn = Math.max(2, baseTn + totalMod);

    return {
      baseTn,
      totalMod,
      effectiveTn,
      modeAdj,
      breakdown: [
        `Base 4`,
        attackerMods.woundTn ? `Wound +${attackerMods.woundTn}` : null,
        attackerMods.sustainTn ? `Sustain +${attackerMods.sustainTn}` : null,
        attackerMods.env.totalVisualTn ? `Env +${attackerMods.env.totalVisualTn}` : null,
        reachMod ? `Reach ${reachMod}` : null,
        calledShotMod ? `Called Shot +4` : null,
        attackerMods.customTnMod ? `Custom ${attackerMods.customTnMod >= 0 ? `+${attackerMods.customTnMod}` : attackerMods.customTnMod}` : null
      ].filter(Boolean)
    };
  }

  const rangeObj = RANGE_BANDS.find((r) => r.id === resolver.rangeBand) || RANGE_BANDS[0];
  const baseTn = rangeObj.baseTn;

  const defenderMovingMod = defender?.movement === MOVEMENT_MODES.RUNNING ? 2 : 0;
  const coverMod = Number(resolver.coverMod) || 0;
  const calledShotMod = resolver.calledShot ? 4 : 0;
  const friendsMod = (Number(resolver.friendsInMelee) || 0) * 2;
  const aimMod = attacker.smartlinkActive ? 0 : -Math.min(3, Math.max(0, Number(resolver.aimActions) || 0));

  const totalMod =
    attackerMods.rangedAttackTnMod +
    modeAdj.recoilAdded +
    defenderMovingMod +
    coverMod +
    calledShotMod +
    friendsMod +
    aimMod;

  const effectiveTn = Math.max(2, baseTn + totalMod);

  return {
    baseTn,
    totalMod,
    effectiveTn,
    modeAdj,
    breakdown: [
      `Range ${baseTn}`,
      attackerMods.woundTn ? `Wound +${attackerMods.woundTn}` : null,
      attackerMods.sustainTn ? `Sustain +${attackerMods.sustainTn}` : null,
      attackerMods.movementTn ? `Move +${attackerMods.movementTn}` : null,
      attackerMods.recoilTn ? `Prev Recoil +${attackerMods.recoilTn}` : null,
      modeAdj.recoilAdded ? `Shot Recoil +${modeAdj.recoilAdded}` : null,
      attackerMods.smartlinkBonus ? `Smartlink -2` : null,
      aimMod ? `Aim ${aimMod}` : null,
      attackerMods.env.totalVisualTn ? `Env +${attackerMods.env.totalVisualTn}` : null,
      defenderMovingMod ? `Target Running +2` : null,
      coverMod ? `Cover +${coverMod}` : null,
      friendsMod ? `Friends in Melee +${friendsMod}` : null,
      calledShotMod ? `Called Shot +4` : null,
      attackerMods.customTnMod ? `Custom ${attackerMods.customTnMod >= 0 ? `+${attackerMods.customTnMod}` : attackerMods.customTnMod}` : null
    ].filter(Boolean)
  };
}

export function calculateDefenseParameters(defender, resolver, environment) {
  const defMods = getCombatantModifierBreakdown(defender, environment);

  if (resolver.attackType === 'melee' && resolver.defenderMode === 'opposed') {
    const baseTn = 4;
    const reachMod = Number(resolver.reachDiff) < 0 ? Math.abs(Number(resolver.reachDiff)) : 0;
    const defaultMod = resolver.defenderDefaulting ? 4 : 0;
    const totalMod = defMods.meleeAttackTnMod + reachMod + defaultMod;
    const effectiveTn = Math.max(2, baseTn + totalMod);

    const baseSkill = resolver.defenderDefaulting
      ? Number(defender?.attributes?.strength) || Number(defender?.attributes?.quickness) || 1
      : Number(resolver.defenderSkill) || 1;
    const poolDice = resolver.defenderDefaulting ? 0 : Math.max(0, Number(resolver.defenderPoolDice) || 0);

    return {
      effectiveTn,
      totalDice: baseSkill + poolDice,
      poolDiceSpent: poolDice,
      breakdown: [
        `Base 4`,
        defMods.woundTn ? `Wound +${defMods.woundTn}` : null,
        defMods.sustainTn ? `Sustain +${defMods.sustainTn}` : null,
        defMods.env.totalVisualTn ? `Env +${defMods.env.totalVisualTn}` : null,
        reachMod ? `Reach +${reachMod}` : null,
        defaultMod ? `Defaulting +4` : null
      ].filter(Boolean)
    };
  }

  const baseTn = 4;
  const totalMod = defMods.generalTnMod;
  const effectiveTn = Math.max(2, baseTn + totalMod);
  const poolDice = Math.max(0, Number(resolver.defenderPoolDice) || 0);

  return {
    effectiveTn,
    totalDice: Math.max(1, poolDice),
    poolDiceSpent: poolDice,
    breakdown: [
      `Base 4`,
      defMods.woundTn ? `Wound +${defMods.woundTn}` : null,
      defMods.sustainTn ? `Sustain +${defMods.sustainTn}` : null
    ].filter(Boolean)
  };
}

export function calculateDamageAndSoak({
  defender,
  attackType = 'ranged',
  modifiedPower = 9,
  modifiedLevelIndex = 2,
  baseDamageType = 'physical',
  armorMod = 0,
  calledShotBypassArmor = false,
  netAttackSuccesses = 1,
  soakSuccesses = 0
}) {
  const rawArmor =
    attackType === 'melee'
      ? Number(defender?.armor?.impact) || Number(defender?.vehicle?.armor) || 0
      : Number(defender?.armor?.ballistic) || Number(defender?.vehicle?.armor) || 0;

  const effectiveArmor = calledShotBypassArmor
    ? 0
    : Math.max(0, rawArmor + (Number(armorMod) || 0));

  const convertedToStun =
    baseDamageType === 'physical' && effectiveArmor >= modifiedPower;
  const finalDamageType = convertedToStun ? 'stun' : baseDamageType;

  const extraNetSuccesses = Math.max(0, netAttackSuccesses - 1);
  const stageUpSteps = Math.floor(extraNetSuccesses / 2);

  // Track uncapped virtual level index (where > 4 represents Deadly +1 Power overflow steps)
  const virtualLevelIdx = modifiedLevelIndex + stageUpSteps;
  const overflowPowerSteps = Math.max(0, virtualLevelIdx - 4);
  const stagedLevelIdx = Math.min(4, virtualLevelIdx);
  const stagedPower = modifiedPower + overflowPowerSteps;

  const resistanceTn = Math.max(2, stagedPower - effectiveArmor);

  // Stage down from uncapped virtual level so overflow Power steps reduce before D -> S
  const stageDownSteps = Math.floor((Number(soakSuccesses) || 0) / 2);
  const finalVirtualIdx = Math.max(0, virtualLevelIdx - stageDownSteps);
  const finalLevelIdx = Math.min(4, finalVirtualIdx);
  const finalLevel = DAMAGE_LEVELS[finalLevelIdx];
  const boxesToApply = DAMAGE_BOXES[finalLevel] || 0;

  const defenderBody =
    Number(defender?.attributes?.body) || Number(defender?.vehicle?.body) || 1;

  return {
    rawArmor,
    effectiveArmor,
    convertedToStun,
    finalDamageType,
    stagedPower,
    stagedLevel: DAMAGE_LEVELS[stagedLevelIdx],
    resistanceTn,
    defenderBody,
    finalLevel,
    finalLevelLabel: DAMAGE_LABELS[finalLevel] || 'No Damage',
    boxesToApply
  };
}
