import OBR, { buildText } from 'https://esm.sh/@owlbear-rodeo/sdk@3.0.0';
import { ATTACHMENT_METADATA_KEY } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getWoundModifier } from 'https://sr3-owlbear-deck.onrender.com/src/rules/conditions.js';

let syncInProgress = false;
let rerunQueued = false;

export function getDefaultDisplayConfig() {
  return {
    showTokenStatus: true,
    showTokenName: true,
    showWoundStun: true,
    showWhenUninjured: true
  };
}

function formatWoundTag(boxes, isStun = false) {
  const n = Number(boxes) || 0;
  if (n <= 0) return '0';
  if (n >= 10) return isStun ? 'KO' : 'DEADLY';
  const mod = getWoundModifier(n);
  const label = mod === 3 ? 'S' : mod === 2 ? 'M' : 'L';
  return `${n}/10 (${label} +${mod})`;
}

function buildStatusDisplayText(entity, token, displayConfig) {
  const lines = [];
  const name = entity.name || token.text?.plainText || token.name || 'Combatant';

  if (displayConfig.showTokenName) {
    lines.push(name);
  }

  if (displayConfig.showWoundStun) {
    const phys = Number(entity.condition?.physical) || 0;
    const stun = Number(entity.condition?.stun) || 0;

    if (phys > 0 || stun > 0 || displayConfig.showWhenUninjured) {
      if (phys === 0 && stun === 0) {
        lines.push('P: 0  |  S: 0');
      } else {
        lines.push(`P: ${formatWoundTag(phys, false)}  |  S: ${formatWoundTag(stun, true)}`);
      }
    }
  }

  return lines.join('\n');
}

function getStatusTextColor(entity) {
  const phys = Number(entity.condition?.physical) || 0;
  const stun = Number(entity.condition?.stun) || 0;
  if (phys >= 10 || stun >= 10) return '#ff2a6d';
  if (phys >= 6 || stun >= 6) return '#ff2a6d';
  if (phys >= 3 || stun >= 3) return '#f59e0b';
  if (phys >= 1 || stun >= 1) return '#fde047';
  return '#e6e8ec';
}

/**
 * Computes the exact bottom-center anchor position of a token in scene coordinates,
 * scaling proportionally whenever the token is resized.
 */
function computeBottomAttachmentPosition(token, gridDpi) {
  const pos = token.position || { x: 0, y: 0 };
  const scaleY = Math.abs(Number(token.scale?.y) || 1);

  let halfHeight = gridDpi * 0.5 * scaleY;

  if (token.image && Number(token.image.height) > 0) {
    const assetDpi = Number(token.grid?.dpi) || gridDpi;
    const sceneHeight = (Number(token.image.height) / assetDpi) * gridDpi * scaleY;
    halfHeight = sceneHeight / 2;
  }

  const verticalPadding = Math.max(8, gridDpi * 0.08 * Math.min(2, scaleY));

  return {
    x: pos.x,
    y: pos.y + halfHeight + verticalPadding
  };
}

/**
 * Synchronizes all SR3 token attachments in the active scene.
 * Only executed by the GM client to prevent multi-client write races.
 */
export async function syncTokenAttachments(entities, items, displayConfig = getDefaultDisplayConfig()) {
  if (syncInProgress) {
    rerunQueued = true;
    return;
  }

  syncInProgress = true;
  try {
    const gridDpi = await OBR.scene.grid.getDpi();
    const itemsById = new Map(items.map((i) => [i.id, i]));

    const existingAttachmentsByTokenId = new Map();
    const orphanedAttachmentIds = [];

    for (const item of items) {
      const meta = item.metadata?.[ATTACHMENT_METADATA_KEY];
      if (meta && meta.kind === 'status_label') {
        const parentToken = itemsById.get(meta.tokenId);
        // Also recreate any legacy attachment created without textType === 'PLAIN'
        if (!parentToken || item.text?.type !== 'PLAIN') {
          orphanedAttachmentIds.push(item.id);
        } else {
          existingAttachmentsByTokenId.set(meta.tokenId, item);
        }
      }
    }

    const toCreate = [];
    const toUpdate = [];
    const toDeleteIds = [...orphanedAttachmentIds];
    const activeTokenIds = new Set();

    if (displayConfig.showTokenStatus && (displayConfig.showTokenName || displayConfig.showWoundStun)) {
      for (const entity of entities) {
        if (!entity.tokenId) continue;
        const token = itemsById.get(entity.tokenId);
        if (!token) continue;

        activeTokenIds.add(token.id);
        const textContent = buildStatusDisplayText(entity, token, displayConfig);
        const existing = existingAttachmentsByTokenId.get(token.id);

        if (!textContent) {
          if (existing) toDeleteIds.push(existing.id);
          continue;
        }

        // Hidden tokens must hide all their attachments
        const shouldBeVisible = token.visible !== false && entity.isVisible !== false;
        const targetPos = computeBottomAttachmentPosition(token, gridDpi);
        const targetColor = getStatusTextColor(entity);

        if (!existing) {
          const textItem = buildText()
            .position(targetPos)
            .textType('PLAIN')
            .plainText(textContent)
            .attachedTo(token.id)
            .disableAttachmentBehavior(['ROTATION', 'SCALE'])
            .layer('ATTACHMENT')
            .locked(true)
            .visible(shouldBeVisible)
            .metadata({
              [ATTACHMENT_METADATA_KEY]: {
                kind: 'status_label',
                tokenId: token.id,
                entityId: entity.id
              }
            })
            .build();

          textItem.text.style = {
            ...textItem.text.style,
            fillColor: targetColor,
            fillOpacity: 1,
            strokeColor: '#090b0e',
            strokeWidth: 3,
            strokeOpacity: 0.95,
            fontSize: 16,
            fontWeight: 700,
            textAlign: 'CENTER',
            textAlignVertical: 'TOP'
          };

          toCreate.push(textItem);
        } else {
          const posChanged =
            Math.abs((existing.position?.x || 0) - targetPos.x) > 0.5 ||
            Math.abs((existing.position?.y || 0) - targetPos.y) > 0.5;
          const textChanged = existing.text?.plainText !== textContent;
          const visChanged = existing.visible !== shouldBeVisible;
          const colorChanged = existing.text?.style?.fillColor !== targetColor;

          if (posChanged || textChanged || visChanged || colorChanged) {
            toUpdate.push({
              id: existing.id,
              targetPos,
              textContent,
              shouldBeVisible,
              targetColor
            });
          }
        }
      }
    }

    for (const [tokenId, attachment] of existingAttachmentsByTokenId.entries()) {
      if (!activeTokenIds.has(tokenId) && !toDeleteIds.includes(attachment.id)) {
        toDeleteIds.push(attachment.id);
      }
    }

    if (toDeleteIds.length > 0) {
      await OBR.scene.items.deleteItems(toDeleteIds);
    }

    if (toCreate.length > 0) {
      await OBR.scene.items.addItems(toCreate);
    }

    if (toUpdate.length > 0) {
      const updateMap = new Map(toUpdate.map((u) => [u.id, u]));
      await OBR.scene.items.updateItems(Array.from(updateMap.keys()), (draftItems) => {
        for (const item of draftItems) {
          const patch = updateMap.get(item.id);
          if (!patch) continue;
          item.position = patch.targetPos;
          item.visible = patch.shouldBeVisible;
          if (item.text) {
            item.text.type = 'PLAIN';
            item.text.plainText = patch.textContent;
            if (item.text.style) {
              item.text.style.fillColor = patch.targetColor;
            }
          }
        }
      });
    }
  } catch (err) {
    console.error('[SR3 Tactical] Token attachment sync failed:', err);
  } finally {
    syncInProgress = false;
    if (rerunQueued) {
      rerunQueued = false;
    }
  }
}
