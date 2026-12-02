import { ENTITY_TYPES } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';

export function computeDerivedStats(entity) {
  const type = entity.type || ENTITY_TYPES.NPC;

  if (type === ENTITY_TYPES.PC || type === ENTITY_TYPES.NPC || type === ENTITY_TYPES.CRITTER) {
    const attrs = entity.attributes || {};
    const q = Number(attrs.quickness) || 1;
    const i = Number(attrs.intelligence) || 1;
    const w = Number(attrs.willpower) || 1;
    const c = Number(attrs.charisma) || 1;
    const m = Number(attrs.magic) || 0;
    const baseReaction = Math.floor((q + i) / 2);
    const reactionMod = Number(attrs.reactionMod) || 0;
    const totalReaction = baseReaction + reactionMod;

    const armor = entity.armor || {};
    const maxArmor = Math.max(Number(armor.ballistic) || 0, Number(armor.impact) || 0);
    const armorPenalty = maxArmor > q ? Math.floor((maxArmor - q) / 2) : 0;

    const combatPoolMax = Math.max(0, Math.floor((q + i + w) / 2) - armorPenalty);
    const spellPoolMax = m > 0 ? Math.floor((i + w + m) / 3) : 0;
    const astralPoolMax = m > 0 ? Math.floor((i + w + c) / 2) : 0;
    const vcrRating = Number(entity.rigging?.vcrRating) || 0;
    const controlPoolMax = vcrRating > 0 ? totalReaction + vcrRating * 2 : 0;

    return {
      reaction: totalReaction,
      pools: {
        combat: { current: entity.pools?.combat?.current ?? combatPoolMax, max: combatPoolMax },
        spell: { current: entity.pools?.spell?.current ?? spellPoolMax, max: spellPoolMax },
        astral: { current: entity.pools?.astral?.current ?? astralPoolMax, max: astralPoolMax },
        control: { current: entity.pools?.control?.current ?? controlPoolMax, max: controlPoolMax }
      }
    };
  }

  if (type === ENTITY_TYPES.MATRIX) {
    const i = Number(entity.attributes?.intelligence) || 1;
    const mpcp = Number(entity.deck?.mpcp) || 1;
    const response = Number(entity.deck?.responseIncrease) || 0;
    const hackingPoolMax = Math.floor((i + mpcp) / 3);
    const matrixReaction = i + response * 2;

    return {
      reaction: matrixReaction,
      pools: {
        hacking: { current: entity.pools?.hacking?.current ?? hackingPoolMax, max: hackingPoolMax }
      }
    };
  }

  return {
    reaction: Number(entity.attributes?.reaction) || 0,
    pools: entity.pools || {}
  };
}

export function refreshCombatantPools(combatant) {
  const derived = computeDerivedStats(combatant);
  const refreshedPools = {};
  for (const [key, val] of Object.entries(derived.pools)) {
    refreshedPools[key] = { current: val.max, max: val.max };
  }
  return {
    ...combatant,
    pools: refreshedPools
  };
}
