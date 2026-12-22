/**
 * SR3 derived attributes & dice pool calculator.
 * Computes Reaction, Initiative Dice, Armor Encumbrance, and consumable pools
 * (Combat, Spell, Astral, Control, Hacking) with per-turn refresh.
 */
import { ENTITY_TYPES } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';

export function computeDerivedStats(entity) {
  const type = entity?.type || ENTITY_TYPES.NPC;

  if (type === ENTITY_TYPES.IC) {
    const rating = Math.max(1, Number(entity.ic?.rating) || 4);
    return {
      reaction: rating + 4,
      initiativeDice: 2,
      pools: {}
    };
  }

  if (type === ENTITY_TYPES.VEHICLE) {
    const autonav = Number(entity.vehicle?.autonav) || 2;
    const pilot = Number(entity.vehicle?.pilot) || 0;
    const baseRea = pilot > 0 ? pilot + 2 : autonav + 2;
    return {
      reaction: baseRea,
      initiativeDice: 2,
      pools: {}
    };
  }

  if (type === ENTITY_TYPES.MATRIX) {
    const intAttr = Math.max(1, Number(entity.attributes?.intelligence) || 4);
    const mpcp = Math.max(1, Number(entity.deck?.mpcp) || 6);
    const respInc = Math.max(0, Number(entity.deck?.responseIncrease) || 0);
    const hackingMax = Math.floor((intAttr + mpcp) / 3);
    const existingHack = entity.pools?.hacking?.current;

    return {
      reaction: intAttr + respInc * 2,
      initiativeDice: 1 + respInc,
      pools: {
        hacking: {
          current: typeof existingHack === 'number' ? Math.min(hackingMax, Math.max(0, existingHack)) : hackingMax,
          max: hackingMax
        }
      }
    };
  }

  const attr = entity?.attributes || {};
  const body = Math.max(1, Number(attr.body) || 4);
  const quickness = Math.max(1, Number(attr.quickness) || 4);
  const strength = Math.max(1, Number(attr.strength) || 4);
  const charisma = Math.max(1, Number(attr.charisma) || 3);
  const intelligence = Math.max(1, Number(attr.intelligence) || 4);
  const willpower = Math.max(1, Number(attr.willpower) || 4);
  const magic = Math.max(0, Number(attr.magic) || 0);
  const vcr = Math.max(0, Number(entity?.rigging?.vcrRating) || 0);

  let enhRea = Number(attr.reactionMod) || 0;
  let enhDice = 0;
  if (Array.isArray(entity?.enhancements)) {
    for (const enh of entity.enhancements) {
      if (enh && enh.active !== false) {
        enhRea += Number(enh.reactionMod) || 0;
        enhDice += Number(enh.initDiceMod) || 0;
      }
    }
  }

  const isProjecting = entity?.astralState === 'projecting';
  // SR3 pp. 139, 299: VCR Reaction (+2/rating) & Init Dice (+1D6/rating) apply ONLY while jumped into a vehicle
  const physicalRea = Math.floor((quickness + intelligence) / 2) + enhRea;
  const reaction = isProjecting ? intelligence + 20 : Math.max(1, physicalRea);
  const initiativeDice = isProjecting
    ? 1
    : Math.max(1, (Number(entity?.initiativeDice) || 1) + enhDice);
  const riggedReaction = vcr > 0 ? Math.max(1, physicalRea + vcr * 2) : reaction;
  const riggedInitiativeDice = vcr > 0 ? Math.max(1, initiativeDice + vcr) : initiativeDice;

  const ballistic = Number(entity?.armor?.ballistic) || 0;
  const impact = Number(entity?.armor?.impact) || 0;
  const maxArmor = Math.max(ballistic, impact);
  const armorEncumbrance = maxArmor > quickness ? Math.floor((maxArmor - quickness) / 2) : 0;

  const combatMax = Math.max(0, Math.floor((quickness + intelligence + willpower) / 2) - armorEncumbrance);
  const spellMax = magic > 0 ? Math.floor((intelligence + willpower + magic) / 3) : 0;
  const astralMax = magic > 0 ? Math.floor((intelligence + willpower + charisma) / 2) : 0;
  const controlMax = vcr > 0 ? riggedReaction : 0;

  const prevPools = entity?.pools || {};
  const clampPool = (key, maxVal) => {
    if (maxVal <= 0) return { current: 0, max: 0 };
    const prev = prevPools[key]?.current;
    return {
      current: typeof prev === 'number' ? Math.min(maxVal, Math.max(0, prev)) : maxVal,
      max: maxVal
    };
  };

  return {
    reaction,
    initiativeDice,
    riggedReaction,
    riggedInitiativeDice,
    pools: {
      combat: clampPool('combat', combatMax),
      spell: clampPool('spell', spellMax),
      astral: clampPool('astral', astralMax),
      control: clampPool('control', controlMax)
    }
  };
}

export function refreshCombatantPools(entity) {
  const derived = computeDerivedStats(entity);
  const refreshed = {};
  for (const [k, v] of Object.entries(derived.pools)) {
    refreshed[k] = { current: v.max, max: v.max };
  }
  return {
    ...entity,
    derived,
    pools: refreshed
  };
}
