/**
 * GO TIME STUDIO - MASK ENGINE
 * Go Time Software
 *
 * Alpha masks for image layers.
 * White = visible
 * Black = hidden
 */

export function createMaskEngine() {
  const masks = new Map();

  function createMask(layerId, width, height) {
    if (!layerId) {
      throw new Error("Layer ID is required.");
    }

    const canvas = document.createElement(
      "canvas"
    );

    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);

    masks.set(layerId, canvas);

    return canvas;
  }

  function getMask(layerId) {
    return masks.get(layerId) || null;
  }

  function removeMask(layerId) {
    return masks.delete(layerId);
  }

  function applyMask(layerId, sourceCanvas) {
    const mask = getMask(layerId);

    if (!mask) {
      return sourceCanvas;
    }

    const output = document.createElement(
      "canvas"
    );

    output.width = sourceCanvas.width;
    output.height = sourceCanvas.height;

    const context = output.getContext("2d");

    context.drawImage(sourceCanvas, 0, 0);

    context.globalCompositeOperation =
      "destination-in";

    context.drawImage(
      mask,
      0,
      0,
      output.width,
      output.height
    );

    context.globalCompositeOperation =
      "source-over";

    return output;
  }

  function paintMask(
    layerId,
    x,
    y,
    radius = 20,
    visible = false
  ) {
    const mask = getMask(layerId);

    if (!mask) {
      throw new Error("Mask not found.");
    }

    const context = mask.getContext("2d");

    context.fillStyle = visible
      ? "#ffffff"
      : "#000000";

    context.beginPath();
    context.arc(
      x,
      y,
      radius,
      0,
      Math.PI * 2
    );
    context.fill();
  }

  function clear() {
    masks.clear();
  }

  return {
    createMask,
    getMask,
    removeMask,
    applyMask,
    paintMask,
    clear
  };
}
