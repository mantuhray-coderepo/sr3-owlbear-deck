import {
  ENHANCEMENT_SOURCES,
  ENTITY_TYPES,
  MOVEMENT_MODES,
  VISION_MODES
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';
import { createEmptyActionEconomy } from 'https://sr3-owlbear-deck.onrender.com/src/rules/initiative.js';

export function createEnhancement({
  name = 'Reflex Enhancement',
  source = ENHANCEMENT_SOURCES.CYBERWARE,
  reactionMod = 0,
  initDiceMod = 1,
  active = true
} = {}) {
  return {
    id: `enh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    source,
    reactionMod: Number(reactionMod) || 0,
    initDiceMod: Number(initDiceMod) || 0,
    active: Boolean(active)
  };
}

export function createDefaultEntity(type = ENTITY_TYPES.NPC) {
  const id = `sr3_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const base = {
    id,
    name: 'New Combatant',
    type,
    ownerId: '',
    tokenId: '',
    isVisible: type === ENTITY_TYPES.PC,
    inInitiative: false,
    initiativeDice: 1,
    initiativeRoll: 0,
    initiativeScore: 0,
    rolledPenalty: 0,
    enhancements: [],
    vision: VISION_MODES.NORMAL,
    movement: MOVEMENT_MODES.STATIONARY,
    recoil: 0,
    smartlinkActive: false,
    sustainedSpells: 0,
    tempInitMod: 0,
    customTnMod: 0,
    astralState: 'physical',
    spirits: [],
    actions: createEmptyActionEconomy(),
    condition: { physical: 0, stun: 0, persona: 0 },
    notes: ''
  };

  if (type === ENTITY_TYPES.VEHICLE) {
    return {
      ...base,
      name: 'New Vehicle / Drone',
      vehicle: {
        handling: 4,
        speed: 100,
        accel: 10,
        body: 3,
        armor: 0,
        sig: 2,
        autonav: 2,
        pilot: 0,
        sensor: 2
      }
    };
  }

  if (type === ENTITY_TYPES.MATRIX) {
    const entity = {
      ...base,
      name: 'New Decker Persona',
      attributes: { intelligence: 5, willpower: 5 },
      deck: {
        mpcp: 6,
        hardening: 2,
        activeMem: 200,
        storageMem: 500,
        ioSpeed: 200,
        responseIncrease: 1,
        detectionFactor: 6
      }
    };
    entity.derived = computeDerivedStats(entity);
    entity.pools = entity.derived.pools;
    return entity;
  }

  if (type === ENTITY_TYPES.IC) {
    return {
      ...base,
      name: 'New IC Construct',
      ic: {
        icClass: 'White',
        icType: 'Probe',
        rating: 4
      }
    };
  }

  const entity = {
    ...base,
    name: type === ENTITY_TYPES.CRITTER ? 'New Critter / Spirit' : 'New Runner',
    metatype: type === ENTITY_TYPES.CRITTER ? 'Spirit / Paracritter' : 'Human',
    attributes: {
      body: 4,
      quickness: 4,
      strength: 4,
      charisma: 3,
      intelligence: 4,
      willpower: 4,
      essence: 6,
      magic: 0,
      reactionMod: 0
    },
    armor: { ballistic: 0, impact: 0 },
    rigging: { vcrRating: 0 },
    skills: '',
    powersOrSpells: ''
  };

  entity.derived = computeDerivedStats(entity);
  entity.pools = entity.derived.pools;
  return entity;
}

export function normalizeImportedEntity(raw) {
  const type = Object.values(ENTITY_TYPES).includes(raw.type) ? raw.type : ENTITY_TYPES.NPC;
  const template = createDefaultEntity(type);

  const normalized = {
    ...template,
    ...raw,
    id: raw.id || template.id,
    type,
    isVisible: typeof raw.isVisible === 'boolean' ? raw.isVisible : type === ENTITY_TYPES.PC,
    inInitiative: Boolean(raw.inInitiative),
    initiativeRoll: Number(raw.initiativeRoll) || 0,
    initiativeScore: Number(raw.initiativeScore) || 0,
    rolledPenalty: Number(raw.rolledPenalty) || 0,
    vision: Object.values(VISION_MODES).includes(raw.vision) ? raw.vision : VISION_MODES.NORMAL,
    movement: Object.values(MOVEMENT_MODES).includes(raw.movement)
      ? raw.movement
      : MOVEMENT_MODES.STATIONARY,
    recoil: Number(raw.recoil) || 0,
    smartlinkActive: Boolean(raw.smartlinkActive),
    sustainedSpells: Number(raw.sustainedSpells) || 0,
    tempInitMod: Number(raw.tempInitMod) || 0,
    customTnMod: Number(raw.customTnMod) || 0,
    astralState: ['physical', 'perceiving', 'projecting'].includes(raw.astralState)
      ? raw.astralState
      : 'physical',
    spirits: Array.isArray(raw.spirits) ? raw.spirits : [],
    enhancements: Array.isArray(raw.enhancements)
      ? raw.enhancements.map((e) => createEnhancement(e))
      : [],
    actions: {
      ...createEmptyActionEconomy(),
      ...(raw.actions || {})
    },
    condition: {
      physical: Number(raw.condition?.physical) || 0,
      stun: Number(raw.condition?.stun) || 0,
      persona: Number(raw.condition?.persona) || 0
    }
  };

  if (
    normalized.enhancements.length === 0 &&
    (type === ENTITY_TYPES.PC || type === ENTITY_TYPES.NPC || type === ENTITY_TYPES.CRITTER)
  ) {
    const legacyRea = Number(raw.attributes?.reactionMod) || 0;
    const legacyExtraDice = Math.max(0, (Number(raw.initiativeDice) || 1) - 1);
    if (legacyRea !== 0 || legacyExtraDice > 0) {
      normalized.enhancements.push(
        createEnhancement({
          name: 'Reflex Enhancement',
          source:
            (Number(raw.attributes?.magic) || 0) > 0
              ? ENHANCEMENT_SOURCES.MAGIC
              : ENHANCEMENT_SOURCES.CYBERWARE,
          reactionMod: legacyRea,
          initDiceMod: legacyExtraDice,
          active: true
        })
      );
      if (normalized.attributes) {
        normalized.attributes.reactionMod = 0;
      }
      normalized.initiativeDice = 1;
    }
  }

  if (normalized.attributes) {
    normalized.attributes = { ...template.attributes, ...normalized.attributes };
  }
  if (normalized.armor) {
    normalized.armor = { ...template.armor, ...normalized.armor };
  }
  if (normalized.vehicle) {
    normalized.vehicle = { ...template.vehicle, ...normalized.vehicle };
  }
  if (normalized.deck) {
    normalized.deck = { ...template.deck, ...normalized.deck };
  }
  if (normalized.ic) {
    normalized.ic = { ...template.ic, ...normalized.ic };
  }

  const derived = computeDerivedStats(normalized);
  normalized.derived = derived;
  normalized.pools = derived.pools;
  return normalized;
}

export function parseImportedJSON(jsonText) {
  const parsed = JSON.parse(jsonText);
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.entities)
      ? parsed.entities
      : [parsed];

  return list.map(normalizeImportedEntity);
}

export function exportEncounterJSON(entities) {
  return JSON.stringify(
    {
      schema: 'sr3-tactical-v1',
      exportedAt: new Date().toISOString(),
      entities
    },
    null,
    2
  );
}
