import { TABS } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';

const state = {
  ready: false,
  roomName: '',
  playerRole: '',
  activeTab: TABS.COMBAT,
  items: [],
  sceneMetadata: {}
};

const listeners = new Set();

export function getState() {
  return { ...state };
}

export function setState(patch) {
  Object.assign(state, patch);
  listeners.forEach((listener) => listener(getState()));
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
