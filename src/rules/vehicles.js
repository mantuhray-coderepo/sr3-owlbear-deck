/**
 * SR3 Vehicle & Rigging rules engine.
 * Computes Jumped-In VCR Reaction/Control Pool inheritance, Maneuver Open Tests,
 * Crash Resistance Tests, Sensor-Enhanced Gunnery, and Ramming/Collision damage.
 */
import { ENTITY_TYPES } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getCombatantModifierBreakdown, resolveLinkedHost } from 'https://sr3-owlbear-deck.onrender.com/src/rules/modifiers.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';

const DAMAGE_LEVELS = ['None', 'L', 'M', 'S', 'D'];
const DAMAGE_BOXES = { None: 0, L: 1, M: 3, S: 6, D: 10 };
const DAMAGE_LABELS = {
  None: 'No Damage',
  L: 'Light (1 Box)',
  M: 'Moderate (3 Boxes)',
  S: 'Serious (6 Boxes)',
  D: 'Deadly (10 Boxes)'
};

export function getRiggedVehicleProfile(vehicleEntity, allEntities = []) {
  const v = vehicleEntity?.vehicle || {};
  const host = resolveLinkedHost(vehicleEntity, allEntities);
  const vcrRating = Math.max(0, Number(host?.rigging?.vcrRating) || 0);
  const isAutopilotMode = vehicleEntity?.vehicleControlMode === 'autopilot';
  const isJumpedIn = Boolean(host) && vcrRating > 0 && !isAutopilotMode;

  const autonav = Number(v.autonav) || 2;
  const pilot = Number(v.pilot) || 0;
  const standaloneRea = pilot > 0 ? pilot + 2 : autonav + 2;

  if (isJumpedIn) {
    const riggerStats = computeDerivedStats(host);
    const jumpedInRea = Number(riggerStats.riggedReaction || riggerStats.reaction) || standaloneRea;
    const jumpedInDice = Math.max(1, Number(riggerStats.riggedInitiativeDice || riggerStats.initiativeDice) || 2);
    const controlPool = riggerStats.pools?.control || { current: jumpedInRea, max: jumpedInRea };

    return {
      isJumpedIn: true,
      rigger: host,
      vcrRating,
      // SR3 p. 139: Jumped-in VCR reduces vehicle Handling by VCR Rating (min 2)
      handling: Math.max(2, (Number(v.handling) || 4) - vcrRating),
      speed: Number(v.speed) || 100,
      accel: Number(v.accel) || 10,
      body: Math.max(1, Number(v.body) || 3),
      armor: Math.max(0, Number(v.armor) || 0),
      sig: Math.max(0, Number(v.sig) || 2),
      sensor: Math.max(0, Number(v.sensor) || 2),
      reaction: jumpedInRea,
      initDice: jumpedInDice,
      controlPool
    };
  }

  return {
    isJumpedIn: false,
    rigger: host,
    vcrRating: 0,
    handling: Number(v.handling) || 4,
    speed: Number(v.speed) || 100,
    accel: Number(v.accel) || 10,
    body: Math.max(1, Number(v.body) || 3),
    armor: Math.max(0, Number(v.armor) || 0),
    sig: Math.max(0, Number(v.sig) || 2),
    sensor: Math.max(0, Number(v.sensor) || 2),
    reaction: standaloneRea,
    initDice: 2,
    controlPool: { current: 0, max: 0 }
  };
}

/**
 * SR3 Maneuver / Pursuit Score (Open Test) & Crash Resistance Test:
 * - Maneuver Open Test: Vehicle Skill + Control Pool - Handling (or +0 TN if unlinked Pilot/Autonav).
 * - Crash Test: Vehicle Skill + Control Pool vs. Handling TN (+ terrain/wound modifiers).
 */
export function calculateVehicleManeuverOrCrash(vehicleEntity, form, environment, allEntities = []) {
  const prof = getRiggedVehicleProfile(vehicleEntity, allEntities);
  const mods = getCombatantModifierBreakdown(vehicleEntity, environment, allEntities);

  const baseSkill = prof.isJumpedIn
    ? Math.max(1, Number(form.vehicleSkill) || 1)
    : Math.max(1, Number(vehicleEntity?.vehicle?.pilot) || Number(vehicleEntity?.vehicle?.autonav) || 2);

  const availPool = prof.isJumpedIn ? Number(prof.controlPool.current) || 0 : 0;
  const maxPool = prof.isJumpedIn ? Math.min(baseSkill, availPool) : 0;
  const poolSpent = Math.min(maxPool, Math.max(0, Number(form.controlPoolSpend) || 0));
  const totalDice = baseSkill + poolSpent;

  const terrainMod = Number(form.terrainMod) || 0;
  const speedMod = Number(form.speedMod) || 0;

  if (form.testMode === 'crash') {
    const baseTn = Math.max(2, Number(form.crashBaseTn) || prof.handling);
    const effectiveTn = Math.max(2, baseTn + mods.woundTn + terrainMod + speedMod);
    return {
      testMode: 'crash',
      prof,
      totalDice,
      poolSpent,
      effectiveTn,
      openMod: 0,
      breakdown: [
        `Handling ${baseTn}`,
        mods.woundTn ? `Wound/Dmg +${mods.woundTn}` : null,
        terrainMod ? `Terrain ${terrainMod >= 0 ? `+${terrainMod}` : terrainMod}` : null,
        speedMod ? `Speed ${speedMod >= 0 ? `+${speedMod}` : speedMod}` : null
      ].filter(Boolean)
    };
  }

  // Open Test Maneuver Score: Highest die + poolSpent - Handling - wound/terrain/speed mods
  const openPenalty = prof.handling + mods.woundTn + terrainMod + speedMod;
  return {
    testMode: 'maneuver',
    prof,
    totalDice,
    poolSpent,
    effectiveTn: 2,
    openMod: -openPenalty,
    breakdown: [
      `Skill ${baseSkill}`,
      poolSpent ? `+Pool ${poolSpent}` : null,
      `-Handling ${prof.handling}`,
      mods.woundTn ? `-Wound ${mods.woundTn}` : null,
      terrainMod ? `-Terrain ${terrainMod}` : null,
      speedMod ? `-Speed ${speedMod}` : null
    ].filter(Boolean)
  };
}

/**
 * SR3 Sensor-Enhanced Gunnery:
 * Gunnery Skill + Control Pool vs. Target Signature (modified by Sensor Rating, cover, wound, and environment).
 */
export function calculateSensorGunneryParameters(attackerVehicle, defender, form, environment, allEntities = []) {
  const prof = getRiggedVehicleProfile(attackerVehicle, allEntities);
  const atkMods = getCombatantModifierBreakdown(attackerVehicle, environment, allEntities);

  const gunnerySkill = prof.isJumpedIn
    ? Math.max(1, Number(form.gunnerySkill) || 1)
    : Math.max(1, Number(attackerVehicle?.vehicle?.pilot) || Number(attackerVehicle?.vehicle?.autonav) || 2);

  const availPool = prof.isJumpedIn ? Number(prof.controlPool.current) || 0 : 0;
  const maxPool = prof.isJumpedIn ? Math.min(gunnerySkill, availPool) : 0;
  const poolSpent = Math.min(maxPool, Math.max(0, Number(form.controlPoolAtk) || 0));

  const targetSig =
    defender?.type === ENTITY_TYPES.VEHICLE
      ? Math.max(1, Number(defender?.vehicle?.sig) || 2)
      : 4; // Standard metahuman signature is 4 (SR3 p. 146)

  const sensorMitigation = Math.floor(prof.sensor / 2);
  const baseTn = Math.max(2, targetSig - sensorMitigation);
  const effectiveTn = Math.max(2, baseTn + atkMods.woundTn + atkMods.env.totalVisualTn);

  return {
    prof,
    gunnerySkill,
    poolSpent,
    totalDice: gunnerySkill + poolSpent,
    targetSig,
    sensorMitigation,
    effectiveTn,
    breakdown: [
      `Target Sig ${targetSig}`,
      sensorMitigation ? `Sensor -${sensorMitigation}` : null,
      atkMods.woundTn ? `Wound +${atkMods.woundTn}` : null,
      atkMods.env.totalVisualTn ? `Env +${atkMods.env.totalVisualTn}` : null
    ].filter(Boolean)
  };
}

/**
 * SR3 Ramming & Crash Damage (SR3 p. 144):
 * Base Power = floor(Speed / 10), Base Level = Moderate (3) for T-Bone/Sideswipe or Serious (4) for Head-On.
 * Body Differential: Attacker gets +1 Power per 2 pts Body > Defender; Defender gets +1 Power per 2 pts Body > Attacker.
 */
export function calculateRamDamageOutcome({
  attackerVehicle,
  defender,
  ramSpeed = 80,
  ramType = 't_bone',
  netAttackSuccesses = 1,
  soakSuccesses = 0
}) {
  const speed = Math.max(10, Number(ramSpeed) || 60);
  const basePower = Math.max(2, Math.floor(speed / 10));
  const baseLevelIdx = ramType === 'head_on' ? 3 : 2; // 3 = S, 2 = M

  const atkBody = Math.max(1, Number(attackerVehicle?.vehicle?.body) || 3);
  const defBody =
    defender?.type === ENTITY_TYPES.VEHICLE
      ? Math.max(1, Number(defender?.vehicle?.body) || 3)
      : Math.max(1, Number(defender?.attributes?.body) || 4);

  const isDefVehicle = defender?.type === ENTITY_TYPES.VEHICLE;
  const bodyDiff = atkBody - defBody;
  const attackerBonusPower = bodyDiff > 0 ? Math.floor(bodyDiff / 2) : 0;
  const defenderBonusPower = bodyDiff < 0 ? Math.floor(Math.abs(bodyDiff) / 2) : 0;
  const defenderArmor = isDefVehicle
    ? Math.max(0, Number(defender?.vehicle?.armor) || 0)
    : Math.max(0, Number(defender?.armor?.impact) || 0);

  const stageUp = Math.floor(Math.max(0, Number(netAttackSuccesses) || 0) / 2);
  const virtualIdx = baseLevelIdx + stageUp;
  const overflow = Math.max(0, virtualIdx - 4);
  const stagedPower = basePower + attackerBonusPower + overflow;
  const stagedLevel = DAMAGE_LEVELS[Math.min(4, virtualIdx)];

  // SR3 p. 149: Vehicle Armor is Hardened (bounce if Power <= Armor, else floor(Armor / 2) auto soak successes)
  const ramBounce = isDefVehicle && stagedPower <= defenderArmor;
  const autoSoakSuccesses = isDefVehicle ? Math.floor(defenderArmor / 2) : 0;
  const resistanceTn = Math.max(2, stagedPower - defenderArmor);

  const totalSoakSuccesses = (Number(soakSuccesses) || 0) + autoSoakSuccesses;
  const stageDown = Math.floor(totalSoakSuccesses / 2);
  const finalVirtual = ramBounce ? 0 : Math.max(0, virtualIdx - stageDown);
  const finalLevel = DAMAGE_LEVELS[Math.min(4, finalVirtual)];

  // SR3 p. 144: Ramming vehicle self-damage (half base Power + defender Body diff, -1 Damage Level)
  const atkArmor = Math.max(0, Number(attackerVehicle?.vehicle?.armor) || 0);
  const selfPower = Math.max(2, Math.floor(basePower / 2) + defenderBonusPower);
  const selfLevelIdx = Math.max(1, baseLevelIdx - 1);
  const selfLevel = DAMAGE_LEVELS[selfLevelIdx];
  const selfBounce = selfPower <= atkArmor;
  const selfAutoSoak = Math.floor(atkArmor / 2);
  const selfResistanceTn = Math.max(2, selfPower - atkArmor);

  return {
    basePower,
    atkBody,
    defBody,
    attackerBonusPower,
    defenderArmor,
    ramBounce,
    autoSoakSuccesses,
    totalSoakSuccesses,
    stagedPower,
    stagedLevel,
    resistanceTn,
    finalLevel,
    finalLevelLabel: ramBounce
      ? `BOUNCED (Ram Power ${stagedPower} <= Armor ${defenderArmor})`
      : DAMAGE_LABELS[finalLevel] || 'No Damage',
    boxesToApply: ramBounce ? 0 : DAMAGE_BOXES[finalLevel] || 0,
    selfPower,
    selfLevel,
    selfBounce,
    selfAutoSoak,
    selfResistanceTn
  };
}
