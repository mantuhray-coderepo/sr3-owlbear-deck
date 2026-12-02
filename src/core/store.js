import { TABS } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';

const state = {
  ready: false,
  sceneReady: false,
  playerId: '',
  playerName: '',
  playerRole: 'PLAYER',
  players: [],
  activeTab: TABS.ROSTER,
  rosterFilter: 'all',
  expandedIds: [],
  items: [],
  sceneMetadata: {},
  modal: null // { type: 'edit' | 'import', entity?: object }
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

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
