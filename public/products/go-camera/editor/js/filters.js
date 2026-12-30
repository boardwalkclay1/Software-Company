/**
 * GO TIME STUDIO - FILTER ENGINE
 * Go Time Software
 *
 * Image filter presets and rendering.
 * Supports photo canvas processing.
 */

export const FILTER_PRESETS = {
  original: {
    label: "Original",
    filter: "none"
  },
  grayscale: {
    label: "Black & White",
    filter: "grayscale(100%)"
  },
  sepia: {
    label: "Vintage",
    filter: "sepia(80%) contrast(110%)"
  },
  vivid: {
    label: "Vivid",
    filter: "saturate(150%) contrast(110%)"
  },
  cool: {
    label: "Cool",
    filter: "hue-rotate(15deg) saturate(115%)"
  },
  warm: {
    label: "Warm",
    filter: "sepia(25%) saturate(120%)"
  },
  cinematic: {
    label: "Cinematic",
    filter: "contrast(125%) saturate(85%)"
  },
  faded: {
    label: "Faded",
    filter: "contrast(85%) brightness(110%)"
  },
  dramatic: {
    label: "Dramatic",
    filter: "contrast(145%) saturate(70%)"
  }
};

export function createFilterEngine({
  canvas,
  onChange = null
} = {}) {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Filter engine requires a canvas.");
  }

  const context = canvas.getContext("2d");

  const sourceCanvas = document.createElement("canvas");
  const sourceContext = sourceCanvas.getContext("2d");

  let activeFilter = "original";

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
    const preset = FILTER_PRESETS[activeFilter];

    if (!preset || !sourceCanvas.width) {
      return false;
    }

    canvas.width = sourceCanvas.width;
    canvas.height = sourceCanvas.height;

    context.save();
    context.filter = preset.filter;

    context.drawImage(sourceCanvas, 0, 0);

    context.restore();

    return true;
  }

  function apply(name) {
    if (!FILTER_PRESETS[name]) {
      throw new Error(
        `Unknown filter preset: ${name}`
      );
    }

    activeFilter = name;
    render();

    if (typeof onChange === "function") {
      onChange({
        type: "filter",
        name
      });
    }

    return FILTER_PRESETS[name];
  }

  function reset() {
    return apply("original");
  }

  function getPresets() {
    return Object.entries(FILTER_PRESETS).map(
      ([id, preset]) => ({
        id,
        ...preset
      })
    );
  }

  captureSource();

  return {
    captureSource,
    apply,
    reset,
    render,
    getPresets,
    getActiveFilter: () => activeFilter
  };
}
