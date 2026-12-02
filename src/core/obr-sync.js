import OBR from 'https://esm.sh/@owlbear-rodeo/sdk@3.0.0';
import { setState } from 'https://sr3-owlbear-deck.onrender.com/src/core/store.js';

export function initOBRSync() {
  OBR.onReady(async () => {
    const [playerRole, items, sceneMetadata] = await Promise.all([
      OBR.player.getRole(),
      OBR.scene.isReady() ? OBR.scene.items.getItems() : Promise.resolve([]),
      OBR.scene.isReady() ? OBR.scene.getMetadata() : Promise.resolve({})
    ]);

    setState({
      ready: true,
      roomName: OBR.room.id || 'Connected Room',
      playerRole,
      items,
      sceneMetadata
    });

    OBR.scene.onReadyChange(async (isReady) => {
      if (isReady) {
        const [sceneItems, meta] = await Promise.all([
          OBR.scene.items.getItems(),
          OBR.scene.getMetadata()
        ]);
        setState({ items: sceneItems, sceneMetadata: meta });
      } else {
        setState({ items: [], sceneMetadata: {} });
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
