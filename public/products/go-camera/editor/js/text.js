/**
 * GO TIME STUDIO - TEXT ENGINE
 * Go Time Software
 *
 * Editable text overlays.
 * Designed for photo and video projects.
 */

export function createTextEngine({
  onChange = null
} = {}) {
  const textItems = new Map();
  let nextId = 1;

  function addText({
    text = "New Text",
    x = 100,
    y = 100,
    fontSize = 48,
    fontFamily = "Arial",
    color = "#ffffff",
    opacity = 1,
    rotation = 0
  } = {}) {
    const item = {
      id: `text-${nextId++}`,
      text: String(text),
      x,
      y,
      fontSize,
      fontFamily,
      color,
      opacity,
      rotation,
      visible: true
    };

    textItems.set(item.id, item);

    onChange?.({
      type: "text-added",
      item: { ...item }
    });

    return { ...item };
  }

  function updateText(id, changes = {}) {
    const item = textItems.get(id);

    if (!item) return null;

    Object.assign(item, changes);

    onChange?.({
      type: "text-updated",
      item: { ...item }
    });

    return { ...item };
  }

  function removeText(id) {
    const removed = textItems.delete(id);

    if (removed) {
      onChange?.({
        type: "text-removed",
        id
      });
    }

    return removed;
  }

  function getTexts() {
    return [...textItems.values()].map(
      item => ({ ...item })
    );
  }

  function render(context, time = null) {
    for (const item of textItems.values()) {
      if (!item.visible) continue;

      context.save();

      context.globalAlpha = item.opacity;
      context.translate(item.x, item.y);
      context.rotate(
        item.rotation * Math.PI / 180
      );

      context.font =
        `${item.fontSize}px ${item.fontFamily}`;

      context.fillStyle = item.color;
      context.textBaseline = "top";

      context.fillText(item.text, 0, 0);

      context.restore();
    }
  }

  function clear() {
    textItems.clear();
    nextId = 1;
  }

  return {
    addText,
    updateText,
    removeText,
    getTexts,
    render,
    clear
  };
}
