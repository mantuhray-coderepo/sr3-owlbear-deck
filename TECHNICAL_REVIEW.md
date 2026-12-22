# SR3 Tactical — Technical Architecture & App Store Review Document

## 1. Executive Summary
**SR3 Tactical** (`com.sr3-tactical.deck`, v1.2.0) is a zero-backend, static ES-module Owlbear Rodeo extension providing full *Shadowrun 3rd Edition* tactical tracking (Initiative, Ranged/Melee Combat, Explosives/AoE, Magic/Astral, Matrix/Cybercombat, Vehicles/Rigging, Token Status Bars, Dice+ 3D, and Spellcast FX).

## 2. Hosting, Dependencies & Network Footprint
* **Architecture:** 100% client-side static HTML/CSS/ES2022 JavaScript hosted on Render (`https://sr3-owlbear-deck.onrender.com`).
* **External Dependencies:** Only `@owlbear-rodeo/sdk@3.0.0` loaded via `https://esm.sh/@owlbear-rodeo/sdk@3.0.0`. No analytics, telemetry, third-party trackers, or external API servers.
* **All Paths Absolute:** `manifest.json`, `index.html`, and all ES module imports use explicit absolute HTTPS URLs.

## 3. Owlbear Rodeo SDK Usage & Metadata Footprint
* **Room Metadata:** `0 B` (never written).
* **Scene Metadata Keys:**
  * `com.sr3-tactical.deck/encounter`: Stores active Turn, Pass, activeCombatantId, global environment, Matrix Host, displayConfig, and the scene entity roster.
  * `com.sr3-tactical.deck/roll-log`: Stores the shared roll log (strictly capped at 50 entries).
  * `vfx-owlbear/durable`: Written only when Spellcast FX is enabled and a caster sustains a spell aura (capped at 50 entries).
* **Item Metadata Keys:**
  * `com.sr3-tactical.deck/entity`: Linked token entity mirror.
  * `com.sr3-tactical.deck/attachment`: Identifying metadata on locked `ATTACHMENT`-layer wound bars and name labels.
* **Broadcast Channels:**
  * `dice-plus/isReady`, `dice-plus/roll-request`, `com.sr3-tactical.deck/roll-result`, `com.sr3-tactical.deck/roll-error` (Dice+ 3D integration).
  * `vfx-owlbear/effets` (Spellcast FX one-shot visual effects).
* **Context Menus:** Two GM-only `CHARACTER`-layer context menus (`Add to SR3 Roster`, `Add/Remove SR3 Initiative`).

## 4. Security & Performance Hardening
* **XSS Prevention:** All user-supplied strings are escaped via shared `escapeHtml()` (`src/ui/dom-utils.js`) before DOM insertion.
* **JSON Import Sanitization:** `encounter-io.js` blocks `__proto__`, `prototype`, and `constructor` keys, caps batch imports at 50 entities, and clamps all numeric and string fields.
* **Role-Based Access Control:** GM-only operations (`saveEntity` create, `importEntitiesBatch`, `updateDisplayConfig`, `updateSceneEnvironment`, `clearRollLog`, turn progression) verify `playerRole === 'GM'`; player updates verify `ownerId === playerId` and lock `ownerId`/`isVisible`.
* **Cryptographic RNG:** All local dice and explosive scatter rolls use `crypto.getRandomValues()`.
* **Batched Metadata Writes & Render Throttling:** Combat pool/recoil/ammo updates and Jumped-In Rigger biofeedback execute in single `OBR.scene.setMetadata()` writes; `render.js` throttles map drag updates via a lightweight primitive signature.

## 5. Complete File & Function Inventory

### `src/main.js`
* *(Module-level constants / entrypoint initialization only)*

### `src/core/constants.js`
* *(Module-level constants / entrypoint initialization only)*

### `src/core/obr-sync.js`
* **`isGM(state = getState()`**: Checks whether the current Owlbear Rodeo user has the GM role.
* **`canControlEntity(state, entity)`**: Verifies whether the current user is the GM or the assigned owner of a given entity.
* **`scheduleAttachmentSync()`**: Debounces (80ms) token wound-bar/name attachment synchronization for GM clients.
* **`getEncounterState(state = getState()`**: Reads and normalizes the scene encounter state (turn, pass, environment, matrixHost, displayConfig, entities, rollLog) from OBR scene metadata.
* **`serializeEncounterPayload(encounter)`**: Builds a clean metadata object for SCENE_METADATA_KEY without duplicating the separate roll log.
* **`updateMatrixHost(patch)`**: Updates Matrix Host settings (GM) or clamped securityTally (players, 0–100) in scene metadata.
* **`updateDisplayConfig(patch)`**: Updates GM token attachment and Spellcast FX display toggles in scene metadata.
* **`forceSyncTokenAttachments()`**: Forces an immediate re-alignment of all token status bars and name labels.
* **`updateSceneEnvironment(patch)`**: Updates global lighting, weather, and astral background count (GM only).
* **`setActiveCombatant(entityId)`**: Sets the currently active combatant ID in Initiative (GM only).
* **`getSceneRollLog(state = getState()`**: Returns the shared roll log array from scene metadata.
* **`appendRollLogEntry(entry)`**: Prepends a single roll entry to ROLL_LOG_METADATA_KEY (capped at 50 entries).
* **`appendRollLogBatch(entries)`**: Prepends multiple roll entries (e.g., parallel initiative rolls) in a single metadata write.
* **`clearRollLog()`**: Clears the shared scene roll log (GM only).
* **`executeSR3Roll(options = {})`**: Dispatches a roll to either Dice+ 3D or the built-in cryptographic console RNG and logs the result.
* **`getAllSceneEntities(state = getState()`**: Returns all entities from SCENE_METADATA_KEY as the single source of truth.
* **`getVisibleEntities(state = getState()`**: Filters scene entities to those visible to players or owned by the current player.
* **`syncTokensFromEntities(entities)`**: Mirrors updated entity metadata onto linked Owlbear Rodeo map tokens.
* **`saveEntity(entity)`**: Creates or updates an entity with role-based permission checks and recomputed derived stats/pools.
* **`patchEntity(entityId, patchOrFn)`**: Applies a partial update or updater function to an existing entity with role enforcement.
* **`applyCrossPlaneDamage(targetId, track, boxes)`**: Routes damage across planar links: batches vehicle + 50% Rigger Stun biofeedback into one write, and routes Matrix/Astral biofeedback to linked physical bodies.
* **`spawnPlanarManifestation(hostId, mode = 'astral')`**: Spawns a linked Astral Form or Matrix Persona from a physical character and removes the unguarded meat body from physical initiative.
* **`adjustCombatantPool(entityId, poolKey, delta)`**: Increments or decrements a consumable dice pool (Combat, Spell, Astral, Control, Hacking) within [0, max].
* **`importEntitiesBatch(newEntities, replaceExisting = false)`**: Merges or replaces the scene roster with sanitized imported entities (GM only).
* **`deleteEntity(entityId)`**: Removes an entity (GM or player dismissing their own spawned planar manifestation) and clears linkedHostId references.
* **`rollInitiativeForEntities(targetIds = null)`**: Rolls initiative for selected or all active combatants; runs player-owned Dice+ 3D rolls in parallel while resolving GM NPCs locally.
* **`advanceCombatPhase()`**: Advances to the next eligible combatant in the current Pass, clears recoil, or advances to the next Pass/Turn.
* **`startNextCombatTurn()`**: Advances Turn counter, resets Pass to 1, clears recoil/actions, and refreshes all dice pools.
* **`resetCombatEncounter()`**: Resets Turn and Pass to 1, clears initiative scores/actions, and refreshes all dice pools.
* **`registerContextMenus()`**: Registers GM-only right-click token context menus ('Add to SR3 Roster' and 'Add/Remove SR3 Initiative').
* **`initOBRSync()`**: Initializes the Owlbear Rodeo SDK, loads initial room/scene state, registers listeners, and starts the Dice+ bridge.

### `src/core/store.js`
* **`getState()`**: Returns a shallow copy of the current reactive application state.
* **`setState(patch)`**: Merges a partial state patch into the store and notifies all subscribed UI listeners.
* **`toggleExpandedId(id)`**: Toggles a Roster entity card's expanded/collapsed state.
* **`toggleExpandedInitId(id)`**: Toggles an Initiative combatant card's expanded/collapsed state.
* **`subscribe(listener)`**: Registers a UI render callback to run on state changes and returns an unsubscribe function.

### `src/integrations/dice-plus.js`
* **`cancelPendingDicePlusRolls()`**: Cancels all in-flight Dice+ 3D roll promises and unlocks the UI.
* **`checkDicePlusReady(timeoutMs = 1000)`**: Broadcasts a readiness ping on 'dice-plus/isReady' with a timeout.
* **`initDicePlusBridge(onResolvedRoll)`**: Subscribes to Dice+ result/error broadcast channels, validates returned die values (1–60), and evaluates SR3 successes.
* **`requestDicePlusRoll({ diceCount = 1, baseTn = 4, tnModifier = 0, testType = '...)`**: Sends a formatted dice notation request (e.g., 6d6!!) to Dice+ with visibility targeting and timeout handling.

### `src/integrations/encounter-io.js`
* **`sanitizeString(val, maxLen = 200)`**: Converts input to a bounded-length string.
* **`sanitizeId(rawId, fallbackId)`**: Strips non-alphanumeric/underscore/hyphen characters from IDs.
* **`pickCleanNumbers(sourceObj, templateObj)`**: Copies numeric fields from imported objects while blocking prototype-pollution keys (__proto__, prototype, constructor).
* **`createEnhancement({ name = 'Reflex Enhancement', source = ENHANCEMENT_SOURC...)`**: Constructs a normalized reflex/initiative enhancement object.
* **`createWeapon({ id = '', name = 'Ares Predator II', damageCode = '9M', ...)`**: Constructs a normalized weapon object with ammo type, clip capacity, and reload method.
* **`createDefaultEntity(type = ENTITY_TYPES.NPC)`**: Factory for creating default PC, NPC, Critter, Vehicle, Matrix, or IC entities.
* **`normalizeImportedEntity(raw)`**: Validates, clamps, and normalizes an imported JSON entity object.
* **`parseImportedJSON(jsonText)`**: Parses JSON text, enforces the 50-entity batch cap, and normalizes every entry.
* **`exportEncounterJSON(entities)`**: Serializes the scene entity roster into a versioned sr3-tactical-v1 JSON string.

### `src/integrations/spellcast-fx.js`
* **`resolveTokenCenter(entity, itemsById)`**: Looks up a linked Owlbear Rodeo token's current map center coordinates.
* **`forceToSize(force = 4)`**: Maps SR3 spell Force (1–12) to Spellcast FX size codes (S, M, L, XL).
* **`inferSpellVfx({ spellName = '', category = 'combat', spellType = 'mana'...)`**: Infers Spellcast FX element and style from spell name, category, and type.
* **`broadcastSpellcastFx({ element = 'feu', style = 'explosion', size = 'M', at, f...)`**: Broadcasts a one-shot VFX payload on the 'vfx-owlbear/effets' channel.
* **`triggerCombatAttackVfx({ attacker, defender, attackType = 'ranged', firingMode =...)`**: Broadcasts gunfire, burst-fire, laser, melee slash, or explosive VFX between attacker and defender tokens.
* **`triggerSorceryCastVfx({ caster, target, spellName = 'Spell', category = 'combat...)`**: Broadcasts elemental spellcasting VFX from caster to target token.
* **`lowerContainsShield(name)`**: Helper to detect protective/barrier spell names for dome aura styling.
* **`attachSustainedSpellAura({ caster, target, spellName = 'Sustained Spell', category...)`**: Writes a lasting carrier aura to 'vfx-owlbear/durable' scene metadata.
* **`clearCasterSustainedAuras(casterId)`**: Removes all lasting Spellcast FX auras owned by a specific caster.
* **`triggerExplosionVfx({ targetEntity, element = 'feu', style = 'explosion', rad...)`**: Broadcasts an exact-radius explosion or smoke cloud VFX on a target token's position.

### `src/integrations/token-attachments.js`
* **`getDefaultDisplayConfig()`**: Returns default GM display settings for token status bars and Spellcast FX.
* **`buildSyncSignature(entities, itemsById, cfg)`**: Generates a change-detection signature across linked tokens to skip redundant OBR API writes.
* **`computeTokenAnchorMetrics(token, gridDpi)`**: Computes scaled bar width, height, and anchor coordinates beneath a token.
* **`makeAttachmentMeta(tokenId, entityId, part)`**: Builds identifying metadata for SR3 Tactical attachment shapes and labels.
* **`buildBarRect({ x, y, width, height, fillColor, strokeColor, strokeWidt...)`**: Constructs a locked, non-rotating OBR rectangle shape attached to a token.
* **`syncTokenAttachments(entities, items, displayConfig = getDefaultDisplayConfig()`**: Reconciles (creates, updates, deletes) stacked Physical/Stun bars and name labels for all linked tokens.

### `src/rules/combat-math.js`
* **`parseDamageCode(codeStr = '6M')`**: Parses an SR3 damage string (e.g., '9M') into numeric power and level index.
* **`getAmmoPreset(ammoTypeId = 'regular')`**: Looks up an ammunition type preset (Regular, APDS, Explosive, Flechette, Gel, Tracer).
* **`getFiringModeAdjustments({ attackType = 'ranged', firingMode = 'sa', faRounds = 6,...)`**: Computes rounds fired (clamped to available ammo), partial-burst bonuses, ammo modifiers, and recoil.
* **`getImmunityToNormalWeapons(defender)`**: Detects materialized spirits with Immunity to Normal Weapons and computes 2×Force rating and auto-successes.
* **`inferMagicalAttack(attacker, weaponName = '')`**: Auto-detects magical weapons, foci, Killing Hands, or awakened critter attacks.
* **`calculateAttackParameters(attacker, defender, resolver, environment, allEntities = ...)`**: Calculates effective Ranged or Melee Attack TN and itemized modifier breakdown.
* **`calculateDefenseParameters(defender, resolver, environment, allEntities = [])`**: Calculates Dodge or Opposed Melee Defense TN and dice pool.
* **`calculateDamageAndSoak({ defender, attackType = 'ranged', modifiedPower = 9, mod...)`**: Resolves armor mitigation, Immunity to Normal Weapons, damage staging, soak resistance, and final wound boxes.
* **`calculateExplosiveScatter(scatterSum = 0, throwSuccesses = 0, dirDie = 1)`**: Calculates scatter distance (scatterSum − throwSuccesses, min 0) and clock-face direction.
* **`calculateBlastTargetDamage({ defender, baseDamageCode = '10S', damageType = 'physica...)`**: Calculates distance-adjusted explosive Power (Base − Distance × Falloff) and target soak.

### `src/rules/conditions.js`
* **`getWoundModifier(boxes)`**: Maps Condition Monitor boxes (0–10) to SR3 wound penalties (+0, +1, +2, +3, or null for Incapacitated).
* **`applyConditionDamage(currentCondition = {}, track = 'physical', boxes = 0)`**: Applies Physical, Stun, or Persona boxes with automatic Stun-to-Physical spillover and Physical Overflow.

### `src/rules/dice.js`
* **`rollSingleD6()`**: Generates a uniform 1–6 die roll using crypto.getRandomValues (with Math.random fallback).
* **`rollSR3Die(explode = true)`**: Rolls a single D6 with optional Rule of Six exploding 6s.
* **`evaluateSR3Dice(diceValues, { baseTn = 4, tnModifier = 0, testType = 'suc...)`**: Evaluates a die array for Success Tests, Open Tests, Initiative, and Critical Glitches (all 1s).
* **`rollConsoleSR3({ diceCount = 1, baseTn = 4, tnModifier = 0, testType = '...)`**: Rolls a pool of dice locally via rollSR3Die and returns the evaluated result.

### `src/rules/initiative.js`
* **`createEmptyActionEconomy()`**: Returns a clean action economy state (free, simple1, simple2, complex = false).
* **`getInitiativePenalty(entity, allEntities = [])`**: Computes wound, sustained spell, and temp initiative penalties, inheriting from linkedHostId.
* **`getInitiativeProfile(entity, allEntities = [])`**: Computes effective Reaction and Initiative Dice, applying Jumped-In Rigger VCR overrides.
* **`getEffectivePassInitiative(entity, passNumber = 1, allEntities = [])`**: Calculates dynamic Pass N initiative score (-10 per Pass) after mid-turn wound changes.
* **`buildInitiativeOrder(entities, passNumber = 1)`**: Filters active combatants and sorts them by Pass score, Reaction tie-breaker, and name.

### `src/rules/magic.js`
* **`calculateSpellcastingParameters(caster, target, form, environment, allEntities = [])`**: Calculates Sorcery casting TN, total dice, and Drain code (Physical if Force > Magic).
* **`calculateSpellDrainOutcome(caster, spellParams, drainSuccesses = 0, environment = nu...)`**: Calculates Drain resistance TN and final Drain boxes after staging down.
* **`calculateConjuringParameters(caster, form, environment, allEntities = [])`**: Calculates Hermetic/Shamanic summoning TN and Conjuring Drain.
* **`calculateConjuringDrainOutcome(conjParams, drainSuccesses = 0)`**: Calculates final Conjuring Drain boxes after resistance successes.
* **`getAstralProfile(entity)`**: Computes Astral attributes (Body=WIL, QCK=INT, STR=CHA) and Astral Initiative (INT+20+1D6).
* **`calculateAstralDamage({ attacker, defender, weaponFocusRating = 0, netAttackSuc...)`**: Resolves Astral Combat damage staging and Willpower-based resistance.

### `src/rules/matrix.js`
* **`getDefaultMatrixHost()`**: Returns default Matrix Host ratings and security tally settings.
* **`getMatrixProfile(entity)`**: Computes Decker (MPCP, Hardening, Response Increase) or IC (Rating, Class) combat stats.
* **`calculateSystemOperation(decker, host, opForm)`**: Calculates Host subsystem operation TN, alert modifiers, and Host security test parameters.
* **`calculateSecurityTallyGain(operation, deckerSuccesses, hostSuccesses)`**: Computes Security Tally increase from stealth vs. overt Matrix operations.
* **`calculateCybercombatOutcome({ attacker, defender, damageCode = '6M', damageCategory =...)`**: Resolves White/Gray/Black IC damage staging, Hardening mitigation, and biofeedback pool restrictions.

### `src/rules/modifiers.js`
* **`getDefaultEnvironment()`**: Returns default global scene environment (Normal lighting, Clear weather, 0 BG Count).
* **`resolveLinkedHost(entity, allEntities = [])`**: Resolves an entity's linkedHostId to its physical host entity (preventing self-loops).
* **`getEnvironmentalVisualModifier(visionMode = VISION_MODES.NORMAL, environment = getDefaul...)`**: Computes lighting and weather TN penalties adjusted for Normal, Low-Light, and Thermographic vision.
* **`getCombatantModifierBreakdown(entity, environment = getDefaultEnvironment()`**: Aggregates cross-plane wounds, sustained spells, movement, recoil, smartlink, and environment TNs.

### `src/rules/pools.js`
* **`computeDerivedStats(entity)`**: Computes Reaction, Initiative Dice, Armor Encumbrance, and all SR3 dice pools (Combat, Spell, Astral, Control, Hacking).
* **`refreshCombatantPools(entity)`**: Refills all derived dice pools to their maximum values on a new Combat Turn.

### `src/rules/vehicles.js`
* **`getRiggedVehicleProfile(vehicleEntity, allEntities = [])`**: Computes vehicle stats with Jumped-In Rigger VCR Reaction/Control Pool inheritance vs. autonomous Pilot/Autonav.
* **`calculateVehicleManeuverOrCrash(vehicleEntity, form, environment, allEntities = [])`**: Calculates Maneuver Open Test modifiers or Crash Resistance TN.
* **`calculateSensorGunneryParameters(attackerVehicle, defender, form, environment, allEntities...)`**: Calculates Sensor-Enhanced Gunnery TN (Target Signature − floor(Sensor / 2)).
* **`calculateRamDamageOutcome({ attackerVehicle, defender, ramSpeed = 80, ramType = 't_...)`**: Calculates Ram/Collision Power (Speed / 10 + Body differential) and target soak.

### `src/ui/dom-utils.js`
* **`escapeHtml(str)`**: Escapes HTML special characters (&, <, >, ", ') to prevent XSS in UI templates.

### `src/ui/header.js`
* **`renderHeader(container, state)`**: Renders the top header bar with role badge, dice engine indicator, VFX status, and Turn/Pass counter.

### `src/ui/modals.js`
* **`getCharacterTokens(items, currentTokenId)`**: Filters scene items to linkable CHARACTER/MOUNT tokens while excluding attachment shapes.
* **`renderWeaponsEditor(weapons)`**: Renders the inline Weapons & Ammunition Loadout builder inside the entity modal.
* **`renderEnhancementsEditor(enhancements)`**: Renders the Reflex & Initiative Enhancements editor inside the entity modal.
* **`renderEntityTypeFields(entity)`**: Renders type-specific form fields (PC/NPC/Critter, Vehicle, Matrix, IC).
* **`renderEntityFormModal(container, state, draftEntity)`**: Renders and binds the Create/Edit SR3 Entity modal dialog.
* **`renderImportExportModal(container, state)`**: Renders and binds the JSON Encounter Import/Export modal dialog.
* **`renderModals(container, state)`**: Root modal router for edit-entity and import-export dialogs.

### `src/ui/render.js`
* **`computeTokenMetaSignature(items)`**: Computes a lightweight primitive signature of linked tokens to avoid JSON.stringify on drag frames.
* **`renderTabBar(container, state)`**: Renders the main navigation bar (hiding the Display tab from non-GM players).
* **`renderApp(state)`**: Main reactive render loop invoked by the central store.
* **`initUI()`**: Subscribes renderApp to the store and triggers the initial render.

### `src/ui/tab-astral.js`
* **`getMagicianEntities(entities)`**: Filters visible entities to Awakened characters and spirits.
* **`renderSorcerySubTab(container, state, caster, allEntities, encounter)`**: Renders the Sorcery & Drain sub-tab with Spellcast FX and Sustained Aura controls.
* **`renderConjuringSubTab(container, state, caster, encounter)`**: Renders the Conjuring & Spirits sub-tab with service tracking and 1-click spirit spawning.
* **`renderAstralSpaceSubTab(container, state, caster, allEntities)`**: Renders the Astral Space sub-tab with Project Astral Form / Return to Body and Astral Combat.
* **`renderAstralTab(container, state)`**: Root router for the Astral tab.

### `src/ui/tab-combat.js`
* **`renderConsumablePoolsStrip(entity, canControl)`**: Renders inline +/- buttons for an entity's consumable dice pools.
* **`renderInitiativeSubTab(container, state)`**: Renders the Initiative tracker, Turn/Pass banner, action economy, and pool controls.
* **`renderResolverSubTab(container, state)`**: Renders the Ranged/Melee Attack Resolver with weapon loadout ammo tracking and spirit immunity.
* **`renderModifiersSubTab(container, state)`**: Renders Global Scene Environment, Condition Monitors, and persistent modifiers.
* **`renderExplosivesSubTab(container, state)`**: Renders the Explosives / AoE throw, scatter, VFX, and multi-target blast soak resolver.
* **`renderCombatTab(container, state)`**: Root router for the Combat tab.

### `src/ui/tab-dice.js`
* **`formatTime(ts)`**: Formats roll log timestamps to local HH:MM:SS.
* **`renderResultOutcome(entry)`**: Renders color-coded Success, Open, Initiative, or Critical Glitch badges.
* **`renderDiceTab(container, state)`**: Renders the Dice / Log tab with Text Console vs. Dice+ 3D engine controls.

### `src/ui/tab-display.js`
* **`getUtf8ByteLength(obj)`**: Measures exact UTF-8 byte size of metadata objects for the GM storage meter.
* **`formatBytes(bytes)`**: Formats byte counts into human-readable B / KB strings.
* **`renderDisplayTab(container, state)`**: Renders the GM-only Display & Storage tab for token attachments and VFX toggles.

### `src/ui/tab-gm-screen.js`
* **`renderGmScreenTab(container, state)`**: Renders the searchable SR3 quick-reference GM Screen / Player Reference tables.

### `src/ui/tab-matrix.js`
* **`getMatrixEntities(entities)`**: Filters visible entities to Matrix Personas and IC Constructs.
* **`renderOperationsSubTab(container, state, decker, host, allEntities)`**: Renders Matrix Host settings, Security Tally, Persona Condition Monitor, Dump Shock, and System Operations.
* **`renderCybercombatSubTab(container, state, activeEntity, matrixEntities)`**: Renders the Cybercombat & IC resolver (White/Gray/Black IC).
* **`renderMatrixTab(container, state)`**: Root router for the Matrix tab with 1-click Jack In persona spawning.

### `src/ui/tab-rigging.js`
* **`getVehicleEntities(entities)`**: Filters visible entities to Vehicles and Drones.
* **`renderOperationsSubTab(container, state, vehicle, allEntities, encounter)`**: Renders Vehicle Chassis, VCR Rigger Link, and Handling/Crash test controls.
* **`renderGunneryRamSubTab(container, state, activeVehicle, allEntities, encounter)`**: Renders Sensor-Enhanced Gunnery and Vehicle Ramming resolvers.
* **`renderRiggingTab(container, state)`**: Root router for the Rigging tab.

### `src/ui/tab-roster.js`
* **`renderRosterTab(container, state)`**: Renders the filterable Roster list with inline weapon ammo counters and edit/delete controls.
