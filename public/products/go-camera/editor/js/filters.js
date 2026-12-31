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
  },
  noir: {
    label: "Noir",
    filter: "grayscale(100%) contrast(150%) brightness(88%)"
  },
  silver: {
    label: "Silver",
    filter: "grayscale(100%) brightness(115%) contrast(92%)"
  },
  golden: {
    label: "Golden Hour",
    filter: "sepia(40%) saturate(160%) brightness(105%)"
  },
  sunset: {
    label: "Sunset",
    filter: "sepia(35%) saturate(180%) hue-rotate(-20deg)"
  },
  icy: {
    label: "Icy",
    filter: "saturate(80%) hue-rotate(30deg) brightness(110%)"
  },
  pop: {
    label: "Pop",
    filter: "saturate(200%) contrast(120%)"
  },
  chrome: {
    label: "Chrome",
    filter: "saturate(120%) contrast(135%) brightness(105%)"
  },
  lomo: {
    label: "Lomo",
    filter: "saturate(145%) contrast(140%) brightness(90%)"
  },
  matte: {
    label: "Matte",
    filter: "contrast(80%) saturate(90%) sepia(12%)"
  },
  pastel: {
    label: "Pastel",
    filter: "saturate(70%) brightness(118%) contrast(90%)"
  },
  dreamy: {
    label: "Dreamy",
    filter: "brightness(112%) saturate(125%) blur(1px)"
  },
  neon: {
    label: "Neon",
    filter: "saturate(230%) contrast(130%) hue-rotate(-10deg)"
  },
  cyberpunk: {
    label: "Cyberpunk",
    filter: "hue-rotate(290deg) saturate(170%) contrast(120%)"
  },
  alien: {
    label: "Alien",
    filter: "hue-rotate(90deg) saturate(130%)"
  },
  negative: {
    label: "Negative",
    filter: "invert(100%)"
  }
};

const squash = value => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Finds a preset by id or spoken name, e.g. "black and white". */
export function findFilter(name) {
  const wanted = squash(name);
  const aliases = {
    blackandwhite: "grayscale",
    blackwhite: "grayscale",
    none: "original",
    invert: "negative"
  };

  return aliases[wanted] ?? Object.keys(FILTER_PRESETS).find(id =>
    id === wanted || squash(FILTER_PRESETS[id].label) === wanted
  ) ?? null;
}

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
