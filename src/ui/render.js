import { TABS } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getState, setState, subscribe } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import { renderHeader } from 'https://sr3-owlbear-deck.onrender.com/src/ui/header.js';
import { renderRosterTab } from 'https://sr3-owlbear-deck.onrender.com/src/ui/tab-roster.js';
import { renderCombatTab } from 'https://sr3-owlbear-deck.onrender.com/src/ui/tab-combat.js';
import { renderDiceTab } from 'https://sr3-owlbear-deck.onrender.com/src/ui/tab-dice.js';
import { renderMatrixTab } from 'https://sr3-owlbear-deck.onrender.com/src/ui/tab-matrix.js';
import { renderAstralTab } from 'https://sr3-owlbear-deck.onrender.com/src/ui/tab-astral.js';
import { renderDisplayTab } from 'https://sr3-owlbear-deck.onrender.com/src/ui/tab-display.js';
import { renderGmScreenTab } from 'https://sr3-owlbear-deck.onrender.com/src/ui/tab-gm-screen.js';
import { renderModals } from 'https://sr3-owlbear-deck.onrender.com/src/ui/modals.js';

function renderTabBar(container, state) {
  const tabs = [
    { id: TABS.ROSTER, label: 'Roster' },
    { id: TABS.COMBAT, label: 'Combat' },
    { id: TABS.DICE, label: 'Dice / Log' },
    { id: TABS.MATRIX, label: 'Matrix' },
    { id: TABS.ASTRAL, label: 'Astral' }
  ];

  if (state.playerRole === 'GM') {
    tabs.push({ id: TABS.DISPLAY, label: 'Display' });
    tabs.push({ id: TABS.GM_SCREEN, label: 'GM Screen' });
  }

  container.innerHTML = tabs
    .map(
      (tab) => `
        <button class="tab-btn ${state.activeTab === tab.id ? 'active' : ''}" data-tab="${tab.id}">
          ${tab.label}
        </button>
      `
    )
    .join('');

  container.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      setState({ activeTab: btn.dataset.tab });
    });
  });
}

function renderApp(state) {
  const headerEl = document.getElementById('app-header');
  const tabBarEl = document.getElementById('tab-bar');
  const contentEl = document.getElementById('tab-content');
  const modalEl = document.getElementById('modal-root');

  renderHeader(headerEl, state);
  renderTabBar(tabBarEl, state);

  if (state.activeTab === TABS.ROSTER) {
    renderRosterTab(contentEl, state);
  } else if (state.activeTab === TABS.COMBAT) {
    renderCombatTab(contentEl, state);
  } else if (state.activeTab === TABS.DICE) {
    renderDiceTab(contentEl, state);
  } else if (state.activeTab === TABS.MATRIX) {
    renderMatrixTab(contentEl, state);
  } else if (state.activeTab === TABS.ASTRAL) {
    renderAstralTab(contentEl, state);
  } else if (state.activeTab === TABS.DISPLAY) {
    renderDisplayTab(contentEl, state);
  } else if (state.activeTab === TABS.GM_SCREEN) {
    renderGmScreenTab(contentEl, state);
  }

  renderModals(modalEl, state);
}

export function initUI() {
  subscribe(renderApp);
  renderApp(getState());
}
