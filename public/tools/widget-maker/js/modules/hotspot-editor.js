/*
 * GO TIME WIDGET MAKER
 * Hotspot Editor
 *
 * Geometry engine for:
 * - Rectangle hotspots
 * - Moving and resizing
 * - Duplicating
 * - Boundary constraints
 * - Overlap detection
 * - Percentage-based responsive coordinates
 */

const MIN_SIZE = 1;

export function createHotspot({
  id,
  name = "Interactive Area",
  x = 10,
  y = 10,
  width = 20,
  height = 15,
  action = "message",
  value = "",
  showOutline = false
}) {
  const geometry = normalizeRect({
    x,
    y,
    width,
    height
  });

  return {
    id,
    name,
    ...geometry,
    action,
    value,
    showOutline,
    locked: false,
    enabled: true
  };
}

export function normalizeRect(rect) {
  let x = Number(rect.x) || 0;
  let y = Number(rect.y) || 0;
  let width = Number(rect.width) || MIN_SIZE;
  let height = Number(rect.height) || MIN_SIZE;

  width = clamp(width, MIN_SIZE, 100);
  height = clamp(height, MIN_SIZE, 100);

  x = clamp(x, 0, 100 - width);
  y = clamp(y, 0, 100 - height);

  return { x, y, width, height };
}

export function moveHotspot(
  hotspot,
  deltaX,
  deltaY
) {
  if (hotspot.locked) return hotspot;

  return {
    ...hotspot,
    ...normalizeRect({
      x: hotspot.x + deltaX,
      y: hotspot.y + deltaY,
      width: hotspot.width,
      height: hotspot.height
    })
  };
}

export function resizeHotspot(
  hotspot,
  width,
  height
) {
  if (hotspot.locked) return hotspot;

  return {
    ...hotspot,
    ...normalizeRect({
      x: hotspot.x,
      y: hotspot.y,
      width,
      height
    })
  };
}

export function setHotspotPosition(
  hotspot,
  x,
  y
) {
  if (hotspot.locked) return hotspot;

  return {
    ...hotspot,
    ...normalizeRect({
      x,
      y,
      width: hotspot.width,
      height: hotspot.height
    })
  };
}

export function duplicateHotspot(
  hotspot,
  newId
) {
  return {
    ...hotspot,
    id: newId,
    name: hotspot.name + " Copy",
    locked: false,
    ...normalizeRect({
      x: hotspot.x + 3,
      y: hotspot.y + 3,
      width: hotspot.width,
      height: hotspot.height
    })
  };
}

export function pointInsideHotspot(
  hotspot,
  x,
  y
) {
  return (
    x >= hotspot.x &&
    x <= hotspot.x + hotspot.width &&
    y >= hotspot.y &&
    y <= hotspot.y + hotspot.height
  );
}

export function hotspotsOverlap(a, b) {
  return !(
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  );
}

export function findOverlaps(hotspots) {
  const overlaps = [];

  for (let i = 0; i < hotspots.length; i++) {
    for (let j = i + 1; j < hotspots.length; j++) {
      if (hotspotsOverlap(hotspots[i], hotspots[j])) {
        overlaps.push({
          firstId: hotspots[i].id,
          secondId: hotspots[j].id
        });
      }
    }
  }

  return overlaps;
}

export function validateHotspot(hotspot) {
  const errors = [];

  if (!hotspot.name?.trim()) {
    errors.push("Hotspot needs a name.");
  }

  if (
    hotspot.width < MIN_SIZE ||
    hotspot.height < MIN_SIZE
  ) {
    errors.push("Hotspot is too small.");
  }

  if (
    hotspot.x < 0 ||
    hotspot.y < 0 ||
    hotspot.x + hotspot.width > 100 ||
    hotspot.y + hotspot.height > 100
  ) {
    errors.push("Hotspot is outside the image.");
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

export function pixelsToPercent(
  x,
  y,
  containerWidth,
  containerHeight
) {
  return {
    x: clamp(
      x / containerWidth * 100,
      0,
      100
    ),
    y: clamp(
      y / containerHeight * 100,
      0,
      100
    )
  };
}

export function percentToPixels(
  hotspot,
  containerWidth,
  containerHeight
) {
  return {
    x: hotspot.x / 100 * containerWidth,
    y: hotspot.y / 100 * containerHeight,
    width: hotspot.width / 100 * containerWidth,
    height: hotspot.height / 100 * containerHeight
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
