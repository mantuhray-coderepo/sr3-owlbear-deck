# SR3 Tactical — Owlbear Rodeo Extension

**SR3 Tactical** is a dedicated *Shadowrun 3rd Edition* tactical tracker, combat resolver, magic/astral suite, Matrix deck, and vehicle/rigging console for **Owlbear Rodeo**. It integrates natively with **Dice+** (3D dice rolling) and **Spellcast FX** (battlemap visual effects and lasting spell auras). The integration of those extensions requires you install them. You can toggle their use and use the native random number generator if you elect not to integrate those extensions in your room.

### THIS APP IS NOT OFFICIALLY SUPPORTED BY OBR! If you have feedback or gripes, reach out to mantuhray on discord. 

---

## Installation

1. Open your Owlbear Rodeo room and click **Extensions** (puzzle piece icon) → **Add Custom Extension**.
2. Paste the manifest URL:
   ```text
   https://sr3-owlbear-deck.onrender.com/manifest.json
   ```
3. *(Optional)* Enable **Dice+** and **Spellcast FX** in the same room for 3D dice rolls and animated gunfire/spell/explosion VFX. There is no official affiliation with those devs or their product. If they change their app the integrations will break. There is a failover for the RNG but just toggle it off if it doesn't work for you. Their apps are awesome though and my players enjoy their use.

---

## Core Features & User Guide

### 1. Roster Tab
* **Entity Management:** Create and edit `PC`, `NPC`, `Critter / Spirit`, `Vehicle / Drone`, `Matrix Persona`, and `IC Construct` records. Some functions will not work if the appropriate entity is not present.
* **Token Linking:** Right-click any character token on the map and choose **Add to SR3 Roster** or **Add to SR3 Initiative**, or link a token inside the **Edit** modal. Adding an entity to the roster only makes it available for configuration and use. It must be added to the initiative to participate in passes and turns.
* **Weapons & Ammunition Loadout:** Add weapons with damage codes, firing modes (`SS`, `SA`, `BF`, `FA`, `Melee`), ammo types (`Regular`, `APDS`, `Explosive`, `Flechette`, `Gel`, `Tracer`), clip sizes, recoil compensation, and reload methods. Expanded Roster cards display live round counts with `-1`, `+1`, and **Reload** controls. Yes, I know, it's a magazine, not a clip. Clip just fit better in the drop list. 
* **Reflex & Initiative Enhancements:** Add toggleable Cyberware, Bioware, Magic, or Adept reflex enhancements (`+Reaction`, `+Init Dice`). 
* **JSON Import / Export:** Export your entire scene roster to `.json` or merge/replace encounters from saved JSON files. There are already a few entities of each type. You can export them to get the template for any custom objects you wish to add. No more than 50 entities can be placed in a scene and they don't have persistence across scenes, so keep your encounter templates handy. Prep is everything Chummer.
* **Role Gating:** GMs see all entities and controls; Players only see visible entities and can edit/roll only for characters assigned to them. You can control visibility of entities in the panel, but making something invisible in the panel does not make the linked token hidden. It only hides the entity from the players in the panel. It's an all or none proposition. If you hide an entity from one player, you hide it from them all. Players have agency on rolling a lot of things, but not everything. The built in dice roller is for your edge case and one off dice rolling needs. 

### 2. Combat Tab
* **Initiative Sub-Tab:**
  * Click **Roll All Init** to roll initiative for all active combatants. When **Dice+ 3D** is active, player-owned characters roll 3D dice in parallel (each player sees only their own dice) while GM-controlled NPCs resolve instantaneously.
  * Track **Free**, **Simple 1**, **Simple 2**, and **Complex** actions per phase, spend consumable dice pools inline, and step through Passes (`-10` per Pass) with **Next Phase ▶** and **New Turn** (which refreshes all pools). SR3 is crunchy. This smooths the chunk in that crunchy peanut butter by forcing action economy by the book.
* **Resolve Attack Sub-Tab:**
  * Supports **Ranged** and **Melee** attacks with full SR3 TN breakdowns (range, cover, movement, recoil, smartlink, take aim, called shot, friends in melee, reach, and lighting/weather vs. vision mode).
  * **Automatic Ammo Tracking:** Selecting a saved weapon automatically deducts `1` (SS/SA), `3` (BF), or `4–10` (FA) rounds on **Roll Attack**, clamps partial bursts when fewer rounds remain, disables firing at `0` rounds, and marks off a Simple/Complex action on **Reload**. Nobody has time to go through the pain of tracking ammo. What this can't do is allow you to fill a magazine with APD ammo and put tracers in the last five rounds so you know a mag change is coming in hot. You and the players can see the number though, so resolve that part how you like.
  * **Immunity to Normal Weapons:** Automatically detects materialized spirits (`Immunity to Normal Weapons`), blocking non-magical attacks with modified Power $\le 2 	imes 	ext{Force}$ and granting $\lfloor (2 	imes 	ext{Force}) / 2 
floor$ automatic hardened armor soak successes when penetrated. Casper is not friendly a friendly ghost. If you don't have a magic weapon, you are gonna need some serious heat.
  * **Spellcast FX:** Automatically fires gunshots, bursts, melee slashes, or explosions on the map. Again, this is an integration. You need the super awesome extension installed to make this integration work.
* **Explosives / AoE Sub-Tab:**
  * Presets for HE, Frag, Concussion, Flash-Bang, Thermal Smoke, and HE Rockets.
  * Rolls throw/launch tests, calculates **Scatter Distance** (`xD6 − successes`) and **Clock-Face Direction**, fires an explosion/cloud VFX on the map, and resolves **multi-target blast falloff** (`Power − Distance × Falloff`) and soak per target. IF VFX is enabled the explosion effect centers on the target regardless of the computed scatter. The GM can decide who was in range of the boom-boom before resolving that damage.
* **Modifiers & Pools Sub-Tab:**
  * GM-controlled **Global Scene Environment** (Lighting, Weather, Astral Background Count).
  * Interactive 10-box **Physical** and **Stun** Condition Monitors (with automatic Stun-to-Physical spillover and Physical Overflow tracking), persistent modifiers, and quick enhancement toggles.You can find the bars for your enters under the combat tab under modifiers and manually toggle the adjustments you pulled the trigger too many times by accident. If you toggled the bars on the display panel, they fill up, they don't count down. 

### 3. Dice / Log Tab
* Switch between **Text Console** and **Dice+ 3D**.
* Supports **Success Tests** (with Rule of Six exploding 6s and Rule of One Critical Glitches), **Open Tests**, and **Initiative** rolls.
* Displays a shared scene **Roll Log** (capped at 50 entries to keep scene metadata lightweight).

### 4. Matrix Tab
* **Host & Operations:** Configure Host ratings (`Access`, `Control`, `Index`, `Files`, `Slave`), Security Code/Rating, Alert States (`No Alert`, `Passive +2`, `Active +4`), and Security Tally / Sheaf thresholds.
* **Jack In / Jack Out:** Spawn a linked `[Matrix Persona]` directly from a physical character (`linkedHostId`), automatically taking the meat body out of physical initiative and syncing wound/sustain penalties across planes.
* **Dump Shock & Cybercombat:** White IC damages the Persona's 10-box Icon monitor; Gray and Black IC route Stun/Physical biofeedback directly to the linked physical body (blocking Hacking Pool on soak). Reaching 10/10 Persona boxes triggers a **Resist Dump Shock** button (`Willpower` vs. Host Security Rating).

### 5. Astral Tab
* **Sorcery & Drain:** Calculates Casting TNs, Spell Pool spending, Spell Defense, and Stun/Physical Drain (automatically switching to Physical Drain when `Force > Magic`). Triggers **Spellcast FX** elemental projectiles/explosions and attaches lasting carrier auras for **Sustained Spells**.
* **Conjuring & Spirits:** Resolves Hermetic Elemental and Shamanic Nature Spirit summoning, tracks Services owed, and spawns bound spirits directly onto the Roster & Initiative tracker.
* **Astral Space:** One-click **Project Astral Form** / **Return to Body** spawning linked astral manifestations (`INT + 20 + 1D6` initiative) with cross-plane damage routing and an **Astral Combat Resolver**.

### 6. Rigging Tab
* **Handling & Crash:** Link any `VEHICLE` or drone to a Rigger (`VCR Rating > 0`) to inherit VCR-boosted Reaction, Initiative Dice, and **Control Pool**. Resolve **Maneuver Open Tests** (`Vehicle Skill + Control Pool − Handling`) and **Crash Resistance Tests**.
* **Gunnery & Ram:** Resolve **Sensor-Enhanced Gunnery** (`Target Signature − floor(Sensor / 2)`) and **Vehicle Ramming** (`Speed / 10` + Body differential). Damage taken by a jumped-in vehicle automatically routes **50% Stun biofeedback** to the linked Rigger.

### 7. Display Tab (GM Only) & GM Screen / Reference Tab
* **Display Tab:** Monitor live scene/token metadata byte usage, toggle **Spellcast FX**, and configure stacked Physical (red) / Stun (orange) wound bars and centered name labels beneath linked map tokens.
* **GM Screen / Reference Tab:** Searchable SR3 quick-reference tables for formulas, TNs, defaulting, combat modifiers, visibility, magic, Matrix, and vehicles.

### 8. This app was created for personal use. If you chanced upon this repo and decided to use it, know that it is not officially supported by OBR. There isn't any official support for anything not officially supported. Use at your own risk. I did as much bounds checking, XSS testing and input validation as I could, but the Matrix is a dangerous place Chummer. Move with caution and have fun. --- for any gripes reach out mantuhray on discord. Leave the support at OBR alone. This ain't their circus or their monkey . . .yet.
