/*
========================================
SHARED STATE AND HELPERS
========================================
*/

export const MAX_ASSETS = 200;
export const MAX_IMAGE_SIZE = 20 * 1024 * 1024;

const STORAGE_KEY = "gotime-sprite-registry";

export const $ = id => document.getElementById(id);

export const state = {
  assets: [],
  images: new Map(),
  selectedId: null,
  animationIndex: 0,
  frame: 0,
  view: "sheet",
  grid: true,
  playing: false,
  lastTime: 0,
  accumulator: 0
};

export const clamp = (value, min, max) =>
  Math.max(min, Math.min(max, value));

export const slug = value =>
  String(value || "")
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "asset";

export function positiveInteger(value, fallback) {
  const number = Math.floor(Number(value));
  return number >= 1 ? number : fallback;
}

export function normalizedAnchor(value) {
  const number = Number(value);
  return value !== "" && Number.isFinite(number) ? clamp(number, 0, 1) : 0.5;
}

export function normalizeAsset(asset) {
  const columns = clamp(positiveInteger(asset.columns, 10), 1, 100);
  const rows = clamp(positiveInteger(asset.rows, 5), 1, 100);
  const animations = Array.isArray(asset.animations) && asset.animations.length
    ? asset.animations
    : [{ id: "idle", name: "Idle", row: 0, start: 0, end: columns - 1, fps: 8, loop: true }];

  return {
    id: slug(asset.id),
    name: String(asset.name || asset.id || "Unnamed Asset"),
    category: String(asset.category || "other"),
    image: String(asset.image || ""),
    imageWidth: positiveInteger(asset.imageWidth, 0),
    imageHeight: positiveInteger(asset.imageHeight, 0),
    columns,
    rows,
    frameWidth: positiveInteger(asset.frameWidth, 256),
    frameHeight: positiveInteger(asset.frameHeight, 256),
    anchorX: normalizedAnchor(asset.anchorX ?? 0.5),
    anchorY: normalizedAnchor(asset.anchorY ?? 0.5),
    animations: animations.map(animation => ({ ...animation }))
  };
}

export const selectedAsset = () =>
  state.assets.find(asset => asset.id === state.selectedId) || null;

export const selectedAnimation = () =>
  selectedAsset()?.animations[state.animationIndex] || null;

export function notify(message) {
  const box = $("message");
  box.textContent = message;
  box.hidden = false;
}

// Only the registry data is saved; images must be re-uploaded.
export function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.assets));
    return true;
  } catch (error) {
    notify(`Could not save in this browser: ${error.message}`);
    return false;
  }
}

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    state.assets = saved.map(normalizeAsset);
    state.selectedId = state.assets[0]?.id || null;
  } catch (error) {
    console.warn("Saved sprite registry could not be read:", error);
  }
}

export function setPlaying(playing) {
  state.playing = playing;
  state.lastTime = 0;
  state.accumulator = 0;
  $("playPause").textContent = playing ? "Pause" : "Play";
}

export function setView(view) {
  state.view = view;
  $("viewSheet").classList.toggle("active", view === "sheet");
  $("viewFrame").classList.toggle("active", view === "frame");
}

let onRefresh = () => {};

export const refresh = {
  set(callback) {
    onRefresh = callback;
  },
  run() {
    onRefresh();
  }
};

/*
========================================
CORE INITIALIZATION
========================================
*/

export function initCore() {
  loadSaved();

  refresh.set(() => {
    document.dispatchEvent(
      new CustomEvent("gotime:refresh")
    );
  });

  document.addEventListener("gotime:refresh", () => {
    import("./assets.js").then(module => {
      module.renderAssetList();
      module.renderConfiguration();
    });

    import("./animations.js").then(module => {
      module.renderAnimations();
      module.renderAnimationSelect();
      module.renderTimeline();
    });

    import("./canvas.js").then(module => {
      module.renderCanvas();
    });

    import("./registry-io.js").then(module => {
      module.updateJsonPreview();
    });
  });

  document.dispatchEvent(
    new CustomEvent("gotime:refresh")
  );
}
