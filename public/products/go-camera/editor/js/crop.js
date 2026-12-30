/**
 * GO TIME STUDIO - PHOTO CROP ENGINE
 * Go Time Software
 *
 * Crops images using pixel coordinates.
 * Supports future touch crop overlays.
 */

export function createCropEngine({
  canvas,
  onChange = null
} = {}) {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Crop engine requires a canvas.");
  }

  const ctx = canvas.getContext("2d");

  let active = false;
  let selection = null;

  function activate() {
    active = true;

    selection = {
      x: 0,
      y: 0,
      width: canvas.width,
      height: canvas.height
    };

    return { ...selection };
  }

  function setSelection(rect) {
    if (!rect || typeof rect !== "object") {
      throw new Error("Invalid crop selection.");
    }

    const x = Math.round(Number(rect.x));
    const y = Math.round(Number(rect.y));
    const width = Math.round(Number(rect.width));
    const height = Math.round(Number(rect.height));

    if (
      ![x, y, width, height].every(Number.isFinite) ||
      x < 0 ||
      y < 0 ||
      width <= 0 ||
      height <= 0 ||
      x + width > canvas.width ||
      y + height > canvas.height
    ) {
      throw new Error("Crop selection is outside the image.");
    }

    selection = { x, y, width, height };
    active = true;

    return { ...selection };
  }

  function apply() {
    if (!active || !selection) {
      throw new Error("No active crop selection.");
    }

    const { x, y, width, height } = selection;

    const pixels = ctx.getImageData(
      x,
      y,
      width,
      height
    );

    canvas.width = width;
    canvas.height = height;

    ctx.putImageData(pixels, 0, 0);

    active = false;
    selection = null;

    if (typeof onChange === "function") {
      onChange({
        type: "crop",
        width,
        height
      });
    }

    return { width, height };
  }

  function cancel() {
    active = false;
    selection = null;
  }

  return {
    activate,
    setSelection,
    apply,
    cancel,
    isActive: () => active,
    getSelection: () =>
      selection ? { ...selection } : null
  };
}
