import {
  ENHANCEMENT_SOURCES,
  ENHANCEMENT_SOURCE_LABELS,
  ENTITY_TYPES,
  ENTITY_TYPE_LABELS,
  VISION_LABELS,
  VISION_MODES
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import {
  importEntitiesBatch,
  saveEntity
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import {
  createDefaultEntity,
  createEnhancement,
  parseImportedJSON
} from 'https://sr3-owlbear-deck.onrender.com/src/integrations/encounter-io.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"');
}

function renderDynamicFields(entity) {
  if (entity.type === ENTITY_TYPES.VEHICLE) {
    const v = entity.vehicle || {};
    return `
      <div class="section-divider">Vehicle / Drone Statistics</div>
      <div class="form-row">
        <div class="form-group"><label>Handling</label><input type="number" class="form-control" name="vehicle.handling" value="${v.handling ?? 4}" /></div>
        <div class="form-group"><label>Speed</label><input type="number" class="form-control" name="vehicle.speed" value="${v.speed ?? 100}" /></div>
        <div class="form-group"><label>Acceleration</label><input type="number" class="form-control" name="vehicle.accel" value="${v.accel ?? 10}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Body</label><input type="number" class="form-control" name="vehicle.body" value="${v.body ?? 3}" /></div>
        <div class="form-group"><label>Armor</label><input type="number" class="form-control" name="vehicle.armor" value="${v.armor ?? 0}" /></div>
        <div class="form-group"><label>Signature</label><input type="number" class="form-control" name="vehicle.sig" value="${v.sig ?? 2}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Autonav</label><input type="number" class="form-control" name="vehicle.autonav" value="${v.autonav ?? 2}" /></div>
        <div class="form-group"><label>Pilot</label><input type="number" class="form-control" name="vehicle.pilot" value="${v.pilot ?? 0}" /></div>
        <div class="form-group"><label>Sensor</label><input type="number" class="form-control" name="vehicle.sensor" value="${v.sensor ?? 2}" /></div>
      </div>
    `;
  }

  if (entity.type === ENTITY_TYPES.MATRIX) {
    const a = entity.attributes || {};
    const d = entity.deck || {};
    return `
      <div class="section-divider">Decker & Cyberdeck Specs</div>
      <div class="form-row">
        <div class="form-group"><label>Intelligence</label><input type="number" class="form-control" name="attributes.intelligence" value="${a.intelligence ?? 5}" /></div>
        <div class="form-group"><label>Willpower</label><input type="number" class="form-control" name="attributes.willpower" value="${a.willpower ?? 5}" /></div>
        <div class="form-group"><label>MPCP</label><input type="number" class="form-control" name="deck.mpcp" value="${d.mpcp ?? 6}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Hardening</label><input type="number" class="form-control" name="deck.hardening" value="${d.hardening ?? 2}" /></div>
        <div class="form-group"><label>Response Inc.</label><input type="number" class="form-control" name="deck.responseIncrease" value="${d.responseIncrease ?? 1}" /></div>
        <div class="form-group"><label>Detection Factor</label><input type="number" class="form-control" name="deck.detectionFactor" value="${d.detectionFactor ?? 6}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Active Mem (MP)</label><input type="number" class="form-control" name="deck.activeMem" value="${d.activeMem ?? 200}" /></div>
        <div class="form-group"><label>Storage Mem (MP)</label><input type="number" class="form-control" name="deck.storageMem" value="${d.storageMem ?? 500}" /></div>
        <div class="form-group"><label>I/O Speed</label><input type="number" class="form-control" name="deck.ioSpeed" value="${d.ioSpeed ?? 200}" /></div>
      </div>
    `;
  }

  if (entity.type === ENTITY_TYPES.IC) {
    const ic = entity.ic || {};
    return `
      <div class="section-divider">Intrusion Countermeasures (IC)</div>
      <div class="form-row">
        <div class="form-group">
          <label>IC Class</label>
          <select class="form-control" name="ic.icClass">
            ${['White', 'Gray', 'Black']
              .map((c) => `<option value="${c}" ${ic.icClass === c ? 'selected' : ''}>${c} IC</option>`)
              .join('')}
          </select>
        </div>
        <div class="form-group">
          <label>IC Type</label>
          <input type="text" class="form-control" name="ic.icType" value="${escapeHtml(ic.icType || 'Probe')}" placeholder="Probe, Tar Baby, Killer, Black Hammer..." />
        </div>
        <div class="form-group">
          <label>Rating</label>
          <input type="number" class="form-control" name="ic.rating" value="${ic.rating ?? 4}" />
        </div>
      </div>
    `;
  }

  const a = entity.attributes || {};
  const ar = entity.armor || {};
  const rig = entity.rigging || {};
  const enhancements = Array.isArray(entity.enhancements) ? entity.enhancements : [];

  return `
    <div class="section-divider">Physical & Mental Attributes</div>
    <div class="form-row">
      <div class="form-group"><label>Body</label><input type="number" class="form-control" name="attributes.body" value="${a.body ?? 4}" /></div>
      <div class="form-group"><label>Quickness</label><input type="number" class="form-control" name="attributes.quickness" value="${a.quickness ?? 4}" /></div>
      <div class="form-group"><label>Strength</label><input type="number" class="form-control" name="attributes.strength" value="${a.strength ?? 4}" /></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Charisma</label><input type="number" class="form-control" name="attributes.charisma" value="${a.charisma ?? 3}" /></div>
      <div class="form-group"><label>Intelligence</label><input type="number" class="form-control" name="attributes.intelligence" value="${a.intelligence ?? 4}" /></div>
      <div class="form-group"><label>Willpower</label><input type="number" class="form-control" name="attributes.willpower" value="${a.willpower ?? 4}" /></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Essence</label><input type="number" step="0.01" class="form-control" name="attributes.essence" value="${a.essence ?? 6}" /></div>
      <div class="form-group"><label>Magic</label><input type="number" class="form-control" name="attributes.magic" value="${a.magic ?? 0}" /></div>
      <div class="form-group">
        <label>Vision Mode</label>
        <select class="form-control" name="vision">
          ${Object.entries(VISION_LABELS)
            .map(
              ([val, label]) =>
                `<option value="${val}" ${(entity.vision || VISION_MODES.NORMAL) === val ? 'selected' : ''}>${label}</option>`
            )
            .join('')}
        </select>
      </div>
    </div>

    <div class="section-divider">Armor & Rigging</div>
    <div class="form-row">
      <div class="form-group"><label>Ballistic Armor</label><input type="number" min="0" class="form-control" name="armor.ballistic" value="${ar.ballistic ?? 0}" /></div>
      <div class="form-group"><label>Impact Armor</label><input type="number" min="0" class="form-control" name="armor.impact" value="${ar.impact ?? 0}" /></div>
      <div class="form-group"><label>VCR Rating</label><input type="number" min="0" max="3" class="form-control" name="rigging.vcrRating" value="${rig.vcrRating ?? 0}" /></div>
    </div>

    <div class="section-divider">Reflex & Initiative Enhancements</div>
    <div id="modal-enhancements-list">
      ${
        enhancements.length === 0
          ? `<p style="font-size: 11px; color: var(--text-muted); margin-bottom: 6px;">Base Reaction + 1D6 (no reflex enhancements added).</p>`
          : enhancements
              .map(
                (enh, idx) => `
              <div class="enh-row ${enh.active === false ? 'inactive' : ''}">
                <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
                  <input type="checkbox" data-modal-enh-toggle="${idx}" ${enh.active !== false ? 'checked' : ''} />
                  <span>
                    <strong>${escapeHtml(enh.name)}</strong>
                    <span class="badge" style="margin-left: 4px;">${escapeHtml(ENHANCEMENT_SOURCE_LABELS[enh.source] || enh.source)}</span>
                    <span style="font-family: var(--font-mono); font-size: 11px; color: var(--accent-primary); margin-left: 4px;">
                      ${enh.reactionMod ? `${enh.reactionMod >= 0 ? `+${enh.reactionMod}` : enh.reactionMod} Rea` : ''}
                      ${enh.initDiceMod ? `${enh.initDiceMod >= 0 ? `+${enh.initDiceMod}` : enh.initDiceMod}D6` : ''}
                    </span>
                  </span>
                </label>
                <button type="button" class="btn btn-sm btn-danger" data-modal-enh-del="${idx}">✕</button>
              </div>
            `
              )
              .join('')
      }
    </div>
    <div class="form-row" style="align-items: end; background: var(--bg-input); padding: 6px; border: 1px solid var(--border-color); border-radius: 4px;">
      <div class="form-group" style="margin-bottom: 0;">
        <label>Label</label>
        <input type="text" class="form-control" id="new-enh-name" placeholder="e.g. Reflex Boost" />
      </div>
      <div class="form-group" style="margin-bottom: 0;">
        <label>Source</label>
        <select class="form-control" id="new-enh-source">
          ${Object.entries(ENHANCEMENT_SOURCE_LABELS)
            .map(([val, label]) => `<option value="${val}">${label}</option>`)
            .join('')}
        </select>
      </div>
      <div class="form-group" style="margin-bottom: 0;">
        <label>+Rea / +D6</label>
        <div style="display: flex; gap: 4px;">
          <input type="number" class="form-control" id="new-enh-rea" value="2" title="Reaction Modifier" />
          <input type="number" class="form-control" id="new-enh-dice" value="1" title="Initiative Dice Modifier" />
        </div>
      </div>
      <button type="button" class="btn btn-sm btn-primary" id="btn-modal-add-enh">+ Add</button>
    </div>

    <div class="section-divider">Skills, Powers & Gear</div>
    <div class="form-group">
      <label>Key Active Skills</label>
      <input type="text" class="form-control" name="skills" value="${escapeHtml(entity.skills || '')}" placeholder="e.g., Pistols 6, Sorcery 6, Stealth 4..." />
    </div>
    <div class="form-group">
      <label>Spells / Spirit Powers / Cyberware / Weapons</label>
      <textarea class="form-control" rows="2" name="powersOrSpells">${escapeHtml(entity.powersOrSpells || '')}</textarea>
    </div>
  `;
}

function captureFormDraft(formEl, baseEntity, isGM) {
  const updated = JSON.parse(JSON.stringify(baseEntity));
  const formData = new FormData(formEl);

  if (isGM) {
    updated.isVisible = Boolean(formEl.querySelector('[name="isVisible"]')?.checked);
    updated.inInitiative = Boolean(formEl.querySelector('[name="inInitiative"]')?.checked);
  }

  for (const [key, rawVal] of formData.entries()) {
    if (key === 'isVisible' || key === 'inInitiative') continue;
    const parts = key.split('.');
    const isNumeric =
      key.startsWith('attributes.') ||
      key.startsWith('armor.') ||
      key.startsWith('rigging.') ||
      key.startsWith('vehicle.') ||
      (key.startsWith('deck.') && key !== 'deck.notes') ||
      key === 'ic.rating';

    const val = isNumeric ? Number(rawVal) || 0 : rawVal;

    if (parts.length === 2) {
      updated[parts[0]] = updated[parts[0]] || {};
      updated[parts[0]][parts[1]] = val;
    } else {
      updated[key] = val;
    }
  }
  return updated;
}

function renderEditModal(container, state) {
  const entity = state.modal.entity;
  const isGM = state.playerRole === 'GM';
  const characterTokens = state.items.filter((i) => i.layer === 'CHARACTER' || i.type === 'IMAGE');

  container.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-panel">
        <div class="modal-header">
          <strong>Configure SR3 Entity</strong>
          <button class="btn btn-sm" id="modal-close">✕</button>
        </div>
        <form class="modal-body" id="entity-form">
          <div class="form-row">
            <div class="form-group">
              <label>Entity Type</label>
              <select class="form-control" name="type" id="entity-type-select" ${!isGM ? 'disabled' : ''}>
                ${Object.entries(ENTITY_TYPE_LABELS)
                  .map(
                    ([val, label]) =>
                      `<option value="${val}" ${entity.type === val ? 'selected' : ''}>${label}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="form-group">
              <label>Name / Handle</label>
              <input type="text" class="form-control" name="name" value="${escapeHtml(entity.name)}" required />
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label>Assigned Player (Token Owner)</label>
              <select class="form-control" name="ownerId" ${!isGM ? 'disabled' : ''}>
                <option value="">GM Controlled</option>
                ${state.players
                  .map(
                    (p) =>
                      `<option value="${escapeHtml(p.id)}" ${entity.ownerId === p.id ? 'selected' : ''}>${escapeHtml(p.name)} (${p.role})</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="form-group">
              <label>Linked Map Token</label>
              <select class="form-control" name="tokenId">
                <option value="">-- Unlinked / Off-Map --</option>
                ${characterTokens
                  .map(
                    (t) =>
                      `<option value="${escapeHtml(t.id)}" ${entity.tokenId === t.id ? 'selected' : ''}>${escapeHtml(t.name || `Token (${t.id.slice(0, 6)})`)}</option>`
                  )
                  .join('')}
              </select>
            </div>
          </div>

          ${
            isGM
              ? `
            <div style="display: flex; gap: 16px; margin-bottom: 8px; padding: 6px 8px; background: var(--bg-input); border: 1px solid var(--border-color); border-radius: 4px;">
              <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer;">
                <input type="checkbox" name="isVisible" ${entity.isVisible ? 'checked' : ''} />
                Visible to Players
              </label>
              <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer;">
                <input type="checkbox" name="inInitiative" ${entity.inInitiative ? 'checked' : ''} />
                Include in Initiative Tracker
              </label>
            </div>
          `
              : ''
          }

          ${renderDynamicFields(entity)}

          <div class="form-group">
            <label>Tactical Notes</label>
            <textarea class="form-control" rows="2" name="notes" placeholder="Totem, Matrix host access, spirit services, etc.">${escapeHtml(entity.notes || '')}</textarea>
          </div>
        </form>
        <div class="modal-footer">
          <button type="button" class="btn" id="modal-cancel">Cancel</button>
          <button type="submit" form="entity-form" class="btn btn-primary">Save Entity</button>
        </div>
      </div>
    </div>
  `;

  const close = () => setState({ modal: null });
  const formEl = container.querySelector('#entity-form');

  container.querySelector('#modal-close').addEventListener('click', close);
  container.querySelector('#modal-cancel').addEventListener('click', close);

  container.querySelector('#entity-type-select')?.addEventListener('change', (e) => {
    const fresh = createDefaultEntity(e.target.value);
    fresh.id = entity.id;
    fresh.name = container.querySelector('[name="name"]').value || fresh.name;
    fresh.ownerId = container.querySelector('[name="ownerId"]').value;
    fresh.tokenId = container.querySelector('[name="tokenId"]').value;
    setState({ modal: { type: 'edit', entity: fresh } });
  });

  // Add reflex enhancement in modal
  container.querySelector('#btn-modal-add-enh')?.addEventListener('click', () => {
    const draft = captureFormDraft(formEl, entity, isGM);
    const nameInput = container.querySelector('#new-enh-name');
    const sourceInput = container.querySelector('#new-enh-source');
    const reaInput = container.querySelector('#new-enh-rea');
    const diceInput = container.querySelector('#new-enh-dice');

    const newEnh = createEnhancement({
      name: nameInput.value.trim() || 'Reflex Enhancement',
      source: sourceInput.value || ENHANCEMENT_SOURCES.CYBERWARE,
      reactionMod: Number(reaInput.value) || 0,
      initDiceMod: Number(diceInput.value) || 0,
      active: true
    });

    draft.enhancements = [...(draft.enhancements || []), newEnh];
    setState({ modal: { type: 'edit', entity: draft } });
  });

  // Toggle active state on modal enhancement
  container.querySelectorAll('[data-modal-enh-toggle]').forEach((chk) => {
    chk.addEventListener('change', () => {
      const idx = Number(chk.dataset.modalEnhToggle);
      const draft = captureFormDraft(formEl, entity, isGM);
      if (draft.enhancements?.[idx]) {
        draft.enhancements[idx].active = chk.checked;
      }
      setState({ modal: { type: 'edit', entity: draft } });
    });
  });

  // Delete modal enhancement
  container.querySelectorAll('[data-modal-enh-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.modalEnhDel);
      const draft = captureFormDraft(formEl, entity, isGM);
      draft.enhancements = (draft.enhancements || []).filter((_, i) => i !== idx);
      setState({ modal: { type: 'edit', entity: draft } });
    });
  });

  formEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    const updated = captureFormDraft(formEl, entity, isGM);
    await saveEntity(updated);
    setState({ modal: null });
  });
}

function renderImportModal(container) {
  const sampleJson = JSON.stringify(
    [
      {
        name: 'Dave (Street Samurai)',
        type: 'pc',
        metatype: 'Human',
        isVisible: true,
        inInitiative: true,
        vision: 'thermographic',
        smartlinkActive: true,
        attributes: { body: 6, quickness: 6, strength: 7, charisma: 3, intelligence: 6, willpower: 3, essence: 0.1, magic: 0 },
        enhancements: [
          { name: 'Reflex Boost (Lvl 2)', source: 'cyberware', reactionMod: 4, initDiceMod: 2, active: true },
          { name: 'Reaction Enhancer', source: 'cyberware', reactionMod: 1, initDiceMod: 0, active: true }
        ],
        armor: { ballistic: 5, impact: 3 },
        skills: 'Pistols 6, Submachine Guns 6, Cyber-Implant Weaponry (Spurs) 4(6)',
        powersOrSpells: 'Retractable Spurs (7M), Ares Predator II (9M)'
      }
    ],
    null,
    2
  );

  container.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-panel">
        <div class="modal-header">
          <strong>Import SR3 Entities (JSON)</strong>
          <button class="btn btn-sm" id="modal-close">✕</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label>Upload .json File</label>
            <input type="file" accept=".json,application/json" class="form-control" id="json-file-input" />
          </div>
          <div class="form-group">
            <label>Or Paste JSON Object / Array</label>
            <textarea class="form-control" rows="10" id="json-text-input" style="font-family: var(--font-mono); font-size: 11px;">${escapeHtml(sampleJson)}</textarea>
          </div>
          <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-muted); cursor: pointer;">
            <input type="checkbox" id="json-replace-check" />
            Replace existing scene roster (unchecked merges with current roster)
          </label>
          <p id="import-error" style="color: var(--accent-secondary); font-size: 12px; margin-top: 6px;"></p>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="modal-cancel">Cancel</button>
          <button type="button" class="btn btn-primary" id="btn-confirm-import">Import into Scene</button>
        </div>
      </div>
    </div>
  `;

  const close = () => setState({ modal: null });
  container.querySelector('#modal-close').addEventListener('click', close);
  container.querySelector('#modal-cancel').addEventListener('click', close);

  container.querySelector('#json-file-input').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      container.querySelector('#json-text-input').value = reader.result;
    };
    reader.readAsText(file);
  });

  container.querySelector('#btn-confirm-import').addEventListener('click', async () => {
    const errorEl = container.querySelector('#import-error');
    try {
      const rawText = container.querySelector('#json-text-input').value;
      const entities = parseImportedJSON(rawText);
      const replace = container.querySelector('#json-replace-check').checked;
      await importEntitiesBatch(entities, replace);
      setState({ modal: null });
    } catch (err) {
      errorEl.textContent = `Invalid JSON: ${err.message}`;
    }
  });
}

export function renderModals(container, state) {
  if (!state.modal) {
    container.innerHTML = '';
    return;
  }

  if (state.modal.type === 'edit') {
    renderEditModal(container, state);
  } else if (state.modal.type === 'import') {
    renderImportModal(container);
  }
}
