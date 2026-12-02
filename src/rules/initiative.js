import { ENTITY_TYPES } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';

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
  const base = Number(entity.derived?.reaction) || Number(entity.attributes?.reaction) || 1;
  const dice = Number(entity.initiativeDice) || 1;
  return { base, dice };
}

export function calculatePassOrder(combatants) {
  return [...combatants].sort((a, b) => (b.initiativeScore || 0) - (a.initiativeScore || 0));
}
