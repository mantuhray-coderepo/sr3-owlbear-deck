/**
 * Modal dialog renderer for creating/editing SR3 entities (attributes, weapons,
 * reflex enhancements, token/meat-body links) and JSON encounter import/export.
 */
import { escapeHtml } from 'https://sr3-owlbear-deck.onrender.com/src/ui/dom-utils.js';
import {
  AMMO_TYPES,
  ENHANCEMENT_SOURCES,
  ENHANCEMENT_SOURCE_LABELS,
  ENTITY_TYPES,
  ENTITY_TYPE_LABELS,
  FIRING_MODES,
  RELOAD_METHODS
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';
import {
  getAllSceneEntities,
  importEntitiesBatch,
  notifyError,
  saveEntity
} from 'https://sr3-owlbear-deck.onrender.com/src/core/obr-sync.js';
import {
  clampFloat,
  clampInt,
  sanitizeName,
  sanitizeText,
  validateJsonContent,
  validateJsonFileMeta
} from 'https://sr3-owlbear-deck.onrender.com/src/core/validators.js';
import {
  createDefaultEntity,
  createEnhancement,
  createProgram,
  createWeapon,
  exportEncounterJSON,
  parseImportedJSON
} from 'https://sr3-owlbear-deck.onrender.com/src/integrations/encounter-io.js';


function getCharacterTokens(items, currentTokenId) {
  return items.filter(
    (item) =>
      (item.layer === 'CHARACTER' || item.layer === 'MOUNT' || item.id === currentTokenId) &&
      !item.metadata?.['com.sr3-tactical.deck/attachment']
  );
}

function renderWeaponsEditor(weapons) {
  const list = Array.isArray(weapons) ? weapons : [];
  return `
    <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--border-color);">
      <label style="display: block; font-size: 11px; color: var(--accent-primary); font-weight: 700; margin-bottom: 6px;">
        WEAPONS &amp; AMMUNITION LOADOUT (Auto-Tracked in Combat)
      </label>

      <div id="modal-wpn-list">
        ${
          list.length === 0
            ? `<p style="font-size: 11px; color: var(--text-muted); margin-bottom: 6px;">No saved weapons configured. Add weapons below for automatic ammo tracking.</p>`
            : list
                .map((wpn, idx) => {
                  const isMelee = wpn.firingMode === 'melee';
                  const ammoObj = AMMO_TYPES.find((a) => a.id === wpn.ammoType) || AMMO_TYPES[0];
                  return `
                    <div class="enh-row" data-wpn-idx="${idx}" style="flex-wrap: wrap; gap: 6px;">
                      <div>
                        <strong>${escapeHtml(wpn.name)}</strong>
                        <span class="badge" style="margin-left: 4px; color: var(--accent-amber);">${escapeHtml(wpn.damageCode)}</span>
                        <span class="badge" style="margin-left: 4px;">${isMelee ? 'Melee' : wpn.firingMode.toUpperCase()}</span>
                        ${
                          !isMelee
                            ? `<span class="badge" style="margin-left: 4px; color: var(--accent-primary);">${wpn.ammoCurrent}/${wpn.ammoMax} ${escapeHtml(ammoObj.label.split(' ')[0])}</span>`
                            : ''
                        }
                      </div>
                      <div style="display: flex; gap: 4px;">
                        ${
                          !isMelee && wpn.ammoCurrent < wpn.ammoMax
                            ? `<button type="button" class="btn btn-sm wpn-reload-btn">Reload</button>`
                            : ''
                        }
                        <button type="button" class="btn btn-sm btn-danger wpn-remove-btn">✕</button>
                      </div>
                    </div>
                  `;
                })
                .join('')
        }
      </div>

      <div class="form-row" style="margin-top: 6px;">
        <div class="form-group" style="flex: 2;">
          <label>Weapon Name</label>
          <input type="text" class="form-control" id="new-wpn-name" placeholder="e.g. Ares Predator II" />
        </div>
        <div class="form-group">
          <label>Damage</label>
          <input type="text" class="form-control" id="new-wpn-dmg" value="9M" />
        </div>
        <div class="form-group">
          <label>Mode</label>
          <select class="form-control" id="new-wpn-mode">
            ${FIRING_MODES.map((m) => `<option value="${m.id}" ${m.id === 'sa' ? 'selected' : ''}>${m.id.toUpperCase()}</option>`).join('')}
            <option value="melee">MELEE</option>
          </select>
        </div>
      </div>

      <div class="form-row" style="align-items: end; margin-bottom: 0;">
        <div class="form-group" style="margin-bottom: 0;">
          <label>Ammo Type</label>
          <select class="form-control" id="new-wpn-ammo">
            ${AMMO_TYPES.map((a) => `<option value="${a.id}">${a.label}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="margin-bottom: 0; max-width: 72px;">
          <label>Clip Max</label>
          <input type="number" min="0" max="1000" class="form-control" id="new-wpn-max" value="15" />
        </div>
        <div class="form-group" style="margin-bottom: 0; max-width: 64px;">
          <label>RC</label>
          <input type="number" min="0" max="10" class="form-control" id="new-wpn-rc" value="0" />
        </div>
        <div class="form-group" style="margin-bottom: 0;">
          <label>Reload</label>
          <select class="form-control" id="new-wpn-reload">
            ${RELOAD_METHODS.map((r) => `<option value="${r.id}">${r.id === 'clip' ? 'Clip (Simple)' : r.id === 'cylinder' ? 'Cyl (Complex)' : 'Belt (Complex)'}</option>`).join('')}
          </select>
        </div>
        <button type="button" class="btn btn-sm btn-primary" id="btn-add-wpn">+ Add</button>
      </div>
    </div>
  `;
}

function renderEnhancementsEditor(enhancements) {
  const list = Array.isArray(enhancements) ? enhancements : [];
  return `
    <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--border-color);">
      <label style="display: block; font-size: 11px; color: var(--accent-primary); font-weight: 700; margin-bottom: 6px;">
        REFLEX &amp; INITIATIVE ENHANCEMENTS (Cyberware / Bioware / Magic / Adept)
      </label>

      <div id="modal-enh-list">
        ${
          list.length === 0
            ? `<p style="font-size: 11px; color: var(--text-muted); margin-bottom: 6px;">No initiative enhancements added.</p>`
            : list
                .map(
                  (enh, idx) => `
                <div class="enh-row ${enh.active === false ? 'inactive' : ''}" data-enh-idx="${idx}">
                  <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
                    <input type="checkbox" class="enh-active-chk" ${enh.active !== false ? 'checked' : ''} />
                    <span>
                      <strong>${escapeHtml(enh.name)}</strong>
                      <span class="badge" style="margin-left: 4px;">${escapeHtml(ENHANCEMENT_SOURCE_LABELS[enh.source] || enh.source)}</span>
                      <span style="font-family: var(--font-mono); font-size: 11px; color: var(--accent-primary); margin-left: 4px;">
                        ${enh.reactionMod ? `${enh.reactionMod >= 0 ? `+${enh.reactionMod}` : enh.reactionMod} Rea` : ''}
                        ${enh.initDiceMod ? `${enh.initDiceMod >= 0 ? `+${enh.initDiceMod}` : enh.initDiceMod}D6` : ''}
                      </span>
                    </span>
                  </label>
                  <button type="button" class="btn btn-sm btn-danger enh-remove-btn">✕</button>
                </div>
              `
                )
                .join('')
        }
      </div>

      <div class="form-row" style="align-items: end; margin-top: 6px;">
        <div class="form-group" style="margin-bottom: 0;">
          <label>Enhancement Name</label>
          <input type="text" class="form-control" id="new-enh-name" placeholder="e.g. Wired Reflexes 2" />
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
          <label>+Reaction</label>
          <input type="number" class="form-control" id="new-enh-rea" value="4" />
        </div>
        <div class="form-group" style="margin-bottom: 0;">
          <label>+Init Dice</label>
          <input type="number" class="form-control" id="new-enh-dice" value="2" />
        </div>
        <button type="button" class="btn btn-sm btn-primary" id="btn-add-enh">+ Add</button>
      </div>
    </div>
  `;
}


function renderProgramsEditor(programs) {
  const list = Array.isArray(programs) ? programs : [];
  return `
    <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--border-color);">
      <label style="display: block; font-size: 11px; color: #38bdf8; font-weight: 700; margin-bottom: 6px;">
        PROGRAMS &amp; UTILITIES LOADOUT (Operational / Attack / Defense)
      </label>
      <div id="modal-prog-list">
        ${
          list.length === 0
            ? `<p style="font-size: 11px; color: var(--text-muted); margin-bottom: 6px;">No saved programs. Add utilities (Armor, Shield, Sleaze, Browse, Attack) below.</p>`
            : list
                .map(
                  (p, idx) => `
                <div class="enh-row ${p.active === false ? 'inactive' : ''}" data-prog-idx="${idx}" style="flex-wrap: wrap; gap: 6px;">
                  <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
                    <input type="checkbox" class="prog-active-chk" ${p.active !== false ? 'checked' : ''} />
                    <span>
                      <strong>${escapeHtml(p.name)}</strong>
                      <span class="badge" style="margin-left: 4px; color: #38bdf8;">R${p.rating}</span>
                      <span class="badge" style="margin-left: 4px;">${escapeHtml(p.category)}</span>
                      ${p.damageCode ? `<span class="badge" style="margin-left: 4px; color: var(--accent-amber);">${escapeHtml(p.damageCode)}</span>` : ''}
                    </span>
                  </label>
                  <button type="button" class="btn btn-sm btn-danger prog-remove-btn">✕</button>
                </div>
              `
                )
                .join('')
        }
      </div>
      <div class="form-row" style="align-items: end; margin-top: 6px; margin-bottom: 0;">
        <div class="form-group" style="margin-bottom: 0; flex: 2;">
          <label>Program Name</label>
          <input type="text" class="form-control" id="new-prog-name" placeholder="e.g. Armor, Shield, Sleaze, Black Hammer" />
        </div>
        <div class="form-group" style="margin-bottom: 0;">
          <label>Category</label>
          <select class="form-control" id="new-prog-cat">
            <option value="operational">Operational</option>
            <option value="attack">Attack</option>
            <option value="defense">Defense (Armor/Shield/Sleaze)</option>
            <option value="special">Special</option>
          </select>
        </div>
        <div class="form-group" style="margin-bottom: 0; max-width: 64px;">
          <label>Rating</label>
          <input type="number" min="1" max="15" class="form-control" id="new-prog-rating" value="6" />
        </div>
        <div class="form-group" style="margin-bottom: 0; max-width: 68px;">
          <label>Dmg (Atk)</label>
          <input type="text" class="form-control" id="new-prog-dmg" value="6M" />
        </div>
        <button type="button" class="btn btn-sm btn-primary" id="btn-add-prog">+ Add</button>
      </div>
    </div>
  `;
}

function renderEntityTypeFields(entity) {
  const t = entity.type;

  if (t === ENTITY_TYPES.VEHICLE) {
    const v = entity.vehicle || {};
    const ctrlMode = entity.vehicleControlMode === 'autopilot' ? 'autopilot' : 'jumped_in';
    return `
      <div class="form-group">
        <label>Rigger Control State (Jumped In vs. Autopilot)</label>
        <select class="form-control" name="vehicleControlMode">
          <option value="jumped_in" ${ctrlMode === 'jumped_in' ? 'selected' : ''}>Jumped In (Rigger VCR Reaction, Handling -VCR &amp; Control Pool)</option>
          <option value="autopilot" ${ctrlMode === 'autopilot' ? 'selected' : ''}>Autopilot / Standalone (Pilot/Autonav, Base Handling)</option>
        </select>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Handling</label><input type="number" class="form-control" name="v_handling" value="${v.handling ?? 4}" /></div>
        <div class="form-group"><label>Speed</label><input type="number" class="form-control" name="v_speed" value="${v.speed ?? 100}" /></div>
        <div class="form-group"><label>Accel</label><input type="number" class="form-control" name="v_accel" value="${v.accel ?? 10}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Body</label><input type="number" class="form-control" name="v_body" value="${v.body ?? 3}" /></div>
        <div class="form-group"><label>Armor</label><input type="number" class="form-control" name="v_armor" value="${v.armor ?? 0}" /></div>
        <div class="form-group"><label>Signature</label><input type="number" class="form-control" name="v_sig" value="${v.sig ?? 2}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Autonav</label><input type="number" class="form-control" name="v_autonav" value="${v.autonav ?? 2}" /></div>
        <div class="form-group"><label>Pilot</label><input type="number" class="form-control" name="v_pilot" value="${v.pilot ?? 0}" /></div>
        <div class="form-group"><label>Sensor</label><input type="number" class="form-control" name="v_sensor" value="${v.sensor ?? 2}" /></div>
      </div>
      ${renderWeaponsEditor(entity.weapons)}
    `;
  }

  if (t === ENTITY_TYPES.MATRIX) {
    const a = entity.attributes || {};
    const d = entity.deck || {};
    return `
      <div class="form-row">
        <div class="form-group"><label>Intelligence</label><input type="number" class="form-control" name="a_intelligence" value="${a.intelligence ?? 5}" /></div>
        <div class="form-group"><label>Willpower</label><input type="number" class="form-control" name="a_willpower" value="${a.willpower ?? 5}" /></div>
        <div class="form-group"><label>MPCP</label><input type="number" class="form-control" name="d_mpcp" value="${d.mpcp ?? 6}" /></div>
        <div class="form-group"><label>Hardening</label><input type="number" class="form-control" name="d_hardening" value="${d.hardening ?? 2}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Bod</label><input type="number" class="form-control" name="d_bod" value="${d.bod ?? d.mpcp ?? 6}" /></div>
        <div class="form-group"><label>Evasion</label><input type="number" class="form-control" name="d_evasion" value="${d.evasion ?? d.mpcp ?? 6}" /></div>
        <div class="form-group"><label>Masking</label><input type="number" class="form-control" name="d_masking" value="${d.masking ?? d.mpcp ?? 6}" /></div>
        <div class="form-group"><label>Sensor</label><input type="number" class="form-control" name="d_sensor" value="${d.sensor ?? d.mpcp ?? 6}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Active Mem</label><input type="number" class="form-control" name="d_activeMem" value="${d.activeMem ?? 200}" /></div>
        <div class="form-group"><label>Storage Mem</label><input type="number" class="form-control" name="d_storageMem" value="${d.storageMem ?? 500}" /></div>
        <div class="form-group"><label>I/O Speed</label><input type="number" class="form-control" name="d_ioSpeed" value="${d.ioSpeed ?? 200}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Response Incr (0-3)</label><input type="number" min="0" max="3" class="form-control" name="d_responseIncrease" value="${d.responseIncrease ?? 1}" /></div>
        <div class="form-group"><label>Detection Factor</label><input type="number" class="form-control" name="d_detectionFactor" value="${d.detectionFactor ?? d.masking ?? 6}" /></div>
      </div>
      ${renderProgramsEditor(entity.programs)}
    `;
  }

  if (t === ENTITY_TYPES.IC) {
    const ic = entity.ic || {};
    return `
      <div class="form-row">
        <div class="form-group">
          <label>IC Class</label>
          <select class="form-control" name="ic_icClass">
            <option value="White" ${ic.icClass === 'White' ? 'selected' : ''}>White IC (Persona)</option>
            <option value="Gray" ${ic.icClass === 'Gray' ? 'selected' : ''}>Gray IC (Stun Biofeedback)</option>
            <option value="Black" ${ic.icClass === 'Black' ? 'selected' : ''}>Black IC (Phys Biofeedback)</option>
            <option value="Trace" ${ic.icClass === 'Trace' ? 'selected' : ''}>Trace IC (Location Lock)</option>
            <option value="Tar" ${ic.icClass === 'Tar' ? 'selected' : ''}>Tar Baby / Tar Pit (Crash Program)</option>
            <option value="DataBomb" ${ic.icClass === 'DataBomb' ? 'selected' : ''}>Data Bomb</option>
          </select>
        </div>
        <div class="form-group"><label>IC Type</label><input type="text" class="form-control" name="ic_icType" value="${escapeHtml(ic.icType ?? 'Probe')}" /></div>
        <div class="form-group"><label>Rating</label><input type="number" class="form-control" name="ic_rating" value="${ic.rating ?? 4}" /></div>
      </div>
    `;
  }

  const a = entity.attributes || {};
  const ar = entity.armor || {};
  const rig = entity.rigging || {};

  return `
    <div class="form-row">
      <div class="form-group"><label>Metatype / Form</label><input type="text" class="form-control" name="metatype" value="${escapeHtml(entity.metatype || '')}" /></div>
      <div class="form-group"><label>Ballistic Armor</label><input type="number" class="form-control" name="ar_ballistic" value="${ar.ballistic ?? 0}" /></div>
      <div class="form-group"><label>Impact Armor</label><input type="number" class="form-control" name="ar_impact" value="${ar.impact ?? 0}" /></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Body</label><input type="number" class="form-control" name="a_body" value="${a.body ?? 4}" /></div>
      <div class="form-group"><label>Quickness</label><input type="number" class="form-control" name="a_quickness" value="${a.quickness ?? 4}" /></div>
      <div class="form-group"><label>Strength</label><input type="number" class="form-control" name="a_strength" value="${a.strength ?? 4}" /></div>
      <div class="form-group"><label>Charisma</label><input type="number" class="form-control" name="a_charisma" value="${a.charisma ?? 3}" /></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Intelligence</label><input type="number" class="form-control" name="a_intelligence" value="${a.intelligence ?? 4}" /></div>
      <div class="form-group"><label>Willpower</label><input type="number" class="form-control" name="a_willpower" value="${a.willpower ?? 4}" /></div>
      <div class="form-group"><label>Essence</label><input type="number" step="0.01" class="form-control" name="a_essence" value="${a.essence ?? 6}" /></div>
      <div class="form-group"><label>Magic</label><input type="number" class="form-control" name="a_magic" value="${a.magic ?? 0}" /></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Base Init Dice (Default 1)</label><input type="number" min="1" max="5" class="form-control" name="initiativeDice" value="${entity.initiativeDice ?? 1}" /></div>
      <div class="form-group"><label>VCR Rating (0-3)</label><input type="number" min="0" max="3" class="form-control" name="rig_vcrRating" value="${rig.vcrRating ?? 0}" /></div>
      <div class="form-group">
        <label>Planar / Astral State</label>
        <select class="form-control" name="astralState">
          <option value="physical" ${(entity.astralState || 'physical') === 'physical' ? 'selected' : ''}>Physical Only</option>
          <option value="perceiving" ${entity.astralState === 'perceiving' || entity.astralState === 'dual' ? 'selected' : ''}>Dual-Active / Materialized</option>
          <option value="projecting" ${entity.astralState === 'projecting' ? 'selected' : ''}>Astral Only / Unmaterialized</option>
        </select>
      </div>
    </div>
    ${renderWeaponsEditor(entity.weapons)}
    ${renderEnhancementsEditor(entity.enhancements)}
    <div class="form-group" style="margin-top: 8px;"><label>Key Skills</label><input type="text" class="form-control" name="skills" value="${escapeHtml(entity.skills || '')}" /></div>
    <div class="form-group"><label>Powers / Spells / Gear</label><input type="text" class="form-control" name="powersOrSpells" value="${escapeHtml(entity.powersOrSpells || '')}" /></div>
  `;
}

function renderEntityFormModal(container, state, draftEntity) {
  const isGM = state.playerRole === 'GM';
  const tokens = getCharacterTokens(state.items, draftEntity.tokenId);
  const allEntities = getAllSceneEntities(state);
  const physicalHosts = allEntities.filter(
    (e) =>
      e.id !== draftEntity.id &&
      (e.type === ENTITY_TYPES.PC || e.type === ENTITY_TYPES.NPC) &&
      e.astralState !== 'projecting'
  );

  const supportsMeatBodyLink =
    draftEntity.type === ENTITY_TYPES.MATRIX ||
    draftEntity.type === ENTITY_TYPES.VEHICLE ||
    draftEntity.type === ENTITY_TYPES.CRITTER ||
    draftEntity.astralState === 'projecting';

  container.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-panel">
        <div class="modal-header">
          <h3>${draftEntity._isNew ? 'Create SR3 Entity' : `Edit: ${escapeHtml(draftEntity.name)}`}</h3>
          <button type="button" class="btn btn-sm" id="btn-close-modal">✕</button>
        </div>

        <form id="entity-editor-form">
          <div class="form-row">
            <div class="form-group">
              <label>Name</label>
              <input type="text" class="form-control" name="name" maxlength="40" value="${escapeHtml(draftEntity.name)}" required />
            </div>
            <div class="form-group">
              <label>Entity Type</label>
              <select class="form-control" name="type" id="entity-type-select" ${!isGM ? 'disabled' : ''}>
                ${Object.entries(ENTITY_TYPE_LABELS)
                  .map(
                    ([val, label]) =>
                      `<option value="${val}" ${draftEntity.type === val ? 'selected' : ''}>${label}</option>`
                  )
                  .join('')}
              </select>
            </div>
          </div>

          ${
            isGM
              ? `
            <div class="form-row">
              <div class="form-group">
                <label>Controlling Player</label>
                <select class="form-control" name="ownerId">
                  <option value="">GM Controlled</option>
                  ${state.players
                    .map(
                      (p) =>
                        `<option value="${escapeHtml(p.id)}" ${draftEntity.ownerId === p.id ? 'selected' : ''}>${escapeHtml(p.name)} (${p.role})</option>`
                    )
                    .join('')}
                </select>
              </div>
              <div class="form-group">
                <label>Linked Owlbear Token</label>
                <select class="form-control" name="tokenId">
                  <option value="">-- Unlinked (Sheet Only) --</option>
                  ${tokens
                    .map((tok) => {
                      const label = tok.text?.plainText || tok.name || tok.id;
                      return `<option value="${escapeHtml(tok.id)}" ${draftEntity.tokenId === tok.id ? 'selected' : ''}>${escapeHtml(label)}</option>`;
                    })
                    .join('')}
                </select>
              </div>
            </div>
            ${
              draftEntity.type === ENTITY_TYPES.PC || draftEntity.type === ENTITY_TYPES.NPC
                ? `
              <div class="form-group">
                <label>Matrix Persona Template Token (Cloned onto "Node" on Jack-In)</label>
                <select class="form-control" name="matrixTokenId">
                  <option value="">-- Default (Clone Physical Token) --</option>
                  ${tokens
                    .map((tok) => {
                      const label = tok.text?.plainText || tok.name || tok.id;
                      return `<option value="${escapeHtml(tok.id)}" ${draftEntity.matrixTokenId === tok.id ? 'selected' : ''}>${escapeHtml(label)}</option>`;
                    })
                    .join('')}
                </select>
              </div>
            `
                : ''
            }
          `
              : ''
          }

          ${
            supportsMeatBodyLink
              ? `
            <div class="form-group">
              <label>Linked Physical Body (Meat-Body Link — Shares Wounds &amp; Biofeedback)</label>
              <select class="form-control" name="linkedHostId">
                <option value="">-- None (Standalone Entity) --</option>
                ${physicalHosts
                  .map(
                    (h) =>
                      `<option value="${escapeHtml(h.id)}" ${draftEntity.linkedHostId === h.id ? 'selected' : ''}>${escapeHtml(h.name)} (${ENTITY_TYPE_LABELS[h.type] || h.type})</option>`
                  )
                  .join('')}
              </select>
            </div>
          `
              : ''
          }

          ${
            isGM
              ? `
            <div class="form-row">
              <div class="form-group" style="flex-direction: row; align-items: center; gap: 6px;">
                <input type="checkbox" id="chk-visible" name="isVisible" ${draftEntity.isVisible ? 'checked' : ''} />
                <label for="chk-visible" style="margin: 0; color: var(--text-primary);">Visible to Players</label>
              </div>
              <div class="form-group" style="flex-direction: row; align-items: center; gap: 6px;">
                <input type="checkbox" id="chk-init" name="inInitiative" ${draftEntity.inInitiative ? 'checked' : ''} />
                <label for="chk-init" style="margin: 0; color: var(--text-primary);">Include in Initiative</label>
              </div>
            </div>
          `
              : ''
          }

          ${renderEntityTypeFields(draftEntity)}

          <div class="form-group" style="margin-top: 8px;">
            <label>Notes</label>
            <textarea class="form-control" name="notes" rows="2">${escapeHtml(draftEntity.notes || '')}</textarea>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn" id="btn-cancel-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Entity</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const close = () => setState({ modal: null });
  container.querySelector('#btn-close-modal').addEventListener('click', close);
  container.querySelector('#btn-cancel-modal').addEventListener('click', close);
  container.querySelector('#modal-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') close();
  });

  const typeSelect = container.querySelector('#entity-type-select');
  if (typeSelect) {
    typeSelect.addEventListener('change', (e) => {
      const fresh = createDefaultEntity(e.target.value);
      fresh.id = draftEntity.id;
      fresh._isNew = draftEntity._isNew;
      fresh.name = container.querySelector('[name="name"]').value || fresh.name;
      fresh.ownerId = draftEntity.ownerId;
      fresh.tokenId = draftEntity.tokenId;
      fresh.linkedHostId = draftEntity.linkedHostId;
      fresh.isVisible = draftEntity.isVisible;
      fresh.inInitiative = draftEntity.inInitiative;
      setState({ modal: { type: 'edit-entity', entity: fresh } });
    });
  }

  container.querySelector('#btn-add-wpn')?.addEventListener('click', () => {
    const nameEl = container.querySelector('#new-wpn-name');
    const dmgEl = container.querySelector('#new-wpn-dmg');
    const modeEl = container.querySelector('#new-wpn-mode');
    const ammoEl = container.querySelector('#new-wpn-ammo');
    const maxEl = container.querySelector('#new-wpn-max');
    const rcEl = container.querySelector('#new-wpn-rc');
    const reloadEl = container.querySelector('#new-wpn-reload');

    const newWpn = createWeapon({
      name: nameEl.value.trim() || 'Ares Predator II',
      damageCode: dmgEl.value.trim() || '9M',
      firingMode: modeEl.value || 'sa',
      ammoType: ammoEl.value || 'regular',
      ammoMax: Number(maxEl.value) || 15,
      recoilComp: Number(rcEl.value) || 0,
      reloadMethod: reloadEl.value || 'clip'
    });

    const nextDraft = {
      ...draftEntity,
      weapons: [...(draftEntity.weapons || []), newWpn]
    };
    setState({ modal: { type: 'edit-entity', entity: nextDraft } });
  });

  container.querySelectorAll('.wpn-reload-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = Number(e.target.closest('[data-wpn-idx]').dataset.wpnIdx);
      const nextWpns = [...(draftEntity.weapons || [])];
      if (nextWpns[idx]) {
        nextWpns[idx] = { ...nextWpns[idx], ammoCurrent: nextWpns[idx].ammoMax };
      }
      setState({
        modal: {
          type: 'edit-entity',
          entity: { ...draftEntity, weapons: nextWpns }
        }
      });
    });
  });

  container.querySelectorAll('.wpn-remove-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = Number(e.target.closest('[data-wpn-idx]').dataset.wpnIdx);
      const nextWpns = (draftEntity.weapons || []).filter((_, i) => i !== idx);
      setState({
        modal: {
          type: 'edit-entity',
          entity: { ...draftEntity, weapons: nextWpns }
        }
      });
    });
  });

  container.querySelector('#btn-add-prog')?.addEventListener('click', () => {
    const nameEl = container.querySelector('#new-prog-name');
    const catEl = container.querySelector('#new-prog-cat');
    const ratEl = container.querySelector('#new-prog-rating');
    const dmgEl = container.querySelector('#new-prog-dmg');
    const newProg = createProgram({
      name: nameEl.value.trim() || 'Program',
      category: catEl.value || 'operational',
      rating: clampInt(ratEl.value, 1, 15, 6),
      damageCode: dmgEl.value.trim() || '6M',
      active: true
    });
    setState({
      modal: {
        type: 'edit-entity',
        entity: { ...draftEntity, programs: [...(draftEntity.programs || []), newProg] }
      }
    });
  });

  container.querySelectorAll('.prog-active-chk').forEach((chk) => {
    chk.addEventListener('change', (e) => {
      const idx = Number(e.target.closest('[data-prog-idx]').dataset.progIdx);
      const nextProgs = [...(draftEntity.programs || [])];
      if (nextProgs[idx]) nextProgs[idx] = { ...nextProgs[idx], active: e.target.checked };
      draftEntity.programs = nextProgs;
    });
  });

  container.querySelectorAll('.prog-remove-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = Number(e.target.closest('[data-prog-idx]').dataset.progIdx);
      const nextProgs = (draftEntity.programs || []).filter((_, i) => i !== idx);
      setState({ modal: { type: 'edit-entity', entity: { ...draftEntity, programs: nextProgs } } });
    });
  });

  container.querySelector('#btn-add-enh')?.addEventListener('click', () => {
    const nameEl = container.querySelector('#new-enh-name');
    const sourceEl = container.querySelector('#new-enh-source');
    const reaEl = container.querySelector('#new-enh-rea');
    const diceEl = container.querySelector('#new-enh-dice');

    const newEnh = createEnhancement({
      name: nameEl.value.trim() || 'Reflex Enhancement',
      source: sourceEl.value || ENHANCEMENT_SOURCES.CYBERWARE,
      reactionMod: Number(reaEl.value) || 0,
      initDiceMod: Number(diceEl.value) || 0,
      active: true
    });

    const nextDraft = {
      ...draftEntity,
      enhancements: [...(draftEntity.enhancements || []), newEnh]
    };
    setState({ modal: { type: 'edit-entity', entity: nextDraft } });
  });

  container.querySelectorAll('.enh-active-chk').forEach((chk) => {
    chk.addEventListener('change', (e) => {
      const idx = Number(e.target.closest('.enh-row').dataset.enhIdx);
      const nextEnh = [...(draftEntity.enhancements || [])];
      if (nextEnh[idx]) {
        nextEnh[idx] = { ...nextEnh[idx], active: e.target.checked };
      }
      draftEntity.enhancements = nextEnh;
    });
  });

  container.querySelectorAll('.enh-remove-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = Number(e.target.closest('.enh-row').dataset.enhIdx);
      const nextEnh = (draftEntity.enhancements || []).filter((_, i) => i !== idx);
      setState({
        modal: {
          type: 'edit-entity',
          entity: { ...draftEntity, enhancements: nextEnh }
        }
      });
    });
  });

  container.querySelector('#entity-editor-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const updated = { ...draftEntity };
    delete updated._isNew;

    updated.name = sanitizeName(fd.get('name'), 'Unnamed');
    updated.notes = sanitizeText(fd.get('notes'), 1000, '');

    if (fd.has('linkedHostId')) {
      updated.linkedHostId = sanitizeText(fd.get('linkedHostId'), 64, '');
    }

    if (isGM) {
      updated.ownerId = sanitizeText(fd.get('ownerId'), 64, '');
      updated.tokenId = sanitizeText(fd.get('tokenId'), 64, '');
      if (fd.has('matrixTokenId')) updated.matrixTokenId = sanitizeText(fd.get('matrixTokenId'), 64, '');
      updated.isVisible = fd.get('isVisible') === 'on';
      updated.inInitiative = fd.get('inInitiative') === 'on';
    }

    if (updated.type === ENTITY_TYPES.VEHICLE) {
      if (fd.has('vehicleControlMode')) {
        updated.vehicleControlMode = fd.get('vehicleControlMode') === 'autopilot' ? 'autopilot' : 'jumped_in';
      }
      updated.vehicle = {
        handling: clampInt(fd.get('v_handling'), 1, 20, 4),
        speed: clampInt(fd.get('v_speed'), 0, 2000, 100),
        accel: clampInt(fd.get('v_accel'), 0, 500, 10),
        body: clampInt(fd.get('v_body'), 1, 30, 3),
        armor: clampInt(fd.get('v_armor'), 0, 40, 0),
        sig: clampInt(fd.get('v_sig'), 0, 20, 2),
        autonav: clampInt(fd.get('v_autonav'), 0, 20, 2),
        pilot: clampInt(fd.get('v_pilot'), 0, 20, 0),
        sensor: clampInt(fd.get('v_sensor'), 0, 20, 2)
      };
    } else if (updated.type === ENTITY_TYPES.MATRIX) {
      updated.attributes = {
        intelligence: clampInt(fd.get('a_intelligence'), 1, 20, 5),
        willpower: clampInt(fd.get('a_willpower'), 1, 20, 5)
      };
      updated.deck = {
        mpcp: clampInt(fd.get('d_mpcp'), 1, 20, 6),
        bod: clampInt(fd.get('d_bod'), 1, 20, 6),
        evasion: clampInt(fd.get('d_evasion'), 1, 20, 6),
        masking: clampInt(fd.get('d_masking'), 1, 20, 6),
        sensor: clampInt(fd.get('d_sensor'), 1, 20, 6),
        hardening: clampInt(fd.get('d_hardening'), 0, 15, 2),
        activeMem: clampInt(fd.get('d_activeMem'), 0, 10000, 200),
        storageMem: clampInt(fd.get('d_storageMem'), 0, 10000, 500),
        ioSpeed: clampInt(fd.get('d_ioSpeed'), 0, 10000, 200),
        responseIncrease: clampInt(fd.get('d_responseIncrease'), 0, 3, 1),
        detectionFactor: clampInt(fd.get('d_detectionFactor'), 1, 20, 6)
      };
    } else if (updated.type === ENTITY_TYPES.IC) {
      const rawClass = String(fd.get('ic_icClass') || 'White');
      updated.ic = {
        icClass: ['White', 'Gray', 'Black', 'Trace', 'Tar', 'DataBomb'].includes(rawClass) ? rawClass : 'White',
        icType: sanitizeName(fd.get('ic_icType'), 'Probe'),
        rating: clampInt(fd.get('ic_rating'), 1, 20, 4)
      };
    } else {
      updated.metatype = sanitizeText(fd.get('metatype'), 40, '');
      updated.skills = sanitizeText(fd.get('skills'), 600, '');
      updated.powersOrSpells = sanitizeText(fd.get('powersOrSpells'), 800, '');
      updated.initiativeDice = clampInt(fd.get('initiativeDice'), 1, 5, 1);
      const rawAstral = String(fd.get('astralState') || 'physical');
      updated.astralState = ['physical', 'perceiving', 'projecting'].includes(rawAstral) ? rawAstral : 'physical';
      updated.armor = {
        ballistic: clampInt(fd.get('ar_ballistic'), 0, 30, 0),
        impact: clampInt(fd.get('ar_impact'), 0, 30, 0)
      };
      updated.rigging = {
        vcrRating: clampInt(fd.get('rig_vcrRating'), 0, 3, 0)
      };
      updated.attributes = {
        body: clampInt(fd.get('a_body'), 1, 30, 4),
        quickness: clampInt(fd.get('a_quickness'), 1, 30, 4),
        strength: clampInt(fd.get('a_strength'), 1, 30, 4),
        charisma: clampInt(fd.get('a_charisma'), 1, 30, 3),
        intelligence: clampInt(fd.get('a_intelligence'), 1, 30, 4),
        willpower: clampInt(fd.get('a_willpower'), 1, 30, 4),
        essence: clampFloat(fd.get('a_essence'), 0, 12, 6, 2),
        magic: clampInt(fd.get('a_magic'), 0, 20, 0),
        reactionMod: 0
      };
    }

    try {
      await saveEntity(updated);
      close();
    } catch (err) {
      await notifyError(err, 'Failed to save entity.');
    }
  });
}

function renderImportExportModal(container, state) {
  const entities = getAllSceneEntities(state);
  const exportJson = exportEncounterJSON(entities);

  container.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-panel">
        <div class="modal-header">
          <h3>Import / Export SR3 Encounter JSON</h3>
          <button type="button" class="btn btn-sm" id="btn-close-modal">✕</button>
        </div>

        <div class="form-group">
          <label>Upload JSON File or Paste Encounter / Character JSON Below</label>
          <input type="file" id="json-file-input" accept=".json,application/json" class="form-control" style="margin-bottom: 6px;" />
          <textarea class="form-control" id="json-text-area" rows="10" style="font-family: var(--font-mono); font-size: 11px;">${escapeHtml(exportJson)}</textarea>
          <p id="json-error-msg" style="color: var(--accent-secondary); font-size: 11px; margin-top: 4px;"></p>
        </div>

        <div class="modal-footer" style="justify-content: space-between;">
          <button type="button" class="btn" id="btn-download-json">Download .json</button>
          <div style="display: flex; gap: 8px;">
            <button type="button" class="btn" id="btn-import-merge">Merge Entities</button>
            <button type="button" class="btn btn-danger" id="btn-import-replace">Replace Scene Roster</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const close = () => setState({ modal: null });
  const textArea = container.querySelector('#json-text-area');
  const errorEl = container.querySelector('#json-error-msg');

  container.querySelector('#btn-close-modal').addEventListener('click', close);
  container.querySelector('#modal-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') close();
  });

  container.querySelector('#json-file-input').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const metaCheck = validateJsonFileMeta(file);
    if (!metaCheck.ok) {
      errorEl.textContent = metaCheck.error;
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const contentCheck = validateJsonContent(content);
      if (!contentCheck.ok) {
        errorEl.textContent = contentCheck.error;
        e.target.value = '';
        return;
      }
      textArea.value = content;
      errorEl.textContent = '';
    };
    reader.readAsText(file);
  });

  container.querySelector('#btn-download-json').addEventListener('click', () => {
    const blob = new Blob([textArea.value], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sr3-encounter-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  const handleImport = async (replace) => {
    try {
      const parsedEntities = parseImportedJSON(textArea.value);
      await importEntitiesBatch(parsedEntities, replace);
      close();
    } catch (err) {
      errorEl.textContent = `Invalid JSON: ${err.message}`;
    }
  };

  container.querySelector('#btn-import-merge').addEventListener('click', () => handleImport(false));
  container.querySelector('#btn-import-replace').addEventListener('click', () => handleImport(true));
}

export function renderModals(container, state) {
  if (!state.modal) {
    container.innerHTML = '';
    return;
  }

  if (state.modal.type === 'edit-entity') {
    renderEntityFormModal(container, state, state.modal.entity);
  } else if (state.modal.type === 'import-export') {
    renderImportExportModal(container, state);
  }
}
