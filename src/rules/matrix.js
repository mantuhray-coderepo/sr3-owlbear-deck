import {
  ALERT_STATES,
  ENTITY_TYPES,
  MATRIX_OPERATIONS
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getCombatantModifierBreakdown } from 'https://sr3-owlbear-deck.onrender.com/src/rules/modifiers.js';
import { parseDamageCode } from 'https://sr3-owlbear-deck.onrender.com/src/rules/combat-math.js';

const MATRIX_LEVELS = ['None', 'L', 'M', 'S', 'D'];
const MATRIX_BOXES = {
  None: 0,
  L: 1,
  M: 3,
  S: 6,
  D: 10
};

const MATRIX_LABELS = {
  None: 'No Damage',
  L: 'Light (1 Box)',
  M: 'Moderate (3 Boxes)',
  S: 'Serious (6 Boxes)',
  D: 'Deadly (10 Boxes)'
};

export function getDefaultMatrixHost() {
  return {
    name: 'Corporate LTG / Host',
    securityCode: 'Orange',
    securityRating: 6,
    access: 6,
    control: 7,
    index: 5,
    files: 6,
    slave: 6,
    alertState: 'none', // 'none' | 'passive' | 'active'
    securityTally: 0,
    sheafThreshold: 12
  };
}

export function getMatrixProfile(entity) {
  if (entity.type === ENTITY_TYPES.IC) {
    const rating = Number(entity.ic?.rating) || 4;
    const icClass = entity.ic?.icClass || 'White';
    const damageCategory =
      icClass === 'Black' ? 'physical' : icClass === 'Gray' ? 'stun' : 'persona';

    return {
      isIC: true,
      name: entity.name,
      icClass,
      icType: entity.ic?.icType || 'Probe',
      rating,
      reaction: rating,
      initDice: 2,
      hardening: 0,
      detectionFactor: rating,
      hackingPoolMax: 0,
      damageCategory
    };
  }

  const intAttr = Number(entity.attributes?.intelligence) || 5;
  const wilAttr = Number(entity.attributes?.willpower) || 5;
  const d = entity.deck || {};
  const mpcp = Number(d.mpcp) || 6;
  const hardening = Number(d.hardening) || 0;
  const response = Number(d.responseIncrease) || 0;
  const detectionFactor = Number(d.detectionFactor) || mpcp;
  const reaction = intAttr + response * 2;
  const initDice = 1 + response;
  const hackingPoolMax = Math.floor((intAttr + mpcp) / 3);

  return {
    isIC: false,
    name: entity.name,
    intelligence: intAttr,
    willpower: wilAttr,
    mpcp,
    hardening,
    response,
    detectionFactor,
    reaction,
    initDice,
    hackingPoolMax
  };
}

export function calculateSystemOperation(decker, host = getDefaultMatrixHost(), form = {}) {
  const op =
    MATRIX_OPERATIONS.find((o) => o.id === form.operationId) || MATRIX_OPERATIONS[0];
  const alertObj =
    ALERT_STATES.find((a) => a.id === host.alertState) || ALERT_STATES[0];

  const baseSubsystemRating = Number(host[op.subsystem]) || 5;
  const utilityRating = Math.max(0, Number(form.utilityRating) || 0);
  const deckerMods = getCombatantModifierBreakdown(decker);

  // Utility rating reduces subsystem TN (min TN 2), while Host Alert & Decker wounds increase it
  const rawTn =
    baseSubsystemRating -
    Math.floor(utilityRating / 2) +
    alertObj.tnMod +
    deckerMods.generalTnMod;
  const effectiveTn = Math.max(2, rawTn);

  const skill = Math.max(1, Number(form.computerSkill) || 1);
  const poolSpend = Math.max(0, Number(form.hackingPoolSpend) || 0);
  const totalDeckerDice = skill + poolSpend;

  const profile = getMatrixProfile(decker);
  const hostRollDice = Math.max(1, Number(host.securityRating) || 4);
  const hostTn = Math.max(2, profile.detectionFactor);

  return {
    operation: op,
    alertObj,
    baseSubsystemRating,
    effectiveTn,
    totalDeckerDice,
    hostRollDice,
    hostTn
  };
}

export function calculateSecurityTallyGain(operation, deckerSuccesses, hostSuccesses) {
  const netHost = Math.max(0, (Number(hostSuccesses) || 0) - (Number(deckerSuccesses) || 0));
  if (netHost <= 0) return 0;
  return netHost * (Number(operation.tallyWeight) || 1);
}

/**
 * Resolves SR3 Cybercombat Attack, Defense, and Biofeedback/Persona Damage Soak.
 * - Persona damage (White IC / Decker Attack): Resisted with MPCP + Hacking Pool; Hardening reduces Power.
 * - Gray IC damage: Stun damage resisted with Willpower (NO Hacking Pool allowed).
 * - Black IC damage: Physical damage resisted with Willpower/Body (NO Hacking Pool allowed).
 */
export function calculateCybercombatOutcome({
  attacker,
  defender,
  damageCode = '6M',
  damageCategory = 'persona',
  netAttackSuccesses = 1,
  soakSuccesses = 0
}) {
  const parsed = parseDamageCode(damageCode);
  const defProfile = getMatrixProfile(defender);

  const extraNet = Math.max(0, netAttackSuccesses - 1);
  const stageUp = Math.floor(extraNet / 2);

  let stagedLevelIdx = parsed.levelIndex + stageUp;
  let stagedPower = parsed.power;
  if (stagedLevelIdx > 4) {
    stagedPower += stagedLevelIdx - 4;
    stagedLevelIdx = 4;
  }

  let effectivePower = stagedPower;
  let baseResistanceDice = 4;
  let allowHackingPool = false;

  if (damageCategory === 'persona') {
    effectivePower = Math.max(2, stagedPower - (defProfile.hardening || 0));
    baseResistanceDice = defProfile.isIC ? defProfile.rating : defProfile.mpcp;
    allowHackingPool = !defProfile.isIC;
  } else if (damageCategory === 'stun') {
    // Gray IC biofeedback: Willpower only, no Hacking Pool, no Hardening
    effectivePower = stagedPower;
    baseResistanceDice = defProfile.isIC ? defProfile.rating : defProfile.willpower;
    allowHackingPool = false;
  } else {
    // Black IC lethal biofeedback: Willpower/Body, no Hacking Pool
    effectivePower = stagedPower;
    baseResistanceDice = defProfile.isIC
      ? defProfile.rating
      : Number(defender.attributes?.willpower) || 4;
    allowHackingPool = false;
  }

  const resistanceTn = Math.max(2, effectivePower);
  const stageDown = Math.floor((Number(soakSuccesses) || 0) / 2);
  const finalLevelIdx = Math.max(0, stagedLevelIdx - stageDown);
  const finalLevel = MATRIX_LEVELS[finalLevelIdx];

  return {
    stagedPower,
    stagedLevel: MATRIX_LEVELS[stagedLevelIdx],
    effectivePower,
    resistanceTn,
    baseResistanceDice,
    allowHackingPool,
    damageCategory,
    finalLevel,
    finalLevelLabel: MATRIX_LABELS[finalLevel] || 'No Damage',
    boxesToApply: MATRIX_BOXES[finalLevel] || 0
  };
}
