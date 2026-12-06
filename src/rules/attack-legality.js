/**
 * SR3 Planar Legality & Combat Spell Damage engine.
 * Enforces physical, dual-natured, astral, and Matrix targeting rules
 * (no Grounding per SR3 pp. 178, 181; Mana spells affect living targets only).
 */
import { ENTITY_TYPES } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';

export const ATTACK_SOURCES = {
  RANGED: 'ranged',
  MELEE: 'melee',
  SPELL_MANA: 'spell_mana',
  SPELL_PHYSICAL: 'spell_physical',
  ASTRAL_COMBAT: 'astral_combat',
  MATRIX_CYBER: 'matrix_cyber',
  VEHICLE_GUNNERY: 'vehicle_gunnery',
  VEHICLE_RAM: 'vehicle_ram'
};

export const ATTACK_SOURCE_LABELS = {
  ranged: 'Ranged Weapon',
  melee: 'Melee Weapon / Unarmed',
  spell_mana: 'Combat Spell (Mana)',
  spell_physical: 'Combat Spell (Physical)',
  astral_combat: 'Astral Combat',
  matrix_cyber: 'Matrix Cybercombat / IC',
  vehicle_gunnery: 'Vehicle Sensor Gunnery',
  vehicle_ram: 'Vehicle Ramming'
};

const SPELL_LEVELS = ['None', 'L', 'M', 'S', 'D'];
const SPELL_BOXES = { None: 0, L: 1, M: 3, S: 6, D: 10 };
const SPELL_LABELS = {
  None: 'No Damage',
  L: 'Light (1 Box)',
  M: 'Moderate (3 Boxes)',
  S: 'Serious (6 Boxes)',
  D: 'Deadly (10 Boxes)'
};

export function isSpiritEntity(entity) {
  if (!entity || entity.type !== ENTITY_TYPES.CRITTER) return false;
  const meta = String(entity.metatype || '').toLowerCase();
  const powers = String(entity.powersOrSpells || '').toLowerCase();
  return (
    meta.includes('spirit') ||
    meta.includes('elemental') ||
    powers.includes('materialization') ||
    powers.includes('manifestation')
  );
}

export function isMagicalEntity(entity) {
  if (!entity) return false;
  if (entity.type === ENTITY_TYPES.MATRIX || entity.type === ENTITY_TYPES.IC || entity.type === ENTITY_TYPES.VEHICLE) {
    return false;
  }
  return (
    (Number(entity.attributes?.magic) || 0) > 0 ||
    entity.astralState === 'perceiving' ||
    entity.astralState === 'projecting' ||
    isSpiritEntity(entity)
  );
}

export function getEntityPlaneInfo(entity) {
  if (!entity) {
    return {
      mode: 'physical',
      badge: 'PHYS',
      hasPhysical: true,
      hasAstral: false,
      isMatrix: false,
      isLiving: false,
      isMaterialized: false
    };
  }

  if (entity.type === ENTITY_TYPES.MATRIX || entity.type === ENTITY_TYPES.IC) {
    return {
      mode: 'matrix',
      badge: entity.type === ENTITY_TYPES.IC ? 'IC' : 'MATRIX',
      hasPhysical: false,
      hasAstral: false,
      isMatrix: true,
      isLiving: false,
      isMaterialized: false
    };
  }

  if (entity.type === ENTITY_TYPES.VEHICLE) {
    return {
      mode: 'physical',
      badge: 'VEH',
      hasPhysical: true,
      hasAstral: false,
      isMatrix: false,
      isLiving: false,
      isMaterialized: false
    };
  }

  const spirit = isSpiritEntity(entity);
  const state = entity.astralState || 'physical';

  if (state === 'projecting') {
    return {
      mode: 'astral',
      badge: 'ASTRAL',
      hasPhysical: false,
      hasAstral: true,
      isMatrix: false,
      isLiving: true,
      isMaterialized: false
    };
  }

  if (state === 'perceiving' || spirit) {
    return {
      mode: 'dual',
      badge: spirit ? 'MAT' : 'DUAL',
      hasPhysical: true,
      hasAstral: true,
      isMatrix: false,
      isLiving: true,
      isMaterialized: spirit
    };
  }

  return {
    mode: 'physical',
    badge: 'PHYS',
    hasPhysical: true,
    hasAstral: false,
    isMatrix: false,
    isLiving: true,
    isMaterialized: false
  };
}

export function getLegalAttackSources(attacker) {
  if (!attacker) return [ATTACK_SOURCES.RANGED, ATTACK_SOURCES.MELEE];
  const plane = getEntityPlaneInfo(attacker);

  if (plane.isMatrix) {
    return [ATTACK_SOURCES.MATRIX_CYBER];
  }

  if (attacker.type === ENTITY_TYPES.VEHICLE) {
    return [ATTACK_SOURCES.VEHICLE_GUNNERY, ATTACK_SOURCES.VEHICLE_RAM];
  }

  const magic = Number(attacker.attributes?.magic) || 0;
  const sources = [];

  if (plane.mode === 'astral') {
    sources.push(ATTACK_SOURCES.ASTRAL_COMBAT);
    if (magic > 0) sources.push(ATTACK_SOURCES.SPELL_MANA);
    return sources;
  }

  sources.push(ATTACK_SOURCES.RANGED, ATTACK_SOURCES.MELEE);
  if (magic > 0) {
    sources.push(ATTACK_SOURCES.SPELL_MANA, ATTACK_SOURCES.SPELL_PHYSICAL);
  }
  if (plane.hasAstral) {
    sources.push(ATTACK_SOURCES.ASTRAL_COMBAT);
  }
  return sources;
}

export function getLegalTargets(attacker, sourceId, entities = []) {
  if (!attacker || !Array.isArray(entities)) return [];
  const atkPlane = getEntityPlaneInfo(attacker);

  return entities.filter((def) => {
    if (!def || def.id === attacker.id) return false;
    const defPlane = getEntityPlaneInfo(def);

    if (sourceId === ATTACK_SOURCES.MATRIX_CYBER) {
      return defPlane.isMatrix;
    }

    if (sourceId === ATTACK_SOURCES.ASTRAL_COMBAT) {
      return atkPlane.hasAstral && defPlane.hasAstral;
    }

    if (sourceId === ATTACK_SOURCES.SPELL_MANA) {
      if (!defPlane.isLiving || defPlane.isMatrix) return false;
      if (atkPlane.mode === 'astral') return defPlane.hasAstral;
      return defPlane.hasPhysical || (atkPlane.hasAstral && defPlane.hasAstral);
    }

    if (sourceId === ATTACK_SOURCES.SPELL_PHYSICAL) {
      if (!atkPlane.hasPhysical) return false;
      return defPlane.hasPhysical;
    }

    // Ranged, Melee, Vehicle Gunnery, Vehicle Ram
    return atkPlane.hasPhysical && defPlane.hasPhysical;
  });
}

export function calculateCombatSpellDamage({
  defender,
  spellType = 'mana',
  force = 5,
  baseDamageLevel = 'M',
  damageTrack = 'physical',
  applyImpactArmor = false,
  netAttackSuccesses = 1,
  soakSuccesses = 0
}) {
  const f = Math.max(1, Number(force) || 1);
  const baseLevelIdx = Math.max(1, SPELL_LEVELS.indexOf(baseDamageLevel || 'M'));
  const stageUp = Math.floor(Math.max(0, Number(netAttackSuccesses) || 0) / 2);
  const virtualIdx = baseLevelIdx + stageUp;
  const stagedIdx = Math.min(4, virtualIdx);
  const stagedLevel = SPELL_LEVELS[stagedIdx];

  const isVehicle = defender?.type === ENTITY_TYPES.VEHICLE;
  const resistanceAttrLabel = spellType === 'mana' ? 'Willpower' : 'Body';
  const resistanceDice =
    spellType === 'mana'
      ? Math.max(1, Number(defender?.attributes?.willpower) || 1)
      : isVehicle
        ? Math.max(1, Number(defender?.vehicle?.body) || 3)
        : Math.max(1, Number(defender?.attributes?.body) || 1);

  const rawImpact = isVehicle
    ? Math.max(0, Number(defender?.vehicle?.armor) || 0)
    : Math.max(0, Number(defender?.armor?.impact) || 0);
  const armorMitigation = spellType === 'physical' && applyImpactArmor ? Math.floor(rawImpact / 2) : 0;
  const resistanceTn = Math.max(2, f - armorMitigation);

  const stageDown = Math.floor((Number(soakSuccesses) || 0) / 2);
  const finalVirtual = Math.max(0, virtualIdx - stageDown);
  const finalIdx = Math.min(4, finalVirtual);
  const finalLevel = SPELL_LEVELS[finalIdx];

  return {
    force: f,
    stagedLevel,
    resistanceAttrLabel,
    resistanceDice,
    resistanceTn,
    finalLevel,
    finalLevelLabel: SPELL_LABELS[finalLevel] || 'No Damage',
    finalDamageType: damageTrack === 'stun' ? 'stun' : 'physical',
    boxesToApply: SPELL_BOXES[finalLevel] || 0
  };
}
