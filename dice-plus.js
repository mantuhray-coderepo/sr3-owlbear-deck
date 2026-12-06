/**
 * Broadcast bridge for the Owlbear Rodeo Dice+ 3D extension.
 * Sends 3D roll requests, validates returned die arrays, and routes results
 * into the SR3 dice evaluator and shared roll log.
 */
import OBR from 'https://esm.sh/@owlbear-rodeo/sdk@3.0.0';
import { EXTENSION_ID } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getState, setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import { evaluateSR3Dice } from 'https://sr3-owlbear-deck.onrender.com/src/rules/dice.js';

const pendingRolls = new Map();
let initialized = false;

export function cancelPendingDicePlusRolls() {
  for (const [, pending] of pendingRolls.entries()) {
    clearTimeout(pending.timer);
    pending.reject(new Error('Dice+ roll cancelled by user.'));
  }
  pendingRolls.clear();
  setState({ dicePending: false });
}

export async function checkDicePlusReady(timeoutMs = 1000) {
  const requestId = crypto.randomUUID
    ? crypto.randomUUID()
    : `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  return new Promise((resolve) => {
    let settled = false;
    const unsubscribe = OBR.broadcast.onMessage('dice-plus/isReady', (event) => {
      const data = event.data;
      if (data && 'ready' in data && data.requestId === requestId && !settled) {
        settled = true;
        unsubscribe();
        setState({ dicePlusReady: true });
        resolve(true);
      }
    });

    OBR.broadcast.sendMessage(
      'dice-plus/isReady',
      { requestId, timestamp: Date.now() },
      { destination: 'ALL' }
    );

    setTimeout(() => {
      if (!settled) {
        settled = true;
        unsubscribe();
        resolve(false);
      }
    }, timeoutMs);
  });
}

export function initDicePlusBridge(onResolvedRoll) {
  if (initialized) return;
  initialized = true;

  OBR.broadcast.onMessage(`${EXTENSION_ID}/roll-result`, async (event) => {
    const payload = event.data;
    if (!payload || !payload.rollId) return;

    const pending = pendingRolls.get(payload.rollId);
    if (!pending) return;

    pendingRolls.delete(payload.rollId);
    clearTimeout(pending.timer);
    if (pendingRolls.size === 0) {
      setState({ dicePending: false, dicePlusReady: true });
    }

    const groups = payload.result?.groups || [];
    const diceValues = [];
    for (const group of groups) {
      if (Array.isArray(group.dice)) {
        for (const die of group.dice) {
          if (die.kept !== false) {
            const rawVal = Number(die.value);
            const cleanVal = Number.isFinite(rawVal) ? Math.max(1, Math.min(60, Math.floor(rawVal))) : 1;
            diceValues.push(cleanVal);
          }
        }
      }
    }

    const evaluated = evaluateSR3Dice(diceValues, pending.options);
    const entry = {
      ...evaluated,
      engine: 'dice_plus',
      rollerId: pending.playerId,
      rollerName: pending.playerName,
      timestamp: Date.now()
    };

    if (onResolvedRoll && !pending.suppressLog) {
      await onResolvedRoll(entry);
    }
    pending.resolve(entry);
  });

  OBR.broadcast.onMessage(`${EXTENSION_ID}/roll-error`, (event) => {
    const err = event.data;
    if (!err || !err.rollId) return;

    const pending = pendingRolls.get(err.rollId);
    if (!pending) return;

    pendingRolls.delete(err.rollId);
    clearTimeout(pending.timer);
    if (pendingRolls.size === 0) {
      setState({ dicePending: false });
    }
    pending.reject(new Error(err.error || 'Dice+ roll failed'));
  });

  checkDicePlusReady(1200);
}

export async function requestDicePlusRoll({
  diceCount = 1,
  baseTn = 4,
  tnModifier = 0,
  testType = 'success',
  ruleOfSix = true,
  label = 'Skill Test',
  rollTarget = 'everyone',
  playerId: overridePlayerId = '',
  playerName: overridePlayerName = '',
  suppressLog = false,
  timeoutMs = 15000
} = {}) {
  const state = getState();
  const count = Math.max(1, Math.min(100, Number(diceCount) || 1));
  const explode = testType === 'initiative' ? false : Boolean(ruleOfSix);
  const cleanLabel = String(label || 'SR3 Roll').replace(/[+\-*/(),#]/g, '').trim();
  const notation = `${count}d6${explode ? '!!' : ''}${cleanLabel ? ` # ${cleanLabel}` : ''}`;

  const rollId = crypto.randomUUID
    ? `sr3_roll_${crypto.randomUUID()}`
    : `sr3_roll_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const playerId = overridePlayerId || state.playerId || (await OBR.player.getId());
  const playerName = overridePlayerName || state.playerName || (await OBR.player.getName());

  setState({ dicePending: true });

  return new Promise(async (resolve, reject) => {
    const timer = setTimeout(() => {
      if (pendingRolls.has(rollId)) {
        pendingRolls.delete(rollId);
        if (pendingRolls.size === 0) {
          setState({ dicePending: false });
        }
        reject(new Error('Dice+ did not respond within timeout. Ensure Dice+ is enabled in the room.'));
      }
    }, timeoutMs);

    pendingRolls.set(rollId, {
      resolve,
      reject,
      timer,
      playerId,
      playerName,
      suppressLog,
      options: { baseTn, tnModifier, testType, label }
    });

    await OBR.broadcast.sendMessage(
      'dice-plus/roll-request',
      {
        rollId,
        playerId,
        playerName,
        rollTarget,
        diceNotation: notation,
        showResults: false,
        timestamp: Date.now(),
        source: EXTENSION_ID
      },
      { destination: 'ALL' }
    );
  });
}
