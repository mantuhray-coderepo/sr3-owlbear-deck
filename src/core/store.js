import {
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
  selectedCombatantId: '',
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
