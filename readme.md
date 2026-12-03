# SR3 Tactical — Shadowrun 3rd Edition Command Deck for Owlbear Rodeo

**SR3 Tactical** is a comprehensive, rules-accurate tactical dashboard and automation extension built for **Shadowrun 3rd Edition (SR3)** in **Owlbear Rodeo (OBR)**. Designed around a dark cyber-tactical interface, it streamlines initiative passes, wound and environment modifiers, ranged/melee combat resolution, spellcasting and drain, spirit conjuring, astral space, matrix operations, cybercombat, and map token status bars—all while consuming **0 bytes** of Owlbear Rodeo Room Metadata.

![SR3 Tactical Main Dashboard Overview](docs/screenshots/01-dashboard-overview.png)
> *Placeholder: Replace `docs/screenshots/01-dashboard-overview.png` with a wide screenshot of the SR3 Tactical panel open alongside an active Owlbear Rodeo battlemap.*

---

## Table of Contents
1. [Key Features](#key-features)
2. [Installation & Setup](#installation--setup)
3. [Architecture & Metadata Footprint](#architecture--metadata-footprint)
4. [Tab-by-Tab User & GM Guide](#tab-by-tab-user--gm-guide)
   - [1. Roster Tab & Map Token Integration](#1-roster-tab--map-token-integration)
   - [2. Combat Tab (Initiative, Resolver & Modifiers)](#2-combat-tab-initiative-resolver--modifiers)
   - [3. Dice / Log Tab & Dice+ 3D Integration](#3-dice--log-tab--dice-3d-integration)
   - [4. Matrix Tab (Host Operations & Cybercombat)](#4-matrix-tab-host-operations--cybercombat)
   - [5. Astral Tab (Sorcery, Conjuring & Astral Space)](#5-astral-tab-sorcery-conjuring--astral-space)
   - [6. Display Tab (GM Only — Token Status Bars & Storage)](#6-display-tab-gm-only--token-status-bars--storage)
   - [7. GM Screen Tab (GM Only — Searchable SR3 Reference)](#7-gm-screen-tab-gm-only--searchable-sr3-reference)
5. [JSON Import / Export Schema](#json-import--export-schema)

---

## Key Features

* **Zero Room Metadata Footprint:** Uses `OBR.scene` and item metadata exclusively, leaving 100% of your room's 16 KB room-wide metadata quota untouched.
* **Authentic SR3 Rules Engine:**
  * **Rule of Six & Rule of One:** Exploding 6s (`6 + re-roll` to overcome TN > 6), minimum TN 2 floor, and all-1s Critical Glitch detection.
  * **Multi-Pass Initiative:** Automatic `-10` Initiative Pass progression, real-time Physical/Stun wound penalty adjustments, sustained spell penalties (`-2` Init / `+2` TN), and per-phase action economy tracking (`Free`, `Simple 1`, `Simple 2`, `Complex`).
  * **Automated Combat Staging:** Burst-Fire (`+3 Power, +1 Level`) and Full-Auto (`+1 Power/rd, +1 Level per 3 rds`) calculations, recoil accumulation, armor-to-stun conversion, and damage staging (`+1` level per 2 net successes, `-1` level per 2 soak successes).
* **Dual-Mode Dice Rolling:** Roll instantly with the built-in **Text Console RNG** or broadcast physics-based 3D dice directly to the **Dice+** extension.
* **Scale-Aware Map Token Attachments:** Automatically renders centered **Red (Physical)** and **Orange (Stun)** condition bars and entity names beneath linked map tokens, resizing dynamically when tokens scale and hiding automatically when tokens are hidden.

---

## Installation & Setup

### Adding the Extension to Owlbear Rodeo
1. Open your Owlbear Rodeo profile and navigate to **Extensions → Custom Extensions**.
2. Click **Add Extension** and paste your hosted `manifest.json` URL (e.g., `https://sr3-owlbear-deck.onrender.com/manifest.json`).
3. Open any Owlbear Rodeo room, click the **Extensions** menu in the top-left toolbar, and enable **SR3 Tactical**.
4. *(Optional)* Enable the **Dice+** extension in the same room if you wish to use 3D physics dice rolling.

![Installing SR3 Tactical in Owlbear Rodeo](docs/screenshots/02-extension-install.png)
> *Placeholder: Replace `docs/screenshots/02-extension-install.png` with a screenshot of the Owlbear Rodeo Extensions popover showing SR3 Tactical enabled.*

---

## Architecture & Metadata Footprint

To ensure stability in multi-player sessions and avoid Owlbear Rodeo's 16 KB Room Metadata cap, SR3 Tactical partitions state cleanly:

| Storage Layer | Key | Average Size | Contents |
| :--- | :--- | :--- | :--- |
| **Room Metadata** | *None* | **0 Bytes** | Completely unused (`0 / 16,384` bytes). |
| **Scene Metadata** | `com.sr3-tactical.deck/encounter` | **~8–14 KB** | Turn/Pass state, scene lighting/weather, Matrix Host ratings/tally, Display config, entity roster, and the last 50 shared roll logs. |
| **Token Metadata** | `com.sr3-tactical.deck/combatant` | **~700 B / token** | Synchronized combatant state mirrored onto linked character tokens. |
| **Attachment Metadata** | `com.sr3-tactical.deck/attachment` | **~60 B / shape** | Tag metadata linking stacked Red/Orange status bars and name labels to parent tokens. |

---

## Tab-by-Tab User & GM Guide

### 1. Roster Tab & Map Token Integration

The **Roster** tab is the central directory for all **PCs**, **NPCs**, **Vehicles/Drones**, **Critters/Spirits**, **Matrix Personas**, and **IC Constructs** in the active scene.

* **Adding Entities:**
  * **Canvas Context Menu:** Right-click any character token on the map and select **Add to SR3 Roster**. Once linked, right-clicking the token provides **Add to SR3 Initiative** / **Remove from SR3 Initiative**.
  * **Manual Creation & JSON Import:** GMs can click **+ Add Entity** to configure attributes, armor, skills, vision modes, and categorized reflex enhancements, or use **Import JSON** / **Export JSON** to load pre-built runners and encounter squads.
* **Player vs. GM Visibility:** GMs see all entities and can toggle the **Visible / Hidden** pill on any card. Players only see entities marked **Visible** or explicitly assigned to them via **Assigned Player**.

![Roster Tab and Token Context Menu](docs/screenshots/03-roster-and-context-menu.png)
> *Placeholder: Replace `docs/screenshots/03-roster-and-context-menu.png` with a screenshot showing expanded Roster cards alongside the right-click token context menu on the map.*

---

### 2. Combat Tab (Initiative, Resolver & Modifiers)

The **Combat** tab is divided into three specialized sub-tabs:

#### A. Initiative Sub-Tab
* **Turn & Pass Progression:** Click **Roll All Init** (or individual **Init** buttons) to roll `Reaction + xD6` minus active wound and sustaining penalties. Click **Next Phase ▶** to step through active combatants; once every eligible combatant has acted, the tracker automatically subtracts `10` for the next **Initiative Pass** and resets phase action checkboxes. When all passes conclude, **New Turn** increments the Turn counter and automatically refreshes all Dice Pools.
* **Consumable Dice Pools:** Each initiative card displays live `current / max` pips for **Combat**, **Spell**, **Astral**, **Control**, and **Hacking** pools with `-` / `+` buttons for spending dice mid-pass.
* **Action Economy Checkboxes:** Track **Free**, **Simple 1**, **Simple 2**, and **Complex** actions per phase (checking **Complex** automatically locks out Simple actions, and vice versa).

![Combat Initiative Sub-Tab](docs/screenshots/04-combat-initiative.png)
> *Placeholder: Replace `docs/screenshots/04-combat-initiative.png` with a screenshot of the active Initiative order showing highlighted turn cards, consumable dice pool pips, and action checkboxes.*

#### B. Resolve Attack Sub-Tab
A guided 3-step combat workflow for both **Ranged** and **Melee** engagements:
1. **Attack Setup & Roll:** Select Attacker and Defender, Weapon Skill, Combat Pool dice to spend, Firing Mode (`SS`, `SA`, `BF`, `FA`), Range Band, Cover, Called Shot, and Recoil Compensation. Automatically deducts spent Combat Pool and adds uncompensated recoil to the attacker for the rest of the phase.
2. **Defender Dodge / Opposed Melee:** Rolls Ranged Dodge (`Combat Pool vs. TN 4 + mods`), Opposed Melee (`Weapon/Unarmed Skill + Pool`, or Attribute defaulting at `+4 TN`), or Full Defense (`Combat Pool vs. TN 4`), detecting ties, evasions, or melee counter-strikes.
3. **Damage Resistance ("Soak") & Staging:** Compares Ballistic/Impact armor against modified Power (converting Physical damage to **Stun** if `Armor >= Power`), stages damage up/down by net successes, rolls `Body + Soak Pool`, and offers a one-click **Apply Damage Boxes** button.

![Automated Combat Attack & Soak Resolver](docs/screenshots/05-combat-resolver.png)
> *Placeholder: Replace `docs/screenshots/05-combat-resolver.png` with a screenshot of the 3-step Resolve Attack screen showing calculated TN breakdowns and damage soak staging.*

#### C. Modifiers & Pools Sub-Tab
* **Global Scene Environment:** GMs set scene-wide **Lighting** (`Normal`, `Partial +1`, `Minimal +2`, `Total Darkness +8`), **Weather / Smoke**, and **Astral Background Count**. Visual penalties are automatically mitigated for characters with **Low-Light** or **Thermographic** vision.
* **Interactive Condition Monitors:** Click boxes `1–10` on the **Physical** or **Stun** tracks to apply wounds (`+1`, `+2`, `+3`, `Down/KO`), immediately updating both TN modifiers and Initiative scores across the app.
* **Categorized Reflex Enhancements:** Add and toggle enhancements with explicit sources (`+2D6 [Cyberware]`, `+1D6 [Magic Focus]`, `+1 Reaction [Spell / Magic]`, etc.) without editing base attributes.

![Combat Modifiers and Scene Environment](docs/screenshots/06-combat-modifiers.png)
> *Placeholder: Replace `docs/screenshots/06-combat-modifiers.png` with a screenshot of the Global Scene Environment controls, Condition Monitor tracks, and Reflex Enhancements list.*

---

### 3. Dice / Log Tab & Dice+ 3D Integration

* **Dual Roller Engine Toggle:** Switch seamlessly between **Text Console** (instant built-in RNG) and **Dice+ 3D** (sends `${count}d6!!` compounding dice requests to the Dice+ extension via `OBR.broadcast`).
* **Fast Roll Controls:** Adjust **Dice Count (D6)**, **Base TN**, and **TN Modifier** via steppers or quick-preset TN buttons (`TN 2` through `TN 10`), choose **Success Test**, **Open Test**, or **Initiative**, and toggle **Rule of Six**.
* **Shared Room Roll Log:** All rolls—manual or automated—are persisted to the scene log (up to 50 recent entries) with roller name, engine tag (`TXT` or `3D`), individual die pips (highlighting successes and exploded 6s), net successes, and **Critical Glitch** alerts.

![Dice Roller and Shared Room Log](docs/screenshots/07-dice-roller-and-log.png)
> *Placeholder: Replace `docs/screenshots/07-dice-roller-and-log.png` with a screenshot of the Dice / Log tab alongside 3D dice rolling on the canvas.*

---

### 4. Matrix Tab (Host Operations & Cybercombat)

* **Host & Operations Sub-Tab:** Configure the active Matrix Host's **Security Code** (`Blue`, `Green`, `Orange`, `Red`), **Security Rating**, Subsystem Ratings (`Access`, `Control`, `Index`, `Files`, `Slave`), **Alert State** (`None`, `Passive +2 TN`, `Active +4 TN`), and **Security Tally / Sheaf Threshold**. Execute system operations (`Locate File`, `Download/Edit`, `Control Slave`, `Deceive`, `Crash IC`, `Graceful Log Off`) with automatic tally tracking and Persona Condition Monitor (`0–10`) management.
* **Cybercombat & IC Sub-Tab:** Resolve offensive utilities and **White**, **Gray**, or **Black IC** attacks. Enforces SR3 biofeedback rules—blocking Hacking Pool dice during Gray (Stun) and Black (Physical) IC resistance tests while applying Cyberdeck Hardening against Persona attacks.

![Matrix Host Operations and Cybercombat](docs/screenshots/08-matrix-tab.png)
> *Placeholder: Replace `docs/screenshots/08-matrix-tab.png` with a screenshot of the Matrix tab displaying Host subsystem ratings, Security Tally, and Cybercombat resolution.*

---

### 5. Astral Tab (Sorcery, Conjuring & Astral Space)

* **Sorcery & Drain:** Cast **Mana** or **Physical** spells with Spell Pool allocation, Focus bonus dice, Target Attribute TNs (`Willpower` or `Body`), **Spell Defense** opposition, and **Background Count** penalties. Automatically computes Drain TN (`floor(Force / 2)`), flags **Physical Drain** when `Force > Magic`, stages Drain resistance, and applies Drain boxes or `+1 Sustained Spell` with one click.
* **Conjuring & Spirits:** Summon **Hermetic Elementals** (`TN = Force × 2`) or **Shamanic Nature Spirits** (`TN = Force`), resist Conjuring Drain based on Force vs. Charisma, track remaining **Services**, and click **Spawn** to instantiate the spirit directly into the Scene Roster and Initiative order.
* **Astral Space:** Toggle between **Physical**, **Astral Perception (Dual-Natured)**, and **Astral Projection**, roll Astral Initiative (`(Intelligence + 20) + 1D6`), and resolve **Astral Combat** with Weapon Focus bonuses.

![Magic and Astral Space Tab](docs/screenshots/09-astral-tab.png)
> *Placeholder: Replace `docs/screenshots/09-astral-tab.png` with a screenshot of the Astral tab showing Sorcery & Drain or Active Spirits & Services.*

---

### 6. Display Tab (GM Only — Token Status Bars & Storage)

Visible exclusively to the **GM**, the **Display** tab controls canvas token attachments and monitors scene storage:
* **Stacked Condition Bars:** Attaches centered **Red (Physical)** and **Orange (Stun)** bars beneath every linked map token. Bars start empty at `0` wounds and fill proportionally from left to right as damage is taken (`1–10` boxes).
* **Scale & Visibility Sync:** Attachments automatically reposition when tokens are moved or resized, and hide automatically whenever a token is hidden on the map or marked **Hidden** in the Roster.
* **Live Metadata Monitor:** Displays real-time byte usage for Scene Metadata (`encounter`), linked Token Metadata, and Attachment Metadata, along with a **Prune Roll Log** button.

![GM Display Configuration and Map Status Bars](docs/screenshots/10-display-and-token-bars.png)
> *Placeholder: Replace `docs/screenshots/10-display-and-token-bars.png` with a screenshot showing the Display tab controls next to tokens on the map with stacked Red/Orange bars and centered names.*

---

### 7. GM Screen Tab (GM Only — Searchable SR3 Reference)

Visible exclusively to the **GM**, the **GM Screen** provides collapsible, real-time searchable reference tables covering:
* Core Attribute, Reaction, Initiative, and Dice Pool formulas
* Difficulty TNs, Defaulting penalties (`+2` / `+3` / `+4`), and Wound modifiers
* Ranged, Recoil, Burst/Full-Auto, and Melee modifiers
* Lighting & Low-Light / Thermographic Visibility matrix
* Magic, Sustaining, Drain, and Astral Space formulas
* Matrix Host ratings, Alerts, and White/Gray/Black IC rules
* Vehicle Maneuver, Crash, and Sensor-Enhanced Gunnery formulas

![GM Screen Quick Reference](docs/screenshots/11-gm-screen.png)
> *Placeholder: Replace `docs/screenshots/11-gm-screen.png` with a screenshot of the GM Screen tab with filtered SR3 reference tables.*

---

## JSON Import / Export Schema

You can import single entities or arrays of entities under **Roster → Import JSON**. Below is a complete example entity template:

```json
[
  {
    "name": "Dave (Street Samurai)",
    "type": "pc",
    "metatype": "Human",
    "isVisible": true,
    "inInitiative": true,
    "vision": "thermographic",
    "smartlinkActive": true,
    "attributes": {
      "body": 6,
      "quickness": 6,
      "strength": 7,
      "charisma": 3,
      "intelligence": 6,
      "willpower": 3,
      "essence": 0.1,
      "magic": 0
    },
    "enhancements": [
      {
        "name": "Reflex Boost (Lvl 2)",
        "source": "cyberware",
        "reactionMod": 4,
        "initDiceMod": 2,
        "active": true
      },
      {
        "name": "Reaction Enhancer",
        "source": "cyberware",
        "reactionMod": 1,
        "initDiceMod": 0,
        "active": true
      }
    ],
    "armor": {
      "ballistic": 5,
      "impact": 3
    },
    "skills": "Pistols 6, Submachine Guns 6, Cyber-Implant Weaponry (Spurs) 4(6)",
    "powersOrSpells": "Retractable Spurs (7M), Ares Predator II (9M)",
    "notes": "Smartlink-2, Thermographic Eyes, Trauma Damper"
  }
]
```
