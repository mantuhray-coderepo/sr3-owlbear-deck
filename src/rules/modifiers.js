import {
  LIGHTING_LEVELS,
  MOVEMENT_MODES,
  VISION_MODES,
  WEATHER_LEVELS
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getWoundModifier } from 'https://sr3-owlbear-deck.onrender.com/src/rules/conditions.js';

export function getDefaultEnvironment() {
  return {
    lighting: 'normal',
    weather: 'clear',
    backgroundCount: 0,
    notes: ''
  };
}

/**
 * Sums active reflex / initiative enhancements by category/source.
 */
export function getActiveEnhancementTotals(entity) {
  const list = Array.isArray(entity.enhancements) ? entity.enhancements : [];
  let reactionMod = 0;
  let initDiceMod = 0;
  const activeItems = [];

  for (const item of list) {
    if (item && item.active !== false) {
      reactionMod += Number(item.reactionMod) || 0;
      initDiceMod += Number(item.initDiceMod) || 0;
      activeItems.push(item);
    }
  }

  return {
    reactionMod,
    initDiceMod,
    activeItems,
    allItems: list
  };
}

/**
 * Computes how global scene lighting & weather affect a specific combatant
 * given their active vision mode (Normal, Low-Light, Thermographic).
 */
export function getEnvironmentPenaltyForEntity(entity, environment = getDefaultEnvironment()) {
  const lightObj =
    LIGHTING_LEVELS.find((l) => l.id === environment.lighting) || LIGHTING_LEVELS[0];
  const weatherObj =
    WEATHER_LEVELS.find((w) => w.id === environment.weather) || WEATHER_LEVELS[0];

  const vision = entity.vision || VISION_MODES.NORMAL;
  let lightingTn = lightObj.baseTn;

  if (vision === VISION_MODES.LOW_LIGHT) {
    if (lightObj.id === 'partial' || lightObj.id === 'minimal') {
      lightingTn = 0;
    } else if (lightObj.id === 'darkness') {
      lightingTn = 4;
    }
  } else if (vision === VISION_MODES.THERMOGRAPHIC) {
    if (lightObj.id === 'darkness') {
      lightingTn = weatherObj.blocksThermo ? 6 : 2;
    } else if (lightObj.id === 'partial' || lightObj.id === 'minimal') {
      lightingTn = 0;
    }
  }

  let weatherTn = weatherObj.baseTn;
  if (vision === VISION_MODES.THERMOGRAPHIC && !weatherObj.blocksThermo && weatherObj.baseTn > 0) {
    weatherTn = Math.max(0, weatherObj.baseTn - 1);
  }

  return {
    lightingTn,
    weatherTn,
    backgroundCount: Number(environment.backgroundCount) || 0,
    totalVisualTn: lightingTn + weatherTn
  };
}

/**
 * Computes complete situational TN modifiers for a combatant (wounds, sustaining, movement, recoil, environment).
 */
export function getCombatantModifierBreakdown(entity, environment = getDefaultEnvironment()) {
  const physBoxes = Number(entity.condition?.physical) || 0;
  const stunBoxes = Number(entity.condition?.stun) || 0;
  const physMod = getWoundModifier(physBoxes);
  const stunMod = getWoundModifier(stunBoxes);
  const incapacitated = physMod === null || stunMod === null;

  const woundTn = incapacitated ? 0 : physMod + stunMod;
  const sustainedSpells = Number(entity.sustainedSpells) || 0;
  const sustainTn = sustainedSpells * 2;

  const movement = entity.movement || MOVEMENT_MODES.STATIONARY;
  const movementTn =
    movement === MOVEMENT_MODES.RUNNING ? 4 : movement === MOVEMENT_MODES.WALKING ? 1 : 0;

  const recoilTn = Math.max(0, Number(entity.recoil) || 0);
  const smartlinkBonus = entity.smartlinkActive ? -2 : 0;
  const customTnMod = Number(entity.customTnMod) || 0;

  const env = getEnvironmentPenaltyForEntity(entity, environment);

  const generalTnMod = woundTn + sustainTn + customTnMod;
  const rangedAttackTnMod =
    generalTnMod + movementTn + recoilTn + smartlinkBonus + env.totalVisualTn;
  const meleeAttackTnMod = generalTnMod + env.totalVisualTn;
  const spellcastingTnMod = generalTnMod + env.totalVisualTn + env.backgroundCount;

  return {
    incapacitated,
    woundTn,
    sustainTn,
    movementTn,
    recoilTn,
    smartlinkBonus,
    customTnMod,
    env,
    generalTnMod,
    rangedAttackTnMod,
    meleeAttackTnMod,
    spellcastingTnMod
  };
}
