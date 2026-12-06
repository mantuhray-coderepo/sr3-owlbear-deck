/**
 * Shadowrun 3rd Edition combat mathematics engine.
 * Handles damage code parsing, ammo presets, firing-mode/partial-burst clamping,
 * Immunity to Normal Weapons (hardened armor), attack/defense TNs, damage staging,
 * soak resistance, explosive scatter, and multi-target blast falloff.
 */
import { AMMO_TYPES, ENTITY_TYPES, MOVEMENT_MODES, RANGE_BANDS } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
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

export function getAmmoPreset(ammoTypeId = 'regular') {
  return AMMO_TYPES.find((a) => a.id === ammoTypeId) || AMMO_TYPES[0];
}

export function getFiringModeAdjustments({
  attackType = 'ranged',
  firingMode = 'sa',
  faRounds = 6,
  recoilComp = 0,
  baseDamageCode = '9M',
  ammoType = 'regular',
  availableAmmo = null
}) {
  const base = parseDamageCode(baseDamageCode);
  const ammo = getAmmoPreset(ammoType);

  if (attackType === 'melee') {
    return {
      roundsFired: 0,
      recoilAdded: 0,
      modifiedPower: base.power,
      modifiedLevelIndex: base.levelIndex,
      modifiedLevel: base.level,
      modifiedCode: `${base.power}${base.level}`,
      ammoArmorMod: 0,
      forceStun: false,
      partialBurst: false
    };
  }

  let requestedRounds = 1;
  if (firingMode === 'bf') {
    requestedRounds = 3;
  } else if (firingMode === 'fa') {
    requestedRounds = Math.max(4, Math.min(10, Number(faRounds) || 6));
  }

  const hasAmmoCap = typeof availableAmmo === 'number' && Number.isFinite(availableAmmo);
  const roundsFired = hasAmmoCap ? Math.max(0, Math.min(requestedRounds, availableAmmo)) : requestedRounds;
  const partialBurst = hasAmmoCap && roundsFired < requestedRounds;

  let powerBonus = ammo.powerMod || 0;
  let levelBonus = ammo.levelMod || 0;

  if (firingMode === 'bf') {
    if (roundsFired >= 3) {
      powerBonus += 3;
      levelBonus += 1;
    } else if (roundsFired === 2) {
      powerBonus += 2;
    }
  } else if (firingMode === 'fa') {
    powerBonus += roundsFired;
    levelBonus += Math.floor(roundsFired / 3);
  }

  const tracerBonus = ammo.id === 'tracer' && (firingMode === 'bf' || firingMode === 'fa') && roundsFired >= 2 ? 1 : 0;
  const recoilAdded = Math.max(0, roundsFired - (Number(recoilComp) || 0) - tracerBonus);

  const modifiedPower = Math.max(1, base.power + powerBonus);
  const rawLevelIdx = Math.max(1, base.levelIndex + levelBonus);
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
    modifiedCode: `${finalPower}${modifiedLevel}`,
    ammoArmorMod: ammo.armorMod || 0,
    forceStun: Boolean(ammo.forceStun),
    partialBurst
  };
}

export function getImmunityToNormalWeapons(defender) {
  if (!defender) {
    return { hasImmunity: false, force: 0, rating: 0, autoSuccesses: 0 };
  }
  const powers = String(defender.powersOrSpells || '');
  const hasPowerText = /immunity to normal weapons/i.test(powers);
  const isMaterializedSpirit =
    defender.type === ENTITY_TYPES.CRITTER &&
    defender.astralState !== 'projecting' &&
    hasPowerText;

  if (!isMaterializedSpirit && !hasPowerText) {
    return { hasImmunity: false, force: 0, rating: 0, autoSuccesses: 0 };
  }

  const force = Math.max(1, Number(defender.attributes?.magic) || Number(defender.attributes?.body) || 1);
  const rating = force * 2;
  return {
    hasImmunity: true,
    force,
    rating,
    autoSuccesses: Math.floor(rating / 2)
  };
}

export function inferAntiVehicularAttack(weaponName = '') {
  const lower = String(weaponName || '').toLowerCase();
  return (
    lower.includes('rocket') ||
    lower.includes('missile') ||
    lower.includes('cannon') ||
    lower.includes('lmg') ||
    lower.includes('mmg') ||
    lower.includes('hmg') ||
    lower.includes('minigun') ||
    lower.includes('vindicator') ||
    lower.includes('turret') ||
    lower.includes('anti-veh') ||
    lower.includes('panther') ||
    lower.includes('grenade')
  );
}

export function inferMagicalAttack(attacker, weaponName = '') {
  const lower = String(weaponName || '').toLowerCase();
  if (
    lower.includes('focus') ||
    lower.includes('magical') ||
    lower.includes('enchanted') ||
    lower.includes('killing hands') ||
    lower.includes('astral')
  ) {
    return true;
  }
  if (
    attacker?.type === ENTITY_TYPES.CRITTER &&
    (Number(attacker?.attributes?.magic) || 0) > 0
  ) {
    return true;
  }
  return false;
}

export function calculateAttackParameters(attacker, defender, resolver, environment, allEntities = [], availableAmmo = null) {
  const attackerMods = getCombatantModifierBreakdown(attacker, environment, allEntities);
  const modeAdj = getFiringModeAdjustments({
    attackType: resolver.attackType,
    firingMode: resolver.firingMode,
    faRounds: resolver.faRounds,
    recoilComp: resolver.recoilComp,
    baseDamageCode: resolver.damageCode,
    ammoType: resolver.ammoType || 'regular',
    availableAmmo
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
        attackerMods.astralPerceivingTn ? `Astral Perc +${attackerMods.astralPerceivingTn}` : null,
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
      attackerMods.astralPerceivingTn ? `Astral Perc +${attackerMods.astralPerceivingTn}` : null,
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

export function calculateDefenseParameters(defender, resolver, environment, allEntities = []) {
  const defMods = getCombatantModifierBreakdown(defender, environment, allEntities);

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
        defMods.astralPerceivingTn ? `Astral Perc +${defMods.astralPerceivingTn}` : null,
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
  ammoArmorMod = 0,
  forceStun = false,
  calledShotBypassArmor = false,
  isMagicalAttack = false,
  isAntiVehicular = false,
  netAttackSuccesses = 1,
  soakSuccesses = 0
}) {
  const totalArmorMod = (Number(armorMod) || 0) + (attackType === 'ranged' ? Number(ammoArmorMod) || 0 : 0);
  const effectiveBaseDamageType = attackType === 'ranged' && forceStun ? 'stun' : baseDamageType;
  const isVehicle = defender?.type === ENTITY_TYPES.VEHICLE;

  // SR3 p. 149: Vehicles ignore Stun damage and halve Power / drop 1 Damage Level vs non-anti-vehicular attacks
  let effectivePower = Number(modifiedPower) || 1;
  let effectiveBaseLevelIdx = Number(modifiedLevelIndex) || 1;
  let vehicleReduced = false;

  if (isVehicle && !isAntiVehicular) {
    effectivePower = Math.floor(effectivePower / 2);
    effectiveBaseLevelIdx = Math.max(0, effectiveBaseLevelIdx - 1);
    vehicleReduced = true;
  }

  const immunity = getImmunityToNormalWeapons(defender);
  const immunityActive = immunity.hasImmunity && !isMagicalAttack;
  const effectiveImmunityRating = immunityActive
    ? Math.max(0, immunity.rating + totalArmorMod)
    : 0;

  const standardRawArmor = isVehicle
    ? Number(defender?.vehicle?.armor) || 0
    : attackType === 'melee'
      ? Number(defender?.armor?.impact) || 0
      : Number(defender?.armor?.ballistic) || 0;

  const rawArmor = immunityActive ? immunity.rating : standardRawArmor;
  const effectiveArmor = immunityActive
    ? effectiveImmunityRating
    : calledShotBypassArmor && !isVehicle
      ? 0
      : Math.max(0, standardRawArmor + totalArmorMod);

  // Hardened armor auto-successes apply to both Immunity to Normal Weapons and Vehicle Armor (SR3 p. 149)
  const autoSoakSuccesses = immunityActive
    ? Math.floor(effectiveImmunityRating / 2)
    : isVehicle
      ? Math.floor(effectiveArmor / 2)
      : 0;

  const vehicleImmuneStun = isVehicle && effectiveBaseDamageType === 'stun';
  const vehicleBounce = isVehicle && (effectiveBaseLevelIdx <= 0 || effectivePower <= effectiveArmor);
  const immuneToAttack = (immunityActive && effectivePower <= effectiveImmunityRating) || vehicleImmuneStun || vehicleBounce;

  const convertedToStun =
    !immuneToAttack &&
    !immunityActive &&
    !isVehicle &&
    effectiveBaseDamageType === 'physical' &&
    effectiveArmor >= effectivePower;
  const finalDamageType = convertedToStun ? 'stun' : effectiveBaseDamageType;

  const stageUpSteps = Math.floor(Math.max(0, Number(netAttackSuccesses) || 0) / 2);

  const virtualLevelIdx = effectiveBaseLevelIdx + stageUpSteps;
  const overflowPowerSteps = Math.max(0, virtualLevelIdx - 4);
  const stagedLevelIdx = Math.min(4, virtualLevelIdx);
  const stagedPower = effectivePower + overflowPowerSteps;

  const resistanceTn = Math.max(2, stagedPower - effectiveArmor);

  const totalSoakSuccesses = (Number(soakSuccesses) || 0) + autoSoakSuccesses;
  const stageDownSteps = Math.floor(totalSoakSuccesses / 2);
  const finalVirtualIdx = immuneToAttack ? 0 : Math.max(0, virtualLevelIdx - stageDownSteps);
  const finalLevelIdx = Math.min(4, finalVirtualIdx);
  const finalLevel = DAMAGE_LEVELS[finalLevelIdx];
  const boxesToApply = immuneToAttack ? 0 : DAMAGE_BOXES[finalLevel] || 0;

  const defenderBody = isVehicle
    ? Math.max(1, Number(defender?.vehicle?.body) || 3)
    : Math.max(1, Number(defender?.attributes?.body) || 1);

  const crashTestRequired =
    isVehicle &&
    boxesToApply > 0 &&
    (boxesToApply >= 6 || (Number(defender?.condition?.physical) || 0) + boxesToApply >= 10);

  let finalLevelLabel = DAMAGE_LABELS[finalLevel] || 'No Damage';
  if (vehicleImmuneStun) {
    finalLevelLabel = 'IMMUNE (Vehicles Ignore Stun)';
  } else if (vehicleBounce) {
    finalLevelLabel = `BOUNCED (Veh Power ${effectivePower} <= Armor ${effectiveArmor})`;
  } else if (immuneToAttack) {
    finalLevelLabel = 'IMMUNE (Power <= 2×Force)';
  }

  return {
    isVehicle,
    vehicleReduced,
    vehicleBounce,
    vehicleImmuneStun,
    crashTestRequired,
    immunityActive,
    immunityForce: immunity.force,
    immunityRating: effectiveImmunityRating,
    autoSoakSuccesses,
    immuneToAttack,
    rawArmor,
    effectiveArmor,
    convertedToStun,
    finalDamageType,
    stagedPower,
    stagedLevel: DAMAGE_LEVELS[stagedLevelIdx],
    resistanceTn,
    defenderBody,
    totalSoakSuccesses,
    finalLevel,
    finalLevelLabel,
    boxesToApply
  };
}

const SCATTER_DIRECTIONS = [
  '12 o’clock (Forward / Overshoot)',
  '2 o’clock (Forward-Right)',
  '4 o’clock (Back-Right)',
  '6 o’clock (Short / Back)',
  '8 o’clock (Back-Left)',
  '10 o’clock (Forward-Left)'
];

// Clock-face unit vectors (screen coordinates: -y is up/12 o'clock, +x is right/3 o'clock)
const SCATTER_VECTORS = [
  { dx: 0, dy: -1 },          // 12 o'clock
  { dx: 0.866, dy: -0.5 },    // 2 o'clock
  { dx: 0.866, dy: 0.5 },     // 4 o'clock
  { dx: 0, dy: 1 },           // 6 o'clock
  { dx: -0.866, dy: 0.5 },    // 8 o'clock
  { dx: -0.866, dy: -0.5 }    // 10 o'clock
];

export function calculateExplosiveScatter(scatterSum = 0, throwSuccesses = 0, dirDie = 1) {
  const distanceMeters = Math.max(0, (Number(scatterSum) || 0) - (Number(throwSuccesses) || 0));
  const dirIndex = Math.max(0, Math.min(5, (Number(dirDie) || 1) - 1));
  const vec = distanceMeters === 0 ? { dx: 0, dy: 0 } : SCATTER_VECTORS[dirIndex];
  return {
    distanceMeters,
    onTarget: distanceMeters === 0,
    dx: vec.dx,
    dy: vec.dy,
    directionLabel: distanceMeters === 0 ? 'Direct Hit (0m Scatter)' : SCATTER_DIRECTIONS[dirIndex]
  };
}

export function calculateBlastTargetDamage({
  defender,
  baseDamageCode = '10S',
  damageType = 'physical',
  falloffPerMeter = 1,
  distanceMeters = 0,
  soakSuccesses = 0
}) {
  const parsed = parseDamageCode(baseDamageCode);
  const dist = Math.max(0, Number(distanceMeters) || 0);
  const falloff = Math.max(1, Number(falloffPerMeter) || 1);
  const adjustedPower = parsed.power - dist * falloff;

  if (adjustedPower < 2) {
    return {
      outOfBlast: true,
      adjustedPower: Math.max(0, adjustedPower),
      damageCodeLabel: 'Out of Blast (Power < 2)',
      resistanceTn: 2,
      defenderBody: Number(defender?.attributes?.body) || Number(defender?.vehicle?.body) || 1,
      finalLevelLabel: 'No Damage',
      finalDamageType: damageType,
      boxesToApply: 0
    };
  }

  const soak = calculateDamageAndSoak({
    defender,
    attackType: 'ranged',
    modifiedPower: adjustedPower,
    modifiedLevelIndex: parsed.levelIndex,
    baseDamageType: damageType,
    isAntiVehicular: true,
    netAttackSuccesses: 1,
    soakSuccesses
  });

  return {
    ...soak,
    outOfBlast: false,
    adjustedPower,
    damageCodeLabel: `${adjustedPower}${parsed.level}`
  };
}
