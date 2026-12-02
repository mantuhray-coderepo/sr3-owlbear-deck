import OBR from 'https://esm.sh/@owlbear-rodeo/sdk@3.0.0';
import {
  ITEM_METADATA_KEY,
  SCENE_METADATA_KEY
} from 'https://sr3-owlbear-deck.onrender.com/src/core/constants.js';
import { getState, setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';

function getEncounterFromMeta(sceneMeta) {
  const raw = sceneMeta?.[SCENE_METADATA_KEY] || {};
  return {
    turn: raw.turn ?? 1,
    pass: raw.pass ?? 1,
    entities: Array.isArray(raw.entities) ? raw.entities : []
  };
}

export function getAllSceneEntities(state = getState()) {
  const encounter = getEncounterFromMeta(state.sceneMetadata);
  const sceneEntities = encounter.entities.map((e) => ({ ...e, _source: 'scene' }));

  // Also read any token-attached SR3 metadata so token links stay synchronized
  const tokenMap = new Map();
  for (const item of state.items) {
    if (item.metadata && item.metadata[ITEM_METADATA_KEY]) {
      tokenMap.set(item.id, item.metadata[ITEM_METADATA_KEY]);
    }
  }

  return sceneEntities.map((entity) => {
    if (entity.tokenId && tokenMap.has(entity.tokenId)) {
      return {
        ...entity,
        ...tokenMap.get(entity.tokenId),
        id: entity.id,
        tokenId: entity.tokenId
      };
    }
    return entity;
  });
}

export async function saveEntity(entity) {
  const state = getState();
  if (!state.sceneReady) return;

  const encounter = getEncounterFromMeta(state.sceneMetadata);
  const existingIndex = encounter.entities.findIndex((e) => e.id === entity.id);
  const nextEntities = [...encounter.entities];

  if (existingIndex >= 0) {
    nextEntities[existingIndex] = entity;
  } else {
    nextEntities.push(entity);
  }

  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: {
      ...encounter,
      entities: nextEntities
    }
  });

  if (entity.tokenId) {
    await OBR.scene.items.updateItems([entity.tokenId], (items) => {
      for (const item of items) {
        item.metadata[ITEM_METADATA_KEY] = entity;
      }
    });
  }
}

export async function importEntitiesBatch(newEntities, replaceExisting = false) {
  const state = getState();
  if (!state.sceneReady) return;

  const encounter = getEncounterFromMeta(state.sceneMetadata);
  const merged = replaceExisting ? [...newEntities] : [...encounter.entities];

  if (!replaceExisting) {
    for (const incoming of newEntities) {
      const idx = merged.findIndex((e) => e.id === incoming.id);
      if (idx >= 0) {
        merged[idx] = incoming;
      } else {
        merged.push(incoming);
      }
    }
  }

  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: {
      ...encounter,
      entities: merged
    }
  });

  const tokenLinked = newEntities.filter((e) => e.tokenId);
  if (tokenLinked.length > 0) {
    const byTokenId = new Map(tokenLinked.map((e) => [e.tokenId, e]));
    await OBR.scene.items.updateItems(Array.from(byTokenId.keys()), (items) => {
      for (const item of items) {
        if (byTokenId.has(item.id)) {
          item.metadata[ITEM_METADATA_KEY] = byTokenId.get(item.id);
        }
      }
    });
  }
}

export async function deleteEntity(entityId) {
  const state = getState();
  if (!state.sceneReady) return;

  const encounter = getEncounterFromMeta(state.sceneMetadata);
  const target = encounter.entities.find((e) => e.id === entityId);
  const nextEntities = encounter.entities.filter((e) => e.id !== entityId);

  await OBR.scene.setMetadata({
    [SCENE_METADATA_KEY]: {
      ...encounter,
      entities: nextEntities
    }
  });

  if (target?.tokenId) {
    await OBR.scene.items.updateItems([target.tokenId], (items) => {
      for (const item of items) {
        delete item.metadata[ITEM_METADATA_KEY];
      }
    });
  }
}

export function initOBRSync() {
  OBR.onReady(async () => {
    const sceneReady = await OBR.scene.isReady();
    const [playerId, playerName, playerRole, partyPlayers, items, sceneMetadata] = await Promise.all([
      OBR.player.getId(),
      OBR.player.getName(),
      OBR.player.getRole(),
      OBR.party.getPlayers(),
      sceneReady ? OBR.scene.items.getItems() : Promise.resolve([]),
      sceneReady ? OBR.scene.getMetadata() : Promise.resolve({})
    ]);

    setState({
      ready: true,
      sceneReady,
      playerId,
      playerName,
      playerRole,
      players: [{ id: playerId, name: playerName, role: playerRole }, ...partyPlayers],
      items,
      sceneMetadata
    });

    OBR.party.onChange(async (party) => {
      const me = {
        id: await OBR.player.getId(),
        name: await OBR.player.getName(),
        role: await OBR.player.getRole()
      };
      setState({ players: [me, ...party] });
    });

    OBR.scene.onReadyChange(async (isReady) => {
      if (isReady) {
        const [sceneItems, meta] = await Promise.all([
          OBR.scene.items.getItems(),
          OBR.scene.getMetadata()
        ]);
        setState({ sceneReady: true, items: sceneItems, sceneMetadata: meta });
      } else {
        setState({ sceneReady: false, items: [], sceneMetadata: {} });
      }
    });

    OBR.scene.items.onChange((updatedItems) => {
      setState({ items: updatedItems });
    });

    OBR.scene.onMetadataChange((updatedMeta) => {
      setState({ sceneMetadata: updatedMeta });
    });
  });
}
