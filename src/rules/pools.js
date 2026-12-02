import { ENTITY_TYPES } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getActiveEnhancementTotals } from 'https://sr3-owlbear-deck.onrender.com/src/rules/modifiers.js';

export function computeDerivedStats(entity) {
  const type = entity.type || ENTITY_TYPES.NPC;

  if (type === ENTITY_TYPES.PC || type === ENTITY_TYPES.NPC || type === ENTITY_TYPES.CRITTER) {
    const attrs = entity.attributes || {};
    const q = Number(attrs.quickness) || 1;
    const i = Number(attrs.intelligence) || 1;
    const w = Number(attrs.willpower) || 1;
    const c = Number(attrs.charisma) || 1;
    const m = Number(attrs.magic) || 0;

    const enh = getActiveEnhancementTotals(entity);
    const baseReaction = Math.floor((q + i) / 2);
    const legacyReactionMod = Number(attrs.reactionMod) || 0;
    const totalReaction = baseReaction + legacyReactionMod + enh.reactionMod;
    const totalInitDice = Math.max(1, (Number(entity.initiativeDice) || 1) + enh.initDiceMod);

    const armor = entity.armor || {};
    const maxArmor = Math.max(Number(armor.ballistic) || 0, Number(armor.impact) || 0);
    const armorPenalty = maxArmor > q ? Math.floor((maxArmor - q) / 2) : 0;

    const combatPoolMax = Math.max(0, Math.floor((q + i + w) / 2) - armorPenalty);
    const spellPoolMax = m > 0 ? Math.floor((i + w + m) / 3) : 0;
    const astralPoolMax = m > 0 ? Math.floor((i + w + c) / 2) : 0;
    const vcrRating = Number(entity.rigging?.vcrRating) || 0;
    const controlPoolMax = vcrRating > 0 ? totalReaction + vcrRating * 2 : 0;

    const clampPool = (existing, max) => {
      if (!existing) return { current: max, max };
      return {
        current: Math.min(max, Math.max(0, Number(existing.current) ?? max)),
        max
      };
    };

    return {
      reaction: totalReaction,
      initiativeDice: totalInitDice,
      pools: {
        combat: clampPool(entity.pools?.combat, combatPoolMax),
        spell: clampPool(entity.pools?.spell, spellPoolMax),
        astral: clampPool(entity.pools?.astral, astralPoolMax),
        control: clampPool(entity.pools?.control, controlPoolMax)
      }
    };
  }

  if (type === ENTITY_TYPES.MATRIX) {
    const i = Number(entity.attributes?.intelligence) || 1;
    const mpcp = Number(entity.deck?.mpcp) || 1;
    const response = Number(entity.deck?.responseIncrease) || 0;
    const hackingPoolMax = Math.floor((i + mpcp) / 3);
    const matrixReaction = i + response * 2;
    const existing = entity.pools?.hacking;

    return {
      reaction: matrixReaction,
      initiativeDice: 1 + response,
      pools: {
        hacking: {
          current: existing ? Math.min(hackingPoolMax, Math.max(0, Number(existing.current) ?? hackingPoolMax)) : hackingPoolMax,
          max: hackingPoolMax
        }
      }
    };
  }

  return {
    reaction: Number(entity.attributes?.reaction) || 0,
    initiativeDice: Number(entity.initiativeDice) || 1,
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
    derived,
    pools: refreshedPools
  };
}
