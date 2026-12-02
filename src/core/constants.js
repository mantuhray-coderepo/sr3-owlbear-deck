export const EXTENSION_ID = 'com.sr3-tactical.deck';
export const ITEM_METADATA_KEY = `${EXTENSION_ID}/combatant`;
export const SCENE_METADATA_KEY = `${EXTENSION_ID}/encounter`;

export const TABS = {
  ROSTER: 'roster',
  COMBAT: 'combat',
  DICE: 'dice',
  MATRIX: 'matrix',
  ASTRAL: 'astral'
};

export const ENTITY_TYPES = {
  PC: 'pc',
  NPC: 'npc',
  VEHICLE: 'vehicle',
  CRITTER: 'critter',
  MATRIX: 'matrix',
  IC: 'ic'
};

export const ENTITY_TYPE_LABELS = {
  [ENTITY_TYPES.PC]: 'PC',
  [ENTITY_TYPES.NPC]: 'NPC',
  [ENTITY_TYPES.VEHICLE]: 'Vehicle / Drone',
  [ENTITY_TYPES.CRITTER]: 'Critter / Spirit',
  [ENTITY_TYPES.MATRIX]: 'Matrix Persona',
  [ENTITY_TYPES.IC]: 'IC Construct'
};

export const ROLL_ENGINES = {
  CONSOLE: 'console',
  DICE_PLUS: 'dice_plus'
};
