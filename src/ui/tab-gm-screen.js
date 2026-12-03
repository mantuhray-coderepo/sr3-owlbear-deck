import { setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"');
}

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
  }
];

let openSectionIds = new Set(['formulas', 'combat']);
let searchQuery = '';

export function renderGmScreenTab(container, state) {
  if (state.playerRole !== 'GM') {
    container.innerHTML = `
      <div class="status-card">
        <p><strong>GM Access Only</strong></p>
        <p style="color: var(--text-muted); margin-top: 6px;">
          The GM Screen reference charts are restricted to the Game Master.
        </p>
      </div>
    `;
    return;
  }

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
