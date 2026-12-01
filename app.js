import OBR, { buildLabel } from "@owlbear-rodeo/sdk";

const META_KEY = "com.sr3.tactical.deck/state";
const BADGE_META_KEY = "com.sr3.tactical.deck/badge";
const CTX_CONFIG_ID = "com.sr3.tactical.deck/ctx-configure";
const CTX_REMOVE_ID = "com.sr3.tactical.deck/ctx-remove";

const ACTOR_PRESETS = {
  streetsam: { name: "Street Samurai", reaction: 8, initDice: 3, body: 6, willpower: 5, mpcp: 0, combatPool: 8, poolRem: 8, controlPool: 0, ctrlRem: 0, vcr: 0, ballistic: 6, impact: 4 },
  rigger: { name: "Rigger", reaction: 6, initDice: 1, body: 4, willpower: 5, mpcp: 3, combatPool: 5, poolRem: 5, controlPool: 8, ctrlRem: 8, vcr: 2, ballistic: 4, impact: 3 },
  decker: { name: "Cyberdecker", reaction: 5, initDice: 1, body: 4, willpower: 6, mpcp: 6, combatPool: 5, poolRem: 5, controlPool: 0, ctrlRem: 0, vcr: 0, ballistic: 3, impact: 2 },
  mage: { name: "Combat Mage", reaction: 5, initDice: 1, body: 4, willpower: 7, mpcp: 0, combatPool: 6, poolRem: 6, controlPool: 0, ctrlRem: 0, vcr: 0, ballistic: 3, impact: 2 },
  sec: { name: "Corporate Sec", reaction: 5, initDice: 1, body: 5, willpower: 4, mpcp: 0, combatPool: 5, poolRem: 5, controlPool: 0, ctrlRem: 0, vcr: 0, ballistic: 5, impact: 4 }
};

const VEHICLE_PRESETS = {
  westwind: { name: "Eurocar Westwind 2000", handling: 3, body: 3, armor: 2, speed: 60, pilot: 2, mode: "MANUAL" },
  rotodrone: { name: "MCT-Nissan Roto-Drone", handling: 4, body: 2, armor: 3, speed: 45, pilot: 3, mode: "PILOT" },
  roadmaster: { name: "Ares Roadmaster", handling: 4, body: 8, armor: 6, speed: 45, pilot: 2, mode: "MANUAL" }
};

const ENHANCEMENT_PRESETS = {
  stim3: { idPrefix: "stim3", name: "Stim Patch R3", category: "Patch", stunHeal: 3, tnMod: -1, reacMod: 0, initDiceMod: 0, bodyMod: 0, ballisticMod: 0, impactMod: 0, poolMod: 0 },
  stim6: { idPrefix: "stim6", name: "Stim Patch R6", category: "Patch", stunHeal: 6, tnMod: -2, reacMod: 0, initDiceMod: 0, bodyMod: 0, ballisticMod: 0, impactMod: 0, poolMod: 0 },
  jazz: { idPrefix: "jazz", name: "Jazz", category: "Drug", stunHeal: 0, tnMod: 0, reacMod: 2, initDiceMod: 1, bodyMod: 0, ballisticMod: 0, impactMod: 0, poolMod: 2 },
  kamikaze: { idPrefix: "kamikaze", name: "Kamikaze", category: "Drug", stunHeal: 0, tnMod: 0, reacMod: 1, initDiceMod: 1, bodyMod: 2, ballisticMod: 0, impactMod: 2, poolMod: 2 },
  cram: { idPrefix: "cram", name: "Cram", category: "Drug", stunHeal: 0, tnMod: 0, reacMod: 1, initDiceMod: 1, bodyMod: 0, ballisticMod: 0, impactMod: 0, poolMod: 2 },
  psyche: { idPrefix: "psyche", name: "Psyche", category: "Drug", stunHeal: 0, tnMod: 0, reacMod: 0, initDiceMod: 0, bodyMod: 0, ballisticMod: 0, impactMod: 0, poolMod: 2 },
  inc_reflex_1: { idPrefix: "inc_reflex_1", name: "Increase Reflexes I", category: "Spell", stunHeal: 0, tnMod: 0, reacMod: 1, initDiceMod: 1, bodyMod: 0, ballisticMod: 0, impactMod: 0, poolMod: 0 },
  inc_reflex_2: { idPrefix: "inc_reflex_2", name: "Increase Reflexes II", category: "Spell", stunHeal: 0, tnMod: 0, reacMod: 2, initDiceMod: 2, bodyMod: 0, ballisticMod: 0, impactMod: 0, poolMod: 0 },
  armor_spell_4: { idPrefix: "armor_spell_4", name: "Sustained Armor (4)", category: "Spell", stunHeal: 0, tnMod: 0, reacMod: 0, initDiceMod: 0, bodyMod: 0, ballisticMod: 4, impactMod: 4, poolMod: 0 },
  focus_combat_2: { idPrefix: "focus_combat_2", name: "Combat Focus (+2 Pool)", category: "Focus", stunHeal: 0, tnMod: 0, reacMod: 0, initDiceMod: 0, bodyMod: 0, ballisticMod: 0, impactMod: 0, poolMod: 2 }
};

let role = "PLAYER";
let myPlayerId = "";
let partyPlayers = [];
let contextMenuEnabled = true;
const lastTokenPositions = new Map();

let state = {
  gmLocked: true,
  turn: 1,
  pass: 1,
  terrain: 0,
  weather: 0,
  actors: [],
  vehicles: [],
  logs: []
};

// --- PERMISSION & VISIBILITY HELPERS ---
function isGM() {
  return role === "GM";
}

function isOwnedByMe(entity) {
  return Boolean(entity && myPlayerId && entity.ownerPlayerId === myPlayerId);
}

function canViewEntity(entity) {
  if (isGM()) return true;
  if (!state.gmLocked) return true;
  return isOwnedByMe(entity);
}

function canEditEntity(entity) {
  if (isGM()) return true;
  if (!state.gmLocked) return true;
  return isOwnedByMe(entity);
}

function getVisibleActors() {
  return isGM() ? state.actors : state.actors.filter(a => canViewEntity(a));
}

function getVisibleVehicles() {
  return isGM() ? state.vehicles : state.vehicles.filter(v => canViewEntity(v));
}

function getPlayerName(playerId) {
  if (!playerId) return "";
  if (playerId === myPlayerId) return "You";
  const found = partyPlayers.find(p => p.id === playerId);
  return found ? found.name : "Assigned";
}

function getActorEnhancements(actor) {
  return Array.isArray(actor.enhancements) ? actor.enhancements : [];
}

function createDefaultActions() {
  return { free: false, s1: false, s2: false, complex: false };
}

function normalizeActions(actions) {
  return {
    free: Boolean(actions?.free),
    s1: Boolean(actions?.s1),
    s2: Boolean(actions?.s2),
    complex: Boolean(actions?.complex)
  };
}

function resetPassActions() {
  state.actors.forEach(a => { a.actions = createDefaultActions(); });
  state.vehicles.forEach(v => { v.actions = createDefaultActions(); });
}

function getEffectiveActorStats(actor) {
  const enhs = getActorEnhancements(actor);
  let reac = actor.reaction;
  let initDice = actor.initDice;
  let body = actor.body;
  let ballistic = actor.ballistic;
  let impact = actor.impact;
  let combatPool = actor.combatPool;
  let tnAdj = 0;

  for (const e of enhs) {
    reac += Number(e.reacMod || 0);
    initDice += Number(e.initDiceMod || 0);
    body += Number(e.bodyMod || 0);
    ballistic += Number(e.ballisticMod || 0);
    impact += Number(e.impactMod || 0);
    combatPool += Number(e.poolMod || 0);
    tnAdj += Number(e.tnMod || 0);
  }

  return {
    reaction: Math.max(1, reac),
    initDice: Math.max(1, initDice),
    body: Math.max(1, body),
    ballistic: Math.max(0, ballistic),
    impact: Math.max(0, impact),
    combatPool: Math.max(0, combatPool),
    tnAdj
  };
}

// --- SR3 CORE MATH & DICE ENGINE ---
function rollExplodingD6(count) {
  const rolls = [];
  for (let i = 0; i < Math.max(1, count); i++) {
    let total = 0;
    let die;
    do {
      die = Math.floor(Math.random() * 6) + 1;
      total += die;
    } while (die === 6);
    rolls.push(total);
  }
  return rolls;
}

function rollStandardD6(count) {
  let sum = 0;
  for (let i = 0; i < Math.max(0, count); i++) sum += Math.floor(Math.random() * 6) + 1;
  return sum;
}

function getWoundPenalty(boxes) {
  if (boxes >= 10) return { tn: 99, init: 99, label: "DEADLY/WRECKED" };
  if (boxes >= 6) return { tn: 3, init: 3, label: "SERIOUS (+3 TN / -3 Init)" };
  if (boxes >= 3) return { tn: 2, init: 2, label: "MODERATE (+2 TN / -2 Init)" };
  if (boxes >= 1) return { tn: 1, init: 1, label: "LIGHT (+1 TN / -1 Init)" };
  return { tn: 0, init: 0, label: "UNHARMED" };
}

function getActorPenalty(actor) {
  const s = getWoundPenalty(actor.stun);
  const p = getWoundPenalty(actor.phys);
  if (actor.phys >= 10 || actor.stun >= 10) return { tn: 99, init: 99, label: "INCAPACITATED" };
  const totalTn = Math.max(0, s.tn + p.tn + getEffectiveActorStats(actor).tnAdj);
  const totalInit = s.init + p.init;
  return {
    tn: totalTn,
    init: totalInit,
    label: (totalTn > 0 || totalInit > 0) ? `+${totalTn} TN / -${totalInit} Init` : "OK"
  };
}

function parseDamageCode(code) {
  const match = String(code).trim().toUpperCase().match(/^(\d+)([LMSD])$/);
  if (!match) return { power: 6, level: 2 };
  const levels = { L: 1, M: 2, S: 3, D: 4 };
  return { power: parseInt(match[1], 10), level: levels[match[2]] };
}

function levelToBoxes(level) {
  if (level <= 0) return 0;
  if (level === 1) return 1;
  if (level === 2) return 3;
  if (level === 3) return 6;
  return 10;
}

// --- JSON BACKUP & RESTORE ---
function exportEncounterJson() {
  const payload = {
    schema: "com.sr3.tactical.deck.encounter.v1",
    exportedAt: new Date().toISOString(),
    state
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `sr3-encounter-t${state.turn}-p${state.pass}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

async function importEncounterJson(file) {
  if (!file || (!isGM() && state.gmLocked)) return;

  try {
    const rawText = await file.text();
    const parsed = JSON.parse(rawText);
    const incoming = parsed && typeof parsed === "object" && parsed.state && typeof parsed.state === "object"
      ? parsed.state
      : parsed;

    if (!Array.isArray(incoming.actors) || !Array.isArray(incoming.vehicles)) {
      addLog("JSON Import failed: File must contain actors and vehicles arrays.", "danger");
      render();
      return;
    }

    const previousLock = state.gmLocked;
    state = {
      gmLocked: typeof incoming.gmLocked === "boolean" ? incoming.gmLocked : previousLock,
      turn: Number.isFinite(Number(incoming.turn)) ? Math.max(1, parseInt(incoming.turn, 10)) : 1,
      pass: Number.isFinite(Number(incoming.pass)) ? Math.max(1, parseInt(incoming.pass, 10)) : 1,
      terrain: Number.isFinite(Number(incoming.terrain)) ? parseInt(incoming.terrain, 10) : 0,
      weather: Number.isFinite(Number(incoming.weather)) ? parseInt(incoming.weather, 10) : 0,
      actors: incoming.actors.map(a => ({
        ...createDefaultActor(a.name),
        ...a,
        enhancements: Array.isArray(a.enhancements) ? a.enhancements : [],
        actions: normalizeActions(a.actions)
      })),
      vehicles: incoming.vehicles.map(v => ({
        ...createDefaultVehicle(v.name),
        ...v,
        actions: normalizeActions(v.actions)
      })),
      logs: Array.isArray(incoming.logs) ? incoming.logs : []
    };

    addLog(`Loaded encounter from "${file.name}".`);
    await pushState();
  } catch (err) {
    addLog(`JSON Import error: ${err.message || "Invalid JSON file"}.`, "danger");
    render();
  }
}

// --- MAP TOKEN DAMAGE BADGES & FOCUS ---
function getTrackedTokenIds() {
  const ids = new Set();
  for (const actor of state.actors) if (actor.tokenId) ids.add(actor.tokenId);
  for (const veh of state.vehicles) if (veh.tokenId) ids.add(veh.tokenId);
  return ids;
}

function hasTokenPositionChanged(items) {
  const trackedIds = getTrackedTokenIds();
  let moved = false;

  for (const item of items) {
    if (!trackedIds.has(item.id) || !item.position) continue;
    const prev = lastTokenPositions.get(item.id);
    if (!prev || prev.x !== item.position.x || prev.y !== item.position.y) {
      lastTokenPositions.set(item.id, { x: item.position.x, y: item.position.y });
      moved = true;
    }
  }
  return moved;
}

async function focusLinkedToken(tokenId, labelName = "Token") {
  if (!OBR.isAvailable || !tokenId) return;

  try {
    const isSceneReady = await OBR.scene.isReady();
    if (!isSceneReady) return;

    const items = await OBR.scene.items.getItems([tokenId]);
    const token = items[0];
    if (!token || !token.position) {
      addLog(`Focus failed: Linked map token for "${labelName}" was not found.`, "warn");
      render();
      return;
    }

    await OBR.player.select([token.id]);

    if (typeof OBR.viewport.animateTo === "function") {
      await OBR.viewport.animateTo({ center: token.position });
    } else if (typeof OBR.viewport.setCenter === "function") {
      await OBR.viewport.setCenter(token.position);
    }
  } catch (err) {
    console.warn("SR3 token focus failed:", err);
  }
}

function formatBadgeText(parts) {
  return parts.join("  ");
}

function getBadgeColors(entity, kind) {
  if (kind === "vehicle") {
    return { bg: entity.damage >= 10 ? "#7f1d1d" : "#9a3412", text: "#fff7ed" };
  }
  if (entity.phys >= 10 || entity.stun >= 10) return { bg: "#7f1d1d", text: "#fee2e2" };
  if (entity.phys > 0) return { bg: "#991b1b", text: "#ffffff" };
  return { bg: "#92400e", text: "#fef3c7" };
}

async function syncTokenBadges() {
  if (!OBR.isAvailable) return;
  if (!isGM() && state.gmLocked) return;

  try {
    const isSceneReady = await OBR.scene.isReady();
    if (!isSceneReady) return;

    const desiredByToken = new Map();

    for (const actor of state.actors) {
      if (!actor.tokenId) continue;
      const parts = [];
      if (actor.stun > 0) parts.push(`STN ${actor.stun}/10`);
      if (actor.phys > 0) parts.push(`PHY ${actor.phys}/10`);
      if (parts.length > 0) {
        desiredByToken.set(actor.tokenId, { text: formatBadgeText(parts), colors: getBadgeColors(actor, "actor") });
      }
    }

    for (const veh of state.vehicles) {
      if (!veh.tokenId) continue;
      if (veh.damage > 0) {
        desiredByToken.set(veh.tokenId, { text: formatBadgeText([`CHS ${veh.damage}/10`]), colors: getBadgeColors(veh, "vehicle") });
      }
    }

    const tokenIds = Array.from(desiredByToken.keys());
    const linkedTokens = tokenIds.length > 0 ? await OBR.scene.items.getItems(tokenIds) : [];
    const tokenMap = new Map(linkedTokens.map(t => [t.id, t]));

    for (const t of linkedTokens) {
      if (t.position) lastTokenPositions.set(t.id, { x: t.position.x, y: t.position.y });
    }

    const allSceneItems = await OBR.scene.items.getItems();
    const existingBadges = allSceneItems.filter(item => Boolean(item.metadata?.[BADGE_META_KEY]));

    const toDelete = [];
    const existingByOwnerToken = new Map();

    for (const badge of existingBadges) {
      const ownerTokenId = badge.metadata[BADGE_META_KEY].ownerTokenId;
      if (!desiredByToken.has(ownerTokenId) || !tokenMap.has(ownerTokenId)) {
        toDelete.push(badge.id);
      } else {
        existingByOwnerToken.set(ownerTokenId, badge);
      }
    }

    if (toDelete.length > 0) await OBR.scene.items.deleteItems(toDelete);

    const toAdd = [];
    const toUpdateIds = [];

    for (const [tokenId, spec] of desiredByToken.entries()) {
      const token = tokenMap.get(tokenId);
      if (!token) continue;
      const pos = { x: token.position.x, y: token.position.y + 42 };
      const existing = existingByOwnerToken.get(tokenId);
      if (existing) {
        toUpdateIds.push(existing.id);
      } else {
        const labelItem = buildLabel()
          .plainText(spec.text)
          .position(pos)
          .attachedTo(token.id)
          .backgroundColor(spec.colors.bg)
          .fillColor(spec.colors.text)
          .fontSize(12)
          .padding(4)
          .cornerRadius(4)
          .metadata({ [BADGE_META_KEY]: { ownerTokenId: token.id } })
          .build();
        toAdd.push(labelItem);
      }
    }

    if (toUpdateIds.length > 0) {
      await OBR.scene.items.updateItems(toUpdateIds, items => {
        for (const item of items) {
          const ownerTokenId = item.metadata?.[BADGE_META_KEY]?.ownerTokenId;
          const spec = desiredByToken.get(ownerTokenId);
          const token = tokenMap.get(ownerTokenId);
          if (spec && item.text) {
            item.text.plainText = spec.text;
            item.text.style.fillColor = spec.colors.text;
          }
          if (spec && item.style) item.style.backgroundColor = spec.colors.bg;
          if (token) item.position = { x: token.position.x, y: token.position.y + 42 };
        }
      });
    }

    if (toAdd.length > 0) await OBR.scene.items.addItems(toAdd);
  } catch (err) {
    console.warn("SR3 badge sync skipped:", err);
  }
}

// --- OBR ROOM STATE SYNC ---
async function pushState() {
  if (OBR.isAvailable) {
    await OBR.room.setMetadata({ [META_KEY]: state });
    await syncTokenBadges();
  }
  render();
}

function addLog(text, type = "info") {
  state.logs.unshift({
    text,
    type,
    ts: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
  });
  if (state.logs.length > 40) state.logs.pop();
}

// --- FACTORY & SELECTION HELPERS ---
function createDefaultActor(name, tokenId = "", ownerPlayerId = "") {
  return {
    id: crypto.randomUUID(),
    tokenId,
    ownerPlayerId,
    name: name || "Runner/Opfor",
    reaction: 5,
    initDice: 1,
    body: 4,
    willpower: 4,
    mpcp: 0,
    combatPool: 5,
    poolRem: 5,
    controlPool: 0,
    ctrlRem: 0,
    vcr: 0,
    ballistic: 5,
    impact: 3,
    stun: 0,
    phys: 0,
    currentInit: 0,
    enhancements: [],
    actions: createDefaultActions()
  };
}

function createDefaultVehicle(name, tokenId = "", ownerPlayerId = "") {
  return {
    id: crypto.randomUUID(),
    tokenId,
    ownerPlayerId,
    name: name || "Vehicle/Drone",
    handling: 4,
    body: 3,
    armor: 2,
    speed: 0,
    pilot: 2,
    driverId: "",
    mode: "MANUAL",
    damage: 0,
    currentInit: 0,
    actions: createDefaultActions()
  };
}

function applyEnhancementToActor() {
  const actorId = document.getElementById("enh-target").value;
  const key = document.getElementById("enh-preset").value;
  const actor = state.actors.find(a => a.id === actorId);
  const template = ENHANCEMENT_PRESETS[key];
  if (!actor || !template || !canEditEntity(actor)) return;

  actor.enhancements = getActorEnhancements(actor);
  actor.enhancements.push({
    id: crypto.randomUUID(),
    key,
    name: template.name,
    category: template.category,
    tnMod: template.tnMod,
    reacMod: template.reacMod,
    initDiceMod: template.initDiceMod,
    bodyMod: template.bodyMod,
    ballisticMod: template.ballisticMod,
    impactMod: template.impactMod,
    poolMod: template.poolMod
  });

  if (template.stunHeal > 0) actor.stun = Math.max(0, actor.stun - template.stunHeal);
  if (template.poolMod > 0) actor.poolRem = Math.min(getEffectiveActorStats(actor).combatPool, actor.poolRem + template.poolMod);

  addLog(`Applied ${template.category} "${template.name}" to ${actor.name}${template.stunHeal > 0 ? ` (-${template.stunHeal} Stun)` : ""}.`);
  pushState();
}

async function resolveSelectedTokenForKind(kind) {
  if (!OBR.isAvailable) return null;
  const selection = await OBR.player.getSelection();
  if (!selection || selection.length === 0) return null;

  const items = await OBR.scene.items.getItems(selection);
  const matching = items.filter(item => kind === "vehicle" ? item.layer === "PROP" : item.layer !== "PROP");
  if (matching.length !== 1) return null;

  const token = matching[0];
  return {
    tokenId: token.id,
    tokenName: token.text?.plainText || token.name || "",
    ownerPlayerId: token.createdUserId && token.createdUserId !== myPlayerId ? token.createdUserId : ""
  };
}

async function spawnPreset(presetValue) {
  if (!isGM() && state.gmLocked) return;
  const [kind, key] = String(presetValue || "").split(":");

  if (kind === "actor" && ACTOR_PRESETS[key]) {
    const preset = ACTOR_PRESETS[key];
    const bound = await resolveSelectedTokenForKind("actor");
    const actor = {
      ...createDefaultActor(preset.name, bound?.tokenId || "", bound?.ownerPlayerId || ""),
      ...preset,
      tokenId: bound?.tokenId || "",
      ownerPlayerId: bound?.ownerPlayerId || ""
    };
    state.actors.push(actor);
    addLog(`Deployed preset: ${actor.name}${bound?.tokenId ? " (bound to token)" : ""}.`);
    await pushState();
    openConfigModal("actor", actor.id);
    return;
  }

  if (kind === "vehicle" && VEHICLE_PRESETS[key]) {
    const preset = VEHICLE_PRESETS[key];
    const bound = await resolveSelectedTokenForKind("vehicle");
    const veh = {
      ...createDefaultVehicle(preset.name, bound?.tokenId || "", bound?.ownerPlayerId || ""),
      ...preset,
      tokenId: bound?.tokenId || "",
      ownerPlayerId: bound?.ownerPlayerId || ""
    };
    state.vehicles.push(veh);
    addLog(`Deployed vehicle preset: ${veh.name}${bound?.tokenId ? " (bound to token)" : ""}.`);
    await pushState();
    openConfigModal("vehicle", veh.id);
  }
}

// --- CONTEXT MENU REGISTRATION ---
async function syncContextMenus() {
  if (!OBR.isAvailable) return;

  if (!contextMenuEnabled) {
    await OBR.contextMenu.remove(CTX_CONFIG_ID);
    await OBR.contextMenu.remove(CTX_REMOVE_ID);
    return;
  }

  const iconUrl = new URL("./icon.svg", window.location.href).href;

  await OBR.contextMenu.create({
    id: CTX_CONFIG_ID,
    icons: [
      { icon: iconUrl, label: "SR3: Add / Configure", filter: { every: [{ key: "layer", value: "CHARACTER", operator: "==" }], max: 1 } },
      { icon: iconUrl, label: "SR3: Add / Configure Vehicle", filter: { every: [{ key: "layer", value: "PROP", operator: "==" }], max: 1 } }
    ],
    async onClick(context) {
      const item = context.items[0];
      if (!item) return;

      const isProp = item.layer === "PROP";
      const tokenName = item.text?.plainText || item.name || (isProp ? "Vehicle/Drone" : "Runner/NPC");
      const defaultOwner = item.createdUserId && item.createdUserId !== myPlayerId ? item.createdUserId : "";

      if (isProp) {
        let veh = state.vehicles.find(v => v.tokenId === item.id);
        if (!veh) {
          if (!isGM() && state.gmLocked) return;
          veh = createDefaultVehicle(tokenName, item.id, defaultOwner);
          state.vehicles.push(veh);
          addLog(`Added Prop token "${veh.name}" to Vehicles.`);
          await pushState();
        }
        if (canEditEntity(veh)) {
          await OBR.action.open();
          openConfigModal("vehicle", veh.id);
        }
      } else {
        let actor = state.actors.find(a => a.tokenId === item.id);
        if (!actor) {
          if (!isGM() && state.gmLocked) return;
          actor = createDefaultActor(tokenName, item.id, defaultOwner);
          state.actors.push(actor);
          addLog(`Added Character token "${actor.name}" to Personnel.`);
          await pushState();
        }
        if (canEditEntity(actor)) {
          await OBR.action.open();
          openConfigModal("actor", actor.id);
        }
      }
    }
  });

  await OBR.contextMenu.create({
    id: CTX_REMOVE_ID,
    icons: [
      {
        icon: iconUrl,
        label: "SR3: Remove from Deck",
        filter: { some: [{ key: "layer", value: "CHARACTER", operator: "==" }, { key: "layer", value: "PROP", operator: "==" }] }
      }
    ],
    async onClick(context) {
      if (!isGM() && state.gmLocked) return;
      const ids = new Set(context.items.map(i => i.id));
      const before = state.actors.length + state.vehicles.length;
      state.actors = state.actors.filter(a => !ids.has(a.tokenId));
      state.vehicles = state.vehicles.filter(v => !ids.has(v.tokenId));
      const removed = before - (state.actors.length + state.vehicles.length);
      if (removed > 0) {
        addLog(`Removed ${removed} token(s) from SR3 Deck.`);
        await pushState();
      }
    }
  });
}

// --- INITIATIVE & PASS ENGINE ---
function rollAllInitiative() {
  if (!isGM() && state.gmLocked) return;
  state.turn = 1;
  state.pass = 1;
  resetPassActions();

  state.actors.forEach(actor => {
    const eff = getEffectiveActorStats(actor);
    let reac = eff.reaction;
    let dice = eff.initDice;
    const driven = state.vehicles.find(v => v.driverId === actor.id && v.mode === "VCR");
    if (driven && actor.vcr > 0) {
      reac += actor.vcr * 2;
      dice += actor.vcr;
    }
    const pen = getActorPenalty(actor).init;
    actor.currentInit = Math.max(0, reac + rollStandardD6(dice) - pen);
  });

  state.vehicles.forEach(veh => {
    if (veh.mode === "PILOT") {
      const pen = getWoundPenalty(veh.damage).init;
      veh.currentInit = Math.max(0, veh.pilot + rollStandardD6(1) - pen);
    } else {
      const driver = state.actors.find(a => a.id === veh.driverId);
      veh.currentInit = driver ? driver.currentInit : 0;
    }
  });

  addLog("Turn 1 Initiative rolled.");
  pushState();
}

function nextPass() {
  if (!isGM() && state.gmLocked) return;
  state.pass += 1;
  resetPassActions();
  state.actors.forEach(a => { a.currentInit = Math.max(0, a.currentInit - 10); });
  state.vehicles.forEach(v => { v.currentInit = Math.max(0, v.currentInit - 10); });
  const stillActing = state.actors.some(a => a.currentInit > 0) || state.vehicles.some(v => v.currentInit > 0);
  addLog(
    `Initiative Pass ${state.pass} (-10 Init). ${stillActing ? "Active combatants remain." : "All passes done — advance to Next Turn."}`,
    stillActing ? "info" : "warn"
  );
  pushState();
}

function nextTurn() {
  if (!isGM() && state.gmLocked) return;
  const nextTurnNum = state.turn + 1;
  state.actors.forEach(a => {
    const eff = getEffectiveActorStats(a);
    a.poolRem = eff.combatPool;
    a.ctrlRem = a.controlPool;
  });
  rollAllInitiative();
  state.turn = nextTurnNum;
  addLog(`Combat Turn ${state.turn} started. Pools refreshed.`);
  pushState();
}

// --- TOKEN IMPORT ---
async function importSelectedTokens() {
  if (!OBR.isAvailable || (!isGM() && state.gmLocked)) return;
  const selection = await OBR.player.getSelection();
  if (!selection || selection.length === 0) {
    addLog("Select one or more Character or Prop tokens on the map first.", "warn");
    render();
    return;
  }
  const items = await OBR.scene.items.getItems(selection);
  let addedActors = 0;
  let addedVehicles = 0;

  items.forEach(item => {
    const exists = state.actors.some(a => a.tokenId === item.id) || state.vehicles.some(v => v.tokenId === item.id);
    if (exists) return;

    const tokenName = item.text?.plainText || item.name || (item.layer === "PROP" ? "Vehicle/Drone" : "Runner/NPC");
    const defaultOwner = item.createdUserId && item.createdUserId !== myPlayerId ? item.createdUserId : "";

    if (item.layer === "PROP") {
      state.vehicles.push(createDefaultVehicle(tokenName, item.id, defaultOwner));
      addedVehicles++;
    } else {
      state.actors.push(createDefaultActor(tokenName, item.id, defaultOwner));
      addedActors++;
    }
  });

  addLog(`Imported ${addedActors} Runner(s)/NPC(s) and ${addedVehicles} Vehicle(s)/Drone(s).`);
  pushState();
}

// --- RESOLVERS ---
function handleRuleOfSix() {
  const base = parseInt(document.getElementById("r6-base").value, 10) || 1;
  const pool = parseInt(document.getElementById("r6-pool").value, 10) || 0;
  const tn = parseInt(document.getElementById("r6-tn").value, 10) || 4;
  const label = document.getElementById("r6-label").value || "Test";

  const rolls = rollExplodingD6(base + pool);
  const successes = rolls.filter(r => r >= tn).length;
  const ones = rolls.filter(r => r === 1).length;
  const botch = successes === 0 && ones > rolls.length / 2;

  addLog(
    `[${label}] Rolled ${base + pool}d6 vs TN ${tn}: [${rolls.join(", ")}] → <strong>${successes} Success(es)</strong>${botch ? " (BOTCH!)" : ""}`,
    botch ? "danger" : (successes > 0 ? "info" : "warn")
  );
  pushState();
}

function handleFirefight() {
  const atkId = document.getElementById("ff-attacker").value;
  const defId = document.getElementById("ff-defender").value;
  const atkDice = parseInt(document.getElementById("ff-atk-dice").value, 10) || 1;
  const baseTn = parseInt(document.getElementById("ff-atk-tn").value, 10) || 4;
  const defDice = parseInt(document.getElementById("ff-def-dice").value, 10) || 0;
  const dmgStr = document.getElementById("ff-dmg").value;

  const attacker = state.actors.find(a => a.id === atkId);
  const defender = state.actors.find(a => a.id === defId);
  if (!attacker || !defender) return;

  if (!canEditEntity(attacker) && !canEditEntity(defender)) {
    addLog("GM Lock active: You can only resolve firefights involving your assigned characters.", "warn");
    render();
    return;
  }

  const defEff = getEffectiveActorStats(defender);
  const atkPen = getActorPenalty(attacker).tn;
  const finalTn = Math.max(2, baseTn + atkPen);
  const atkRolls = rollExplodingD6(atkDice);
  const atkSucc = atkRolls.filter(r => r >= finalTn).length;

  const defRolls = defDice > 0 ? rollExplodingD6(defDice) : [];
  const defSucc = defRolls.filter(r => r >= 4).length;
  const netHits = atkSucc - defSucc;

  if (netHits <= 0) {
    addLog(`Firefight: ${attacker.name} missed ${defender.name} (Atk ${atkSucc} vs Dodge ${defSucc} at TN ${finalTn}).`);
    pushState();
    return;
  }

  const dmg = parseDamageCode(dmgStr);
  const stagedLevel = dmg.level + Math.floor(netHits / 2);
  const resistTn = Math.max(2, dmg.power - defEff.ballistic);
  const resistRolls = rollExplodingD6(defEff.body);
  const resistSucc = resistRolls.filter(r => r >= resistTn).length;
  const finalLevel = stagedLevel - Math.floor(resistSucc / 2);
  const boxes = levelToBoxes(finalLevel);

  defender.phys = Math.min(10, defender.phys + boxes);
  addLog(
    `Firefight HIT: ${attacker.name} → ${defender.name} (${netHits} net hits). Body ${defEff.body} resisted vs TN ${resistTn} (${resistSucc} succ) → <strong>${boxes} Physical boxes</strong>!`,
    boxes > 0 ? "danger" : "info"
  );
  pushState();
}

function handleMatrixAttack() {
  const atkId = document.getElementById("mx-attacker").value;
  const defId = document.getElementById("mx-defender").value;
  const atkDice = parseInt(document.getElementById("mx-atk-dice").value, 10) || 1;
  const baseTn = parseInt(document.getElementById("mx-atk-tn").value, 10) || 4;
  const defDice = parseInt(document.getElementById("mx-def-dice").value, 10) || 0;
  const dmgCode = document.getElementById("mx-dmg").value;
  const track = document.getElementById("mx-track").value;
  const feedback = document.getElementById("mx-feedback").value;

  const attacker = state.actors.find(a => a.id === atkId);
  const defender = state.actors.find(a => a.id === defId);
  if (!attacker || !defender) return;

  if (!canEditEntity(attacker) && !canEditEntity(defender)) {
    addLog("GM Lock active: You can only resolve Matrix actions involving your assigned characters.", "warn");
    render();
    return;
  }

  const atkPen = getActorPenalty(attacker).tn;
  const finalTn = Math.max(2, baseTn + atkPen);
  const atkRolls = rollExplodingD6(atkDice);
  const atkSucc = atkRolls.filter(r => r >= finalTn).length;

  const defRolls = defDice > 0 ? rollExplodingD6(defDice) : [];
  const defSucc = defRolls.filter(r => r >= 4).length;
  const netHits = atkSucc - defSucc;

  if (netHits <= 0) {
    addLog(`Matrix Attack: ${attacker.name} missed ${defender.name} (Atk ${atkSucc} vs Def ${defSucc} at TN ${finalTn}).`);
    pushState();
    return;
  }

  const dmg = parseDamageCode(dmgCode);
  const stagedLevel = dmg.level + Math.floor(netHits / 2);
  const defRating = Math.max(1, defender.mpcp || defender.willpower || 4);
  const resistTn = Math.max(2, dmg.power - defRating);
  const resistRolls = rollExplodingD6(defRating);
  const resistSucc = resistRolls.filter(r => r >= resistTn).length;
  const finalLevel = stagedLevel - Math.floor(resistSucc / 2);
  const boxes = levelToBoxes(finalLevel);

  if (track === "phys") defender.phys = Math.min(10, defender.phys + boxes);
  else defender.stun = Math.min(10, defender.stun + boxes);

  let fbMsg = "";
  if (feedback === "black_stun") {
    attacker.stun = Math.min(10, attacker.stun + 3);
    fbMsg = ` Black IC feedback hits ${attacker.name} for 3 Stun!`;
  } else if (feedback === "black_phys") {
    attacker.phys = Math.min(10, attacker.phys + 3);
    fbMsg = ` Black IC lethal feedback hits ${attacker.name} for 3 Physical!`;
  }

  addLog(
    `Matrix HIT: ${attacker.name} → ${defender.name} (${netHits} net hits) → <strong>${boxes} ${track === "phys" ? "Physical" : "Stun"} boxes</strong>!${fbMsg}`,
    boxes > 0 || fbMsg ? "danger" : "info"
  );
  pushState();
}

function handleDrugAddictionTest() {
  const targetId = document.getElementById("drug-target").value;
  const substance = (document.getElementById("drug-name").value || "Substance").trim();
  const tn = Math.max(2, parseInt(document.getElementById("drug-tn").value, 10) || 4);
  const code = document.getElementById("drug-code").value || "6M";

  const actor = state.actors.find(a => a.id === targetId);
  if (!actor || !canEditEntity(actor)) return;

  const eff = getEffectiveActorStats(actor);
  const diceCount = Math.max(1, eff.body + (actor.willpower ?? 4));
  const rolls = rollExplodingD6(diceCount);
  const succ = rolls.filter(r => r >= tn).length;

  const toxin = parseDamageCode(code);
  const finalLevel = toxin.level - Math.floor(succ / 2);
  const boxes = levelToBoxes(finalLevel);
  if (boxes > 0) actor.stun = Math.min(10, actor.stun + boxes);

  const addictionFlag = succ === 0 ? " <strong>ADDICTION / OVERDOSE CHECK!</strong>" : "";
  addLog(
    `Drug/Toxin (${substance}) on ${actor.name}: ${diceCount}d6 vs TN ${tn} → ${succ} succ${boxes > 0 ? `, <strong>+${boxes} Stun</strong>` : ""}.${addictionFlag}`,
    succ === 0 || boxes > 0 ? "danger" : "info"
  );
  pushState();
}

function handleAstralCombat() {
  const atkId = document.getElementById("as-attacker").value;
  const defId = document.getElementById("as-defender").value;
  const atkDice = parseInt(document.getElementById("as-atk-dice").value, 10) || 1;
  const baseTn = parseInt(document.getElementById("as-atk-tn").value, 10) || 4;
  const defDice = parseInt(document.getElementById("as-def-dice").value, 10) || 0;
  const dmgCode = document.getElementById("as-dmg").value;
  const track = document.getElementById("as-track").value;
  const plane = document.getElementById("as-plane").value;

  const attacker = state.actors.find(a => a.id === atkId);
  const defender = state.actors.find(a => a.id === defId);
  if (!attacker || !defender) return;

  if (!canEditEntity(attacker) && !canEditEntity(defender)) {
    addLog("GM Lock active: You can only resolve Astral actions involving your assigned characters.", "warn");
    render();
    return;
  }

  const atkPen = getActorPenalty(attacker).tn;
  const finalTn = Math.max(2, baseTn + atkPen);
  const atkRolls = rollExplodingD6(atkDice);
  const atkSucc = atkRolls.filter(r => r >= finalTn).length;

  const defRolls = defDice > 0 ? rollExplodingD6(defDice) : [];
  const defSucc = defRolls.filter(r => r >= 4).length;
  const netHits = atkSucc - defSucc;

  if (netHits <= 0) {
    addLog(`Astral Combat: ${attacker.name} missed ${defender.name} on ${plane.toUpperCase()} plane.`);
    pushState();
    return;
  }

  const dmg = parseDamageCode(dmgCode);
  const stagedLevel = dmg.level + Math.floor(netHits / 2);
  const defWil = Math.max(1, defender.willpower || 4);
  const resistTn = Math.max(2, dmg.power - defWil);
  const resistRolls = rollExplodingD6(defWil);
  const resistSucc = resistRolls.filter(r => r >= resistTn).length;
  const finalLevel = stagedLevel - Math.floor(resistSucc / 2);
  const boxes = levelToBoxes(finalLevel);

  if (track === "phys") defender.phys = Math.min(10, defender.phys + boxes);
  else defender.stun = Math.min(10, defender.stun + boxes);

  addLog(
    `Astral HIT [${plane.toUpperCase()}]: ${attacker.name} → ${defender.name} (${netHits} net hits) → <strong>${boxes} ${track === "phys" ? "Physical" : "Stun"} boxes</strong>!`,
    boxes > 0 ? "danger" : "info"
  );
  pushState();
}

function handleSpellDrainTest() {
  const casterId = document.getElementById("drain-caster").value;
  const tn = Math.max(2, parseInt(document.getElementById("drain-tn").value, 10) || 4);
  const code = document.getElementById("drain-code").value || "6M";
  const track = document.getElementById("drain-track").value;

  const caster = state.actors.find(a => a.id === casterId);
  if (!caster || !canEditEntity(caster)) return;

  const wil = Math.max(1, caster.willpower ?? 4);
  const rolls = rollExplodingD6(wil);
  const succ = rolls.filter(r => r >= tn).length;

  const drain = parseDamageCode(code);
  const finalLevel = drain.level - Math.floor(succ / 2);
  const boxes = levelToBoxes(finalLevel);

  if (boxes > 0) {
    if (track === "phys") caster.phys = Math.min(10, caster.phys + boxes);
    else caster.stun = Math.min(10, caster.stun + boxes);
  }

  addLog(
    `Spell Drain (${caster.name}): ${wil}d6 vs TN ${tn} → ${succ} succ on ${code} → <strong>${boxes} ${track === "phys" ? "Physical" : "Stun"} drain</strong>!`,
    boxes > 0 ? "danger" : "info"
  );
  pushState();
}

function triggerCrashTest(vehicle) {
  const baseDmg = Math.max(1, Math.floor(vehicle.speed / 10));
  const resistTn = Math.max(2, baseDmg - vehicle.armor);
  const resistRolls = rollExplodingD6(vehicle.body);
  const succ = resistRolls.filter(r => r >= resistTn).length;
  const finalLevel = 3 - Math.floor(succ / 2);
  const boxes = levelToBoxes(finalLevel);
  vehicle.damage = Math.min(10, vehicle.damage + boxes);

  let dumpMsg = "";
  if (vehicle.damage >= 10 && vehicle.mode === "VCR" && vehicle.driverId) {
    const rigger = state.actors.find(a => a.id === vehicle.driverId);
    if (rigger) {
      rigger.stun = Math.min(10, rigger.stun + 6);
      dumpMsg = ` DUMP-SHOCK! ${rigger.name} takes 6 Stun boxes!`;
    }
  }

  addLog(
    `CRASH TEST (${vehicle.name} at Speed ${vehicle.speed}): → <strong>${boxes} Vehicle Damage!</strong>${dumpMsg}`,
    "danger"
  );
}

function handleHandlingTest() {
  const vehId = document.getElementById("rg-vehicle").value;
  const maneuver = parseInt(document.getElementById("rg-maneuver").value, 10) || 0;
  const skill = parseInt(document.getElementById("rg-skill").value, 10) || 1;
  const pool = parseInt(document.getElementById("rg-pool").value, 10) || 0;

  const veh = state.vehicles.find(v => v.id === vehId);
  if (!veh) return;
  if (!canEditEntity(veh)) {
    addLog("GM Lock active: You do not own this vehicle.", "warn");
    render();
    return;
  }

  const driver = state.actors.find(a => a.id === veh.driverId);
  const vcrBonus = (driver && veh.mode === "VCR") ? driver.vcr : 0;
  const speedMod = Math.floor(veh.speed / 30);
  const vehPen = getWoundPenalty(veh.damage).tn;
  const drvPen = driver ? getActorPenalty(driver).tn : 0;

  const handlingTn = Math.max(2, veh.handling + state.terrain + state.weather + speedMod + vehPen + drvPen + maneuver - vcrBonus);
  const rolls = rollExplodingD6(skill + pool);
  const succ = rolls.filter(r => r >= handlingTn).length;

  if (succ >= 1) {
    addLog(`Handling PASS (${veh.name}) vs TN ${handlingTn} → ${succ} success(es).`);
  } else {
    addLog(`Handling FAILED (${veh.name}) vs TN ${handlingTn}! Triggering Crash Test...`, "warn");
    triggerCrashTest(veh);
  }
  pushState();
}

function handleAntiVehicle() {
  const vehId = document.getElementById("av-target").value;
  const netHits = parseInt(document.getElementById("av-hits").value, 10) || 1;
  const code = document.getElementById("av-code").value;
  const type = document.getElementById("av-type").value;

  const veh = state.vehicles.find(v => v.id === vehId);
  if (!veh) return;
  if (!isGM() && state.gmLocked && !canEditEntity(veh)) {
    addLog("GM Lock active: Only the GM or vehicle owner can apply structural impacts.", "warn");
    render();
    return;
  }

  const dmg = parseDamageCode(code);
  if (type === "small" && dmg.power <= veh.armor) {
    addLog(`Anti-Vehicle: Small arms (${code}) bounced off ${veh.name}'s Armor (${veh.armor})!`);
    pushState();
    return;
  }

  const effectiveArmor = type === "av" ? Math.floor(veh.armor / 2) : veh.armor;
  const stagedLevel = dmg.level + Math.floor(netHits / 2);
  const resistTn = Math.max(2, dmg.power - effectiveArmor);
  const rolls = rollExplodingD6(veh.body);
  const succ = rolls.filter(r => r >= resistTn).length;
  const finalLevel = stagedLevel - Math.floor(succ / 2);
  const boxes = levelToBoxes(finalLevel);

  veh.damage = Math.min(10, veh.damage + boxes);
  addLog(
    `Vehicle Impact on ${veh.name}: ${code} (${netHits} net hits) → <strong>${boxes} Chassis Boxes!</strong>`,
    boxes > 0 ? "danger" : "info"
  );
  pushState();
}

// --- CONFIGURATION MODAL ---
function updateModalTokenStatus(tokenId) {
  const statusEl = document.getElementById("cfg-token-status");
  const unlinkBtn = document.getElementById("btn-unlink-token");
  if (tokenId) {
    statusEl.textContent = `Linked (${tokenId.slice(0, 8)}…)`;
    statusEl.style.color = "var(--green)";
    unlinkBtn.disabled = false;
  } else {
    statusEl.textContent = "Unlinked";
    statusEl.style.color = "var(--muted)";
    unlinkBtn.disabled = true;
  }
}

function openConfigModal(kind, id) {
  const entity = kind === "actor"
    ? state.actors.find(a => a.id === id)
    : state.vehicles.find(v => v.id === id);

  if (!entity || !canEditEntity(entity)) return;

  document.getElementById("cfg-id").value = id;
  document.getElementById("cfg-kind").value = kind;
  document.getElementById("modal-title").textContent = kind === "actor" ? "CONFIGURE RUNNER / NPC" : "CONFIGURE VEHICLE / DRONE";
  document.getElementById("cfg-name").value = entity.name;

  updateModalTokenStatus(entity.tokenId);
  document.getElementById("btn-rebind-token").disabled = !isGM() && state.gmLocked;
  if (!isGM() && state.gmLocked) document.getElementById("btn-unlink-token").disabled = true;

  const ownerSelect = document.getElementById("cfg-owner");
  ownerSelect.innerHTML = `<option value="">-- GM Only / Unassigned --</option>` +
    partyPlayers.map(p => `<option value="${p.id}" ${entity.ownerPlayerId === p.id ? "selected" : ""}>${p.name} (${p.role})</option>`).join("");
  ownerSelect.disabled = !isGM();
  document.getElementById("btn-delete-entity").disabled = !isGM() && state.gmLocked;

  if (kind === "actor") {
    document.getElementById("cfg-actor-fields").classList.remove("hidden");
    document.getElementById("cfg-vehicle-fields").classList.add("hidden");
    document.getElementById("cfg-reaction").value = entity.reaction;
    document.getElementById("cfg-initDice").value = entity.initDice;
    document.getElementById("cfg-body").value = entity.body;
    document.getElementById("cfg-willpower").value = entity.willpower ?? 4;
    document.getElementById("cfg-mpcp").value = entity.mpcp ?? 0;
    document.getElementById("cfg-vcr").value = entity.vcr;
    document.getElementById("cfg-ballistic").value = entity.ballistic;
    document.getElementById("cfg-impact").value = entity.impact;
    document.getElementById("cfg-combatPool").value = entity.combatPool;
    document.getElementById("cfg-controlPool").value = entity.controlPool;
  } else {
    document.getElementById("cfg-actor-fields").classList.add("hidden");
    document.getElementById("cfg-vehicle-fields").classList.remove("hidden");
    document.getElementById("cfg-handling").value = entity.handling;
    document.getElementById("cfg-vehBody").value = entity.body;
    document.getElementById("cfg-vehArmor").value = entity.armor;
    document.getElementById("cfg-speed").value = entity.speed;
    document.getElementById("cfg-pilot").value = entity.pilot;
    document.getElementById("cfg-mode").value = entity.mode;
  }

  document.getElementById("config-modal").classList.remove("hidden");
}

function closeConfigModal() {
  document.getElementById("config-modal").classList.add("hidden");
}

async function rebindEntityToSelectedToken() {
  if (!OBR.isAvailable || (!isGM() && state.gmLocked)) return;
  const id = document.getElementById("cfg-id").value;
  const kind = document.getElementById("cfg-kind").value;
  const entity = kind === "actor" ? state.actors.find(a => a.id === id) : state.vehicles.find(v => v.id === id);
  if (!entity || !canEditEntity(entity)) return;

  const bound = await resolveSelectedTokenForKind(kind);
  if (!bound) {
    addLog(`Rebind failed: Select exactly one ${kind === "vehicle" ? "Prop" : "Character"} token first.`, "warn");
    render();
    return;
  }

  state.actors.forEach(a => { if (a.id !== entity.id && a.tokenId === bound.tokenId) a.tokenId = ""; });
  state.vehicles.forEach(v => { if (v.id !== entity.id && v.tokenId === bound.tokenId) v.tokenId = ""; });
  entity.tokenId = bound.tokenId;
  updateModalTokenStatus(entity.tokenId);
  addLog(`Rebound "${entity.name}" to token.`);
  await pushState();
}

async function unlinkEntityToken() {
  if (!isGM() && state.gmLocked) return;
  const id = document.getElementById("cfg-id").value;
  const kind = document.getElementById("cfg-kind").value;
  const entity = kind === "actor" ? state.actors.find(a => a.id === id) : state.vehicles.find(v => v.id === id);
  if (!entity || !canEditEntity(entity) || !entity.tokenId) return;

  entity.tokenId = "";
  updateModalTokenStatus("");
  addLog(`Unlinked token from "${entity.name}".`);
  await pushState();
}

document.getElementById("btn-rebind-token").addEventListener("click", rebindEntityToSelectedToken);
document.getElementById("btn-unlink-token").addEventListener("click", unlinkEntityToken);

document.getElementById("config-form").addEventListener("submit", e => {
  e.preventDefault();
  const id = document.getElementById("cfg-id").value;
  const kind = document.getElementById("cfg-kind").value;
  const entity = kind === "actor" ? state.actors.find(a => a.id === id) : state.vehicles.find(v => v.id === id);
  if (!entity || !canEditEntity(entity)) return;

  entity.name = document.getElementById("cfg-name").value.trim() || entity.name;
  if (isGM()) entity.ownerPlayerId = document.getElementById("cfg-owner").value;

  if (kind === "actor") {
    entity.reaction = parseInt(document.getElementById("cfg-reaction").value, 10) || 1;
    entity.initDice = parseInt(document.getElementById("cfg-initDice").value, 10) || 1;
    entity.body = parseInt(document.getElementById("cfg-body").value, 10) || 1;
    entity.willpower = parseInt(document.getElementById("cfg-willpower").value, 10) || 1;
    entity.mpcp = parseInt(document.getElementById("cfg-mpcp").value, 10) || 0;
    entity.vcr = parseInt(document.getElementById("cfg-vcr").value, 10) || 0;
    entity.ballistic = parseInt(document.getElementById("cfg-ballistic").value, 10) || 0;
    entity.impact = parseInt(document.getElementById("cfg-impact").value, 10) || 0;
    entity.combatPool = parseInt(document.getElementById("cfg-combatPool").value, 10) || 0;
    entity.poolRem = Math.min(entity.poolRem, getEffectiveActorStats(entity).combatPool);
    entity.controlPool = parseInt(document.getElementById("cfg-controlPool").value, 10) || 0;
    entity.ctrlRem = Math.min(entity.ctrlRem, entity.controlPool);
  } else {
    entity.handling = parseInt(document.getElementById("cfg-handling").value, 10) || 1;
    entity.body = parseInt(document.getElementById("cfg-vehBody").value, 10) || 1;
    entity.armor = parseInt(document.getElementById("cfg-vehArmor").value, 10) || 0;
    entity.speed = parseInt(document.getElementById("cfg-speed").value, 10) || 0;
    entity.pilot = parseInt(document.getElementById("cfg-pilot").value, 10) || 0;
    entity.mode = document.getElementById("cfg-mode").value;
  }

  addLog(`Updated ${entity.name}.`);
  closeConfigModal();
  pushState();
});

document.getElementById("btn-delete-entity").addEventListener("click", () => {
  if (!isGM() && state.gmLocked) return;
  const id = document.getElementById("cfg-id").value;
  const kind = document.getElementById("cfg-kind").value;
  if (kind === "actor") state.actors = state.actors.filter(a => a.id !== id);
  else state.vehicles = state.vehicles.filter(v => v.id !== id);
  closeConfigModal();
  pushState();
});

document.getElementById("btn-close-modal").addEventListener("click", closeConfigModal);

// --- CARD RENDERERS ---
function renderActorCard(actor, { allowRemove = false } = {}) {
  const eff = getEffectiveActorStats(actor);
  const pen = getActorPenalty(actor);
  const inc = actor.phys >= 10 || actor.stun >= 10;
  const editable = canEditEntity(actor);
  const ownerLabel = getPlayerName(actor.ownerPlayerId);
  const enhs = getActorEnhancements(actor);

  const enhChips = enhs.map(e => `
    <span class="owner-tag" title="${e.category}: ${e.name}">
      ${e.name}${editable ? ` <button type="button" class="btn-link" onclick="window.removeEnhancement('${actor.id}', '${e.id}')">×</button>` : ""}
    </span>
  `).join("");

  return `
    <div class="card ${actor.currentInit > 0 && !inc ? "active-pass" : ""} ${inc ? "incapacitated" : ""} ${isOwnedByMe(actor) ? "owned-by-me" : ""}">
      <div class="card-top">
        <div class="card-title">
          <span class="init-badge">${actor.currentInit}</span>
          <span>${actor.name}</span>
          ${ownerLabel ? `<span class="owner-tag">${ownerLabel}</span>` : ""}
          ${pen.tn > 0 ? `<span class="penalty-tag">${pen.label}</span>` : ""}
        </div>
        <div class="card-actions">
          ${actor.tokenId ? `<button class="btn-link" title="Focus Token" onclick="window.focusToken('${actor.tokenId}', '${actor.name.replace(/'/g, "\\'")}')">⌖</button>` : ""}
          ${editable ? `<button class="btn-link" title="Configure" onclick="window.openConfig('actor', '${actor.id}')">⚙</button>` : ""}
          ${allowRemove ? `<button class="btn-link" title="Remove" onclick="window.removeActor('${actor.id}')">✕</button>` : ""}
        </div>
      </div>
      <div class="stats-row">
        <span>Reac: <strong>${eff.reaction}+${eff.initDice}d6</strong></span>
        <span>Body: <strong>${eff.body}</strong></span>
        <span>WIL: <strong>${actor.willpower ?? 4}</strong></span>
        ${(actor.mpcp ?? 0) > 0 ? `<span>MPCP: <strong>${actor.mpcp}</strong></span>` : ""}
        <span>Armor: <strong>${eff.ballistic}/${eff.impact}</strong></span>
        <span>Pool: <strong>${actor.poolRem}/${eff.combatPool}</strong></span>
        ${actor.vcr > 0 ? `<span>VCR: <strong>R${actor.vcr}</strong></span>` : ""}
      </div>
      ${enhs.length > 0 ? `<div class="stats-row" style="flex-wrap:wrap; gap:4px;">${enhChips}</div>` : ""}
      <div class="monitor-row">
        <span class="monitor-label">STUN</span>
        <div class="boxes">${renderBoxes(actor.id, "stun", actor.stun, "filled-stun", editable)}</div>
      </div>
      <div class="monitor-row">
        <span class="monitor-label">PHYS</span>
        <div class="boxes">${renderBoxes(actor.id, "phys", actor.phys, "filled-phys", editable)}</div>
      </div>
    </div>
  `;
}

function renderVehicleCard(veh, { allowRemove = false } = {}) {
  const pen = getWoundPenalty(veh.damage);
  const driver = state.actors.find(a => a.id === veh.driverId);
  const vcrBonus = (driver && veh.mode === "VCR") ? driver.vcr : 0;
  const liveHandling = Math.max(2, veh.handling + state.terrain + state.weather + Math.floor(veh.speed / 30) + pen.tn - vcrBonus);
  const editable = canEditEntity(veh);
  const ownerLabel = getPlayerName(veh.ownerPlayerId);

  return `
    <div class="card ${veh.damage >= 10 ? "incapacitated" : ""} ${isOwnedByMe(veh) ? "owned-by-me" : ""}">
      <div class="card-top">
        <div class="card-title">
          <span class="init-badge">${veh.currentInit}</span>
          <span>${veh.name}</span>
          ${ownerLabel ? `<span class="owner-tag">${ownerLabel}</span>` : ""}
          <span class="penalty-tag" style="color:var(--cyan);background:rgba(0,243,255,0.1)">HND TN ${liveHandling}</span>
        </div>
        <div class="card-actions">
          ${veh.tokenId ? `<button class="btn-link" title="Focus Token" onclick="window.focusToken('${veh.tokenId}', '${veh.name.replace(/'/g, "\\'")}')">⌖</button>` : ""}
          ${editable ? `<button class="btn-link" title="Configure" onclick="window.openConfig('vehicle', '${veh.id}')">⚙</button>` : ""}
          ${allowRemove ? `<button class="btn-link" title="Remove" onclick="window.removeVehicle('${veh.id}')">✕</button>` : ""}
        </div>
      </div>
      <div class="stats-row">
        <span>Hnd: <strong>${veh.handling}</strong></span>
        <span>Body: <strong>${veh.body}</strong></span>
        <span>Armor: <strong>${veh.armor}</strong></span>
        <span>Speed: <strong>${veh.speed}</strong>
          ${editable ? `<button class="btn-link" onclick="window.adjSpeed('${veh.id}', -15)">[-]</button>
          <button class="btn-link" onclick="window.adjSpeed('${veh.id}', 15)">[+]</button>` : ""}
        </span>
      </div>
      <div class="stats-row">
        <select ${!editable ? "disabled" : ""} onchange="window.assignDriver('${veh.id}', this.value)">
          <option value="">-- Autopilot / No Driver --</option>
          ${state.actors.map(a => `<option value="${a.id}" ${veh.driverId === a.id ? "selected" : ""}>${a.name}</option>`).join("")}
        </select>
        <select ${!editable ? "disabled" : ""} onchange="window.setVehMode('${veh.id}', this.value)">
          <option value="MANUAL" ${veh.mode === "MANUAL" ? "selected" : ""}>Manual</option>
          <option value="REMOTE" ${veh.mode === "REMOTE" ? "selected" : ""}>Remote</option>
          <option value="VCR" ${veh.mode === "VCR" ? "selected" : ""}>VCR Jumped-In</option>
          <option value="PILOT" ${veh.mode === "PILOT" ? "selected" : ""}>Pilot (${veh.pilot})</option>
        </select>
      </div>
      <div class="monitor-row">
        <span class="monitor-label">CHASSIS</span>
        <div class="boxes">${renderBoxes(veh.id, "veh", veh.damage, "filled-veh", editable)}</div>
      </div>
    </div>
  `;
}

function renderActionEconomyBoxes(entry) {
  const act = normalizeActions(entry.actions);
  const canToggle = entry.editable;
  const dis = !canToggle ? "disabled" : "";

  const boxStyle = "display:inline-flex; align-items:center; gap:2px; font-size:10px; padding:1px 4px; border:1px solid var(--border); border-radius:3px; background:rgba(0,0,0,0.25); cursor:pointer; user-select:none;";
  const inputStyle = "margin:0; width:12px; height:12px; cursor:pointer;";

  return `
    <div class="action-economy-row" style="display:flex; align-items:center; gap:4px; flex-wrap:wrap; margin-top:4px;">
      <label style="${boxStyle}" title="Free Action (1 per pass)">
        <input type="checkbox" style="${inputStyle}" ${act.free ? "checked" : ""} ${dis} onchange="window.toggleAction('${entry.kind}', '${entry.id}', 'free', this.checked)" />
        <span>F</span>
      </label>
      <label style="${boxStyle}" title="Simple Action 1">
        <input type="checkbox" style="${inputStyle}" ${act.s1 ? "checked" : ""} ${dis} onchange="window.toggleAction('${entry.kind}', '${entry.id}', 's1', this.checked)" />
        <span>S1</span>
      </label>
      <label style="${boxStyle}" title="Simple Action 2">
        <input type="checkbox" style="${inputStyle}" ${act.s2 ? "checked" : ""} ${dis} onchange="window.toggleAction('${entry.kind}', '${entry.id}', 's2', this.checked)" />
        <span>S2</span>
      </label>
      <label style="${boxStyle}" title="Complex Action (1 per pass)">
        <input type="checkbox" style="${inputStyle}" ${act.complex ? "checked" : ""} ${dis} onchange="window.toggleAction('${entry.kind}', '${entry.id}', 'complex', this.checked)" />
        <span>C</span>
      </label>
    </div>
  `;
}

// --- RENDER UI ---
function render() {
  document.getElementById("turn-num").textContent = state.turn;
  document.getElementById("pass-num").textContent = state.pass;
  document.getElementById("init-summary").textContent = `Turn ${state.turn} · Pass ${state.pass}`;
  document.getElementById("env-terrain").value = state.terrain;
  document.getElementById("env-weather").value = state.weather;

  const lockBtn = document.getElementById("btn-gm-lock");
  lockBtn.textContent = state.gmLocked ? "GM Lock: ON" : "GM Lock: OFF";
  lockBtn.classList.toggle("unlocked", !state.gmLocked);
  lockBtn.disabled = !isGM();

  const ctxBtn = document.getElementById("btn-ctx-toggle");
  ctxBtn.textContent = contextMenuEnabled ? "Ctx Menu: ON" : "Ctx Menu: OFF";

  const globalLocked = !isGM() && state.gmLocked;
  document.querySelectorAll(".gm-only-action, .gm-only-input").forEach(el => {
    el.disabled = globalLocked;
  });

  // 1. Initiative Ladder (visible to all so players know their place in order)
  const ladder = [
    ...state.actors.map(a => ({
      id: a.id,
      kind: "actor",
      roleLabel: "Runner/NPC",
      name: a.name,
      init: a.currentInit,
      inc: a.phys >= 10 || a.stun >= 10,
      mine: isOwnedByMe(a),
      editable: canEditEntity(a),
      owner: getPlayerName(a.ownerPlayerId),
      tokenId: a.tokenId,
      actions: a.actions
    })),
    ...state.vehicles.map(v => ({
      id: v.id,
      kind: "vehicle",
      roleLabel: "Vehicle",
      name: v.name,
      init: v.currentInit,
      inc: v.damage >= 10,
      mine: isOwnedByMe(v),
      editable: canEditEntity(v),
      owner: getPlayerName(v.ownerPlayerId),
      tokenId: v.tokenId,
      actions: v.actions
    }))
  ].sort((a, b) => b.init - a.init);

  document.getElementById("initiative-order-list").innerHTML = ladder.length > 0
    ? ladder.map((entry, idx) => `
      <div class="card compact-card ${entry.init > 0 && !entry.inc ? "active-pass" : ""} ${entry.inc ? "incapacitated" : ""} ${entry.mine ? "owned-by-me" : ""}">
        <div class="card-top">
          <div class="card-title">
            <span class="init-badge">${entry.init}</span>
            <span>#${idx + 1} ${entry.name}</span>
            <span class="owner-tag">${entry.roleLabel}</span>
            ${entry.owner ? `<span class="owner-tag">${entry.owner}</span>` : ""}
          </div>
          <div class="card-actions">
            ${entry.tokenId ? `<button class="btn-link" title="Focus Token" onclick="window.focusToken('${entry.tokenId}', '${entry.name.replace(/'/g, "\\'")}')">⌖</button>` : ""}
          </div>
        </div>
        ${renderActionEconomyBoxes(entry)}
      </div>
    `).join("")
    : `<div class="log-entry">No combatants in initiative order.</div>`;

  // 2. Owned / Assigned Cards in Initiative Tab
  const ownedActors = getVisibleActors();
  const ownedVehicles = getVisibleVehicles();
  document.getElementById("owned-section-title").textContent = isGM() ? "ALL PERSONNEL & VEHICLES" : "YOUR ASSIGNED UNITS";
  document.getElementById("owned-count").textContent = `${ownedActors.length + ownedVehicles.length} Visible`;

  document.getElementById("owned-cards-list").innerHTML = [
    ...ownedActors.map(a => renderActorCard(a, { allowRemove: !globalLocked })),
    ...ownedVehicles.map(v => renderVehicleCard(v, { allowRemove: !globalLocked }))
  ].join("") || `<div class="log-entry">No characters or vehicles assigned to you yet.</div>`;

  // 3. Roster Tab
  document.getElementById("roster-list").innerHTML = [
    ...ownedActors.map(a => renderActorCard(a, { allowRemove: !globalLocked })),
    ...ownedVehicles.map(v => renderVehicleCard(v, { allowRemove: !globalLocked }))
  ].join("") || `<div class="log-entry">Nothing available in Roster view.</div>`;

  // 4. Dropdowns
  const selectableActors = state.actors.filter(a => canViewEntity(a));
  const actorOpts = selectableActors.map(a => `<option value="${a.id}">${a.name}</option>`).join("");
  const allActorOpts = state.actors.map(a => `<option value="${a.id}">${a.name}</option>`).join("");

  document.getElementById("enh-target").innerHTML = actorOpts;
  document.getElementById("ff-attacker").innerHTML = actorOpts;
  document.getElementById("ff-defender").innerHTML = allActorOpts;
  document.getElementById("mx-attacker").innerHTML = actorOpts;
  document.getElementById("mx-defender").innerHTML = allActorOpts;
  document.getElementById("drug-target").innerHTML = actorOpts;
  document.getElementById("as-attacker").innerHTML = actorOpts;
  document.getElementById("as-defender").innerHTML = allActorOpts;
  document.getElementById("drain-caster").innerHTML = actorOpts;

  const selectableVehicles = state.vehicles.filter(v => canViewEntity(v));
  const vehOpts = selectableVehicles.map(v => `<option value="${v.id}">${v.name}</option>`).join("");
  document.getElementById("rg-vehicle").innerHTML = vehOpts;
  document.getElementById("av-target").innerHTML = state.vehicles.map(v => `<option value="${v.id}">${v.name}</option>`).join("");

  document.getElementById("combat-log").innerHTML = state.logs.map(l =>
    `<div class="log-entry ${l.type}"><small style="color:var(--muted)">[${l.ts}]</small> ${l.text}</div>`
  ).join("");
}

function renderBoxes(id, type, currentVal, activeClass, editable) {
  let html = "";
  for (let i = 1; i <= 10; i++) {
    const label = i === 1 ? "L" : i === 3 ? "M" : i === 6 ? "S" : i === 10 ? "D" : "";
    const clickAttr = editable ? `onclick="window.toggleBox('${id}', '${type}', ${i})"` : "";
    html += `<div class="box ${i <= currentVal ? activeClass : ""} ${!editable ? "locked" : ""}" ${clickAttr}>${label}</div>`;
  }
  return html;
}

// --- WINDOW HOOKS ---
window.focusToken = (tokenId, labelName) => focusLinkedToken(tokenId, labelName);
window.openConfig = (kind, id) => openConfigModal(kind, id);

window.toggleAction = (kind, id, slot, checked) => {
  const validSlots = ["free", "s1", "s2", "complex"];
  if (!validSlots.includes(slot)) return;
  const entity = kind === "vehicle"
    ? state.vehicles.find(v => v.id === id)
    : state.actors.find(a => a.id === id);
  if (!entity || !canEditEntity(entity)) return;

  entity.actions = normalizeActions(entity.actions);
  entity.actions[slot] = Boolean(checked);
  pushState();
};

window.removeEnhancement = (actorId, enhId) => {
  const actor = state.actors.find(a => a.id === actorId);
  if (!actor || !canEditEntity(actor)) return;
  const removed = getActorEnhancements(actor).find(e => e.id === enhId);
  actor.enhancements = getActorEnhancements(actor).filter(e => e.id !== enhId);
  actor.poolRem = Math.min(actor.poolRem, getEffectiveActorStats(actor).combatPool);
  if (removed) addLog(`Removed ${removed.name} from ${actor.name}.`);
  pushState();
};

window.toggleBox = (id, type, boxNum) => {
  if (type === "veh") {
    const v = state.vehicles.find(x => x.id === id);
    if (v && canEditEntity(v)) v.damage = v.damage === boxNum ? boxNum - 1 : boxNum;
  } else {
    const a = state.actors.find(x => x.id === id);
    if (a && canEditEntity(a)) a[type] = a[type] === boxNum ? boxNum - 1 : boxNum;
  }
  pushState();
};

window.adjSpeed = (id, delta) => {
  const v = state.vehicles.find(x => x.id === id);
  if (v && canEditEntity(v)) {
    v.speed = Math.max(0, v.speed + delta);
    pushState();
  }
};

window.assignDriver = (vehId, driverId) => {
  const v = state.vehicles.find(x => x.id === vehId);
  if (v && canEditEntity(v)) {
    v.driverId = driverId;
    pushState();
  }
};

window.setVehMode = (vehId, mode) => {
  const v = state.vehicles.find(x => x.id === vehId);
  if (v && canEditEntity(v)) {
    v.mode = mode;
    pushState();
  }
};

window.removeActor = (id) => {
  if (!isGM() && state.gmLocked) return;
  state.actors = state.actors.filter(a => a.id !== id);
  pushState();
};

window.removeVehicle = (id) => {
  if (!isGM() && state.gmLocked) return;
  state.vehicles = state.vehicles.filter(v => v.id !== id);
  pushState();
};

// --- TAB NAVIGATION & EVENT LISTENERS ---
document.querySelectorAll(".main-tab").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".main-tab, .main-tab-content").forEach(el => el.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`main-tab-${btn.dataset.mainTab}`).classList.add("active");
  });
});

document.querySelectorAll(".sub-tab").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".sub-tab, .sub-tab-content").forEach(el => el.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`sub-tab-${btn.dataset.subTab}`).classList.add("active");
  });
});

document.getElementById("btn-gm-lock").addEventListener("click", () => {
  if (!isGM()) return;
  state.gmLocked = !state.gmLocked;
  addLog(`GM Lock set to ${state.gmLocked ? "ON" : "OFF"}.`);
  pushState();
});

document.getElementById("btn-ctx-toggle").addEventListener("click", async () => {
  contextMenuEnabled = !contextMenuEnabled;
  await syncContextMenus();
  render();
});

document.getElementById("btn-export-json").addEventListener("click", exportEncounterJson);

document.getElementById("btn-import-json").addEventListener("click", () => {
  if (!isGM() && state.gmLocked) return;
  document.getElementById("file-import-json").click();
});

document.getElementById("file-import-json").addEventListener("change", async e => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (file) await importEncounterJson(file);
});

document.getElementById("btn-apply-enh").addEventListener("click", applyEnhancementToActor);

document.getElementById("btn-add-preset").addEventListener("click", async () => {
  await spawnPreset(document.getElementById("preset-select").value);
});

document.getElementById("btn-roll-init").addEventListener("click", rollAllInitiative);
document.getElementById("btn-next-pass").addEventListener("click", nextPass);
document.getElementById("btn-next-turn").addEventListener("click", nextTurn);
document.getElementById("btn-import-selected").addEventListener("click", importSelectedTokens);
document.getElementById("btn-roll-r6").addEventListener("click", handleRuleOfSix);
document.getElementById("btn-resolve-ff").addEventListener("click", handleFirefight);
document.getElementById("btn-resolve-mx").addEventListener("click", handleMatrixAttack);
document.getElementById("btn-roll-drug").addEventListener("click", handleDrugAddictionTest);
document.getElementById("btn-resolve-as").addEventListener("click", handleAstralCombat);
document.getElementById("btn-roll-drain").addEventListener("click", handleSpellDrainTest);
document.getElementById("btn-resolve-handling").addEventListener("click", handleHandlingTest);
document.getElementById("btn-force-crash").addEventListener("click", () => {
  const veh = state.vehicles.find(v => v.id === document.getElementById("rg-vehicle").value);
  if (veh && canEditEntity(veh)) { triggerCrashTest(veh); pushState(); }
});
document.getElementById("btn-resolve-av").addEventListener("click", handleAntiVehicle);

document.getElementById("env-terrain").addEventListener("change", e => {
  if (!isGM() && state.gmLocked) return;
  state.terrain = parseInt(e.target.value, 10);
  pushState();
});

document.getElementById("env-weather").addEventListener("change", e => {
  if (!isGM() && state.gmLocked) return;
  state.weather = parseInt(e.target.value, 10);
  pushState();
});

document.getElementById("btn-clear-log").addEventListener("click", () => {
  if (!isGM() && state.gmLocked) return;
  state.logs = [];
  pushState();
});

document.getElementById("btn-add-actor").addEventListener("click", () => {
  if (!isGM() && state.gmLocked) return;
  const actor = createDefaultActor("Street Samurai");
  state.actors.push(actor);
  pushState();
  openConfigModal("actor", actor.id);
});

document.getElementById("btn-add-vehicle").addEventListener("click", () => {
  if (!isGM() && state.gmLocked) return;
  const veh = createDefaultVehicle("Eurocar Westwind 2000");
  state.vehicles.push(veh);
  pushState();
  openConfigModal("vehicle", veh.id);
});

// Initialize Owlbear Rodeo SDK
OBR.onReady(async () => {
  const badge = document.getElementById("obr-status");
  role = await OBR.player.getRole();
  myPlayerId = await OBR.player.getId();
  partyPlayers = await OBR.party.getPlayers();

  const myName = await OBR.player.getName();
  if (!partyPlayers.some(p => p.id === myPlayerId)) {
    partyPlayers.unshift({ id: myPlayerId, name: myName, role });
  }

  badge.textContent = `OBR SYNCED (${role})`;
  badge.classList.add("connected");

  const meta = await OBR.room.getMetadata();
  if (meta[META_KEY]) {
    state = { ...state, ...meta[META_KEY] };
  }

  await syncContextMenus();
  await syncTokenBadges();
  render();

  OBR.scene.items.onChange(async (items) => {
    if (hasTokenPositionChanged(items)) {
      await syncTokenBadges();
    }
  });

  OBR.party.onChange(async (players) => {
    const currentName = await OBR.player.getName();
    partyPlayers = players.some(p => p.id === myPlayerId)
      ? players
      : [{ id: myPlayerId, name: currentName, role }, ...players];
    render();
  });

  OBR.room.onMetadataChange(async (newMeta) => {
    if (newMeta[META_KEY]) {
      state = { ...state, ...newMeta[META_KEY] };
      await syncTokenBadges();
      render();
    }
  });
});
