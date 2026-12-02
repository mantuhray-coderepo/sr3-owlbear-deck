import {
  ASTRAL_SUBTABS,
  COMBAT_SUBTABS,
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
  selectedCombatantId: '',
  selectedMageId: '',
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
    attackType: 'ranged',
    attackerId: '',
    defenderId: '',
    weaponName: 'Ares Predator II',
    skillRating: 6,
    attackerPoolDice: 3,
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
    friendsInMelee: 0,
    reachDiff: 0,
    defenderMode: 'dodge',
    defenderSkill: 4,
    defenderDefaulting: false,
    defenderPoolDice: 3,
    defenderDamageCode: '4S',
    soakPoolDice: 2,
    stage: 'setup',
    attackResult: null,
    defenseResult: null,
    soakResult: null,
    damageApplied: false
  },
  sorceryForm: {
    spellName: 'Mana Bolt',
    category: 'combat',
    spellType: 'mana', // 'mana' | 'physical'
    force: 5,
    sorcerySkill: 6,
    focusBonus: 0,
    spellPoolCast: 2,
    spellPoolDrain: 3,
    baseTnMode: 'target_attr', // 'target_attr' | 'fixed_4' | 'object_res'
    fixedTn: 4,
    targetId: '',
    spellDefenseDice: 0,
    drainTnMod: 0, // e.g., +2 for elementals, -1 for fetish/exclusive
    drainLevel: 'M', // 'L' | 'M' | 'S' | 'D'
    sustained: false,
    castResult: null,
    defenseResult: null,
    drainResult: null,
    drainApplied: false
  },
  conjuringForm: {
    spiritType: 'Fire Elemental',
    tradition: 'hermetic', // 'hermetic' | 'shamanic'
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
