/**
 * SR3 Matrix & Cybercombat rules engine.
 * Computes Deck/IC profiles, Host subsystem operation TNs, Security Tally gains,
 * and White/Gray/Black IC damage & resistance (blocking Hacking Pool vs biofeedback).
 */
import { ALERT_STATES, ENTITY_TYPES, MATRIX_OPERATIONS } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getWoundModifier } from 'https://sr3-owlbear-deck.onrender.com/src/rules/conditions.js';

const DAMAGE_LEVELS = ['None', 'L', 'M', 'S', 'D'];
const DAMAGE_BOXES = { None: 0, L: 1, M: 3, S: 6, D: 10 };
const DAMAGE_LABELS = {
  None: 'No Damage',
  L: 'Light (1 Box)',
  M: 'Moderate (3 Boxes)',
  S: 'Serious (6 Boxes)',
  D: 'Deadly (10 Boxes)'
};

export function getDefaultMatrixHost() {
  return {
    name: 'Renraku Regional RTG',
    securityCode: 'Orange',
    securityRating: 6,
    access: 6,
    control: 7,
    index: 5,
    files: 6,
    slave: 6,
    alertState: 'none',
    securityTally: 0,
    sheafThreshold: 12
  };
}

export function getMatrixProfile(entity) {
  if (entity?.type === ENTITY_TYPES.IC) {
    const rating = Math.max(1, Number(entity.ic?.rating) || 4);
    const icClass = entity.ic?.icClass || 'White';
    return {
      isIC: true,
      icClass,
      icType: entity.ic?.icType || 'Probe',
      rating,
      reaction: rating + 4,
      initDice: 2,
      detectionFactor: rating,
      hardening: 0,
      damageCategory: icClass === 'Black' ? 'physical' : icClass === 'Gray' ? 'stun' : 'persona'
    };
  }

  const intAttr = Math.max(1, Number(entity?.attributes?.intelligence) || 4);
  const wilAttr = Math.max(1, Number(entity?.attributes?.willpower) || 4);
  const deck = entity?.deck || {};
  const mpcp = Math.max(1, Number(deck.mpcp) || 6);
  const respInc = Math.max(0, Number(deck.responseIncrease) || 0);

  return {
    isIC: false,
    mpcp,
    hardening: Math.max(0, Number(deck.hardening) || 0),
    detectionFactor: Math.max(1, Number(deck.detectionFactor) || mpcp),
    reaction: intAttr + respInc * 2,
    initDice: 1 + respInc,
    willpower: wilAttr
  };
}

export function calculateSystemOperation(decker, host, opForm) {
  const op = MATRIX_OPERATIONS.find((o) => o.id === opForm.operationId) || MATRIX_OPERATIONS[0];
  const alert = ALERT_STATES.find((a) => a.id === host.alertState) || ALERT_STATES[0];
  const subsystemRating = Math.max(1, Number(host[op.subsystem]) || 4);

  const personaMod = getWoundModifier(decker?.condition?.persona || 0) || 0;
  const physMod = getWoundModifier(decker?.condition?.physical || 0) || 0;
  const stunMod = getWoundModifier(decker?.condition?.stun || 0) || 0;
  const woundTn = personaMod + physMod + stunMod;

  const utilBonus = Math.max(0, Number(opForm.utilityRating) || 0);
  const effectiveTn = Math.max(2, subsystemRating + alert.tnMod + op.baseTnMod + woundTn - Math.floor(utilBonus / 2));
  const totalDeckerDice =
    (Number(opForm.computerSkill) || 1) + Math.max(0, Number(opForm.hackingPoolSpend) || 0);

  const hostRollDice = Math.max(1, Number(host.securityRating) || 4);
  const deckProfile = getMatrixProfile(decker);
  const hostTn = Math.max(2, deckProfile.detectionFactor);

  return {
    operation: op,
    subsystemRating,
    effectiveTn,
    totalDeckerDice,
    hostRollDice,
    hostTn
  };
}

export function calculateSecurityTallyGain(operation, deckerSuccesses, hostSuccesses) {
  const netHost = Math.max(0, (Number(hostSuccesses) || 0) - (Number(deckerSuccesses) || 0));
  if (!operation.stealth) {
    return 2 + netHost;
  }
  return netHost;
}

export function calculateCybercombatOutcome({
  attacker,
  defender,
  damageCode = '6M',
  damageCategory = 'persona',
  netAttackSuccesses = 1,
  soakSuccesses = 0
}) {
  const clean = String(damageCode || '6M').trim().toUpperCase();
  const match = clean.match(/^(\d+)\s*([LMSD])/);
  const basePower = match ? Math.max(1, Number(match[1]) || 6) : 6;
  const baseLevelIdx = match ? Math.max(1, DAMAGE_LEVELS.indexOf(match[2])) : 2;

  const stageUp = Math.floor(Math.max(0, Number(netAttackSuccesses) || 0) / 2);
  const virtualIdx = baseLevelIdx + stageUp;
  const overflow = Math.max(0, virtualIdx - 4);
  const stagedPower = basePower + overflow;
  const stagedLevel = DAMAGE_LEVELS[Math.min(4, virtualIdx)];

  const defProf = getMatrixProfile(defender);
  const resistanceMitigation =
    damageCategory === 'persona' ? defProf.hardening : 0;

  const resistanceTn = Math.max(2, stagedPower - resistanceMitigation);
  const baseResistanceDice = defProf.isIC
    ? defProf.rating
    : damageCategory === 'persona'
      ? defProf.mpcp
      : defProf.willpower;

  const allowHackingPool = !defProf.isIC && damageCategory === 'persona';

  const stageDown = Math.floor((Number(soakSuccesses) || 0) / 2);
  const finalVirtual = Math.max(0, virtualIdx - stageDown);
  const finalLevel = DAMAGE_LEVELS[Math.min(4, finalVirtual)];

  return {
    damageCategory,
    stagedPower,
    stagedLevel,
    resistanceTn,
    baseResistanceDice,
    allowHackingPool,
    finalLevel,
    finalLevelLabel: DAMAGE_LABELS[finalLevel] || 'No Damage',
    boxesToApply: DAMAGE_BOXES[finalLevel] || 0
  };
}
