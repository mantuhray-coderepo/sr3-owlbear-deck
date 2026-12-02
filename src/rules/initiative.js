import { ENTITY_TYPES } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getWoundModifier } from 'https://sr3-owlbear-deck.onrender.com/src/rules/conditions.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';

export function getInitiativeProfile(entity) {
  if (entity.type === ENTITY_TYPES.VEHICLE) {
    const pilot = Number(entity.vehicle?.pilot) || Number(entity.vehicle?.autonav) || 1;
    return { base: pilot, dice: 1 };
  }
  if (entity.type === ENTITY_TYPES.IC) {
    const rating = Number(entity.ic?.rating) || 1;
    return { base: rating, dice: 2 };
  }
  if (entity.type === ENTITY_TYPES.MATRIX) {
    const i = Number(entity.attributes?.intelligence) || 1;
    const resp = Number(entity.deck?.responseIncrease) || 0;
    return { base: i + resp * 2, dice: 1 + resp };
  }

  const derived = computeDerivedStats(entity);
  return {
    base: derived.reaction,
    dice: derived.initiativeDice
  };
}

export function getInitiativePenalty(entity) {
  const physBoxes = Number(entity.condition?.physical) || 0;
  const stunBoxes = Number(entity.condition?.stun) || 0;
  const physMod = getWoundModifier(physBoxes);
  const stunMod = getWoundModifier(stunBoxes);

  if (physMod === null || stunMod === null) {
    return { incapacitated: true, penalty: 999, woundPenalty: 0, sustainPenalty: 0 };
  }

  const woundPenalty = physMod + stunMod;
  const sustainedCount = Number(entity.sustainedSpells) || 0;
  const sustainPenalty = sustainedCount * 2;
  const tempInitMod = Number(entity.tempInitMod) || 0;

  return {
    incapacitated: false,
    woundPenalty,
    sustainPenalty,
    tempInitMod,
    penalty: woundPenalty + sustainPenalty - tempInitMod
  };
}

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

  const baseTotal = Math.max(0, rawRollTotal - modInfo.penalty);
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
    if (b._profile.base !== a._profile.base) {
      return b._profile.base - a._profile.base;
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
