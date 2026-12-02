import { ENTITY_TYPES } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getWoundModifier } from 'https://sr3-owlbear-deck.onrender.com/src/rules/conditions.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';

/**
 * Calculates ongoing SR3 Initiative penalties from Physical wounds, Stun wounds, and sustained spells.
 */
export function getInitiativePenalty(entity) {
  const physBoxes = Number(entity.condition?.physical) || 0;
  const stunBoxes = Number(entity.condition?.stun) || 0;
  const physMod = getWoundModifier(physBoxes);
  const stunMod = getWoundModifier(stunBoxes);

  if (physMod === null || stunMod === null) {
    return {
      incapacitated: true,
      penalty: 999,
      physWoundPenalty: 0,
      stunWoundPenalty: 0,
      woundPenalty: 0,
      sustainPenalty: 0,
      tempInitMod: 0
    };
  }

  const physWoundPenalty = physMod;
  const stunWoundPenalty = stunMod;
  const woundPenalty = physWoundPenalty + stunWoundPenalty;
  const sustainedCount = Number(entity.sustainedSpells) || 0;
  const sustainPenalty = sustainedCount * 2;
  const tempInitMod = Number(entity.tempInitMod) || 0;

  return {
    incapacitated: false,
    physWoundPenalty,
    stunWoundPenalty,
    woundPenalty,
    sustainPenalty,
    tempInitMod,
    penalty: woundPenalty + sustainPenalty - tempInitMod
  };
}

export function getInitiativeProfile(entity) {
  const modInfo = getInitiativePenalty(entity);

  if (entity.type === ENTITY_TYPES.VEHICLE) {
    const pilot = Number(entity.vehicle?.pilot) || Number(entity.vehicle?.autonav) || 1;
    return {
      base: pilot,
      effectiveBase: Math.max(0, pilot - (modInfo.incapacitated ? 0 : modInfo.penalty)),
      dice: 1,
      modInfo
    };
  }
  if (entity.type === ENTITY_TYPES.IC) {
    const rating = Number(entity.ic?.rating) || 1;
    return {
      base: rating,
      effectiveBase: Math.max(0, rating - (modInfo.incapacitated ? 0 : modInfo.penalty)),
      dice: 2,
      modInfo
    };
  }
  if (entity.type === ENTITY_TYPES.MATRIX) {
    const i = Number(entity.attributes?.intelligence) || 1;
    const resp = Number(entity.deck?.responseIncrease) || 0;
    const base = i + resp * 2;
    return {
      base,
      effectiveBase: Math.max(0, base - (modInfo.incapacitated ? 0 : modInfo.penalty)),
      dice: 1 + resp,
      modInfo
    };
  }

  const derived = computeDerivedStats(entity);
  return {
    base: derived.reaction,
    effectiveBase: Math.max(0, derived.reaction - (modInfo.incapacitated ? 0 : modInfo.penalty)),
    dice: derived.initiativeDice,
    modInfo
  };
}

/**
 * Returns the combatant's current effective Initiative Score for Pass 1,
 * and remaining score for the given pass number (1-indexed).
 * Accounts for penalties already deducted at roll time (rolledPenalty) plus any
 * new Physical/Stun wounds or sustained spells acquired mid-turn.
 */
export function getEffectiveInitiative(entity, pass = 1) {
  const rawRollTotal = Number(entity.initiativeScore) || 0;
  const modInfo = getInitiativePenalty(entity);

  if (modInfo.incapacitated || rawRollTotal <= 0) {
    return {
      baseTotal: 0,
      passScore: 0,
      canActInPass: false,
      ...modInfo
    };
  }

  const alreadyApplied = Number(entity.rolledPenalty) || 0;
  const deltaPenalty = modInfo.penalty - alreadyApplied;
  const baseTotal = Math.max(0, rawRollTotal - deltaPenalty);
  const passScore = baseTotal - (pass - 1) * 10;

  return {
    baseTotal,
    passScore,
    canActInPass: passScore > 0,
    ...modInfo
  };
}

export function buildInitiativeOrder(entities, pass = 1) {
  const active = entities
    .filter((e) => Boolean(e.inInitiative))
    .map((entity) => {
      const profile = getInitiativeProfile(entity);
      const eff = getEffectiveInitiative(entity, pass);
      return {
        ...entity,
        _profile: profile,
        _eff: eff
      };
    });

  return active.sort((a, b) => {
    if (a._eff.canActInPass !== b._eff.canActInPass) {
      return a._eff.canActInPass ? -1 : 1;
    }
    if (b._eff.passScore !== a._eff.passScore) {
      return b._eff.passScore - a._eff.passScore;
    }
    if (b._profile.effectiveBase !== a._profile.effectiveBase) {
      return b._profile.effectiveBase - a._profile.effectiveBase;
    }
    if (b._profile.dice !== a._profile.dice) {
      return b._profile.dice - a._profile.dice;
    }
    return String(a.name).localeCompare(String(b.name));
  });
}

export function createEmptyActionEconomy() {
  return {
    free: false,
    simple1: false,
    simple2: false,
    complex: false
  };
}
