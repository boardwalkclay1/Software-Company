/**
 * GO TIME STUDIO - LAYER MANAGER
 * Go Time Software
 *
 * Manages editable photo layers.
 * Original source media is not modified.
 */

export function createLayerManager() {
  let layers = [];
  let activeLayerId = null;
  let nextId = 1;

  function getLayers() {
    return layers.map(layer => ({ ...layer }));
  }

  function getActiveLayer() {
    return layers.find(layer =>
      layer.id === activeLayerId
    ) || null;
  }

  function addLayer({
    name = "New Layer",
    type = "image",
    source = null,
    sourceId = null,
    visible = true,
    opacity = 1,
    x = 0,
    y = 0,
    width = 0,
    height = 0
  } = {}) {
    const layer = {
      id: `layer-${nextId++}`,
      name,
      type,
      source,
      sourceId,
      visible,
      opacity,
      x,
      y,
      width,
      height
    };

    layers.push(layer);
    activeLayerId = layer.id;

    return { ...layer };
  }

  function removeLayer(id) {
    const index = layers.findIndex(layer =>
      layer.id === id
    );

    if (index === -1) return false;

    layers.splice(index, 1);

    if (activeLayerId === id) {
      activeLayerId =
        layers.length
          ? layers[layers.length - 1].id
          : null;
    }

    return true;
  }

  function updateLayer(id, changes = {}) {
    const layer = layers.find(item =>
      item.id === id
    );

    if (!layer) return null;

    Object.assign(layer, changes);

    return { ...layer };
  }

  function selectLayer(id) {
    const exists = layers.some(layer =>
      layer.id === id
    );

    if (!exists) return false;

    activeLayerId = id;
    return true;
  }

  function moveLayer(id, newIndex) {
    const index = layers.findIndex(layer =>
      layer.id === id
    );

    if (index === -1) return false;

    const target = Math.max(
      0,
      Math.min(layers.length - 1, newIndex)
    );

    const [layer] = layers.splice(index, 1);
    layers.splice(target, 0, layer);

    return true;
  }

  function clear() {
    layers = [];
    activeLayerId = null;
    nextId = 1;
  }

  function serialize() {
    return {
      layers: getLayers(),
      activeLayerId,
      nextId
    };
  }

  function restore(snapshot = {}) {
    layers = Array.isArray(snapshot.layers)
      ? snapshot.layers.map(layer => ({ ...layer }))
      : [];

    activeLayerId = snapshot.activeLayerId || null;
    nextId = Number(snapshot.nextId) || 1;
  }

  return {
    getLayers,
    getActiveLayer,
    addLayer,
    removeLayer,
    updateLayer,
    selectLayer,
    moveLayer,
    clear,
    serialize,
    restore
  };
}
