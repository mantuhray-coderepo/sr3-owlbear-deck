import { clampInt, sanitizeDamageCode, sanitizeName } from 'https://sr3-owlbear-deck.onrender.com/src/core/validators.js';
/**
 * Dice / Log tab UI: Text Console vs Dice+ 3D engine toggle, Success/Open/Initiative
 * roller controls, and shared scene Roll Log.
 */
import { escapeHtml } from 'https://sr3-owlbear-deck.onrender.com/src/ui/dom-utils.js';
import { ROLL_ENGINES } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import {
  clearRollLog,
  executeSR3Roll,
  notifyError,
  getSceneRollLog
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import {
  cancelPendingDicePlusRolls,
  checkDicePlusReady
} from 'https://sr3-owlbear-deck.onrender.com/src/integrations/dice-plus.js';


function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function renderResultOutcome(entry) {
  if (entry.isGlitch) {
    return `<span class="badge" style="color: var(--accent-secondary); border-color: var(--accent-secondary);">CRITICAL GLITCH (ALL 1s)</span>`;
  }
  if (entry.testType === 'open') {
    return `<span class="badge" style="color: var(--accent-amber);">OPEN RESULT: ${entry.successes}</span>`;
  }
  if (entry.testType === 'initiative') {
    return `<span class="badge" style="color: var(--accent-primary);">INITIATIVE: ${entry.successes}</span>`;
  }
  const color = entry.successes > 0 ? 'var(--accent-green)' : 'var(--text-muted)';
  return `<span class="badge" style="color: ${color}; border-color: ${color};">${entry.successes} SUCCESS${entry.successes === 1 ? '' : 'ES'}</span>`;
}

export function renderDiceTab(container, state) {
  const form = state.diceForm;
  const effectiveTn = Math.max(2, Number(form.baseTn) + Number(form.tnModifier));
  const logEntries = getSceneRollLog(state);
  const isGM = state.playerRole === 'GM';
  const isDicePlus = state.diceEngine === ROLL_ENGINES.DICE_PLUS;

  container.innerHTML = `
    <div class="engine-toggle-bar">
      <div>
        <div style="font-size: 11px; font-weight: 700; color: var(--text-primary);">ROLLER ENGINE</div>
        <div style="font-size: 10px; color: var(--text-muted);">
          ${
            isDicePlus
              ? state.dicePlusReady
                ? 'Dice+ 3D Connected'
                : 'Dice+ Selected (Click Ping if idle)'
              : 'Built-in Text Console RNG'
          }
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 6px;">
        ${
          isDicePlus
            ? `<button type="button" class="btn btn-sm" id="btn-ping-diceplus" title="Check Dice+ Connection">Ping</button>`
            : ''
        }
        <div class="toggle-group">
          <button type="button" class="toggle-option ${!isDicePlus ? 'active' : ''}" data-engine="${ROLL_ENGINES.CONSOLE}">
            Text Console
          </button>
          <button type="button" class="toggle-option ${isDicePlus ? 'active' : ''}" data-engine="${ROLL_ENGINES.DICE_PLUS}">
            Dice+ 3D
          </button>
        </div>
      </div>
    </div>

    <div class="status-card">
      <div class="form-row">
        <div class="form-group" style="flex: 2;">
          <label>Roll Label / Test Name</label>
          <input type="text" class="form-control" id="dice-label" value="${escapeHtml(form.label)}" placeholder="e.g., Pistols Attack, Drain Resist..." />
        </div>
        <div class="form-group">
          <label>Test Type</label>
          <select class="form-control" id="dice-test-type">
            <option value="success" ${form.testType === 'success' ? 'selected' : ''}>Success Test</option>
            <option value="open" ${form.testType === 'open' ? 'selected' : ''}>Open Test</option>
            <option value="initiative" ${form.testType === 'initiative' ? 'selected' : ''}>Initiative (xD6+Rea)</option>
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Dice Count (D6)</label>
          <div class="stepper-control">
            <button type="button" class="btn btn-sm" data-step="diceCount" data-delta="-1">-1</button>
            <input type="number" min="1" max="100" class="form-control" id="dice-count" value="${form.diceCount}" />
            <button type="button" class="btn btn-sm" data-step="diceCount" data-delta="1">+1</button>
          </div>
        </div>

        <div class="form-group">
          <label>${form.testType === 'initiative' ? 'Reaction Base' : 'Base TN'}</label>
          <div class="stepper-control">
            <button type="button" class="btn btn-sm" data-step="baseTn" data-delta="-1">-1</button>
            <input type="number" min="1" max="50" class="form-control" id="dice-base-tn" value="${form.baseTn}" />
            <button type="button" class="btn btn-sm" data-step="baseTn" data-delta="1">+1</button>
          </div>
        </div>

        <div class="form-group">
          <label>${form.testType === 'initiative' ? 'Init Mod' : 'TN Modifier'}</label>
          <div class="stepper-control">
            <button type="button" class="btn btn-sm" data-step="tnModifier" data-delta="-1">-1</button>
            <input type="number" min="-30" max="50" class="form-control" id="dice-tn-mod" value="${form.tnModifier}" />
            <button type="button" class="btn btn-sm" data-step="tnModifier" data-delta="1">+1</button>
          </div>
        </div>
      </div>

      <div class="quick-preset-row">
        <span style="font-size: 11px; color: var(--text-muted); align-self: center; margin-right: 4px;">Quick TN:</span>
        ${[2, 3, 4, 5, 6, 8, 10]
          .map(
            (tn) =>
              `<button type="button" class="btn btn-sm" data-preset-tn="${tn}">TN ${tn}</button>`
          )
          .join('')}
      </div>

      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
        <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-muted); cursor: pointer;">
          <input type="checkbox" id="dice-rule-six" ${form.ruleOfSix ? 'checked' : ''} ${form.testType === 'initiative' ? 'disabled' : ''} />
          Rule of Six (Exploding 6s)
        </label>

        ${
          isDicePlus
            ? `
          <div style="display: flex; align-items: center; gap: 6px;">
            <span style="font-size: 11px; color: var(--text-muted);">Visibility:</span>
            <select class="form-control" id="dice-roll-target" style="padding: 3px 6px; font-size: 11px; width: auto;">
              <option value="everyone" ${form.rollTarget === 'everyone' ? 'selected' : ''}>Everyone</option>
              <option value="dm" ${form.rollTarget === 'dm' ? 'selected' : ''}>GM &amp; Self</option>
              <option value="gm_only" ${form.rollTarget === 'gm_only' ? 'selected' : ''}>GM Only</option>
              <option value="self" ${form.rollTarget === 'self' ? 'selected' : ''}>Self Only</option>
            </select>
          </div>
        `
            : ''
        }
      </div>

      <div style="display: flex; gap: 6px;">
        <button
          type="button"
          class="btn btn-primary"
          id="btn-execute-roll"
          style="flex: 1; padding: 9px; font-size: 13px; letter-spacing: 0.04em;"
          ${state.dicePending || !state.sceneReady ? 'disabled' : ''}
        >
          ${
            state.dicePending
              ? 'WAITING FOR DICE+ 3D RESULT...'
              : form.testType === 'initiative'
                ? `ROLL ${form.diceCount}D6 + ${Number(form.baseTn) + Number(form.tnModifier)} INITIATIVE`
                : form.testType === 'open'
                  ? `ROLL ${form.diceCount}D6 OPEN TEST (MOD ${form.tnModifier >= 0 ? `+${form.tnModifier}` : form.tnModifier})`
                  : `ROLL ${form.diceCount}D6 vs TN ${effectiveTn}`
          }
        </button>
        ${
          state.dicePending
            ? `<button type="button" class="btn btn-danger" id="btn-cancel-diceplus" title="Cancel pending Dice+ roll and unlock">Cancel</button>`
            : ''
        }
      </div>
      <p id="dice-error-msg" style="color: var(--accent-secondary); font-size: 11px; margin-top: 6px;"></p>
    </div>

    <div class="log-header-bar">
      <strong style="font-size: 12px; letter-spacing: 0.04em;">SHARED ROLL LOG (${logEntries.length})</strong>
      ${
        isGM && logEntries.length > 0
          ? `<button type="button" class="btn btn-sm btn-danger" id="btn-clear-log">Clear Log</button>`
          : ''
      }
    </div>

    <div id="roll-log-list">
      ${
        logEntries.length === 0
          ? `<div class="status-card" style="color: var(--text-muted); text-align: center;">No rolls logged in this scene yet.</div>`
          : logEntries
              .map((entry) => {
                const modStr =
                  entry.tnModifier === 0
                    ? ''
                    : entry.tnModifier > 0
                      ? ` (+${entry.tnModifier})`
                      : ` (${entry.tnModifier})`;
                const targetSummary =
                  entry.testType === 'initiative'
                    ? `${entry.diceCount}D6 + ${entry.baseTn + entry.tnModifier}`
                    : entry.testType === 'open'
                      ? `${entry.diceCount}D6 Open${modStr}`
                      : `${entry.diceCount}D6 vs TN ${entry.effectiveTn}${modStr}`;

                const diceChips = (entry.dice || [])
                  .map((val) => {
                    const isOne = val === 1;
                    const isExploded = val > 6;
                    const isSuccess =
                      !entry.isGlitch &&
                      (entry.testType === 'success'
                        ? val >= entry.effectiveTn
                        : val === entry.highestDie);

                    const classes = [
                      'die-pip',
                      isSuccess ? 'success' : '',
                      isExploded ? 'exploded' : '',
                      isOne ? 'one' : ''
                    ]
                      .filter(Boolean)
                      .join(' ');

                    return `<span class="${classes}">${val}</span>`;
                  })
                  .join('');

                return `
                  <div class="log-entry ${entry.isGlitch ? 'glitch' : ''}">
                    <div class="log-entry-top">
                      <div>
                        <strong style="color: var(--text-primary);">${escapeHtml(entry.rollerName)}</strong>
                        <span style="color: var(--text-muted); font-size: 11px;"> • ${escapeHtml(entry.label)}</span>
                      </div>
                      <span style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono);">
                        ${entry.engine === 'dice_plus' ? '3D' : 'TXT'} ${formatTime(entry.timestamp)}
                      </span>
                    </div>
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                      <span style="font-family: var(--font-mono); font-size: 12px; color: var(--accent-primary);">
                        ${targetSummary}
                      </span>
                      ${renderResultOutcome(entry)}
                    </div>
                    <div class="log-dice-row">${diceChips}</div>
                  </div>
                `;
              })
              .join('')
      }
    </div>
  `;

  container.querySelectorAll('[data-engine]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextEngine = btn.dataset.engine;
      setState({ diceEngine: nextEngine });
      if (nextEngine === ROLL_ENGINES.DICE_PLUS) {
        await checkDicePlusReady(1000);
      }
    });
  });

  container.querySelector('#btn-ping-diceplus')?.addEventListener('click', async () => {
    const ok = await checkDicePlusReady(1200);
    if (!ok) {
      const errEl = container.querySelector('#dice-error-msg');
      if (errEl) {
        errEl.textContent = 'Dice+ did not respond. Verify Dice+ is enabled in this room.';
      }
    }
  });

  container.querySelector('#btn-cancel-diceplus')?.addEventListener('click', () => {
    cancelPendingDicePlusRolls();
  });

  const updateForm = (patch) => {
    setState({ diceForm: { ...state.diceForm, ...patch } });
  };

  container.querySelector('#dice-label')?.addEventListener('change', (e) => {
    updateForm({ label: sanitizeName(e.target.value, 'Success Test') });
  });

  container.querySelector('#dice-test-type')?.addEventListener('change', (e) => {
    const testType = e.target.value;
    updateForm({
      testType,
      ruleOfSix: testType === 'initiative' ? false : true
    });
  });

  container.querySelector('#dice-count')?.addEventListener('change', (e) => {
    updateForm({ diceCount: clampInt(e.target.value, 1, 100, 1) });
  });

  container.querySelector('#dice-base-tn')?.addEventListener('change', (e) => {
    updateForm({ baseTn: clampInt(e.target.value, 1, 50, 4) });
  });

  container.querySelector('#dice-tn-mod')?.addEventListener('change', (e) => {
    updateForm({ tnModifier: clampInt(e.target.value, -30, 50, 0) });
  });

  container.querySelectorAll('[data-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const field = btn.dataset.step;
      const delta = Number(btn.dataset.delta);
      const current = Number(state.diceForm[field]) || 0;
      let next = current + delta;
      if (field === 'diceCount') next = Math.max(1, Math.min(100, next));
      if (field === 'baseTn') next = Math.max(1, next);
      updateForm({ [field]: next });
    });
  });

  container.querySelectorAll('[data-preset-tn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      updateForm({ baseTn: Number(btn.dataset.presetTn), tnModifier: 0 });
    });
  });

  container.querySelector('#dice-rule-six')?.addEventListener('change', (e) => {
    updateForm({ ruleOfSix: e.target.checked });
  });

  container.querySelector('#dice-roll-target')?.addEventListener('change', (e) => {
    updateForm({ rollTarget: e.target.value });
  });

  container.querySelector('#btn-execute-roll')?.addEventListener('click', async () => {
    const errEl = container.querySelector('#dice-error-msg');
    if (errEl) errEl.textContent = '';

    const latestOptions = {
      label: container.querySelector('#dice-label')?.value || form.label,
      testType: container.querySelector('#dice-test-type')?.value || form.testType,
      diceCount: clampInt(container.querySelector('#dice-count')?.value, 1, 100, form.diceCount),
      baseTn: clampInt(container.querySelector('#dice-base-tn')?.value, 1, 50, form.baseTn),
      tnModifier: clampInt(container.querySelector('#dice-tn-mod')?.value, -30, 50, 0),
      ruleOfSix: Boolean(container.querySelector('#dice-rule-six')?.checked),
      rollTarget: container.querySelector('#dice-roll-target')?.value || form.rollTarget,
      engine: state.diceEngine
    };

    updateForm(latestOptions);

    try {
      await executeSR3Roll(latestOptions);
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message;
      }
    }
  });

  container.querySelector('#btn-clear-log')?.addEventListener('click', async () => {
    await clearRollLog();
  });
}
