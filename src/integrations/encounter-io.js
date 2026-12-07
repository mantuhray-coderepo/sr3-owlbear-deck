/**
 * Entity factory, weapon/enhancement builders, and hardened JSON import/export
 * sanitizer (prototype-pollution protection, batch caps, and range clamping).
 */
import {
  AMMO_TYPES,
  ENHANCEMENT_SOURCES,
  ENTITY_TYPES,
  MOVEMENT_MODES,
  RELOAD_METHODS,
  VISION_MODES
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { computeDerivedStats } from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';
import { createEmptyActionEconomy } from 'https://sr3-owlbear-deck.onrender.com/src/rules/initiative.js';
import {
  clampFloat,
  clampInt,
  sanitizeDamageCode,
  sanitizeName,
  validateJsonContent
} from 'https://sr3-owlbear-deck.onrender.com/src/core/validators.js';

const MAX_IMPORT_BATCH = 50;
const BLOCKED_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function sanitizeString(val, maxLen = 200) {
  if (val === null || val === undefined) return '';
  return String(val).slice(0, maxLen);
}

function sanitizeId(rawId, fallbackId) {
  const clean = sanitizeString(rawId, 64).replace(/[^a-zA-Z0-9_-]/g, '');
  return clean || fallbackId;
}

function pickCleanNumbers(sourceObj, templateObj) {
  const result = { ...templateObj };
  if (!sourceObj || typeof sourceObj !== 'object') return result;
  for (const key of Object.keys(templateObj)) {
    if (BLOCKED_KEYS.has(key)) continue;
    if (key in sourceObj) {
      result[key] = key === 'essence' ? clampFloat(sourceObj[key], 0, 12, 6, 2) : clampInt(sourceObj[key], -100, 10000, templateObj[key] ?? 0);
    }
  }
  return result;
}

export function createEnhancement({
  name = 'Reflex Enhancement',
  source = ENHANCEMENT_SOURCES.CYBERWARE,
  reactionMod = 0,
  initDiceMod = 1,
  active = true
} = {}) {
  const cleanSource = Object.values(ENHANCEMENT_SOURCES).includes(source)
    ? source
    : ENHANCEMENT_SOURCES.OTHER;

  return {
    id: `enh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: sanitizeName(name, 'Reflex Enhancement'),
    source: cleanSource,
    reactionMod: clampInt(reactionMod, -10, 20, 0),
    initDiceMod: clampInt(initDiceMod, -5, 5, 0),
    active: Boolean(active)
  };
}

export function createWeapon({
  id = '',
  name = 'Ares Predator II',
  damageCode = '9M',
  damageType = 'physical',
  firingMode = 'sa',
  recoilComp = 0,
  ammoType = 'regular',
  ammoMax = 15,
  ammoCurrent = null,
  reloadMethod = 'clip'
} = {}) {
  const validModes = ['ss', 'sa', 'bf', 'fa', 'melee'];
  const cleanMode = validModes.includes(firingMode) ? firingMode : 'sa';
  const validAmmo = AMMO_TYPES.some((a) => a.id === ammoType) ? ammoType : 'regular';
  const validReload = RELOAD_METHODS.some((r) => r.id === reloadMethod) ? reloadMethod : 'clip';
  const maxRds = cleanMode === 'melee' ? 0 : clampInt(ammoMax, 0, 2000, 15);
  const curRds =
    cleanMode === 'melee'
      ? 0
      : ammoCurrent === null || ammoCurrent === undefined
        ? maxRds
        : clampInt(ammoCurrent, 0, maxRds, maxRds);

  return {
    id: sanitizeId(id, `wpn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    name: sanitizeName(name, 'Weapon'),
    damageCode: sanitizeDamageCode(damageCode, '9M'),
    damageType: damageType === 'stun' ? 'stun' : 'physical',
    firingMode: cleanMode,
    recoilComp: clampInt(recoilComp, 0, 20, 0),
    ammoType: validAmmo,
    ammoMax: maxRds,
    ammoCurrent: curRds,
    reloadMethod: validReload
  };
}

export function createProgram({
  id = '',
  name = 'Attack Utility',
  category = 'attack',
  rating = 5,
  damageCode = '6M',
  active = true
} = {}) {
  const validCats = ['operational', 'attack', 'defense', 'special'];
  const cleanCat = validCats.includes(category) ? category : 'operational';
  return {
    id: sanitizeId(id, `prg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    name: sanitizeName(name, 'Program'),
    category: cleanCat,
    rating: clampInt(rating, 1, 15, 5),
    damageCode: cleanCat === 'attack' ? sanitizeDamageCode(damageCode, '6M') : '',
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
    matrixTokenId: '',
    spawnedTokenId: '',
    linkedHostId: '',
    isVisible: type === ENTITY_TYPES.PC,
    inInitiative: false,
    initiativeDice: 1,
    initiativeRoll: 0,
    initiativeScore: 0,
    rolledPenalty: 0,
    enhancements: [],
    weapons: [],
    programs: [],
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
    condition: { physical: 0, stun: 0, persona: 0, physicalOverflow: 0 },
    notes: ''
  };

  if (type === ENTITY_TYPES.VEHICLE) {
    return {
      ...base,
      name: 'New Vehicle / Drone',
      vehicleControlMode: 'jumped_in',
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
        bod: 6,
        evasion: 6,
        masking: 6,
        sensor: 6,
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
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Entity entry must be a JSON object.');
  }

  const type = Object.values(ENTITY_TYPES).includes(raw.type) ? raw.type : ENTITY_TYPES.NPC;
  const template = createDefaultEntity(type);

  const normalized = {
    ...template,
    id: sanitizeId(raw.id, template.id),
    name: sanitizeName(raw.name, template.name),
    type,
    ownerId: sanitizeString(raw.ownerId, 64),
    tokenId: sanitizeString(raw.tokenId, 64),
    matrixTokenId: sanitizeString(raw.matrixTokenId, 64),
    spawnedTokenId: sanitizeString(raw.spawnedTokenId, 64),
    linkedHostId: sanitizeId(raw.linkedHostId, ''),
    isVisible: typeof raw.isVisible === 'boolean' ? raw.isVisible : type === ENTITY_TYPES.PC,
    inInitiative: Boolean(raw.inInitiative),
    vehicleControlMode: raw.vehicleControlMode === 'autopilot' ? 'autopilot' : 'jumped_in',
    initiativeDice: clampInt(raw.initiativeDice, 1, 10, 1),
    initiativeRoll: clampInt(raw.initiativeRoll, 0, 100, 0),
    initiativeScore: clampInt(raw.initiativeScore, 0, 100, 0),
    rolledPenalty: clampInt(raw.rolledPenalty, -30, 50, 0),
    vision: Object.values(VISION_MODES).includes(raw.vision) ? raw.vision : VISION_MODES.NORMAL,
    movement: Object.values(MOVEMENT_MODES).includes(raw.movement)
      ? raw.movement
      : MOVEMENT_MODES.STATIONARY,
    recoil: clampInt(raw.recoil, 0, 20, 0),
    smartlinkActive: Boolean(raw.smartlinkActive),
    sustainedSpells: clampInt(raw.sustainedSpells, 0, 10, 0),
    tempInitMod: clampInt(raw.tempInitMod, -30, 30, 0),
    customTnMod: clampInt(raw.customTnMod, -20, 20, 0),
    astralState: ['physical', 'perceiving', 'projecting'].includes(raw.astralState)
      ? raw.astralState
      : 'physical',
    spirits: Array.isArray(raw.spirits)
      ? raw.spirits.slice(0, 20).map((s) => ({
          id: sanitizeId(s?.id, `sp_${Math.random().toString(36).slice(2, 7)}`),
          spiritType: sanitizeString(s?.spiritType, 60) || 'Spirit',
          force: clampInt(s?.force, 1, 20, 4),
          services: clampInt(s?.services, 0, 50, 1)
        }))
      : [],
    enhancements: Array.isArray(raw.enhancements)
      ? raw.enhancements.slice(0, 20).map((e) => createEnhancement(e))
      : [],
    weapons: Array.isArray(raw.weapons)
      ? raw.weapons.slice(0, 20).map((w) => createWeapon(w))
      : [],
    programs: Array.isArray(raw.programs)
      ? raw.programs.slice(0, 30).map((p) => createProgram(p))
      : [],
    actions: {
      free: Boolean(raw.actions?.free),
      simple1: Boolean(raw.actions?.simple1),
      simple2: Boolean(raw.actions?.simple2),
      complex: Boolean(raw.actions?.complex)
    },
    condition: {
      physical: clampInt(raw.condition?.physical, 0, 10, 0),
      stun: clampInt(raw.condition?.stun, 0, 10, 0),
      persona: clampInt(raw.condition?.persona, 0, 10, 0),
      physicalOverflow: clampInt(raw.condition?.physicalOverflow, 0, 30, 0)
    },
    notes: sanitizeString(raw.notes, 1000)
  };

  if (
    normalized.enhancements.length === 0 &&
    (type === ENTITY_TYPES.PC || type === ENTITY_TYPES.NPC || type === ENTITY_TYPES.CRITTER)
  ) {
    const legacyRea = clampInt(raw.attributes?.reactionMod, -10, 20, 0);
    const legacyExtraDice = clampInt((Number(raw.initiativeDice) || 1) - 1, 0, 5, 0);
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
      normalized.initiativeDice = 1;
    }
  }

  if (normalized.attributes) {
    normalized.attributes = pickCleanNumbers(raw.attributes, template.attributes);
    if (normalized.enhancements.length > 0) {
      normalized.attributes.reactionMod = 0;
    }
  }
  if (normalized.armor) {
    normalized.armor = pickCleanNumbers(raw.armor, template.armor);
  }
  if (normalized.vehicle) {
    normalized.vehicle = pickCleanNumbers(raw.vehicle, template.vehicle);
  }
  if (normalized.deck) {
    normalized.deck = pickCleanNumbers(raw.deck, template.deck);
  }
  if (normalized.ic) {
    const icClass = ['White', 'Gray', 'Black', 'Trace', 'Tar', 'DataBomb'].includes(raw.ic?.icClass)
      ? raw.ic.icClass
      : 'White';
    normalized.ic = {
      icClass,
      icType: sanitizeString(raw.ic?.icType, 60) || 'Probe',
      rating: clampInt(raw.ic?.rating, 1, 20, 4)
    };
  }

  if ('metatype' in template) {
    normalized.metatype = sanitizeString(raw.metatype, 40) || template.metatype;
  }
  if ('skills' in template) {
    normalized.skills = sanitizeString(raw.skills, 600);
  }
  if ('powersOrSpells' in template) {
    normalized.powersOrSpells = sanitizeString(raw.powersOrSpells, 800);
  }

  const derived = computeDerivedStats(normalized);
  normalized.derived = derived;
  normalized.pools = derived.pools;
  return normalized;
}

export function parseImportedJSON(jsonText) {
  const check = validateJsonContent(jsonText);
  if (!check.ok) throw new Error(check.error);
  const parsed = JSON.parse(jsonText);
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.entities)
      ? parsed.entities
      : [parsed];

  if (list.length === 0) {
    throw new Error('JSON contains no entities.');
  }
  if (list.length > MAX_IMPORT_BATCH) {
    throw new Error(`Import batch exceeds maximum of ${MAX_IMPORT_BATCH} entities.`);
  }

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
