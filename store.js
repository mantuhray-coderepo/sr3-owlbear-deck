/**
 * Centralized client-side reactive state store for UI tabs, forms, modals, and
 * cached Owlbear Rodeo scene metadata/items.
 */
import {
  ASTRAL_SUBTABS,
  COMBAT_SUBTABS,
  MATRIX_SUBTABS,
  RIGGING_SUBTABS,
  ROLL_ENGINES,
  TABS
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';

const state = {
  ready: false,
  sceneReady: false,
  playerId: '',
  playerName: '',
  playerRole: 'PLAYER',
  players: [],
  activeTab: TABS.ROSTER,
  combatSubTab: COMBAT_SUBTABS.INITIATIVE,
  astralSubTab: ASTRAL_SUBTABS.SORCERY,
  matrixSubTab: MATRIX_SUBTABS.OPERATIONS,
  riggingSubTab: RIGGING_SUBTABS.OPERATIONS,
  selectedCombatantId: '',
  selectedMageId: '',
  selectedDeckerId: '',
  selectedVehicleId: '',
  rosterFilter: 'all',
  expandedIds: [],
  expandedInitIds: [],
  items: [],
  sceneMetadata: {},
  modal: null,
  diceEngine: ROLL_ENGINES.CONSOLE,
  dicePlusReady: false,
  dicePending: false,
  diceForm: {
    label: 'Success Test',
    diceCount: 6,
    baseTn: 4,
    tnModifier: 0,
    testType: 'success',
    ruleOfSix: true,
    rollTarget: 'everyone'
  },
  combatResolver: {
    attackSource: 'ranged',
    attackType: 'ranged',
    attackerId: '',
    defenderId: '',
    selectedWeaponId: '',
    weaponName: 'Ares Predator II',
    ammoType: 'regular',
    skillRating: 6,
    attackerPoolDice: 0,
    firingMode: 'sa',
    faRounds: 6,
    recoilComp: 0,
    rangeBand: 'short',
    damageCode: '9M',
    damageType: 'physical',
    armorMod: 0,
    coverMod: 0,
    aimActions: 0,
    calledShot: false,
    isMagicalAttack: false,
    friendsInMelee: 0,
    reachDiff: 0,
    defenderMode: 'dodge',
    defenderSkill: 4,
    defenderDefaulting: false,
    defenderPoolDice: 0,
    defenderDamageCode: '4S',
    soakPoolDice: 0,
    // Spell Combat fields
    spellName: 'Manabolt',
    spellForce: 5,
    spellDamageLevel: 'M',
    spellDamageTrack: 'physical',
    spellDrainLevel: 'M',
    spellDrainTnMod: 0,
    spellFocusBonus: 0,
    spellApplyImpactArmor: false,
    spellDrainPoolDice: 0,
    spellDrainResult: null,
    spellDrainApplied: false,
    // Astral Combat fields
    astralWeaponFocus: 0,
    // Matrix Cybercombat fields
    matrixUtilityName: 'Attack Utility',
    matrixUtilityRating: 6,
    matrixDamageCategory: 'persona',
    // Vehicle Gunnery / Ram fields
    ramSpeed: 80,
    ramType: 't_bone',
    stage: 'setup',
    attackResult: null,
    defenseResult: null,
    soakResult: null,
    damageApplied: false
  },
  explosivesForm: {
    attackerId: '',
    primaryTargetId: '',
    presetId: 'he_grenade',
    damageCode: '10S',
    damageType: 'physical',
    falloffPerMeter: 1,
    skillRating: 5,
    combatPoolSpend: 2,
    rangeBand: 'medium',
    scatterDice: 2,
    throwResult: null,
    scatterResult: null,
    aoeTargets: []
  },
  sorceryForm: {
    spellName: 'Mana Bolt',
    category: 'combat',
    spellType: 'mana',
    force: 5,
    sorcerySkill: 6,
    focusBonus: 0,
    spellPoolCast: 2,
    spellPoolDrain: 3,
    baseTnMode: 'target_attr',
    fixedTn: 4,
    targetId: '',
    spellDefenseDice: 0,
    drainTnMod: 0,
    drainLevel: 'M',
    vfxElement: 'auto',
    vfxStyle: 'auto',
    sustained: false,
    castResult: null,
    defenseResult: null,
    drainResult: null,
    drainApplied: false
  },
  conjuringForm: {
    spiritType: 'Fire Elemental',
    tradition: 'hermetic',
    force: 4,
    conjuringSkill: 6,
    focusBonus: 0,
    summonResult: null,
    drainResult: null,
    drainApplied: false
  },
  astralCombatForm: {
    attackerId: '',
    defenderId: '',
    sorcerySkill: 6,
    astralPoolAtk: 3,
    weaponFocusRating: 0,
    defenderAstralPool: 3,
    atkResult: null,
    defResult: null,
    soakResult: null,
    damageApplied: false
  },
  matrixOpForm: {
    operationId: 'locate_file',
    computerSkill: 6,
    utilityRating: 5,
    hackingPoolSpend: 2,
    deckerResult: null,
    hostResult: null,
    tallyAdded: 0
  },
  riggingOpForm: {
    testMode: 'maneuver',
    vehicleSkill: 5,
    controlPoolSpend: 2,
    terrainMod: 0,
    speedMod: 0,
    crashBaseTn: 4,
    rollResult: null
  },
  vehicleCombatForm: {
    mode: 'gunnery',
    attackerId: '',
    defenderId: '',
    gunnerySkill: 5,
    controlPoolAtk: 2,
    weaponName: 'Vehicle Weapon / Turret',
    damageCode: '10S',
    ramSpeed: 80,
    ramType: 't_bone',
    defenderDodgePool: 2,
    atkResult: null,
    defResult: null,
    soakResult: null,
    damageApplied: false
  },
  cybercombatForm: {
    attackerId: '',
    defenderId: '',
    utilityName: 'Attack Utility',
    attackSkill: 6,
    utilityRating: 6,
    hackingPoolAtk: 2,
    damageCode: '6M',
    damageCategory: 'persona',
    defenderSkill: 4,
    defenderHackingPool: 2,
    defenderSoakPool: 0,
    atkResult: null,
    defResult: null,
    soakResult: null,
    damageApplied: false
  }
};

const listeners = new Set();

export function getState() {
  return { ...state };
}

export function setState(patch) {
  Object.assign(state, patch);
  listeners.forEach((listener) => listener(getState()));
}

export function toggleExpandedId(id) {
  const current = new Set(state.expandedIds);
  if (current.has(id)) {
    current.delete(id);
  } else {
    current.add(id);
  }
  setState({ expandedIds: Array.from(current) });
}

export function toggleExpandedInitId(id) {
  const current = new Set(state.expandedInitIds);
  if (current.has(id)) {
    current.delete(id);
  } else {
    current.add(id);
  }
  setState({ expandedInitIds: Array.from(current) });
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
