export function createLayerState(tracedLayers) {
  return tracedLayers.map((layer, index) => ({
    ...layer,
    id: layer.id || `layer-${index + 1}`,
    visible: true,
    locked: false,
    name: `Layer ${index + 1}`
  }));
}

export function moveLayer(layers, index, direction) {
  const target = index + direction;

  if (target < 0 || target >= layers.length) {
    return layers;
  }

  const result = layers.slice();

  [result[index], result[target]] =
    [result[target], result[index]];

  return result;
}

export function toggleLayer(layers, id) {
  return layers.map(layer =>
    layer.id === id
      ? { ...layer, visible: !layer.visible }
      : layer
  );
}

export function recolorLayer(layers, id, color) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return layers;

  return layers.map(layer =>
    layer.id === id
      ? { ...layer, color }
      : layer
  );
}

export function renameLayer(layers, id, name) {
  return layers.map(layer =>
    layer.id === id
      ? { ...layer, name: String(name).slice(0, 80) }
      : layer
  );
}

export function lockLayer(layers, id) {
  return layers.map(layer =>
    layer.id === id
      ? { ...layer, locked: !layer.locked }
      : layer
  );
}

export function removeLayer(layers, id) {
  return layers.filter(layer => layer.id !== id);
}

export function duplicateLayer(layers, id) {
  const index = layers.findIndex(layer => layer.id === id);
  if (index < 0) return layers;

  const result = layers.slice();
  const original = result[index];

  result.splice(index + 1, 0, {
    ...original,
    id: `layer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: original.name + " Copy"
  });

  return result;
}

export function mergeLayers(layers, firstId, secondId) {
  const first = layers.find(layer => layer.id === firstId);
  const second = layers.find(layer => layer.id === secondId);

  if (!first || !second || first.id === second.id) return layers;
  if (first.locked || second.locked) return layers;

  const merged = {
    ...first,
    path: `${first.path || ""} ${second.path || ""}`.trim(),
    shapeCount: (first.shapeCount || 0) + (second.shapeCount || 0),
    pixelCount: (first.pixelCount || 0) + (second.pixelCount || 0),
    name: `${first.name} + ${second.name}`
  };

  return layers
    .filter(layer => layer.id !== secondId)
    .map(layer => layer.id === firstId ? merged : layer);
}
