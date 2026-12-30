/**
 * GO TIME STUDIO - CAPTIONS
 * Go Time Software
 *
 * Timed captions for video projects.
 */

export function createCaptionEngine({
  onChange = null
} = {}) {
  let captions = [];
  let nextId = 1;

  function notify() {
    onChange?.(getCaptions());
  }

  function getCaptions() {
    return captions.map(item => ({ ...item }));
  }

  function addCaption({
    text = "",
    start = 0,
    end = 3,
    color = "#ffffff",
    fontSize = 36,
    position = "bottom"
  } = {}) {
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end <= start
    ) {
      throw new Error("Invalid caption timing.");
    }

    const caption = {
      id: `caption-${nextId++}`,
      text: String(text),
      start,
      end,
      color,
      fontSize,
      position,
      visible: true
    };

    captions.push(caption);
    notify();

    return { ...caption };
  }

  function updateCaption(id, changes = {}) {
    const caption = captions.find(item => item.id === id);
    if (!caption) return null;

    const updated = { ...caption, ...changes };

    if (
      !Number.isFinite(updated.start) ||
      !Number.isFinite(updated.end) ||
      updated.start < 0 ||
      updated.end <= updated.start
    ) {
      throw new Error("Invalid caption timing.");
    }

    Object.assign(caption, updated);
    notify();

    return { ...caption };
  }

  function removeCaption(id) {
    const index = captions.findIndex(item => item.id === id);
    if (index === -1) return false;

    captions.splice(index, 1);
    notify();
    return true;
  }

  function getActiveCaptions(time) {
    return getCaptions().filter(item =>
      item.visible &&
      time >= item.start &&
      time < item.end
    );
  }

  function render(context, time, width, height) {
    const active = getActiveCaptions(time);

    for (const caption of active) {
      context.save();

      context.font =
        `bold ${caption.fontSize}px Arial`;

      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = caption.color;
      context.strokeStyle = "#000000";
      context.lineWidth = 4;

      const x = width / 2;
      const y = caption.position === "top"
        ? height * 0.12
        : caption.position === "center"
          ? height / 2
          : height * 0.88;

      context.strokeText(caption.text, x, y);
      context.fillText(caption.text, x, y);

      context.restore();
    }
  }

  function serialize() {
    return getCaptions();
  }

  function restore(data = []) {
    captions = Array.isArray(data)
      ? data.map(item => ({ ...item }))
      : [];

    nextId = captions.reduce((max, item) => {
      const number = Number(String(item.id).split("-").pop());
      return Number.isFinite(number)
        ? Math.max(max, number + 1)
        : max;
    }, 1);

    notify();
  }

  function clear() {
    captions = [];
    nextId = 1;
    notify();
  }

  return {
    addCaption,
    updateCaption,
    removeCaption,
    getCaptions,
    getActiveCaptions,
    render,
    serialize,
    restore,
    clear
  };
}
