/**
 * GO TIME STUDIO - PHOTO ADJUSTMENTS
 * Go Time Software
 *
 * Non-destructive preview adjustments.
 * Brightness, contrast, and saturation.
 *
 * Uses an original source canvas so repeated
 * adjustments do not accumulate quality loss.
 */

export function createAdjustmentEngine({
  canvas,
  onChange = null
} = {}) {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Adjustments require a canvas.");
  }

  const sourceCanvas = document.createElement("canvas");
  const sourceContext = sourceCanvas.getContext("2d");

  const ctx = canvas.getContext("2d");

  const values = {
    brightness: 100,
    contrast: 100,
    saturation: 100
  };

  function captureSource() {
    sourceCanvas.width = canvas.width;
    sourceCanvas.height = canvas.height;

    sourceContext.clearRect(
      0,
      0,
      sourceCanvas.width,
      sourceCanvas.height
    );

    sourceContext.drawImage(canvas, 0, 0);
  }

  function render() {
    if (!sourceCanvas.width || !sourceCanvas.height) {
      return false;
    }

    canvas.width = sourceCanvas.width;
    canvas.height = sourceCanvas.height;

    ctx.clearRect(
      0,
      0,
      canvas.width,
      canvas.height
    );

    ctx.save();

    ctx.filter = [
      `brightness(${values.brightness}%)`,
      `contrast(${values.contrast}%)`,
      `saturate(${values.saturation}%)`
    ].join(" ");

    ctx.drawImage(sourceCanvas, 0, 0);
    ctx.restore();

    if (typeof onChange === "function") {
      onChange({
        type: "adjustment",
        values: { ...values }
      });
    }

    return true;
  }

  function setValue(name, value) {
    if (!Object.prototype.hasOwnProperty.call(values, name)) {
      throw new Error(`Unknown adjustment: ${name}`);
    }

    const number = Number(value);

    if (
      !Number.isFinite(number) ||
      number < 0 ||
      number > 200
    ) {
      throw new Error(
        "Adjustment must be between 0 and 200."
      );
    }

    values[name] = number;

    render();

    return number;
  }

  function setBrightness(value) {
    return setValue("brightness", value);
  }

  function setContrast(value) {
    return setValue("contrast", value);
  }

  function setSaturation(value) {
    return setValue("saturation", value);
  }

  function reset() {
    values.brightness = 100;
    values.contrast = 100;
    values.saturation = 100;

    render();

    return { ...values };
  }

  function getValues() {
    return { ...values };
  }

  captureSource();

  return {
    captureSource,
    render,
    setBrightness,
    setContrast,
    setSaturation,
    reset,
    getValues
  };
}
