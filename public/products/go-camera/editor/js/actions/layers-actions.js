export function createLayersActions({ editor, refreshLayers } = {}) {
  function activeLayer() {
    if (editor.getMediaType() !== "photo") throw new Error("Open a photo first.");
    const layer = editor.layers.getActiveLayer();
    if (!layer) throw new Error("Select a layer first.");
    return layer;
  }

  function change(operation) {
    const result = operation();
    editor.commit();
    editor.renderLayers();
    refreshLayers?.();
    return result;
  }

  return {
    addLayer: () => {
      activeLayer();
      return change(() => editor.layers.addLayer({ name: "Empty layer" }));
    },
    removeLayer: () => {
      const layer = activeLayer();
      return change(() => editor.layers.removeLayer(layer.id));
    },
    duplicateLayer: () => {
      const layer = activeLayer();
      return change(() => editor.layers.addLayer({ ...layer, name: `${layer.name} copy` }));
    },
    hideLayer: () => {
      const layer = activeLayer();
      return change(() => editor.layers.updateLayer(layer.id, { visible: false }));
    },
    showLayer: () => {
      const layer = activeLayer();
      return change(() => editor.layers.updateLayer(layer.id, { visible: true }));
    },
    setLayerOpacity: command => {
      const layer = activeLayer();
      const value = Number(command.value);
      if (!Number.isFinite(value) || value < 0 || value > 100) {
        throw new Error("Opacity must be between 0 and 100.");
      }
      return change(() => editor.layers.updateLayer(layer.id, { opacity: value / 100 }));
    }
  };
}
