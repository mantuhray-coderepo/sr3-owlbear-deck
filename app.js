import OBR from "@owlbear-rodeo/sdk";

const META_KEY = "com.sr3.tactical.deck/state";

let role = "PLAYER";
let state = {
  turn: 1,
  pass: 1,
  terrain: 0,
  weather: 0,
  actors: [],
  vehicles: [],
  logs: []
};

// --- SR3 CORE MATH & DICE ENGINE ---
function rollExplodingD6(count) {
  const rolls = [];
  for (let i = 0; i < count; i++) {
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
  for (let i = 0; i < count; i++) sum += Math.floor(Math.random() * 6) + 1;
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
  return {
    tn: s.tn + p.tn,
    init: s.init + p.init,
    label: (s.tn + p.tn) > 0 ? `+${s.tn + p.tn} TN / -${s.init + p.init} Init` : "OK"
  };
}

function parseDamageCode(code) {
  const match = String(code).trim().toUpperCase().match(/^(\d+)([LMSD])$/);
  if (!match) return { power: 6, level: 2 }; // Default 6M
  const levels = { L: 1, M: 2, S: 3, D: 4 };
  return { power: parseInt(match[1], 10), level: levels[match[2]] };
}

function levelToBoxes(level) {
  if (level <= 0) return 0;
  if (level === 1) return 1; // Light
  if (level === 2) return 3; // Moderate
  if (level === 3) return 6; // Serious
  return 10; // Deadly
}

// --- OBR ROOM STATE SYNC ---
async function pushState() {
  if (OBR.isAvailable) {
    await OBR.room.setMetadata({ [META_KEY]: state });
  }
  render();
}

function addLog(text, type = "info") {
  state.logs.unshift({ text, type, ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) });
  if (state.logs.length > 40) state.logs.pop();
}

// --- INITIATIVE & PASS ENGINE ---
function rollAllInitiative() {
  state.turn = 1;
  state.pass = 1;

  state.actors.forEach(actor => {
    let reac = actor.reaction;
    let dice = actor.initDice;
    // Check if jumped into a vehicle with VCR
    const driven = state.vehicles.find(v => v.driverId === actor.id && v.mode === "VCR");
    if (driven && actor.vcr > 0) {
      reac += actor.vcr * 2;
      dice += actor.vcr;
    }
    const pen = getActorPenalty(actor).init;
    const raw = reac + rollStandardD6(dice) - pen;
    actor.currentInit = Math.max(0, raw);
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

  addLog(`Turn 1 Initiative rolled for all personnel and vehicles.`);
  pushState();
}

function nextPass() {
  state.pass += 1;
  state.actors.forEach(a => { a.currentInit = Math.max(0, a.currentInit - 10); });
  state.vehicles.forEach(v => { v.currentInit = Math.max(0, v.currentInit - 10); });
  const stillActing = state.actors.some(a => a.currentInit > 0) || state.vehicles.some(v => v.currentInit > 0);
  addLog(`Initiative Pass ${state.pass} (-10 Init). ${stillActing ? "Active combatants remain." : "All passes exhausted — advance to Next Turn."}`, stillActing ? "info" : "warn");
  pushState();
}

function nextTurn() {
  state.turn += 1;
  state.pass = 1;
  state.actors.forEach(a => {
    a.poolRem = a.combatPool;
    a.ctrlRem = a.controlPool;
  });
  rollAllInitiative();
  state.turn -= 1; // Keep incremented turn
  state.turn += 1;
  addLog(`Combat Turn ${state.turn} started. Combat & Control Pools refreshed.`);
  pushState();
}

// --- TOKEN IMPORT FROM OWLBEAR SCENE ---
async function importSelectedTokens() {
  if (!OBR.isAvailable) return;
  const selection = await OBR.player.getSelection();
  if (!selection || selection.length === 0) {
    addLog("Select one or more tokens on the Owlbear map first.", "warn");
    render();
    return;
  }
  const items = await OBR.scene.items.getItems(selection);
  items.forEach(item => {
    const tokenName = item.text?.plainText || item.name || "Runner/Opfor";
    const exists = state.actors.some(a => a.tokenId === item.id) || state.vehicles.some(v => v.tokenId === item.id);
    if (!exists) {
      state.actors.push({
        id: crypto.randomUUID(),
        tokenId: item.id,
        name: tokenName,
        reaction: 5,
        initDice: 1,
        body: 4,
        combatPool: 5,
        poolRem: 5,
        controlPool: 0,
        ctrlRem: 0,
        vcr: 0,
        ballistic: 5,
        impact: 3,
        stun: 0,
        phys: 0,
        currentInit: 0
      });
    }
  });
  addLog(`Imported ${items.length} token(s) from the active scene.`);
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
    `[${label}] Rolled ${base + pool}d6 vs TN ${tn}: [${rolls.join(", ")}] → <strong>${successes} Success(es)</strong>${botch ? " (RULE OF ONE BOTCH!)" : ""}`,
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

  const atkPen = getActorPenalty(attacker).tn;
  const finalTn = baseTn + atkPen;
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
  const resistTn = Math.max(2, dmg.power - defender.ballistic);
  const resistRolls = rollExplodingD6(defender.body);
  const resistSucc = resistRolls.filter(r => r >= resistTn).length;
  const finalLevel = stagedLevel - Math.floor(resistSucc / 2);
  const boxes = levelToBoxes(finalLevel);

  defender.phys = Math.min(10, defender.phys + boxes);
  addLog(
    `Firefight HIT: ${attacker.name} → ${defender.name} (${netHits} net hits). Body ${defender.body} resisted vs TN ${resistTn} (${resistSucc} succ) → <strong>${boxes} Physical boxes</strong> applied!`,
    boxes > 0 ? "danger" : "info"
  );
  pushState();
}

function triggerCrashTest(vehicle, excessMargin = 1) {
  const baseDmg = Math.max(1, Math.floor(vehicle.speed / 10));
  const resistTn = Math.max(2, baseDmg - vehicle.armor);
  const resistRolls = rollExplodingD6(vehicle.body);
  const succ = resistRolls.filter(r => r >= resistTn).length;
  const finalLevel = 3 - Math.floor(succ / 2); // Base Serious (3)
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
    `CRASH TEST (${vehicle.name} at Speed ${vehicle.speed}): Base ${baseDmg}S vs Body ${vehicle.body} (TN ${resistTn}, ${succ} succ) → <strong>${boxes} Vehicle Damage!</strong>${dumpMsg}`,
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

  const driver = state.actors.find(a => a.id === veh.driverId);
  const vcrBonus = (driver && veh.mode === "VCR") ? driver.vcr : 0;
  const speedMod = Math.floor(veh.speed / 30);
  const vehPen = getWoundPenalty(veh.damage).tn;
  const drvPen = driver ? getActorPenalty(driver).tn : 0;

  const handlingTn = Math.max(2, veh.handling + state.terrain + state.weather + speedMod + vehPen + drvPen + maneuver - vcrBonus);
  const rolls = rollExplodingD6(skill + pool);
  const succ = rolls.filter(r => r >= handlingTn).length;

  if (succ >= 1) {
    addLog(`Handling PASS (${veh.name}): Rolled ${skill + pool}d6 vs TN ${handlingTn} → ${succ} success(es). Control maintained.`);
  } else {
    addLog(`Handling FAILED (${veh.name}) vs TN ${handlingTn}! Triggering SR3 Crash Test...`, "warn");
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
    `Vehicle Impact on ${veh.name}: ${code} (${netHits} net hits) vs Body ${veh.body} & Eff. Armor ${effectiveArmor} (TN ${resistTn}, ${succ} succ) → <strong>${boxes} Chassis Boxes!</strong>`,
    boxes > 0 ? "danger" : "info"
  );
  pushState();
}

// --- RENDER UI ---
function render() {
  document.getElementById("turn-num").textContent = state.turn;
  document.getElementById("pass-num").textContent = state.pass;
  document.getElementById("env-terrain").value = state.terrain;
  document.getElementById("env-weather").value = state.weather;

  // Sort actors by currentInit descending
  const sortedActors = [...state.actors].sort((a, b) => b.currentInit - a.currentInit);
  document.getElementById("actor-count").textContent = `${sortedActors.length} Active`;

  const actorsList = document.getElementById("actors-list");
  actorsList.innerHTML = sortedActors.map(actor => {
    const pen = getActorPenalty(actor);
    const inc = actor.phys >= 10 || actor.stun >= 10;
    return `
      <div class="card ${actor.currentInit > 0 && !inc ? "active-pass" : ""} ${inc ? "incapacitated" : ""}">
        <div class="card-top">
          <div class="card-title">
            <span class="init-badge">${actor.currentInit}</span>
            <span>${actor.name}</span>
            ${pen.tn > 0 ? `<span class="penalty-tag">${pen.label}</span>` : ""}
          </div>
          <button class="btn-link" onclick="window.removeActor('${actor.id}')">✕</button>
        </div>
        <div class="stats-row">
          <span>Reac: <strong>${actor.reaction}+${actor.initDice}d6</strong></span>
          <span>Body: <strong>${actor.body}</strong></span>
          <span>Armor: <strong>${actor.ballistic}/${actor.impact}</strong></span>
          <span>Pool: <strong>${actor.poolRem}/${actor.combatPool}</strong></span>
          ${actor.vcr > 0 ? `<span>VCR: <strong>R${actor.vcr}</strong></span>` : ""}
        </div>
        <div class="monitor-row">
          <span class="monitor-label">STUN</span>
          <div class="boxes">${renderBoxes(actor.id, "stun", actor.stun, "filled-stun")}</div>
        </div>
        <div class="monitor-row">
          <span class="monitor-label">PHYS</span>
          <div class="boxes">${renderBoxes(actor.id, "phys", actor.phys, "filled-phys")}</div>
        </div>
      </div>
    `;
  }).join("");

  // Render Vehicles
  const vehiclesList = document.getElementById("vehicles-list");
  vehiclesList.innerHTML = state.vehicles.map(veh => {
    const pen = getWoundPenalty(veh.damage);
    const driver = state.actors.find(a => a.id === veh.driverId);
    const vcrBonus = (driver && veh.mode === "VCR") ? driver.vcr : 0;
    const liveHandling = Math.max(2, veh.handling + state.terrain + state.weather + Math.floor(veh.speed / 30) + pen.tn - vcrBonus);

    return `
      <div class="card ${veh.damage >= 10 ? "incapacitated" : ""}">
        <div class="card-top">
          <div class="card-title">
            <span class="init-badge">${veh.currentInit}</span>
            <span>${veh.name}</span>
            <span class="penalty-tag" style="color:var(--cyan);background:rgba(0,243,255,0.1)">HND TN ${liveHandling}</span>
          </div>
          <button class="btn-link" onclick="window.removeVehicle('${veh.id}')">✕</button>
        </div>
        <div class="stats-row">
          <span>Hnd: <strong>${veh.handling}</strong></span>
          <span>Body: <strong>${veh.body}</strong></span>
          <span>Armor: <strong>${veh.armor}</strong></span>
          <span>Speed: <strong>${veh.speed}</strong>
            <button class="btn-link" onclick="window.adjSpeed('${veh.id}', -15)">[-]</button>
            <button class="btn-link" onclick="window.adjSpeed('${veh.id}', 15)">[+]</button>
          </span>
        </div>
        <div class="stats-row">
          <select onchange="window.assignDriver('${veh.id}', this.value)">
            <option value="">-- Autopilot / No Driver --</option>
            ${state.actors.map(a => `<option value="${a.id}" ${veh.driverId === a.id ? "selected" : ""}>${a.name}</option>`).join("")}
          </select>
          <select onchange="window.setVehMode('${veh.id}', this.value)">
            <option value="MANUAL" ${veh.mode === "MANUAL" ? "selected" : ""}>Manual</option>
            <option value="REMOTE" ${veh.mode === "REMOTE" ? "selected" : ""}>Remote</option>
            <option value="VCR" ${veh.mode === "VCR" ? "selected" : ""}>VCR Jumped-In</option>
            <option value="PILOT" ${veh.mode === "PILOT" ? "selected" : ""}>Pilot (${veh.pilot})</option>
          </select>
        </div>
        <div class="monitor-row">
          <span class="monitor-label">CHASSIS</span>
          <div class="boxes">${renderBoxes(veh.id, "veh", veh.damage, "filled-veh")}</div>
        </div>
      </div>
    `;
  }).join("");

  // Populate Resolver Dropdowns
  const actorOpts = state.actors.map(a => `<option value="${a.id}">${a.name}</option>`).join("");
  document.getElementById("ff-attacker").innerHTML = actorOpts;
  document.getElementById("ff-defender").innerHTML = actorOpts;

  const vehOpts = state.vehicles.map(v => `<option value="${v.id}">${v.name}</option>`).join("");
  document.getElementById("rg-vehicle").innerHTML = vehOpts;
  document.getElementById("av-target").innerHTML = vehOpts;

  // Render Logs
  document.getElementById("combat-log").innerHTML = state.logs.map(l =>
    `<div class="log-entry ${l.type}"><small style="color:var(--muted)">[${l.ts}]</small> ${l.text}</div>`
  ).join("");
}

function renderBoxes(id, type, currentVal, activeClass) {
  let html = "";
  for (let i = 1; i <= 10; i++) {
    const label = i === 1 ? "L" : i === 3 ? "M" : i === 6 ? "S" : i === 10 ? "D" : "";
    html += `<div class="box ${i <= currentVal ? activeClass : ""}" onclick="window.toggleBox('${id}', '${type}', ${i})">${label}</div>`;
  }
  return html;
}

// --- WINDOW HOOKS FOR INLINE HANDLERS ---
window.toggleBox = (id, type, boxNum) => {
  if (type === "veh") {
    const v = state.vehicles.find(x => x.id === id);
    if (v) v.damage = v.damage === boxNum ? boxNum - 1 : boxNum;
  } else {
    const a = state.actors.find(x => x.id === id);
    if (a) a[type] = a[type] === boxNum ? boxNum - 1 : boxNum;
  }
  pushState();
};

window.adjSpeed = (id, delta) => {
  const v = state.vehicles.find(x => x.id === id);
  if (v) { v.speed = Math.max(0, v.speed + delta); pushState(); }
};

window.assignDriver = (vehId, driverId) => {
  const v = state.vehicles.find(x => x.id === vehId);
  if (v) { v.driverId = driverId; pushState(); }
};

window.setVehMode = (vehId, mode) => {
  const v = state.vehicles.find(x => x.id === vehId);
  if (v) { v.mode = mode; pushState(); }
};

window.removeActor = (id) => {
  state.actors = state.actors.filter(a => a.id !== id);
  pushState();
};

window.removeVehicle = (id) => {
  state.vehicles = state.vehicles.filter(v => v.id !== id);
  pushState();
};

// --- EVENT LISTENERS & OBR BOOTSTRAP ---
document.querySelectorAll(".tab").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab, .tab-content").forEach(el => el.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});

document.getElementById("btn-roll-init").addEventListener("click", rollAllInitiative);
document.getElementById("btn-next-pass").addEventListener("click", nextPass);
document.getElementById("btn-next-turn").addEventListener("click", nextTurn);
document.getElementById("btn-import-selected").addEventListener("click", importSelectedTokens);
document.getElementById("btn-roll-r6").addEventListener("click", handleRuleOfSix);
document.getElementById("btn-resolve-ff").addEventListener("click", handleFirefight);
document.getElementById("btn-resolve-handling").addEventListener("click", handleHandlingTest);
document.getElementById("btn-force-crash").addEventListener("click", () => {
  const veh = state.vehicles.find(v => v.id === document.getElementById("rg-vehicle").value);
  if (veh) { triggerCrashTest(veh); pushState(); }
});
document.getElementById("btn-resolve-av").addEventListener("click", handleAntiVehicle);

document.getElementById("env-terrain").addEventListener("change", e => { state.terrain = parseInt(e.target.value, 10); pushState(); });
document.getElementById("env-weather").addEventListener("change", e => { state.weather = parseInt(e.target.value, 10); pushState(); });
document.getElementById("btn-clear-log").addEventListener("click", () => { state.logs = []; pushState(); });

document.getElementById("btn-add-actor").addEventListener("click", () => {
  const name = prompt("Runner / NPC Name:", "Street Samurai");
  if (!name) return;
  const reaction = parseInt(prompt("Reaction:", "6"), 10) || 5;
  const initDice = parseInt(prompt("Initiative Dice (e.g., 1, 2, 3):", "2"), 10) || 1;
  const body = parseInt(prompt("Body:", "5"), 10) || 4;
  const vcr = parseInt(prompt("VCR Rating (0 if none, 1-3 if Rigger):", "0"), 10) || 0;
  state.actors.push({
    id: crypto.randomUUID(),
    name, reaction, initDice, body,
    combatPool: 6, poolRem: 6, controlPool: vcr * 2, ctrlRem: vcr * 2,
    vcr, ballistic: 5, impact: 3, stun: 0, phys: 0, currentInit: 0
  });
  pushState();
});

document.getElementById("btn-add-vehicle").addEventListener("click", () => {
  const name = prompt("Vehicle / Drone Name:", "Eurocar Westwind 2000");
  if (!name) return;
  const handling = parseInt(prompt("Base Handling:", "3"), 10) || 4;
  const body = parseInt(prompt("Vehicle Body:", "3"), 10) || 3;
  const armor = parseInt(prompt("Vehicle Armor:", "2"), 10) || 0;
  const speed = parseInt(prompt("Starting Speed:", "60"), 10) || 0;
  state.vehicles.push({
    id: crypto.randomUUID(),
    name, handling, body, armor, speed, pilot: 2,
    driverId: "", mode: "MANUAL", damage: 0, currentInit: 0
  });
  pushState();
});

// Initialize Owlbear Rodeo SDK
OBR.onReady(async () => {
  const badge = document.getElementById("obr-status");
  role = await OBR.player.getRole();
  badge.textContent = `OBR SYNCED (${role})`;
  badge.classList.add("connected");

  const meta = await OBR.room.getMetadata();
  if (meta[META_KEY]) {
    state = { ...state, ...meta[META_KEY] };
  }
  render();

  OBR.room.onMetadataChange((newMeta) => {
    if (newMeta[META_KEY]) {
      state = { ...state, ...newMeta[META_KEY] };
      render();
    }
  });
});