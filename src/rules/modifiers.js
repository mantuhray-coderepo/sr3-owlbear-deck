/**
 * SR3 situational modifier engine.
 * Resolves cross-plane linkedHostId lookups, lighting/weather vs vision modes
 * (Normal, Low-Light, Thermographic), movement, recoil, smartlink, and Background Count.
 */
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
    backgroundCount: 0
  };
}

export function resolveLinkedHost(entity, allEntities = []) {
  if (!entity?.linkedHostId || !Array.isArray(allEntities)) return null;
  if (entity.linkedHostId === entity.id) return null;
  return allEntities.find((e) => e.id === entity.linkedHostId) || null;
}

export function getEnvironmentalVisualModifier(visionMode = VISION_MODES.NORMAL, environment = getDefaultEnvironment()) {
  const lighting = LIGHTING_LEVELS.find((l) => l.id === environment.lighting) || LIGHTING_LEVELS[0];
  const weather = WEATHER_LEVELS.find((w) => w.id === environment.weather) || WEATHER_LEVELS[0];

  let lightTn = lighting.baseTn;
  if (visionMode === VISION_MODES.LOW_LIGHT) {
    if (lighting.id === 'partial' || lighting.id === 'minimal') lightTn = 0;
    else if (lighting.id === 'darkness') lightTn = 4;
  } else if (visionMode === VISION_MODES.THERMOGRAPHIC) {
    if (lighting.id === 'partial' || lighting.id === 'minimal') lightTn = 0;
    else if (lighting.id === 'darkness') lightTn = 2;
  }

  let weatherTn = weather.baseTn;
  if (visionMode === VISION_MODES.THERMOGRAPHIC && weather.blocksThermo) {
    weatherTn = 6;
  }

  return {
    lightTn,
    weatherTn,
    totalVisualTn: lightTn + weatherTn
  };
}

export function getCombatantModifierBreakdown(entity, environment = getDefaultEnvironment(), allEntities = []) {
  const host = resolveLinkedHost(entity, allEntities);
  const physBoxes = Math.max(
    Number(entity?.condition?.physical) || 0,
    Number(host?.condition?.physical) || 0
  );
  const stunBoxes = Math.max(
    Number(entity?.condition?.stun) || 0,
    Number(host?.condition?.stun) || 0
  );
  const personaBoxes = Number(entity?.condition?.persona) || 0;

  const physMod = getWoundModifier(physBoxes);
  const stunMod = getWoundModifier(stunBoxes);
  const personaMod = getWoundModifier(personaBoxes);

  const incapacitated = physMod === null || stunMod === null || personaMod === null;
  const woundTn = incapacitated ? 0 : (physMod || 0) + (stunMod || 0) + (personaMod || 0);

  const sustainedCount = Math.max(
    Number(entity?.sustainedSpells) || 0,
    Number(host?.sustainedSpells) || 0
  );
  const sustainTn = sustainedCount * 2;

  let movementTn = 0;
  if (entity?.movement === MOVEMENT_MODES.WALKING) movementTn = 1;
  else if (entity?.movement === MOVEMENT_MODES.RUNNING) movementTn = 4;

  const recoilTn = Math.max(0, Number(entity?.recoil) || 0);
  const smartlinkBonus = entity?.smartlinkActive ? -2 : 0;
  const customTnMod = Number(entity?.customTnMod) || 0;
  const backgroundCount = Math.max(0, Number(environment?.backgroundCount) || 0);

  const env = getEnvironmentalVisualModifier(entity?.vision || VISION_MODES.NORMAL, environment);

  // SR3 p. 171: Astrally perceiving metahumans (PC/NPC) suffer +2 TN on physical-plane actions
  const astralPerceivingTn =
    (entity?.type === 'pc' || entity?.type === 'npc') && entity?.astralState === 'perceiving'
      ? 2
      : 0;

  const generalTnMod = woundTn + sustainTn + customTnMod;
  const meleeAttackTnMod = generalTnMod + env.totalVisualTn + astralPerceivingTn;
  const rangedAttackTnMod = generalTnMod + movementTn + recoilTn + smartlinkBonus + env.totalVisualTn + astralPerceivingTn;
  const spellcastingTnMod = generalTnMod + backgroundCount;

  return {
    linkedHostName: host ? host.name : '',
    incapacitated,
    woundTn,
    sustainTn,
    movementTn,
    recoilTn,
    smartlinkBonus,
    customTnMod,
    backgroundCount,
    astralPerceivingTn,
    env,
    generalTnMod,
    meleeAttackTnMod,
    rangedAttackTnMod,
    spellcastingTnMod
  };
}
