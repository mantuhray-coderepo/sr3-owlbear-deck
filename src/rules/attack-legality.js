/**
 * SR3 Planar Presence, Rules-Legal Attack Source Filtering, Target Legality,
 * and Combat Spell Damage Staging for the Unified Resolve Attack engine.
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
  [ATTACK_SOURCES.RANGED]: 'Ranged Firearm / Bow',
  [ATTACK_SOURCES.MELEE]: 'Melee / Unarmed',
  [ATTACK_SOURCES.SPELL_MANA]: 'Combat Spell (Mana)',
  [ATTACK_SOURCES.SPELL_PHYSICAL]: 'Combat Spell (Physical)',
  [ATTACK_SOURCES.ASTRAL_COMBAT]: 'Astral Combat',
  [ATTACK_SOURCES.MATRIX_CYBER]: 'Matrix Cybercombat / IC',
  [ATTACK_SOURCES.VEHICLE_GUNNERY]: 'Vehicle Sensor Gunnery',
  [ATTACK_SOURCES.VEHICLE_RAM]: 'Vehicle Ram'
};

const LEVEL_NAMES = ['None', 'Light', 'Moderate', 'Serious', 'Deadly'];
const LEVEL_CODES = ['0', 'L', 'M', 'S', 'D'];
const LEVEL_BOXES = [0, 1, 3, 6, 10];

/**
 * Determines an entity's active planar presence under SR3 rules:
 * - matrix: Matrix Persona or IC
 * - astral: Astrally projecting mage or purely astral spirit (no physical presence)
 * - dual: Astrally perceiving mage, dual-natured critter, or materialized spirit
 * - vehicle: Inanimate physical vehicle or drone (immune to Mana spells)
 * - physical: Standard mundane or non-perceiving physical entity
 */
export function getEntityPlaneInfo(entity) {
  if (!entity) {
    return { mode: 'physical', hasPhysical: true, hasAstral: false, isMatrix: false, isLiving: true, badge: 'PHYS' };
  }

  if (entity.type === ENTITY_TYPES.MATRIX || entity.type === ENTITY_TYPES.IC) {
    return { mode: 'matrix', hasPhysical: false, hasAstral: false, isMatrix: true, isLiving: false, badge: 'MATRIX' };
  }

  if (entity.type === ENTITY_TYPES.VEHICLE) {
    return { mode: 'vehicle', hasPhysical: true, hasAstral: false, isMatrix: false, isLiving: false, badge: 'VEH' };
  }

  if (entity.astralState === 'projecting') {
    return { mode: 'astral', hasPhysical: false, hasAstral: true, isMatrix: false, isLiving: true, badge: 'ASTRAL' };
  }

  const powersText = String(entity.powersOrSpells || '');
  const isDualByPower = /dual[\s-]?natured/i.test(powersText);
  const isPerceiving = entity.astralState === 'perceiving';

  if (isPerceiving || isDualByPower) {
    return { mode: 'dual', hasPhysical: true, hasAstral: true, isMatrix: false, isLiving: true, badge: 'DUAL' };
  }

  return { mode: 'physical', hasPhysical: true, hasAstral: false, isMatrix: false, isLiving: true, badge: 'PHYS' };
}

/**
 * Returns only SR3 rules-legal attack sources for the selected attacker.
 */
export function getLegalAttackSources(attacker) {
  if (!attacker) return [ATTACK_SOURCES.RANGED];

  const plane = getEntityPlaneInfo(attacker);
  const magic = Number(attacker.attributes?.magic) || 0;
  const sources = [];

  if (plane.isMatrix) {
    return [ATTACK_SOURCES.MATRIX_CYBER];
  }

  if (plane.mode === 'vehicle') {
    return [ATTACK_SOURCES.VEHICLE_GUNNERY, ATTACK_SOURCES.VEHICLE_RAM];
  }

  if (plane.mode === 'astral') {
    sources.push(ATTACK_SOURCES.ASTRAL_COMBAT);
    if (magic > 0) {
      // SR3 p. 178/181: Projecting mages can ONLY cast Mana spells (no Physical spells / no grounding)
      sources.push(ATTACK_SOURCES.SPELL_MANA);
    }
    return sources;
  }

  // Physical or Dual-Natured PC / NPC / Critter
  sources.push(ATTACK_SOURCES.RANGED, ATTACK_SOURCES.MELEE);
  if (magic > 0) {
    sources.push(ATTACK_SOURCES.SPELL_MANA, ATTACK_SOURCES.SPELL_PHYSICAL);
  }
  if (plane.hasAstral) {
    // Astrally perceiving mages and dual-natured critters can engage in Astral Combat
    sources.push(ATTACK_SOURCES.ASTRAL_COMBAT);
  }

  return sources;
}

/**
 * Filters candidate entities to only those that are SR3 rules-legal targets
 * for the given attacker and attack source.
 */
export function getLegalTargets(attacker, sourceId, allEntities) {
  if (!attacker || !Array.isArray(allEntities)) return [];
  const atkPlane = getEntityPlaneInfo(attacker);

  return allEntities.filter((target) => {
    if (!target || target.id === attacker.id) return false;
    const defPlane = getEntityPlaneInfo(target);

    switch (sourceId) {
      case ATTACK_SOURCES.MATRIX_CYBER:
        return defPlane.isMatrix;

      case ATTACK_SOURCES.ASTRAL_COMBAT:
        // Astral entities and dual-natured entities can only fight targets with an astral presence
        return defPlane.hasAstral;

      case ATTACK_SOURCES.SPELL_MANA:
        // Mana spells only affect living/astral targets (never inanimate vehicles or Matrix)
        if (!defPlane.isLiving || defPlane.isMatrix) return false;
        if (atkPlane.mode === 'astral') {
          // Projecting mage can ONLY target astral or dual-natured entities
          return defPlane.hasAstral;
        }
        if (atkPlane.mode === 'dual') {
          // Astrally perceiving mage / dual-natured critter can target living physical, dual, or astral entities
          return defPlane.hasPhysical || defPlane.hasAstral;
        }
        // Mundane-plane caster can only target living entities with a physical presence
        return defPlane.hasPhysical;

      case ATTACK_SOURCES.SPELL_PHYSICAL:
      case ATTACK_SOURCES.RANGED:
      case ATTACK_SOURCES.MELEE:
      case ATTACK_SOURCES.VEHICLE_GUNNERY:
      case ATTACK_SOURCES.VEHICLE_RAM:
        // Physical attacks & Physical spells require a physical presence (including dual-natured & vehicles)
        return defPlane.hasPhysical;

      default:
        return defPlane.hasPhysical;
    }
  });
}

/**
 * Computes SR3 Combat Spell damage resistance TN, staging, and final boxes.
 * - Mana Combat Spells: Target resists with Willpower vs Force (armor does not apply).
 * - Physical Combat Spells: Target resists with Body vs Force (Impact Armor applies if enabled/elemental;
 *   standard SR3 direct Physical Combat spells resist vs Force with Body, while Elemental Manipulations
 *   apply half Impact Armor—modeled cleanly via optional armorReduction).
 */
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
  const f = Math.max(1, Number(force) || 5);
  const isMana = spellType === 'mana';
  const isVehicle = defender?.type === ENTITY_TYPES.VEHICLE;

  const baseLevelIdx = Math.max(1, LEVEL_CODES.indexOf(String(baseDamageLevel || 'M').toUpperCase()));
  const stageUp = Math.floor(Math.max(0, Number(netAttackSuccesses) || 0) / 2);
  const stagedIdx = Math.min(4, baseLevelIdx + stageUp);

  const rawImpact = isVehicle
    ? Number(defender?.vehicle?.armor) || 0
    : Number(defender?.armor?.impact) || 0;
  const effectiveArmor = !isMana && applyImpactArmor ? Math.floor(rawImpact / 2) : 0;

  const resistanceDice = isMana
    ? Math.max(1, Number(defender?.attributes?.willpower) || 1)
    : isVehicle
      ? Math.max(1, Number(defender?.vehicle?.body) || 3)
      : Math.max(1, Number(defender?.attributes?.body) || 1);

  const resistanceTn = Math.max(2, f - effectiveArmor);
  const stageDown = Math.floor(Math.max(0, Number(soakSuccesses) || 0) / 2);
  const finalIdx = Math.max(0, stagedIdx - stageDown);

  return {
    force: f,
    isMana,
    resistanceDice,
    resistanceAttrLabel: isMana ? 'Willpower' : 'Body',
    effectiveArmor,
    resistanceTn,
    stagedLevel: LEVEL_CODES[stagedIdx],
    finalLevelIndex: finalIdx,
    finalLevelLabel: LEVEL_NAMES[finalIdx],
    boxesToApply: LEVEL_BOXES[finalIdx],
    finalDamageType: damageTrack === 'stun' ? 'stun' : 'physical'
  };
}
