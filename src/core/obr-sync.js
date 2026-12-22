/**
 * Owlbear Rodeo SDK synchronization layer.
 * Manages scene metadata reads/writes, role-based access control, token syncing,
 * cross-plane damage routing, planar manifestation spawning, initiative turns,
 * and right-click token context menus.
 */
import OBR from 'https://esm.sh/@owlbear-rodeo/sdk@3.0.0';
import {
  ATTACHMENT_METADATA_KEY,
  CONTEXT_MENU_ADD_ROSTER_ID,
  CONTEXT_MENU_TOGGLE_INIT_ID,
  ENTITY_TYPES,
  ITEM_METADATA_KEY,
  ROLL_ENGINES,
  ROLL_LOG_METADATA_KEY,
  SCENE_METADATA_KEY
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getState, setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import { clampInt, sanitizeName } from 'https://sr3-owlbear-deck.onrender.com/src/core/validators.js';
import { rollConsoleSR3 } from 'https://sr3-owlbear-deck.onrender.com/src/rules/dice.js';
import {
  buildInitiativeOrder,
  createEmptyActionEconomy,
  getInitiativeProfile
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/initiative.js';
import { applyConditionDamage } from 'https://sr3-owlbear-deck.onrender.com/src/rules/conditions.js';
import { getDefaultEnvironment } from 'https://sr3-owlbear-deck.onrender.com/src/rules/modifiers.js';
import { getDefaultMatrixHost } from 'https://sr3-owlbear-deck.onrender.com/src/rules/matrix.js';
import {
  computeDerivedStats,
  refreshCombatantPools
} from 'https://sr3-owlbear-deck.onrender.com/src/rules/pools.js';
import { createDefaultEntity } from 'https://sr3-owlbear-deck.onrender.com/src/integrations/encounter-io.js';
import {
  initDicePlusBridge,
  requestDicePlusRoll
} from 'https://sr3-owlbear-deck.onrender.com/src/integrations/dice-plus.js';
import {
  getDefaultDisplayConfig,
  syncTokenAttachments
} from 'https://sr3-owlbear-deck.onrender.com/src/integrations/token-attachments.js';
import {
  attachPlanarStatusAura,
  clearPlanarStatusAuras
} from 'https://sr3-owlbear-deck.onrender.com/src/integrations/spellcast-fx.js';

const MAX_LOG_ENTRIES = 50;
const MAX_SCENE_ENTITIES = 60;
let attachmentTimer = null;
let lastAutoFocusedActiveId = '';

/**
 * Displays a safe, user-facing error notification via Owlbear Rodeo SDK
 * and logs technical details to console.error (OWASP A10).
 */
export async function notifyError(err, fallbackMsg = 'An unexpected error occurred.') {
  const msg = err?.message ? String(err.message).slice(0, 160) : fallbackMsg;
  console.error('[SR3 Tactical]', err);
  try {
    await OBR.notification.show(msg, 'ERROR');
  } catch {
    // Ignore notification failure if OBR context is unavailable
  }
}

function isGM(state = getState()) {
  return state.playerRole === 'GM';
}

export function canControlEntity(state, entity) {
  if (!entity) return false;
  if (state.playerRole === 'GM') return true;
  return Boolean(entity.ownerId && entity.ownerId === state.playerId);
}

function scheduleAttachmentSync() {
  const state = getState();
  if (!isGM(state) || !state.sceneReady) return;

  if (attachmentTimer) clearTimeout(attachmentTimer);
  attachmentTimer = setTimeout(async () => {
    const latest = getState();
    if (!isGM(latest) || !latest.sceneReady) return;
    const encounter = getEncounterState(latest);
    const entities = getAllSceneEntities(latest);
    await syncTokenAttachments(entities, latest.items, encounter.displayConfig);
  }, 80);
}

export function getEncounterState(state = getState()) {
  const raw = state.sceneMetadata?.[SCENE_METADATA_KEY] || {};
  const separateLog = state.sceneMetadata?.[ROLL_LOG_METADATA_KEY];
  const rollLog = Array.isArray(separateLog)
    ? separateLog
    : Array.isArray(raw.rollLog)
      ? raw.rollLog
      : [];

  return {
    turn: Number(raw.turn) || 1,
    pass: Number(raw.pass) || 1,
    activeCombatantId: raw.activeCombatantId || '',
    environment: {
      ...getDefaultEnvironment(),
      ...(raw.environment || {})
    },
    matrixHost: {
      ...getDefaultMatrixHost(),
      ...(raw.matrixHost || {})
    },
    displayConfig: {
      ...getDefaultDisplayConfig(),
      ...(raw.displayConfig || {})
    },
    entities: Array.isArray(raw.entities) ? raw.entities : [],
    combatSession: raw.combatSession && typeof raw.combatSession === 'object' ? raw.combatSession : null,
    rollLog
  };
}

function serializeEncounterPayload(encounter) {
  return {
    turn: encounter.turn,
    pass: encounter.pass,
    activeCombatantId: encounter.activeCombatantId,
    environment: encounter.environment,
    matrixHost: encounter.matrixHost,
    displayConfig: encounter.displayConfig,
    entities: encounter.entities,
    combatSession: encounter.combatSession || null
  };
}

export async function updateMatrixHost(patch) {
  const state = getState();
  if (!state.sceneReady) return;

  const encounter = getEncounterState(state);
  const safePatch = isGM(state)
    ? { ...patch }
    : { securityTally: patch.securityTally };

  if (!isGM(state) && typeof safePatch.securityTally !== 'number') return;
  if ('name' in safePatch) safePatch.name = sanitizeName(safePatch.name, 'Matrix Host');
  if ('securityTally' in safePatch) safePatch.securityTally = clampInt(safePatch.securityTally, 0, 100, 0);
  if ('securityRating' in safePatch) safePatch.securityRating = clampInt(safePatch.securityRating, 1, 15, 6);
  if ('access' in safePatch) safePatch.access = clampInt(safePatch.access, 1, 15, 6);
  if ('control' in safePatch) safePatch.control = clampInt(safePatch.control, 1, 15, 6);
  if ('index' in safePatch) safePatch.index = clampInt(safePatch.index, 1, 15, 5);
  if ('files' in safePatch) safePatch.files = clampInt(safePatch.files, 1, 15, 6);
  if ('slave' in safePatch) safePatch.slave = clampInt(safePatch.slave, 1, 15, 6);
  if ('sheafThreshold' in safePatch) safePatch.sheafThreshold = clampInt(safePatch.sheafThreshold, 1, 50, 12);

  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: serializeEncounterPayload({
      ...encounter,
      matrixHost: {
        ...encounter.matrixHost,
        ...safePatch
      }
    })
  });
}

export async function updateDisplayConfig(patch) {
  const state = getState();
  if (!state.sceneReady || !isGM(state)) return;

  const encounter = getEncounterState(state);
  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: serializeEncounterPayload({
      ...encounter,
      displayConfig: {
        ...encounter.displayConfig,
        ...patch
      }
    })
  });
}

export async function forceSyncTokenAttachments() {
  const state = getState();
  if (!state.sceneReady || !isGM(state)) return;
  const encounter = getEncounterState(state);
  const entities = getAllSceneEntities(state);
  await syncTokenAttachments(entities, state.items, encounter.displayConfig, true);
}

export async function updateSceneEnvironment(patch) {
  const state = getState();
  if (!state.sceneReady || !isGM(state)) return;

  const encounter = getEncounterState(state);
  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: serializeEncounterPayload({
      ...encounter,
      environment: {
        ...encounter.environment,
        ...patch,
        ...('backgroundCount' in patch ? { backgroundCount: clampInt(patch.backgroundCount, 0, 12, 0) } : {})
      }
    })
  });
}

export async function setActiveCombatant(entityId) {
  const state = getState();
  if (!state.sceneReady || !isGM(state)) return;

  const encounter = getEncounterState(state);
  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: serializeEncounterPayload({
      ...encounter,
      activeCombatantId: entityId
    })
  });
}

export async function updateCombatSession(patch) {
  const state = getState();
  if (!state.sceneReady) return;
  const encounter = getEncounterState(state);
  const allowPlayers = encounter.displayConfig?.allowPlayerCombatRolls !== false;

  if (!isGM(state)) {
    if (!allowPlayers) return;
    const current = encounter.combatSession || state.combatResolver || {};
    const atkEnt = encounter.entities.find((e) => e.id === (patch.attackerId || current.attackerId));
    const defEnt = encounter.entities.find((e) => e.id === (patch.defenderId || current.defenderId));
    const controlsEither =
      canControlEntity(state, atkEnt) || canControlEntity(state, defEnt);
    if (!controlsEither) return;
  }

  const nextSession = {
    ...(encounter.combatSession || state.combatResolver || {}),
    ...patch
  };

  setState({ combatResolver: nextSession });
  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: serializeEncounterPayload({
      ...encounter,
      combatSession: nextSession
    })
  });
}

export async function focusCameraOnToken(tokenId) {
  if (!tokenId) return;
  const state = getState();
  if (!state.sceneReady) return;
  const token = state.items.find((i) => i.id === tokenId);
  if (!token || !token.position) return;

  try {
    const dpi = await OBR.scene.grid.getDpi();
    const pad = dpi * 3.5;
    const x = Number(token.position.x) || 0;
    const y = Number(token.position.y) || 0;
    await OBR.viewport.animateToBounds({
      min: { x: x - pad, y: y - pad },
      max: { x: x + pad, y: y + pad },
      center: { x, y },
      width: pad * 2,
      height: pad * 2
    });
  } catch (err) {
    console.warn('[SR3 Tactical] Camera focus skipped:', err);
  }
}

function maybeAutoFocusActiveCombatant(meta) {
  const state = getState();
  if (!state.sceneReady) return;
  const encounter = getEncounterState({ ...state, sceneMetadata: meta });
  if (encounter.displayConfig?.autoFocusCamera === false) return;

  const activeId = encounter.activeCombatantId || '';
  if (!activeId || activeId === lastAutoFocusedActiveId) return;
  lastAutoFocusedActiveId = activeId;

  const activeEnt = encounter.entities.find((e) => e.id === activeId);
  if (!activeEnt || !activeEnt.tokenId) return;

  const hostEnt = activeEnt.linkedHostId
    ? encounter.entities.find((e) => e.id === activeEnt.linkedHostId)
    : null;

  const effectiveOwnerId = activeEnt.ownerId || hostEnt?.ownerId || '';
  const isPcOrPcLinked =
    activeEnt.type === ENTITY_TYPES.PC ||
    hostEnt?.type === ENTITY_TYPES.PC ||
    Boolean(effectiveOwnerId);

  if (!isPcOrPcLinked) return;

  // Scope: Only pan camera for the GM and the entity's owner
  if (isGM(state) || (effectiveOwnerId && effectiveOwnerId === state.playerId)) {
    focusCameraOnToken(activeEnt.tokenId);
  }
}

export function getSceneRollLog(state = getState()) {
  return getEncounterState(state).rollLog;
}

export async function appendRollLogEntry(entry) {
  const state = getState();
  if (!state.sceneReady) return;

  const existingLog = getSceneRollLog(state);
  const nextLog = [entry, ...existingLog].slice(0, MAX_LOG_ENTRIES);

  await OBR.scene.setMetadata({
    [ROLL_LOG_METADATA_KEY]: nextLog
  });
}

async function appendRollLogBatch(entries) {
  const state = getState();
  if (!state.sceneReady || !entries || entries.length === 0) return;

  const existingLog = getSceneRollLog(state);
  const nextLog = [...entries.reverse(), ...existingLog].slice(0, MAX_LOG_ENTRIES);

  await OBR.scene.setMetadata({
    [ROLL_LOG_METADATA_KEY]: nextLog
  });
}

export async function clearRollLog() {
  const state = getState();
  if (!state.sceneReady || !isGM(state)) return;

  await OBR.scene.setMetadata({
    [ROLL_LOG_METADATA_KEY]: []
  });
}

export async function executeSR3Roll(options = {}) {
  const state = getState();
  const engine = options.engine || state.diceEngine || ROLL_ENGINES.CONSOLE;

  if (engine === ROLL_ENGINES.DICE_PLUS) {
    return await requestDicePlusRoll(options);
  }

  const evaluated = rollConsoleSR3(options);
  const entry = {
    ...evaluated,
    engine: ROLL_ENGINES.CONSOLE,
    rollerId: options.playerId || state.playerId,
    rollerName: options.playerName || state.playerName || 'Unknown',
    timestamp: Date.now()
  };

  if (!options.suppressLog) {
    await appendRollLogEntry(entry);
  }
  return entry;
}

export function getAllSceneEntities(state = getState()) {
  const encounter = getEncounterState(state);
  return encounter.entities.map((e) => ({ ...e, _source: 'scene' }));
}

export function getVisibleEntities(state = getState()) {
  const all = getAllSceneEntities(state);
  if (isGM(state)) return all;
  return all.filter((e) => Boolean(e.isVisible) || (e.ownerId && e.ownerId === state.playerId));
}

async function syncTokensFromEntities(entities) {
  const linked = entities.filter((e) => e.tokenId);
  if (linked.length === 0) return;

  const gm = isGM(getState());
  const byTokenId = new Map(linked.map((e) => [e.tokenId, e]));
  await OBR.scene.items.updateItems(Array.from(byTokenId.keys()), (items) => {
    for (const item of items) {
      if (byTokenId.has(item.id)) {
        const ent = byTokenId.get(item.id);
        item.metadata[ITEM_METADATA_KEY] = ent;
        if (gm && typeof ent.isVisible === 'boolean') {
          item.visible = ent.isVisible;
        }
      }
    }
  });
}

export async function saveEntity(entity) {
  const state = getState();
  if (!state.sceneReady) return;

  const encounter = getEncounterState(state);
  const existingIndex = encounter.entities.findIndex((e) => e.id === entity.id);

  if (existingIndex < 0 && !isGM(state)) {
    return;
  }
  if (existingIndex >= 0 && !canControlEntity(state, encounter.entities[existingIndex])) {
    return;
  }

  const protectedEntity =
    existingIndex >= 0 && !isGM(state)
      ? {
          ...entity,
          ownerId: encounter.entities[existingIndex].ownerId,
          isVisible: encounter.entities[existingIndex].isVisible
        }
      : entity;

  const derived = computeDerivedStats(protectedEntity);
  const normalizedEntity = {
    ...protectedEntity,
    name: sanitizeName(protectedEntity.name, 'Unnamed'),
    derived,
    pools: derived.pools
  };

  const nextEntities = [...encounter.entities];

  if (existingIndex >= 0) {
    nextEntities[existingIndex] = normalizedEntity;
  } else {
    if (nextEntities.length >= MAX_SCENE_ENTITIES) {
      await OBR.notification.show(
        `Scene entity limit reached (${MAX_SCENE_ENTITIES}). Delete unused entities before adding more.`,
        'WARNING'
      );
      return;
    }
    nextEntities.push(normalizedEntity);
  }

  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: serializeEncounterPayload({
      ...encounter,
      entities: nextEntities
    })
  });

  if (normalizedEntity.tokenId) {
    await syncTokensFromEntities([normalizedEntity]);
  }
}

export async function patchEntity(entityId, patchOrFn) {
  const state = getState();
  if (!state.sceneReady) return;

  const encounter = getEncounterState(state);
  const idx = encounter.entities.findIndex((e) => e.id === entityId);
  if (idx < 0) return;

  const current = encounter.entities[idx];
  if (!canControlEntity(state, current)) return;

  const rawUpdated =
    typeof patchOrFn === 'function' ? patchOrFn(current) : { ...current, ...patchOrFn };

  const protectedUpdated = !isGM(state)
    ? {
        ...rawUpdated,
        ownerId: current.ownerId,
        isVisible: current.isVisible
      }
    : rawUpdated;

  const derived = computeDerivedStats(protectedUpdated);
  const updated = {
    ...protectedUpdated,
    derived,
    pools: derived.pools
  };

  const nextEntities = [...encounter.entities];
  nextEntities[idx] = updated;

  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: serializeEncounterPayload({
      ...encounter,
      entities: nextEntities
    })
  });

  if (updated.tokenId) {
    await syncTokensFromEntities([updated]);
  }
}

/**
 * Applies damage across planar boundaries:
 * - If target is a Matrix Persona with a linkedHostId, Stun/Physical biofeedback routes to the host's physical body,
 *   while 'persona' damage stays on the cyberdeck icon.
 * - If target is an Astral Projection (astralState === 'projecting') with a linkedHostId, Stun/Physical damage
 *   routes directly to the physical body.
 */
export async function applyCrossPlaneDamage(targetId, track, boxes) {
  const state = getState();
  if (!state.sceneReady || !boxes || boxes <= 0) return;

  const encounter = getEncounterState(state);
  const target = encounter.entities.find((e) => e.id === targetId);
  if (!target) return;

  const host =
    target.linkedHostId && target.linkedHostId !== target.id
      ? encounter.entities.find((e) => e.id === target.linkedHostId)
      : null;

  // Jumped-in Rigger biofeedback: vehicle takes full physical damage, while Rigger takes floor(boxes / 2) Stun biofeedback (only when jumped_in)
  const isJumpedInVehicle =
    Boolean(host) &&
    target.type === ENTITY_TYPES.VEHICLE &&
    target.vehicleControlMode !== 'autopilot' &&
    (Number(host?.rigging?.vcrRating) || 0) > 0;

  // Batched single-write update for Jumped-In Vehicle + Rigger Stun biofeedback
  if (isJumpedInVehicle) {
    const biofeedbackStun = Math.floor(boxes / 2);
    const updatedTokens = [];
    const nextEntities = encounter.entities.map((ent) => {
      if (ent.id === target.id) {
        const nextVeh = {
          ...ent,
          condition: applyConditionDamage(ent.condition, track, boxes)
        };
        const derived = computeDerivedStats(nextVeh);
        nextVeh.derived = derived;
        nextVeh.pools = derived.pools;
        updatedTokens.push(nextVeh);
        return nextVeh;
      }
      if (ent.id === host.id && biofeedbackStun > 0) {
        const nextHost = {
          ...ent,
          condition: applyConditionDamage(ent.condition, 'stun', biofeedbackStun)
        };
        const derived = computeDerivedStats(nextHost);
        nextHost.derived = derived;
        nextHost.pools = derived.pools;
        updatedTokens.push(nextHost);
        return nextHost;
      }
      return ent;
    });

    await OBR.scene.setMetadata({
      [SCENE_METADATA_KEY]: serializeEncounterPayload({
        ...encounter,
        entities: nextEntities
      })
    });
    await syncTokensFromEntities(updatedTokens);
    return;
  }

  const shouldRouteToHost =
    Boolean(host) &&
    (track === 'physical' || track === 'stun') &&
    (target.type === ENTITY_TYPES.MATRIX || target.astralState === 'projecting');

  const recipientId = shouldRouteToHost ? host.id : target.id;
  await patchEntity(recipientId, (curr) => ({
    ...curr,
    condition: applyConditionDamage(curr.condition, track, boxes)
  }));
}

/**
 * Spawns a linked Astral Form or Matrix Persona from a physical PC/NPC,
 * links it via linkedHostId, and optionally takes the meat body out of physical initiative.
 */
export async function spawnPlanarManifestation(hostId, mode = 'astral') {
  const state = getState();
  if (!state.sceneReady) return null;

  const encounter = getEncounterState(state);
  const host = encounter.entities.find((e) => e.id === hostId);
  if (!host || !canControlEntity(state, host)) return null;

  // Return existing linked manifestation if one is already active
  const existing = encounter.entities.find(
    (e) =>
      e.linkedHostId === host.id &&
      (mode === 'matrix' ? e.type === ENTITY_TYPES.MATRIX : e.astralState === 'projecting')
  );
  if (existing) return existing;

  if (encounter.entities.length >= MAX_SCENE_ENTITIES) {
    await OBR.notification.show(
      `Scene entity limit reached (${MAX_SCENE_ENTITIES}). Delete unused entities before spawning a planar form.`,
      'WARNING'
    );
    return null;
  }

  const attr = host.attributes || {};
  let spawned;

  if (mode === 'matrix') {
    spawned = createDefaultEntity(ENTITY_TYPES.MATRIX);
    spawned.name = `${host.name} [Matrix Persona]`;
    spawned.ownerId = host.ownerId || '';
    spawned.linkedHostId = host.id;
    spawned.isVisible = host.isVisible !== false;
    spawned.inInitiative = true;
    spawned.attributes = {
      intelligence: Number(attr.intelligence) || 5,
      willpower: Number(attr.willpower) || 5
    };
    if (host.deck) {
      spawned.deck = { ...spawned.deck, ...host.deck };
    }
  } else {
    spawned = createDefaultEntity(ENTITY_TYPES.CRITTER);
    spawned.name = `${host.name} [Astral Form]`;
    spawned.metatype = 'Astral Projection';
    spawned.ownerId = host.ownerId || '';
    spawned.linkedHostId = host.id;
    spawned.isVisible = host.isVisible !== false;
    spawned.inInitiative = true;
    spawned.astralState = 'projecting';
    spawned.attributes = {
      body: Number(attr.willpower) || 4,
      quickness: Number(attr.intelligence) || 4,
      strength: Number(attr.charisma) || 4,
      charisma: Number(attr.charisma) || 4,
      intelligence: Number(attr.intelligence) || 4,
      willpower: Number(attr.willpower) || 4,
      essence: Number(attr.essence) || 6,
      magic: Number(attr.magic) || 6,
      reactionMod: 0
    };
    spawned.skills = host.skills || '';
    spawned.powersOrSpells = host.powersOrSpells || 'Astral Projection, Dual Nature';
  }

  const derived = computeDerivedStats(spawned);
  spawned.derived = derived;
  spawned.pools = derived.pools;

  // Clone map token for Astral Form (adjacent to meat body) or Matrix Persona (centered on "Node")
  const vfxEnabled = encounter.displayConfig?.enableSpellcastFx !== false;
  const hostToken = host.tokenId ? state.items.find((i) => i.id === host.tokenId) : null;
  const templateToken =
    mode === 'matrix' && host.matrixTokenId
      ? state.items.find((i) => i.id === host.matrixTokenId) || hostToken
      : hostToken;

  let clonedTokenPos = null;
  if (templateToken) {
    try {
      const dpi = await OBR.scene.grid.getDpi();
      let targetPos = {
        x: (Number(hostToken?.position?.x ?? templateToken.position?.x) || 0) + dpi,
        y: Number(hostToken?.position?.y ?? templateToken.position?.y) || 0
      };

      if (mode === 'matrix') {
        const nodeItem = state.items.find((i) => {
          const nm = String(i.name || '').trim().toLowerCase();
          const txt = String(i.text?.plainText || '').trim().toLowerCase();
          return nm === 'node' || txt === 'node';
        });
        if (nodeItem && nodeItem.position) {
          targetPos = {
            x: Number(nodeItem.position.x) || 0,
            y: Number(nodeItem.position.y) || 0
          };
        }
      }

      const cloneId = crypto.randomUUID
        ? crypto.randomUUID()
        : `sr3_tok_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      const clonedToken = {
        ...JSON.parse(JSON.stringify(templateToken)),
        id: cloneId,
        name: spawned.name,
        position: targetPos,
        visible: true,
        createdUserId: host.ownerId || templateToken.createdUserId || state.playerId,
        metadata: {
          ...(templateToken.metadata || {}),
          [ITEM_METADATA_KEY]: spawned
        }
      };

      await OBR.scene.items.addItems([clonedToken]);
      spawned.tokenId = cloneId;
      spawned.spawnedTokenId = cloneId;
      clonedTokenPos = targetPos;

      await attachPlanarStatusAura({
        hostId: host.id,
        tokenId: cloneId,
        tokenName: spawned.name,
        position: targetPos,
        mode: mode === 'matrix' ? 'matrix_persona' : 'astral_form',
        gmOnly: !spawned.isVisible,
        enabled: vfxEnabled
      });
    } catch (err) {
      console.warn('[SR3 Tactical] Failed to clone planar token:', err);
    }
  }

  if (hostToken) {
    await attachPlanarStatusAura({
      hostId: host.id,
      tokenId: hostToken.id,
      tokenName: host.name,
      position: hostToken.position || { x: 0, y: 0 },
      mode: mode === 'matrix' ? 'matrix_meat' : 'astral_meat',
      gmOnly: !host.isVisible,
      enabled: vfxEnabled
    });
  }

  const nextEntities = encounter.entities.map((e) =>
    e.id === host.id
      ? {
          ...e,
          inInitiative: false,
          initiativeRoll: 0,
          initiativeScore: 0,
          actions: createEmptyActionEconomy()
        }
      : e
  );
  nextEntities.push(spawned);

  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: serializeEncounterPayload({
      ...encounter,
      entities: nextEntities
    })
  });

  if (mode === 'matrix' && clonedTokenPos) {
    try {
      const dpi = await OBR.scene.grid.getDpi();
      const pad = dpi * 3.5;
      await OBR.viewport.animateToBounds({
        min: { x: clonedTokenPos.x - pad, y: clonedTokenPos.y - pad },
        max: { x: clonedTokenPos.x + pad, y: clonedTokenPos.y + pad },
        center: clonedTokenPos,
        width: pad * 2,
        height: pad * 2
      });
    } catch {
      // ignore viewport error
    }
  }

  return spawned;
}

export async function adjustCombatantPool(entityId, poolKey, delta) {
  await patchEntity(entityId, (curr) => {
    const derived = computeDerivedStats(curr);
    const pool = derived.pools?.[poolKey];
    if (!pool) return curr;

    const nextVal = Math.min(pool.max, Math.max(0, (Number(pool.current) || 0) + Number(delta)));
    return {
      ...curr,
      pools: {
        ...derived.pools,
        [poolKey]: {
          current: nextVal,
          max: pool.max
        }
      }
    };
  });
}

export async function importEntitiesBatch(newEntities, replaceExisting = false) {
  const state = getState();
  if (!state.sceneReady || !isGM(state)) return;

  const encounter = getEncounterState(state);
  const merged = replaceExisting
    ? newEntities.slice(0, MAX_SCENE_ENTITIES)
    : [...encounter.entities];

  if (!replaceExisting) {
    for (const incoming of newEntities) {
      const idx = merged.findIndex((e) => e.id === incoming.id);
      if (idx >= 0) {
        merged[idx] = incoming;
      } else if (merged.length < MAX_SCENE_ENTITIES) {
        merged.push(incoming);
      }
    }
  }

  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: serializeEncounterPayload({
      ...encounter,
      entities: merged
    })
  });

  await syncTokensFromEntities(newEntities);
}

export async function deleteEntity(entityId) {
  const state = getState();
  if (!state.sceneReady) return;

  const encounter = getEncounterState(state);
  const target = encounter.entities.find((e) => e.id === entityId);
  if (!target) return;

  // Allow non-GM players to dismiss their own temporary spawned Astral Form / Matrix Persona
  const isOwnedManifestation =
    Boolean(target.linkedHostId) && canControlEntity(state, target);

  if (!isGM(state) && !isOwnedManifestation) return;

  const nextEntities = encounter.entities
    .filter((e) => e.id !== entityId)
    .map((e) => (e.linkedHostId === entityId ? { ...e, linkedHostId: '' } : e));

  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: serializeEncounterPayload({
      ...encounter,
      activeCombatantId:
        encounter.activeCombatantId === entityId ? '' : encounter.activeCombatantId,
      entities: nextEntities
    })
  });

  if (target?.spawnedTokenId) {
    try {
      await OBR.scene.items.deleteItems([target.spawnedTokenId]);
    } catch (err) {
      console.warn('[SR3 Tactical] Failed to delete spawned planar token:', err);
    }
    await clearPlanarStatusAuras(target.linkedHostId || target.id);
  } else if (target?.tokenId) {
    await OBR.scene.items.updateItems([target.tokenId], (items) => {
      for (const item of items) {
        delete item.metadata[ITEM_METADATA_KEY];
      }
    });
  }
}

export async function rollInitiativeForEntities(targetIds = null) {
  const state = getState();
  if (!state.sceneReady) return;
  if (!targetIds && !isGM(state)) return;

  const initialEncounter = getEncounterState(state);
  const allEntities = initialEncounter.entities;
  const targets = allEntities.filter((e) => {
    if (targetIds) {
      return targetIds.includes(e.id) && canControlEntity(state, e);
    }
    return Boolean(e.inInitiative);
  });
  if (targets.length === 0) return;

  const playersById = new Map(state.players.map((p) => [p.id, p]));
  const useDicePlusForPlayers = state.diceEngine === ROLL_ENGINES.DICE_PLUS;

  const updatesById = new Map();
  const logEntries = [];
  const playerRollTasks = [];

  for (const entity of targets) {
    const profile = getInitiativeProfile(entity, allEntities);
    const appliedPenalty = profile.modInfo.incapacitated ? 0 : profile.modInfo.penalty;

    if (profile.modInfo.incapacitated) {
      updatesById.set(entity.id, {
        ...entity,
        inInitiative: true,
        initiativeRoll: 0,
        initiativeScore: 0,
        rolledPenalty: 0,
        recoil: 0,
        actions: createEmptyActionEconomy()
      });
      continue;
    }

    const isPlayerOwned = Boolean(entity.ownerId);
    const ownerPlayer = isPlayerOwned ? playersById.get(entity.ownerId) : null;
    const ownerPresentInRoom = Boolean(ownerPlayer);

    const rollOpts = {
      diceCount: profile.dice,
      baseTn: profile.base,
      tnModifier: -appliedPenalty,
      testType: 'initiative',
      ruleOfSix: false,
      label: `${entity.name} — Initiative`,
      suppressLog: true
    };

    if (isPlayerOwned && useDicePlusForPlayers && ownerPresentInRoom) {
      playerRollTasks.push(
        (async () => {
          let evaluated;
          try {
            evaluated = await requestDicePlusRoll({
              ...rollOpts,
              rollTarget: 'self',
              playerId: entity.ownerId,
              playerName: ownerPlayer.name || entity.name,
              timeoutMs: 10000
            });
          } catch {
            evaluated = await executeSR3Roll({
              ...rollOpts,
              engine: ROLL_ENGINES.CONSOLE,
              playerId: entity.ownerId,
              playerName: ownerPlayer.name || entity.name
            });
          }

          logEntries.push(evaluated);
          updatesById.set(entity.id, {
            ...entity,
            inInitiative: true,
            initiativeRoll: evaluated.sumTotal,
            initiativeScore: Math.max(0, evaluated.successes),
            rolledPenalty: appliedPenalty,
            recoil: 0,
            actions: createEmptyActionEconomy()
          });
        })()
      );
    } else {
      const evaluated = await executeSR3Roll({
        ...rollOpts,
        engine: ROLL_ENGINES.CONSOLE,
        playerId: entity.ownerId || state.playerId,
        playerName: ownerPlayer?.name || state.playerName || 'GM'
      });

      logEntries.push(evaluated);
      updatesById.set(entity.id, {
        ...entity,
        inInitiative: true,
        initiativeRoll: evaluated.sumTotal,
        initiativeScore: Math.max(0, evaluated.successes),
        rolledPenalty: appliedPenalty,
        recoil: 0,
        actions: createEmptyActionEconomy()
      });
    }
  }

  if (playerRollTasks.length > 0) {
    await Promise.all(playerRollTasks);
  }

  const latestEncounter = getEncounterState(getState());
  const nextEntities = latestEncounter.entities.map((e) => updatesById.get(e.id) || e);
  const nextPass = targetIds ? latestEncounter.pass : 1;
  const sorted = buildInitiativeOrder(nextEntities, nextPass);
  const firstActive = sorted.find((c) => c._eff.canActInPass);

  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: serializeEncounterPayload({
      ...latestEncounter,
      pass: nextPass,
      activeCombatantId: targetIds
        ? latestEncounter.activeCombatantId || (firstActive ? firstActive.id : '')
        : firstActive
          ? firstActive.id
          : '',
      entities: nextEntities
    })
  });

  if (logEntries.length > 0) {
    await appendRollLogBatch(logEntries);
  }

  await syncTokensFromEntities(Array.from(updatesById.values()));
}

export async function advanceCombatPhase() {
  const state = getState();
  if (!state.sceneReady || !isGM(state)) return;

  const encounter = getEncounterState(state);
  const ordered = buildInitiativeOrder(encounter.entities, encounter.pass);
  const eligible = ordered.filter((c) => c._eff.canActInPass);

  if (eligible.length === 0) {
    await startNextCombatTurn();
    return;
  }

  const currentIdx = eligible.findIndex((c) => c.id === encounter.activeCombatantId);

  const endingCombatantId = currentIdx >= 0 ? eligible[currentIdx].id : '';
  const entitiesAfterPhase = encounter.entities.map((e) =>
    e.id === endingCombatantId ? { ...e, recoil: 0 } : e
  );

  if (currentIdx >= 0 && currentIdx + 1 < eligible.length) {
    await OBR.scene.setMetadata({
      [SCENE_METADATA_KEY]: serializeEncounterPayload({
        ...encounter,
        activeCombatantId: eligible[currentIdx + 1].id,
        entities: entitiesAfterPhase
      })
    });
    if (endingCombatantId) {
      await syncTokensFromEntities(entitiesAfterPhase.filter((e) => e.id === endingCombatantId));
    }
    return;
  }

  const nextPass = encounter.pass + 1;
  const nextPassOrdered = buildInitiativeOrder(entitiesAfterPhase, nextPass);
  const nextPassEligible = nextPassOrdered.filter((c) => c._eff.canActInPass);

  if (nextPassEligible.length > 0) {
    const resetEntities = entitiesAfterPhase.map((e) => ({
      ...e,
      recoil: 0,
      actions: createEmptyActionEconomy()
    }));

    await OBR.scene.setMetadata({
      [SCENE_METADATA_KEY]: serializeEncounterPayload({
        ...encounter,
        pass: nextPass,
        activeCombatantId: nextPassEligible[0].id,
        entities: resetEntities
      })
    });
    await syncTokensFromEntities(resetEntities);
    return;
  }

  await startNextCombatTurn();
}

export async function startNextCombatTurn() {
  const state = getState();
  if (!state.sceneReady || !isGM(state)) return;

  const encounter = getEncounterState(state);
  const refreshedEntities = encounter.entities.map((entity) => {
    const withPools = refreshCombatantPools(entity);
    return {
      ...withPools,
      initiativeRoll: 0,
      initiativeScore: 0,
      rolledPenalty: 0,
      recoil: 0,
      actions: createEmptyActionEconomy()
    };
  });

  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: serializeEncounterPayload({
      ...encounter,
      turn: encounter.turn + 1,
      pass: 1,
      activeCombatantId: '',
      entities: refreshedEntities
    })
  });

  await syncTokensFromEntities(refreshedEntities);
}

export async function resetCombatEncounter() {
  const state = getState();
  if (!state.sceneReady || !isGM(state)) return;

  const encounter = getEncounterState(state);
  const resetEntities = encounter.entities.map((entity) => {
    const withPools = refreshCombatantPools(entity);
    return {
      ...withPools,
      initiativeRoll: 0,
      initiativeScore: 0,
      rolledPenalty: 0,
      recoil: 0,
      actions: createEmptyActionEconomy()
    };
  });

  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: serializeEncounterPayload({
      ...encounter,
      turn: 1,
      pass: 1,
      activeCombatantId: '',
      entities: resetEntities
    })
  });

  await syncTokensFromEntities(resetEntities);
}

function registerContextMenus() {
  OBR.contextMenu.create({
    id: CONTEXT_MENU_ADD_ROSTER_ID,
    icons: [
      {
        icon: 'https://sr3-owlbear-deck.onrender.com/icon.svg',
        label: 'Add to SR3 Roster',
        filter: {
          roles: ['GM'],
          every: [
            { key: 'layer', value: 'CHARACTER' },
            { key: ['metadata', ITEM_METADATA_KEY], value: undefined },
            { key: ['metadata', ATTACHMENT_METADATA_KEY], value: undefined }
          ]
        }
      }
    ],
    async onClick(context) {
      const state = getState();
      if (!state.sceneReady || !isGM(state)) return;

      const encounter = getEncounterState(state);
      const existingTokenIds = new Set(encounter.entities.map((e) => e.tokenId).filter(Boolean));
      const newEntities = [];

      for (const item of context.items) {
        if (existingTokenIds.has(item.id)) continue;
        const created = createDefaultEntity(ENTITY_TYPES.NPC);
        created.name = item.text?.plainText || item.name || 'Runner / NPC';
        created.tokenId = item.id;
        created.isVisible = item.visible !== false;
        newEntities.push(created);
      }

      if (newEntities.length > 0) {
        await importEntitiesBatch(newEntities, false);
        await OBR.notification.show(
          `Added ${newEntities.length} token${newEntities.length === 1 ? '' : 's'} to SR3 Roster.`
        );
      }
    }
  });

  OBR.contextMenu.create({
    id: CONTEXT_MENU_TOGGLE_INIT_ID,
    icons: [
      {
        icon: 'https://sr3-owlbear-deck.onrender.com/icon.svg',
        label: 'Add to SR3 Initiative',
        filter: {
          roles: ['GM'],
          every: [
            { key: 'layer', value: 'CHARACTER' },
            { key: ['metadata', ITEM_METADATA_KEY], value: undefined, operator: '!=' },
            { key: ['metadata', ITEM_METADATA_KEY, 'inInitiative'], value: true, operator: '!=' }
          ]
        }
      },
      {
        icon: 'https://sr3-owlbear-deck.onrender.com/icon.svg',
        label: 'Remove from SR3 Initiative',
        filter: {
          roles: ['GM'],
          every: [
            { key: 'layer', value: 'CHARACTER' },
            { key: ['metadata', ITEM_METADATA_KEY, 'inInitiative'], value: true }
          ]
        }
      }
    ],
    async onClick(context) {
      const state = getState();
      if (!state.sceneReady || !isGM(state)) return;

      const encounter = getEncounterState(state);
      const targetTokenIds = new Set(context.items.map((i) => i.id));
      const updatedList = [];

      const nextEntities = encounter.entities.map((entity) => {
        if (entity.tokenId && targetTokenIds.has(entity.tokenId)) {
          const nextInInit = !entity.inInitiative;
          const patched = {
            ...entity,
            inInitiative: nextInInit,
            initiativeRoll: nextInInit ? entity.initiativeRoll : 0,
            initiativeScore: nextInInit ? entity.initiativeScore : 0,
            rolledPenalty: 0,
            actions: createEmptyActionEconomy()
          };
          updatedList.push(patched);
          return patched;
        }
        return entity;
      });

      await OBR.scene.setMetadata({
        [SCENE_METADATA_KEY]: serializeEncounterPayload({
          ...encounter,
          entities: nextEntities
        })
      });

      await syncTokensFromEntities(updatedList);
    }
  });
}

export function initOBRSync() {
  OBR.onReady(async () => {
    const sceneReady = await OBR.scene.isReady();
    const [playerId, playerName, playerRole, partyPlayers, items, sceneMetadata] = await Promise.all([
      OBR.player.getId(),
      OBR.player.getName(),
      OBR.player.getRole(),
      OBR.party.getPlayers(),
      sceneReady ? OBR.scene.items.getItems() : Promise.resolve([]),
      sceneReady ? OBR.scene.getMetadata() : Promise.resolve({})
    ]);

    setState({
      ready: true,
      sceneReady,
      playerId,
      playerName,
      playerRole,
      players: [{ id: playerId, name: playerName, role: playerRole }, ...partyPlayers],
      items,
      sceneMetadata
    });

    registerContextMenus();
    scheduleAttachmentSync();

    initDicePlusBridge(async (resolvedEntry) => {
      await appendRollLogEntry(resolvedEntry);
    });

    OBR.party.onChange(async (party) => {
      const me = {
        id: await OBR.player.getId(),
        name: await OBR.player.getName(),
        role: await OBR.player.getRole()
      };
      setState({ players: [me, ...party] });
    });

    OBR.scene.onReadyChange(async (isReady) => {
      if (isReady) {
        const [sceneItems, meta] = await Promise.all([
          OBR.scene.items.getItems(),
          OBR.scene.getMetadata()
        ]);
        setState({ sceneReady: true, items: sceneItems, sceneMetadata: meta });
        scheduleAttachmentSync();
      } else {
        setState({ sceneReady: false, items: [], sceneMetadata: {} });
      }
    });

    OBR.scene.items.onChange((updatedItems) => {
      setState({ items: updatedItems });
      scheduleAttachmentSync();
    });

    OBR.scene.onMetadataChange((updatedMeta) => {
      setState({ sceneMetadata: updatedMeta });
      scheduleAttachmentSync();
      maybeAutoFocusActiveCombatant(updatedMeta);
    });
  });
}
