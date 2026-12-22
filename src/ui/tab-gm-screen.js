/**
 * Searchable SR3 quick-reference GM Screen / Player Reference tables.
 */
import { escapeHtml } from 'https://sr3-owlbear-deck.onrender.com/src/ui/dom-utils.js';
import { setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';


const GM_SECTIONS = [
  {
    id: 'formulas',
    title: 'Core Formulas & Dice Pools',
    rows: [
      ['Reaction (Physical)', 'floor((Quickness + Intelligence) / 2) + Modifiers', 'Base physical reflexes'],
      ['Reaction (Astral)', 'Intelligence', 'No cyberware/physical mods'],
      ['Reaction (Matrix)', 'Intelligence + (Response Increase × 2)', 'Deck Response only'],
      ['Reaction (Rigger)', 'Reaction + (VCR Rating × 2)', 'Jacked into adapted vehicle'],
      ['Initiative (Physical)', 'Reaction + 1D6 (+ extra Initiative Dice)', 'No Rule of 6; -10 per Pass'],
      ['Initiative (Astral)', '(Intelligence + 20) + 1D6', 'Astral projection only'],
      ['Combat Pool', 'floor((Quickness + Intelligence + Willpower) / 2)', '-1 die per 2 pts Armor > QCK'],
      ['Spell Pool', 'floor((Intelligence + Willpower + Magic) / 3)', 'Max Sorcery skill on cast'],
      ['Astral Combat Pool', 'floor((Intelligence + Willpower + Charisma) / 2)', 'Astral combat only'],
      ['Hacking Pool', 'floor((Intelligence + MPCP) / 3)', 'Blocked vs Gray/Black IC'],
      ['Control Pool', 'Reaction + (VCR Rating × 2)', 'Rigged vehicles/drones only']
    ]
  },
  {
    id: 'tests',
    title: 'Target Numbers, Defaulting & Condition Monitor',
    rows: [
      ['Difficulty TNs', 'Simple 2 • Routine 3 • Avg 4 • Chal 5 • Diff 6 • Stren 7 • Extr 8 • Near Imp 10+', 'Minimum modified TN is always 2'],
      ['Rule of One / Six', 'All 1s = Critical Glitch • 6s explode (6 + re-roll) for TN > 6', 'Rule of 6 never applies to Init'],
      ['Default: Skill → Skill', '+2 TN • Roll Default Skill + up to ½ Skill in Pool dice', 'Must be in same skill box'],
      ['Default: Skill → Spec', '+3 TN • Roll Specialization + up to ½ Base Skill in Pool dice', 'Cannot default from own base'],
      ['Default: Skill → Attr', '+4 TN • Roll Linked Attribute • 0 Pool dice allowed', 'Blocked if modified TN ≥ 8'],
      ['Light Wound (1–2 Boxes)', '+1 TN to all tests • -1 Initiative Score', 'Applies to Phys & Stun separately'],
      ['Moderate Wound (3–5 Boxes)', '+2 TN to all tests • -2 Initiative Score', 'Penalties stack across tracks'],
      ['Serious Wound (6–9 Boxes)', '+3 TN to all tests • -3 Initiative Score', 'Requires Biotech / Heal'],
      ['Deadly (10 Boxes)', 'Incapacitated / Unconscious (Stun) or Dying (Physical)', 'Overflow beyond 10 = fatal risk']
    ]
  },
  {
    id: 'combat',
    title: 'Ranged & Melee Combat Modifiers',
    rows: [
      ['Smartlink / Laser Sight', '-2 TN (Smartlink) • -1 TN (Laser Sight)', 'Cannot combine with Take Aim'],
      ['Take Aim', '-1 TN per Simple Action spent aiming (up to floor(INT / 2))', 'Lost if attacker moves/damaged'],
      ['Attacker Movement', 'Walking: +1 TN • Running: +4 TN', 'Gyro-mount reduces walk/run'],
      ['Target Movement / Cover', 'Target Running: +2 TN • Light Cover: +2 • Partial: +4 • Blind: +8', 'Prone target: +1 ranged / -2 melee'],
      ['Recoil', '+1 TN per round fired in phase minus Recoil Compensation', 'Resets at end of Combat Phase'],
      ['Burst-Fire (BF, 3 rds)', '+3 Power, +1 Damage Level, +3 uncompensated recoil', 'Simple Action'],
      ['Full-Auto (FA, 4–10 rds)', '+1 Power/rd, +1 Damage Level per 3 full rds, +1 recoil/rd', 'Complex Action'],
      ['Called Shot / Melee Reach', 'Called Shot: +4 TN (bypass armor or +1 Dmg) • Reach: -1 TN per pt', 'Friends in melee: +2 TN each'],
      ['Damage Staging', '+1 Level per 2 net attack succ • -1 Level per 2 soak succ', 'Armor ≥ Power converts Phys → Stun']
    ]
  },
  {
    id: 'visibility',
    title: 'Lighting & Visibility Matrix',
    rows: [
      ['Normal / Daylight', 'Normal: +0 • Low-Light: +0 • Thermographic: +0', 'Baseline visibility'],
      ['Partial Light / Glare', 'Normal: +1 • Low-Light: +0 • Thermographic: +0', 'Flare comp negates glare'],
      ['Minimal Light / Shadows', 'Normal: +2 • Low-Light: +0 • Thermographic: +0', 'Typical dark alley'],
      ['Total Darkness', 'Normal: +8 • Low-Light: +4 • Thermographic: +2', 'Thermal smoke blocks Thermo (+6)']
    ]
  },
  {
    id: 'magic',
    title: 'Magic, Drain & Astral Space',
    rows: [
      ['Spellcasting TN', 'Mana: Target Willpower • Physical: Target Body (or Object Res)', '+Background Count +Wound +Sustain'],
      ['Sustaining Spells', '+2 TN to all tests & -2 Initiative per sustained spell', 'Negated by Sustaining Focus'],
      ['Spell Drain', 'TN = floor(Force / 2) + Spell Mod • Resist with Willpower + Spell Pool', 'Physical Drain if Force > Magic'],
      ['Conjuring TN', 'Nature Spirit: Force • Hermetic Elemental: Force × 2 (rapid)', '1 service per net success'],
      ['Conjuring Drain', 'TN = Force • L (≤CHA), M (≤1.5×CHA), S (≤2×CHA), D (>2×CHA)', 'Physical Drain if Force > Magic'],
      ['Astral Attributes', 'Body = WIL • Quickness = INT • Strength = CHA • Armor = 0', 'Base Astral Melee Damage = (CHA)M']
    ]
  },
  {
    id: 'matrix',
    title: 'The Matrix, Alerts & IC',
    rows: [
      ['Host Format', 'Security Code - Security Rating / Access / Control / Index / Files / Slave', 'e.g., Orange-6 / 6 / 7 / 5 / 6 / 6'],
      ['Host Alerts', 'No Alert: +0 TN • Passive Alert: +2 TN • Active Alert: +4 TN + IC', 'Triggered by Security Tally steps'],
      ['White IC', 'Damages Cyberdeck / Persona Condition Monitor (10 boxes)', 'Hardening reduces Power; Pool ok'],
      ['Gray IC', 'Inflicts Stun Biofeedback (resisted by Willpower)', 'NO Hacking Pool allowed to soak'],
      ['Black IC', 'Inflicts Physical/Lethal Biofeedback (resisted by Willpower/Body)', 'NO Hacking Pool; Dump Shock at 10']
    ]
  },
  {
    id: 'vehicles',
    title: 'Vehicles, Drones & Rigging',
    rows: [
      ['Maneuver Score', 'Open Test: Vehicle Skill + Control Pool - Handling', 'Determines position/pursuit'],
      ['Crash / Ram Damage', 'Base Power = Speed / 10 (modified by Body differential)', 'Resisted with Vehicle Body + Armor'],
      ['Sensor-Enhanced Gunnery', 'Gunnery Skill + Control Pool vs Target Signature (minus Sensor)', 'Uses Vehicle Sensor Rating']
    ]
  },
  {
    id: 'flow_turn_init',
    title: 'Flowchart: Turn, Initiative & Action Economy',
    rows: [
      ['1. Turn Start', 'New Turn resets Pass to 1, clears recoil/actions, and refreshes dice pools', 'SR3 p. 103'],
      ['2. Roll Initiative', 'Roll Reaction + Init Dice (no Rule of 6). Astral projection: INT + 20 + 1D6', 'SR3 pp. 103, 174'],
      ['3. Act in Pass', 'Highest score acts first. Each Pass drops effective score by -10 (≤ 0 sits out)', 'SR3 p. 103'],
      ['4. Spend Actions', 'Per Pass: 1 Complex Action OR up to 2 Simple Actions + Free Actions', 'SR3 p. 104'],
      ['5. Wounds & Sustaining', 'Wounds (-1/+2/+3) and sustained spells (-2/spell) adjust Init & TNs dynamically', 'SR3 pp. 109, 182']
    ]
  },
  {
    id: 'flow_ranged',
    title: 'Flowchart: Ranged Combat & Recoil',
    rows: [
      ['1. Firing Mode & Ammo', 'SS/SA (1 rd) • BF (3 rds: +3P, +1 Lvl) • FA (4–10 rds: +1P/rd, +1 Lvl/3 rds)', 'SR3 pp. 112–114'],
      ['2. Attack TN & Roll', 'Range TN + wounds/sustain/move/recoil/cover/aim/smartlink/vision vs skill + Combat Pool', 'SR3 pp. 110–116'],
      ['3. Dodge (Optional)', 'Defender spends Combat Pool vs TN 4 (+ wounds/sustain). Net hits = Attacker − Dodge', 'SR3 p. 122'],
      ['4. Stage & Soak', '+1 Lvl per 2 net hits. Resist with Body + Combat Pool vs (Power − Ballistic Armor)', 'SR3 pp. 113, 123'],
      ['5. Armor & Recoil', 'Armor ≥ Power converts Phys → Stun. Uncompensated recoil carries until phase/turn end', 'SR3 pp. 114, 123']
    ]
  },
  {
    id: 'flow_melee',
    title: 'Flowchart: Melee Combat & Counter-Strike',
    rows: [
      ['1. Attack TN & Roll', 'Base TN 4 + wounds/sustain/vision/reach/called shot vs Melee Skill + Combat Pool', 'SR3 pp. 120–122'],
      ['2. Opposed / Full Def', 'Opposed: Melee Skill + Pool vs TN 4 (or Attr +4 TN, 0 Pool). Full Def: Combat Pool vs TN 4', 'SR3 p. 122'],
      ['3. Compare Successes', 'Attacker wins → stage attack. Defender wins opposed melee → Defender counter-strikes', 'SR3 p. 122'],
      ['4. Stage & Soak', '+1 Lvl per 2 net hits. Resist with Body + Combat Pool vs (Power − Impact Armor)', 'SR3 pp. 113, 123']
    ]
  },
  {
    id: 'flow_explosives',
    title: 'Flowchart: Explosives & Blast AoE',
    rows: [
      ['1. Throw / Launch Roll', 'Range TN + attacker mods vs Throwing/Heavy Wpn Skill + Combat Pool', 'SR3 pp. 119–120'],
      ['2. Scatter Check', 'Roll scatter dice − throw successes = meters off target; clock die sets direction (0m = direct)', 'SR3 p. 120'],
      ['3. Blast Falloff', 'Per target: Adjusted Power = Base Power − (Distance in meters × Falloff). < 2 misses', 'SR3 p. 120'],
      ['4. Resist & Apply', 'Resist with Body vs (Adjusted Power − Armor). Stage down −1 Lvl per 2 soak successes', 'SR3 pp. 113, 120']
    ]
  },
  {
    id: 'flow_sorcery_astral',
    title: 'Flowchart: Sorcery, Drain & Astral Combat',
    rows: [
      ['1. Spellcasting Roll', 'Mana: Target WIL • Physical: Target BOD (or fixed/obj TN) + sustain/BG/wounds vs Sorcery + Focus + Spell Pool', 'SR3 pp. 178–181'],
      ['2. Spell Defense', 'Target may roll Spell Defense dice vs TN = Spell Force; subtract from casting successes', 'SR3 p. 180'],
      ['3. Spell Damage & Drain', 'Stage spell dmg; Drain TN = floor(Force/2) + mod. Physical drain if Force > Magic; resist WIL + Spell Pool', 'SR3 pp. 181–182'],
      ['4. Astral & Dual Targets', 'Astral/dual targets fight on astral plane (Base Dmg = CHA M, Resist = WIL). No grounding', 'SR3 pp. 174–178']
    ]
  },
  {
    id: 'flow_matrix',
    title: 'Flowchart: Matrix Ops, IC & Biofeedback',
    rows: [
      ['1. System Operation', 'Computer Skill (capped by utility) + Hacking Pool vs Subsystem + Alert + wounds; Host vs DF', 'SR3 pp. 210, 213–214'],
      ['2. Security Tally', 'Stealth ops add net Host hits; overt ops add +2 + net Host hits. Reaches threshold → alert/IC', 'SR3 pp. 214–215'],
      ['3. Cybercombat Roll', 'Attack Skill/IC + Hack Pool vs Target DF; Defense = Evasion/Shield/IC + Hack Pool vs Utility/DF', 'SR3 pp. 220–222'],
      ['4. IC & Dump Shock', 'White: Persona (Bod + Pool, Hardening/Armor). Gray/Black: Stun/Phys biofeedback (WIL only, no Pool). 10/10 → Dump Shock', 'SR3 pp. 221–222']
    ]
  },
  {
    id: 'flow_rigging_veh',
    title: 'Flowchart: Rigging, Gunnery, Ram & Crash',
    rows: [
      ['1. Jumped-In vs Autopilot', 'Jumped-In (VCR): Rigger Rea/Init/Control Pool, Handling − VCR (min 2), 50% Stun feedback. Autopilot: Pilot/Autonav', 'SR3 pp. 139, 146, 149'],
      ['2. Maneuver & Gunnery', 'Maneuver (open): Skill + Control − Handling. Gunnery: Gunnery + Control vs (Sig − floor(Sensor/2))', 'SR3 pp. 143, 146'],
      ['3. Ramming & Hardened', 'Ram Power = floor(Speed/10) + Body diff (T-Bone M, Head-On S). Vehicle armor bounces ≤ Power, else floor(Armor/2) soak', 'SR3 pp. 144, 149'],
      ['4. Crash Test', 'Required on Serious/Deadly vehicle hit or ≥ 10 Phys boxes: Skill + Control vs Handling + mods', 'SR3 p. 149']
    ]
  }
];

let openSectionIds = new Set(['formulas', 'combat']);
let searchQuery = '';

export function renderGmScreenTab(container, state) {
  const q = searchQuery.trim().toLowerCase();
  const filteredSections = GM_SECTIONS.map((sec) => {
    if (!q) return sec;
    const titleMatch = sec.title.toLowerCase().includes(q);
    const matchingRows = sec.rows.filter(
      (r) =>
        r[0].toLowerCase().includes(q) ||
        r[1].toLowerCase().includes(q) ||
        r[2].toLowerCase().includes(q)
    );
    if (titleMatch) return sec;
    if (matchingRows.length > 0) return { ...sec, rows: matchingRows };
    return null;
  }).filter(Boolean);

  container.innerHTML = `
    <div style="display: flex; gap: 6px; margin-bottom: 10px; align-items: center;">
      <input
        type="text"
        class="form-control"
        id="gm-screen-search"
        placeholder="Filter rules, TNs, formulas (e.g. Drain, Recoil, Darkness, Pool)..."
        value="${escapeHtml(searchQuery)}"
      />
      <button type="button" class="btn btn-sm" id="btn-gm-expand-all">Expand</button>
      <button type="button" class="btn btn-sm" id="btn-gm-collapse-all">Collapse</button>
    </div>

    ${
      filteredSections.length === 0
        ? `<div class="status-card" style="color: var(--text-muted); text-align: center;">No reference entries match "${escapeHtml(searchQuery)}".</div>`
        : filteredSections
            .map((sec) => {
              const isOpen = Boolean(q) || openSectionIds.has(sec.id);
              return `
                <div class="entity-card">
                  <div class="entity-header" data-gm-sec="${sec.id}">
                    <div class="entity-title-group">
                      <span class="entity-chevron">${isOpen ? '▼' : '▶'}</span>
                      <span class="entity-name" style="color: var(--accent-primary);">${sec.title}</span>
                    </div>
                    <span class="badge">${sec.rows.length}</span>
                  </div>
                  ${
                    isOpen
                      ? `
                    <div class="entity-body" style="padding: 6px 8px;">
                      <table class="gm-ref-table">
                        <thead>
                          <tr>
                            <th style="width: 30%;">Rule / Topic</th>
                            <th style="width: 44%;">Formula / Modifier</th>
                            <th style="width: 26%;">Notes</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${sec.rows
                            .map(
                              (row) => `
                            <tr>
                              <td><strong>${row[0]}</strong></td>
                              <td class="gm-ref-mono" style="white-space: normal;">${row[1]}</td>
                              <td style="color: var(--text-muted);">${row[2]}</td>
                            </tr>
                          `
                            )
                            .join('')}
                        </tbody>
                      </table>
                    </div>
                  `
                      : ''
                  }
                </div>
              `;
            })
            .join('')
    }
  `;

  const triggerRerender = () => setState({ activeTab: state.activeTab });

  const searchInput = container.querySelector('#gm-screen-search');
  searchInput?.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    const caret = e.target.selectionStart;
    triggerRerender();
    const nextInput = document.getElementById('gm-screen-search');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(caret, caret);
    }
  });

  container.querySelector('#btn-gm-expand-all')?.addEventListener('click', () => {
    openSectionIds = new Set(GM_SECTIONS.map((s) => s.id));
    triggerRerender();
  });

  container.querySelector('#btn-gm-collapse-all')?.addEventListener('click', () => {
    openSectionIds.clear();
    triggerRerender();
  });

  container.querySelectorAll('[data-gm-sec]').forEach((header) => {
    header.addEventListener('click', () => {
      const id = header.dataset.gmSec;
      if (openSectionIds.has(id)) {
        openSectionIds.delete(id);
      } else {
        openSectionIds.add(id);
      }
      triggerRerender();
    });
  });
}
