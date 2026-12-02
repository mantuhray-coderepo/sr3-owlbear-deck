import OBR, { buildShape, buildText } from 'https://esm.sh/@owlbear-rodeo/sdk@3.0.0';
import { ATTACHMENT_METADATA_KEY } from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';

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

/**
 * Computes exact scene-space bounds and centered bottom anchor for a token,
 * scaling proportionally whenever the token is resized.
 */
function computeTokenAnchorMetrics(token, gridDpi) {
  const pos = token.position || { x: 0, y: 0 };
  const scaleX = Math.abs(Number(token.scale?.x) || 1);
  const scaleY = Math.abs(Number(token.scale?.y) || 1);

  let width = gridDpi * scaleX;
  let height = gridDpi * scaleY;

  if (token.image && Number(token.image.width) > 0 && Number(token.image.height) > 0) {
    const assetDpi = Number(token.grid?.dpi) || gridDpi;
    width = (Number(token.image.width) / assetDpi) * gridDpi * scaleX;
    height = (Number(token.image.height) / assetDpi) * gridDpi * scaleY;
  }

  const barWidth = Math.max(84, Math.min(260, width * 0.92));
  const barHeight = Math.max(6, Math.round(gridDpi * 0.055 * Math.min(1.6, Math.max(0.8, scaleY))));
  const barGap = 2;
  const topPadding = Math.max(6, gridDpi * 0.06 * Math.min(1.8, scaleY));

  return {
    centerX: pos.x,
    leftX: pos.x - barWidth / 2,
    bottomY: pos.y + height / 2 + topPadding,
    barWidth,
    barHeight,
    barGap
  };
}

function makeAttachmentMeta(tokenId, entityId, part) {
  return {
    [ATTACHMENT_METADATA_KEY]: {
      kind: 'status_bar_v2',
      tokenId,
      entityId,
      part
    }
  };
}

function buildBarRect({ id, x, y, width, height, fillColor, strokeColor, strokeWidth, tokenId, visible, meta }) {
  const shape = buildShape()
    .shapeType('RECTANGLE')
    .position({ x, y })
    .width(Math.max(0.5, width))
    .height(height)
    .fillColor(fillColor)
    .fillOpacity(width <= 0 ? 0 : 0.95)
    .strokeColor(strokeColor)
    .strokeWidth(strokeWidth)
    .strokeOpacity(strokeWidth > 0 ? 0.95 : 0)
    .attachedTo(tokenId)
    .disableAttachmentBehavior(['ROTATION', 'SCALE'])
    .layer('ATTACHMENT')
    .locked(true)
    .visible(visible)
    .metadata(meta)
    .build();

  if (id) shape.id = id;
  return shape;
}

/**
 * Synchronizes stacked Red (Physical) & Orange (Stun) bars and centered Name labels
 * beneath linked tokens in the active scene.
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

    // Index existing attachments by tokenId + part, and purge legacy v1 text labels
    const existingByKey = new Map();
    const toDeleteIds = [];

    for (const item of items) {
      const meta = item.metadata?.[ATTACHMENT_METADATA_KEY];
      if (!meta) continue;

      const parentToken = itemsById.get(meta.tokenId);
      if (!parentToken || meta.kind !== 'status_bar_v2') {
        toDeleteIds.push(item.id);
        continue;
      }

      existingByKey.set(`${meta.tokenId}:${meta.part}`, item);
    }

    const desiredKeys = new Set();
    const toCreate = [];
    const toUpdate = [];

    if (displayConfig.showTokenStatus && (displayConfig.showTokenName || displayConfig.showWoundStun)) {
      for (const entity of entities) {
        if (!entity.tokenId) continue;
        const token = itemsById.get(entity.tokenId);
        if (!token) continue;

        const shouldBeVisible = token.visible !== false && entity.isVisible !== false;
        const metrics = computeTokenAnchorMetrics(token, gridDpi);
        const physBoxes = Math.min(10, Math.max(0, Number(entity.condition?.physical) || 0));
        const stunBoxes = Math.min(10, Math.max(0, Number(entity.condition?.stun) || 0));
        const isUninjured = physBoxes === 0 && stunBoxes === 0;
        const showBars = displayConfig.showWoundStun && (!isUninjured || displayConfig.showWhenUninjured);

        let cursorY = metrics.bottomY;

        if (showBars) {
          const innerPad = 1;
          const maxInnerW = Math.max(4, metrics.barWidth - innerPad * 2);
          const innerH = Math.max(3, metrics.barHeight - innerPad * 2);
          const physRatio = (10 - physBoxes) / 10;
          const stunRatio = (10 - stunBoxes) / 10;

          const barParts = [
            {
              part: 'phys_bg',
              x: metrics.leftX,
              y: cursorY,
              w: metrics.barWidth,
              h: metrics.barHeight,
              fill: '#12151c',
              stroke: '#090b0e',
              strokeW: 1.5
            },
            {
              part: 'phys_fill',
              x: metrics.leftX + innerPad,
              y: cursorY + innerPad,
              w: maxInnerW * physRatio,
              h: innerH,
              fill: '#ff2a6d', // Red for Physical
              stroke: '#ff2a6d',
              strokeW: 0
            },
            {
              part: 'stun_bg',
              x: metrics.leftX,
              y: cursorY + metrics.barHeight + metrics.barGap,
              w: metrics.barWidth,
              h: metrics.barHeight,
              fill: '#12151c',
              stroke: '#090b0e',
              strokeW: 1.5
            },
            {
              part: 'stun_fill',
              x: metrics.leftX + innerPad,
              y: cursorY + metrics.barHeight + metrics.barGap + innerPad,
              w: maxInnerW * stunRatio,
              h: innerH,
              fill: '#f59e0b', // Orange for Stun
              stroke: '#f59e0b',
              strokeW: 0
            }
          ];

          for (const bp of barParts) {
            const key = `${token.id}:${bp.part}`;
            desiredKeys.add(key);
            const existing = existingByKey.get(key);

            if (!existing) {
              toCreate.push(
                buildBarRect({
                  x: bp.x,
                  y: bp.y,
                  width: bp.w,
                  height: bp.h,
                  fillColor: bp.fill,
                  strokeColor: bp.stroke,
                  strokeWidth: bp.strokeW,
                  tokenId: token.id,
                  visible: shouldBeVisible,
                  meta: makeAttachmentMeta(token.id, entity.id, bp.part)
                })
              );
            } else {
              const targetW = Math.max(0.5, bp.w);
              const targetOpacity = bp.w <= 0 ? 0 : 0.95;
              const needsUpdate =
                Math.abs((existing.position?.x || 0) - bp.x) > 0.4 ||
                Math.abs((existing.position?.y || 0) - bp.y) > 0.4 ||
                Math.abs((existing.width || 0) - targetW) > 0.4 ||
                Math.abs((existing.height || 0) - bp.h) > 0.4 ||
                existing.visible !== shouldBeVisible ||
                Math.abs((existing.style?.fillOpacity ?? 0.95) - targetOpacity) > 0.05;

              if (needsUpdate) {
                toUpdate.push({
                  id: existing.id,
                  kind: 'shape',
                  x: bp.x,
                  y: bp.y,
                  w: targetW,
                  h: bp.h,
                  fillOpacity: targetOpacity,
                  visible: shouldBeVisible
                });
              }
            }
          }

          cursorY += metrics.barHeight * 2 + metrics.barGap + 3;
        }

        if (displayConfig.showTokenName) {
          const nameText = entity.name || token.text?.plainText || token.name || 'Combatant';
          const textWidth = Math.max(metrics.barWidth + 40, 140);
          const textLeftX = metrics.centerX - textWidth / 2;
          const key = `${token.id}:name_label`;
          desiredKeys.add(key);
          const existing = existingByKey.get(key);

          if (!existing) {
            const textItem = buildText()
              .position({ x: textLeftX, y: cursorY })
              .textType('PLAIN')
              .plainText(nameText)
              .attachedTo(token.id)
              .disableAttachmentBehavior(['ROTATION', 'SCALE'])
              .layer('ATTACHMENT')
              .locked(true)
              .visible(shouldBeVisible)
              .metadata(makeAttachmentMeta(token.id, entity.id, 'name_label'))
              .build();

            textItem.text.width = textWidth;
            textItem.text.height = 24;
            textItem.text.style = {
              ...textItem.text.style,
              fillColor: '#e6e8ec',
              fillOpacity: 1,
              strokeColor: '#090b0e',
              strokeWidth: 3,
              strokeOpacity: 0.95,
              fontSize: 14,
              fontWeight: 700,
              textAlign: 'CENTER',
              textAlignVertical: 'TOP'
            };

            toCreate.push(textItem);
          } else {
            const needsUpdate =
              Math.abs((existing.position?.x || 0) - textLeftX) > 0.4 ||
              Math.abs((existing.position?.y || 0) - cursorY) > 0.4 ||
              Math.abs((existing.text?.width || 0) - textWidth) > 0.5 ||
              existing.text?.plainText !== nameText ||
              existing.visible !== shouldBeVisible;

            if (needsUpdate) {
              toUpdate.push({
                id: existing.id,
                kind: 'text',
                x: textLeftX,
                y: cursorY,
                width: textWidth,
                plainText: nameText,
                visible: shouldBeVisible
              });
            }
          }
        }
      }
    }

    for (const [key, item] of existingByKey.entries()) {
      if (!desiredKeys.has(key) && !toDeleteIds.includes(item.id)) {
        toDeleteIds.push(item.id);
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

          item.position = { x: patch.x, y: patch.y };
          item.visible = patch.visible;

          if (patch.kind === 'shape') {
            item.width = patch.w;
            item.height = patch.h;
            if (item.style) {
              item.style.fillOpacity = patch.fillOpacity;
            }
          } else if (patch.kind === 'text' && item.text) {
            item.text.type = 'PLAIN';
            item.text.plainText = patch.plainText;
            item.text.width = patch.width;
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
