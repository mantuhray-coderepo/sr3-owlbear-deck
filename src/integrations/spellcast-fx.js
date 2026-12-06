/**
 * Broadcast and durable-aura integration for the Owlbear Rodeo Spellcast FX extension.
 * Maps SR3 gunfire, bursts, melee strikes, explosives, sorcery spells, and sustained
 * spell auras to Spellcast FX elements and styles.
 */
import OBR from 'https://esm.sh/@owlbear-rodeo/sdk@3.0.0';
import { getState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';

export const SPELLCAST_FX_CHANNEL = 'vfx-owlbear/effets';
export const SPELLCAST_DURABLE_KEY = 'vfx-owlbear/durable';

export const VFX_ELEMENT_OPTIONS = [
  { id: 'auto', label: 'Auto-Detect from Spell' },
  { id: 'feu', label: 'Fire (Feu)' },
  { id: 'foudre', label: 'Lightning (Foudre)' },
  { id: 'glace', label: 'Ice (Glace)' },
  { id: 'acide', label: 'Acid (Acide)' },
  { id: 'poison', label: 'Poison / Toxic' },
  { id: 'force', label: 'Arcane Force' },
  { id: 'lumiere', label: 'Light / Radiant' },
  { id: 'tenebres', label: 'Shadow / Darkness' },
  { id: 'psychique', label: 'Psychic / Mana' },
  { id: 'necrotique', label: 'Necrotic / Drain' },
  { id: 'tonnerre', label: 'Thunder / Sonic' },
  { id: 'physique', label: 'Physical / Kinetic' },
  { id: 'sang', label: 'Blood / Slash' },
  { id: 'eau', label: 'Water' },
  { id: 'terre', label: 'Earth' },
  { id: 'vent', label: 'Wind' }
];

export const VFX_STYLE_OPTIONS = [
  { id: 'auto', label: 'Auto-Detect Style' },
  { id: 'projectile', label: 'Magic Bolt / Projectile' },
  { id: 'rayon', label: 'Beam / Ray' },
  { id: 'chaine', label: 'Chain Bolt' },
  { id: 'explosion', label: 'Explosion / Ball' },
  { id: 'meteore', label: 'Meteor Strike' },
  { id: 'cone', label: 'Cone / Blast' },
  { id: 'flamme', label: 'Flame / Pillar' },
  { id: 'dome', label: 'Shield / Dome' },
  { id: 'aura', label: 'Sustained Aura' },
  { id: 'soin', label: 'Healing Glow' },
  { id: 'invisibilite', label: 'Invisibility / Illusion' },
  { id: 'transformation', label: 'Transformation' },
  { id: 'nuage', label: 'Cloud / Fog' },
  { id: 'pluie', label: 'Rain / Storm' },
  { id: 'tir', label: 'Single Gunshot' },
  { id: 'rafale', label: 'Burst / Full-Auto' },
  { id: 'griffes', label: 'Claws / Blade Slash' },
  { id: 'coup', label: 'Impact Strike' }
];

const DIRECTED_STYLES = new Set([
  'fleche',
  'tir',
  'rafale',
  'blaster',
  'projectile',
  'rayon',
  'chaine',
  'cone',
  'mur',
  'teleportation'
]);

const VALID_ELEMENTS = new Set(VFX_ELEMENT_OPTIONS.map((e) => e.id).filter((id) => id !== 'auto'));
const VALID_STYLES = new Set(VFX_STYLE_OPTIONS.map((s) => s.id).filter((id) => id !== 'auto'));

function resolveTokenCenter(entity, itemsById) {
  if (!entity?.tokenId) return null;
  const item = itemsById.get(entity.tokenId);
  if (!item || !item.position) return null;
  return {
    id: item.id,
    name: entity.name || item.text?.plainText || item.name || 'Combatant',
    position: {
      x: Number(item.position.x) || 0,
      y: Number(item.position.y) || 0
    }
  };
}

function forceToSize(force = 4) {
  const f = Number(force) || 4;
  if (f <= 2) return 'S';
  if (f <= 5) return 'M';
  if (f <= 8) return 'L';
  return 'XL';
}

export function inferSpellVfx({
  spellName = '',
  category = 'combat',
  spellType = 'mana',
  force = 4,
  elementOverride = 'auto',
  styleOverride = 'auto'
} = {}) {
  const lower = String(spellName).toLowerCase();

  let element = VALID_ELEMENTS.has(elementOverride) ? elementOverride : null;
  if (!element) {
    if (lower.includes('fire') || lower.includes('flame') || lower.includes('burn') || lower.includes('ignit')) {
      element = 'feu';
    } else if (lower.includes('lightning') || lower.includes('bolt') || lower.includes('shock') || lower.includes('electro')) {
      element = 'foudre';
    } else if (lower.includes('ice') || lower.includes('frost') || lower.includes('cold') || lower.includes('freeze')) {
      element = 'glace';
    } else if (lower.includes('acid') || lower.includes('corro')) {
      element = 'acide';
    } else if (lower.includes('toxic') || lower.includes('poison') || lower.includes('venom')) {
      element = 'poison';
    } else if (lower.includes('shadow') || lower.includes('dark') || lower.includes('blind')) {
      element = 'tenebres';
    } else if (lower.includes('light') || lower.includes('flash') || lower.includes('flare') || lower.includes('sun')) {
      element = 'lumiere';
    } else if (lower.includes('heal') || lower.includes('cure') || lower.includes('treat')) {
      element = 'lumiere';
    } else if (lower.includes('stun') || lower.includes('mind') || lower.includes('chaos') || lower.includes('confus')) {
      element = 'psychique';
    } else if (lower.includes('death') || lower.includes('rot') || lower.includes('slay')) {
      element = 'necrotique';
    } else if (lower.includes('thunder') || lower.includes('sonic') || lower.includes('boom')) {
      element = 'tonnerre';
    } else if (category === 'health') {
      element = 'lumiere';
    } else if (category === 'illusion') {
      element = 'psychique';
    } else if (category === 'detection') {
      element = 'lumiere';
    } else if (category === 'manipulation') {
      element = 'force';
    } else {
      element = spellType === 'physical' ? 'force' : 'psychique';
    }
  }

  let style = VALID_STYLES.has(styleOverride) ? styleOverride : null;
  if (!style) {
    if (lower.includes('ball') || lower.includes('blast') || lower.includes('grenade') || lower.includes('nova')) {
      style = 'explosion';
    } else if (lower.includes('chain')) {
      style = 'chaine';
    } else if (lower.includes('cone') || lower.includes('spray') || lower.includes('breath')) {
      style = 'cone';
    } else if (lower.includes('wall') || lower.includes('barrier')) {
      style = 'mur';
    } else if (lower.includes('armor') || lower.includes('shield') || lower.includes('deflect')) {
      style = 'dome';
    } else if (lower.includes('invis')) {
      style = 'invisibilite';
    } else if (lower.includes('heal') || lower.includes('cure') || lower.includes('treat')) {
      style = 'soin';
    } else if (category === 'combat') {
      style = 'projectile';
    } else if (category === 'health') {
      style = 'soin';
    } else if (category === 'illusion') {
      style = 'invisibilite';
    } else if (category === 'detection') {
      style = 'rayon';
    } else {
      style = 'aura';
    }
  }

  return {
    element,
    style,
    size: forceToSize(force)
  };
}

export async function broadcastSpellcastFx({
  element = 'feu',
  style = 'explosion',
  size = 'M',
  at,
  from,
  cells,
  gmOnly = false
}) {
  const state = getState();
  if (!state.sceneReady || !at) return;

  const isDirected = DIRECTED_STYLES.has(style);
  const resolvedFrom = from || at;
  if (isDirected && !resolvedFrom) return;

  const payload = {
    element,
    style,
    size,
    at: { x: Number(at.x) || 0, y: Number(at.y) || 0 },
    seed: Math.round(Math.random() * 10000) / 100,
    ...(isDirected ? { from: { x: Number(resolvedFrom.x) || 0, y: Number(resolvedFrom.y) || 0 } } : {}),
    ...(typeof cells === 'number' && cells > 0 ? { cells } : {}),
    ...(gmOnly && state.playerRole === 'GM' ? { gmOnly: true } : {})
  };

  try {
    await OBR.broadcast.sendMessage(SPELLCAST_FX_CHANNEL, payload, { destination: 'ALL' });
  } catch (err) {
    console.warn('[SR3 Tactical] Spellcast FX broadcast skipped:', err);
  }
}

export async function triggerCombatAttackVfx({
  attacker,
  defender,
  attackType = 'ranged',
  firingMode = 'sa',
  weaponName = '',
  hit = true,
  enabled = true
}) {
  if (!enabled) return;
  const state = getState();
  const itemsById = new Map(state.items.map((i) => [i.id, i]));
  const atkToken = resolveTokenCenter(attacker, itemsById);
  const defToken = resolveTokenCenter(defender, itemsById);

  if (!defToken) return;

  const lowerWeapon = String(weaponName).toLowerCase();

  if (attackType === 'melee') {
    const isClawOrBlade =
      lowerWeapon.includes('spur') ||
      lowerWeapon.includes('claw') ||
      lowerWeapon.includes('blade') ||
      lowerWeapon.includes('sword') ||
      lowerWeapon.includes('katana') ||
      lowerWeapon.includes('knife');

    await broadcastSpellcastFx({
      element: hit ? 'sang' : 'physique',
      style: isClawOrBlade ? 'griffes' : 'coup',
      size: 'M',
      at: defToken.position
    });
    return;
  }

  const isExplosive =
    lowerWeapon.includes('grenade') ||
    lowerWeapon.includes('rocket') ||
    lowerWeapon.includes('missile') ||
    lowerWeapon.includes('explosive') ||
    lowerWeapon.includes('bomb') ||
    lowerWeapon.includes('flash') ||
    lowerWeapon.includes('smoke');

  if (isExplosive) {
    const isSmoke = lowerWeapon.includes('smoke');
    const isFlash = lowerWeapon.includes('flash');
    await broadcastSpellcastFx({
      element: isSmoke ? 'tenebres' : isFlash ? 'lumiere' : 'feu',
      style: isSmoke ? 'nuage' : 'explosion',
      size: 'L',
      cells: isSmoke ? 4 : 3,
      at: defToken.position
    });
    return;
  }

  const isBurstOrAuto = firingMode === 'bf' || firingMode === 'fa';
  const isEnergyOrLaser =
    lowerWeapon.includes('laser') ||
    lowerWeapon.includes('plasma') ||
    lowerWeapon.includes('taser');

  await broadcastSpellcastFx({
    element: isEnergyOrLaser ? 'foudre' : 'feu',
    style: isEnergyOrLaser ? 'rayon' : isBurstOrAuto ? 'rafale' : 'tir',
    size: firingMode === 'fa' ? 'L' : isBurstOrAuto ? 'M' : 'S',
    from: atkToken ? atkToken.position : defToken.position,
    at: defToken.position
  });
}

export async function triggerSorceryCastVfx({
  caster,
  target,
  spellName = 'Spell',
  category = 'combat',
  spellType = 'mana',
  force = 4,
  elementOverride = 'auto',
  styleOverride = 'auto',
  enabled = true
}) {
  if (!enabled) return;
  const state = getState();
  const itemsById = new Map(state.items.map((i) => [i.id, i]));
  const casterToken = resolveTokenCenter(caster, itemsById);
  const targetToken = resolveTokenCenter(target, itemsById) || casterToken;

  if (!targetToken) return;

  const vfx = inferSpellVfx({
    spellName,
    category,
    spellType,
    force,
    elementOverride,
    styleOverride
  });

  await broadcastSpellcastFx({
    element: vfx.element,
    style: vfx.style,
    size: vfx.size,
    from: casterToken ? casterToken.position : targetToken.position,
    at: targetToken.position
  });
}

function lowerContainsShield(name) {
  const l = String(name).toLowerCase();
  return l.includes('armor') || l.includes('shield') || l.includes('barrier') || l.includes('deflect');
}

export async function attachSustainedSpellAura({
  caster,
  target,
  spellName = 'Sustained Spell',
  category = 'manipulation',
  spellType = 'mana',
  force = 4,
  elementOverride = 'auto',
  enabled = true
}) {
  if (!enabled) return;
  const state = getState();
  if (!state.sceneReady) return;

  const itemsById = new Map(state.items.map((i) => [i.id, i]));
  const carrierEntity = target && target.tokenId ? target : caster;
  const carrierToken = resolveTokenCenter(carrierEntity, itemsById);
  if (!carrierToken) return;

  const inferred = inferSpellVfx({
    spellName,
    category,
    spellType,
    force,
    elementOverride,
    styleOverride: category === 'health' ? 'soin' : category === 'illusion' ? 'invisibilite' : 'aura'
  });

  const auraStyle =
    category === 'health'
      ? 'soin'
      : category === 'illusion'
        ? 'invisibilite'
        : lowerContainsShield(spellName)
          ? 'dome'
          : 'aura';

  const scale = Number(force) >= 6 ? 1.25 : 1;
  const entryId = `sr3_sus_${caster.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const existing = Array.isArray(state.sceneMetadata?.[SPELLCAST_DURABLE_KEY])
    ? state.sceneMetadata[SPELLCAST_DURABLE_KEY]
    : [];

  const newEntry = {
    id: entryId,
    name: `${spellName} (${caster.name})`,
    element: inferred.element,
    style: auraStyle,
    scale,
    seed: Math.round(Math.random() * 10000) / 100,
    at: carrierToken.position,
    carrier: {
      id: carrierToken.id,
      name: carrierToken.name
    },
    ownerName: state.playerName || caster.name,
    gmOnly: state.playerRole === 'GM' && carrierEntity.isVisible === false,
    owner: state.playerId || caster.id,
    enterAt: performance.now()
  };

  try {
    await OBR.scene.setMetadata({
      [SPELLCAST_DURABLE_KEY]: [...existing, newEntry].slice(-50)
    });
  } catch (err) {
    console.warn('[SR3 Tactical] Failed to attach Spellcast FX durable aura:', err);
  }
}

export async function clearCasterSustainedAuras(casterId) {
  const state = getState();
  if (!state.sceneReady || !casterId) return;

  const existing = state.sceneMetadata?.[SPELLCAST_DURABLE_KEY];
  if (!Array.isArray(existing) || existing.length === 0) return;

  const prefix = `sr3_sus_${casterId}_`;
  const filtered = existing.filter((entry) => !String(entry?.id || '').startsWith(prefix));
  if (filtered.length === existing.length) return;

  try {
    await OBR.scene.setMetadata({
      [SPELLCAST_DURABLE_KEY]: filtered
    });
  } catch (err) {
    console.warn('[SR3 Tactical] Failed to clear Spellcast FX durable auras:', err);
  }
}

export async function triggerExplosionVfx({
  targetEntity,
  atPosition = null,
  element = 'feu',
  style = 'explosion',
  radiusCells = 3,
  enabled = true
}) {
  if (!enabled) return;
  let pos = atPosition;
  if (!pos && targetEntity) {
    const state = getState();
    const itemsById = new Map(state.items.map((i) => [i.id, i]));
    const token = resolveTokenCenter(targetEntity, itemsById);
    pos = token ? token.position : null;
  }
  if (!pos) return;

  await broadcastSpellcastFx({
    element,
    style,
    size: radiusCells >= 4 ? 'XL' : 'L',
    cells: Math.max(1, Number(radiusCells) || 3),
    at: pos
  });
}


export async function attachPlanarStatusAura({
  hostId,
  tokenId,
  tokenName = 'Combatant',
  position = { x: 0, y: 0 },
  mode = 'astral_form',
  gmOnly = false,
  enabled = true
}) {
  if (!enabled || !tokenId || !hostId) return;
  const state = getState();
  if (!state.sceneReady) return;

  const styleMap = {
    astral_form: { element: 'psychique', style: 'aura', label: 'Astral Form' },
    astral_meat: { element: 'tenebres', style: 'aura', label: 'Astral Trance' },
    matrix_persona: { element: 'foudre', style: 'aura', label: 'Matrix Persona' },
    matrix_meat: { element: 'force', style: 'aura', label: 'Jacked In (VR)' }
  };
  const cfg = styleMap[mode] || styleMap.astral_form;
  const entryId = `sr3_planar_${hostId}_${mode}_${Date.now()}`;

  const existing = Array.isArray(state.sceneMetadata?.[SPELLCAST_DURABLE_KEY])
    ? state.sceneMetadata[SPELLCAST_DURABLE_KEY]
    : [];

  const filtered = existing.filter(
    (e) => !String(e?.id || '').startsWith(`sr3_planar_${hostId}_${mode}_`)
  );

  const newEntry = {
    id: entryId,
    name: `${cfg.label} (${tokenName})`,
    element: cfg.element,
    style: cfg.style,
    scale: 1.05,
    seed: Math.round(Math.random() * 10000) / 100,
    at: { x: Number(position.x) || 0, y: Number(position.y) || 0 },
    carrier: { id: tokenId, name: tokenName },
    ownerName: state.playerName || tokenName,
    gmOnly: Boolean(gmOnly),
    owner: state.playerId || hostId,
    enterAt: performance.now()
  };

  try {
    await OBR.scene.setMetadata({
      [SPELLCAST_DURABLE_KEY]: [...filtered, newEntry].slice(-50)
    });
  } catch (err) {
    console.warn('[SR3 Tactical] Failed to attach planar status aura:', err);
  }
}

export async function clearPlanarStatusAuras(hostId) {
  const state = getState();
  if (!state.sceneReady || !hostId) return;
  const existing = state.sceneMetadata?.[SPELLCAST_DURABLE_KEY];
  if (!Array.isArray(existing) || existing.length === 0) return;

  const prefix = `sr3_planar_${hostId}_`;
  const filtered = existing.filter((entry) => !String(entry?.id || '').startsWith(prefix));
  if (filtered.length === existing.length) return;

  try {
    await OBR.scene.setMetadata({
      [SPELLCAST_DURABLE_KEY]: filtered
    });
  } catch (err) {
    console.warn('[SR3 Tactical] Failed to clear planar status auras:', err);
  }
}
