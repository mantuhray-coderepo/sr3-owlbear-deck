/**
 * SR3 Initiative engine.
 * Computes cross-plane wound/sustain penalties, Jumped-In Rigger VCR overrides,
 * multi-pass score decay (-10 per Pass), and sorted turn order.
 */
import { getWoundModifier } from 'https://sr3-owlbear-deck.onrender.com/src/rules/conditions.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';
import { resolveLinkedHost } from 'https://sr3-owlbear-deck.onrender.com/src/rules/modifiers.js';
import { ENTITY_TYPES } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';

export function createEmptyActionEconomy() {
  return {
    free: false,
    simple1: false,
    simple2: false,
    complex: false
  };
}

export function getInitiativePenalty(entity, allEntities = []) {
  const host = resolveLinkedHost(entity, allEntities);
  const physBoxes = Math.max(
    Number(entity?.condition?.physical) || 0,
    Number(host?.condition?.physical) || 0
  );
  const stunBoxes = Math.max(
    Number(entity?.condition?.stun) || 0,
    Number(host?.condition?.stun) || 0
  );
  const personaBoxes = Number(entity?.condition?.persona) || 0;

  const physMod = getWoundModifier(physBoxes);
  const stunMod = getWoundModifier(stunBoxes);
  const personaMod = getWoundModifier(personaBoxes);

  if (physMod === null || stunMod === null || personaMod === null) {
    return {
      incapacitated: true,
      physWoundPenalty: physMod === null ? 4 : physMod,
      stunWoundPenalty: stunMod === null ? 4 : stunMod,
      sustainPenalty: 0,
      tempInitMod: 0,
      penalty: 0
    };
  }

  const sustainedCount = Math.max(
    Number(entity?.sustainedSpells) || 0,
    Number(host?.sustainedSpells) || 0
  );
  const sustainPenalty = sustainedCount * 2;
  const tempInitMod = Number(entity?.tempInitMod) || 0;

  return {
    incapacitated: false,
    physWoundPenalty: physMod,
    stunWoundPenalty: stunMod,
    sustainPenalty,
    tempInitMod,
    penalty: physMod + stunMod + personaMod + sustainPenalty - tempInitMod
  };
}

export function getInitiativeProfile(entity, allEntities = []) {
  const host = resolveLinkedHost(entity, allEntities);
  const isJumpedInVehicle =
    entity?.type === ENTITY_TYPES.VEHICLE &&
    Boolean(host) &&
    entity.vehicleControlMode !== 'autopilot' &&
    (Number(host?.rigging?.vcrRating) || 0) > 0;

  const derived = isJumpedInVehicle
    ? computeDerivedStats(host)
    : computeDerivedStats(entity);
  const modInfo = getInitiativePenalty(entity, allEntities);

  const base = isJumpedInVehicle
    ? Number(derived.riggedReaction || derived.reaction) || 1
    : Number(derived.reaction) || 1;
  const dice = isJumpedInVehicle
    ? Math.max(1, Number(derived.riggedInitiativeDice || derived.initiativeDice) || 1)
    : Math.max(1, Number(derived.initiativeDice) || 1);
  const effectiveBase = modInfo.incapacitated ? 0 : Math.max(0, base - modInfo.penalty);

  return {
    base,
    dice,
    effectiveBase,
    modInfo
  };
}

export function getEffectivePassInitiative(entity, passNumber = 1, allEntities = []) {
  const modInfo = getInitiativePenalty(entity, allEntities);
  if (modInfo.incapacitated) {
    return {
      incapacitated: true,
      physWoundPenalty: modInfo.physWoundPenalty,
      stunWoundPenalty: modInfo.stunWoundPenalty,
      penalty: 0,
      pass1Score: 0,
      passScore: 0,
      canActInPass: false
    };
  }

  const rawScore = Number(entity?.initiativeScore) || 0;
  const rolledPenalty = Number(entity?.rolledPenalty) || 0;
  const dynamicPenaltyDelta = modInfo.penalty - rolledPenalty;
  const pass1Score = Math.max(0, rawScore - dynamicPenaltyDelta);
  const passScore = pass1Score - (Math.max(1, passNumber) - 1) * 10;

  return {
    incapacitated: false,
    physWoundPenalty: modInfo.physWoundPenalty,
    stunWoundPenalty: modInfo.stunWoundPenalty,
    penalty: modInfo.penalty,
    pass1Score,
    passScore,
    canActInPass: passScore > 0
  };
}

export function buildInitiativeOrder(entities, passNumber = 1) {
  return entities
    .filter((e) => Boolean(e.inInitiative))
    .map((e) => ({
      ...e,
      _eff: getEffectivePassInitiative(e, passNumber, entities),
      _profile: getInitiativeProfile(e, entities)
    }))
    .sort((a, b) => {
      if (a._eff.canActInPass !== b._eff.canActInPass) {
        return a._eff.canActInPass ? -1 : 1;
      }
      if (b._eff.passScore !== a._eff.passScore) {
        return b._eff.passScore - a._eff.passScore;
      }
      if (b._profile.base !== a._profile.base) {
        return b._profile.base - a._profile.base;
      }
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
}
