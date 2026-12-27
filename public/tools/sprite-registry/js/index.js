"use strict";

/*
========================================================
GO TIME SPRITE REGISTRY STUDIO
File: public/tools/sprite-registry/js/index.js

Core responsibilities:
- Load sprite sheets locally
- Manage asset metadata
- Inspect sprite grids
- Preview frames and animations
- Export/import registry JSON
- Save metadata locally
- Support future JS modules

No backend required.
========================================================
*/

const STORAGE_KEY = "gotime_sprite_registry_v1";
const MAX_ASSETS = 200;

const $ = id => document.getElementById(id);
const canvas = $("spriteCanvas");
const ctx = canvas.getContext("2d");

const state = {
  assets: [],
  selectedId: null,
  images: new Map(),
  view: "sheet",
  grid: true,
  playing: false,
  frame: 0,
  animationIndex: 0,
  lastTime: 0,
  accumulator: 0
};

const modules = new Map();

const categories = [
  "chainsaw", "tree", "obstacle", "effect",
  "inventory", "background", "other"
];

const clone = value => JSON.parse(JSON.stringify(value));

function slug(value) {
  return String(value)
    .toLowerCase()
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "asset";
}

function number(value, fallback = 1) {
  const result = Number(value);
  return Number.isFinite(result) && result > 0
    ? result : fallback;
}

function notify(message) {
  $("message").textContent = message;
  $("message").hidden = false;
}

function selectedAsset() {
  return state.assets.find(a => a.id === state.selectedId) || null;
}

function selectedAnimation() {
  const asset = selectedAsset();
  return asset?.animations[state.animationIndex] || null;
}

function createDefaultAnimations(rows, columns) {
  return Array.from({ length: rows }, (_, index) => ({
    id: `row-${index + 1}`,
    name: `Animation ${index + 1}`,
    row: index,
    start: 0,
    end: columns - 1,
    fps: 8,
    loop: true
  }));
}

function normalizeAsset(raw) {
  const columns = Math.max(1, Math.min(100, Math.floor(number(raw.columns, 10))));
  const rows = Math.max(1, Math.min(100, Math.floor(number(raw.rows, 5))));

  const width = Math.max(0, Math.floor(Number(raw.imageWidth) || 0));
  const height = Math.max(0, Math.floor(Number(raw.imageHeight) || 0));

  const frameWidth = Math.max(1, Math.floor(number(
    raw.frameWidth, width ? width / columns : 256
  )));
  const frameHeight = Math.max(1, Math.floor(number(
    raw.frameHeight, height ? height / rows : 256
  )));

  const animations = Array.isArray(raw.animations)
    ? raw.animations.map((a, index) => ({
        id: slug(a.id || `animation-${index + 1}`),
        name: String(a.name || `Animation ${index + 1}`),
        row: Math.max(0, Math.min(rows - 1, Math.floor(Number(a.row) || 0))),
        start: Math.max(0, Math.min(columns - 1, Math.floor(Number(a.start) || 0))),
        end: Math.max(0, Math.min(columns - 1, Math.floor(Number(a.end) || 0))),
        fps: Math.max(1, Math.min(60, Number(a.fps) || 8)),
        loop: a.loop !== false
      }))
    : createDefaultAnimations(rows, columns);

  return {
    id: slug(raw.id || raw.name || "asset"),
    name: String(raw.name || "Unnamed Asset"),
    category: categories.includes(raw.category) ? raw.category : "other",
    image: String(raw.image || ""),
    imageWidth: width,
    imageHeight: height,
    columns,
    rows,
    frameWidth,
    frameHeight,
    anchorX: Math.max(0, Math.min(1, Number(raw.anchorX) || 0.5)),
    anchorY: Math.max(0, Math.min(1, Number(raw.anchorY) || 0.5)),
    animations
  };
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.assets));
    return true;
  } catch {
    notify("Browser storage unavailable. Export JSON to keep your work.");
    return false;
  }
}

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (Array.isArray(saved)) {
      state.assets = saved.slice(0, MAX_ASSETS).map(normalizeAsset);
    }
  } catch {
    state.assets = [];
  }
}

function makeUniqueId(base) {
  let id = slug(base);
  let index = 2;

  while (state.assets.some(asset => asset.id === id)) {
    id = `${slug(base)}-${index++}`;
  }

  return id;
}

/* =====================================================
   IMAGE UPLOAD
===================================================== */

async function uploadSprites(event) {
  const files = [...event.target.files];

  for (const file of files) {
    if (state.assets.length >= MAX_ASSETS) {
      notify(`Maximum ${MAX_ASSETS} assets reached.`);
      break;
    }

    if (!["image/png", "image/webp"].includes(file.type)) {
      continue;
    }

    try {
      const image = await loadImageFile(file);
      const id = makeUniqueId(file.name);

      const columns = 10;
      const rows = 5;

      const asset = normalizeAsset({
        id,
        name: file.name.replace(/\.[^.]+$/, ""),
        category: "other",
        image: `/games/lumbercut/assets/${file.name}`,
        imageWidth: image.naturalWidth,
        imageHeight: image.naturalHeight,
        columns,
        rows,
        frameWidth: image.naturalWidth / columns,
        frameHeight: image.naturalHeight / rows
      });

      state.assets.push(asset);
      state.images.set(asset.id, image);
      state.selectedId = asset.id;

    } catch {
      notify(`Unable to load ${file.name}`);
    }
  }

  event.target.value = "";
  persist();
  renderAll();
}

function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);

    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image failed to load"));
    };

    image.src = url;
  });
}

/* =====================================================
   ASSET LIBRARY
===================================================== */

function renderAssetList() {
  const container = $("assetList");
  container.replaceChildren();

  const search = $("assetSearch").value.toLowerCase();
  const category = $("categoryFilter").value;

  const filtered = state.assets.filter(asset =>
    (category === "all" || asset.category === category) &&
    `${asset.name} ${asset.id}`.toLowerCase().includes(search)
  );

  $("assetCount").textContent = `${state.assets.length} assets`;

  if (!filtered.length) {
    const empty = document.createElement("p");
    empty.textContent = "No matching assets.";
    container.appendChild(empty);
    return;
  }

  filtered.forEach(asset => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "asset-item";
    button.classList.toggle("active", asset.id === state.selectedId);

    const icon = document.createElement("span");
    icon.className = "asset-icon";
    icon.textContent = "▦";

    const info = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = asset.name;

    const subtitle = document.createElement("small");
    subtitle.textContent = `${asset.category} · ${asset.columns}×${asset.rows}`;

    info.append(title, subtitle);
    button.append(icon, info);

    button.addEventListener("click", () => selectAsset(asset.id));
    container.appendChild(button);
  });
}

function selectAsset(id) {
  state.selectedId = id;
  state.frame = 0;
  state.animationIndex = 0;
  state.playing = false;
  state.accumulator = 0;
  renderAll();
}

/* =====================================================
   CONFIGURATION
===================================================== */

function renderConfiguration() {
  const asset = selectedAsset();

  $("selectedAssetTitle").textContent = asset?.name || "No Asset Selected";

  if (!asset) {
    $("assetForm").reset();
    $("animationList").replaceChildren();
    $("jsonPreview").textContent = "{}";
    $("imageDimensions").textContent = "No image";
    return;
  }

  $("assetId").value = asset.id;
  $("assetName").value = asset.name;
  $("assetCategory").value = asset.category;
  $("assetPath").value = asset.image;
  $("columns").value = asset.columns;
  $("rows").value = asset.rows;
  $("frameWidth").value = asset.frameWidth;
  $("frameHeight").value = asset.frameHeight;
  $("anchorX").value = asset.anchorX;
  $("anchorY").value = asset.anchorY;

  $("imageDimensions").textContent =
    `${asset.imageWidth} × ${asset.imageHeight} px`;

  $("jsonPreview").textContent = JSON.stringify(asset, null, 2);

  renderAnimations();
}

function saveConfiguration(event) {
  event.preventDefault();

  const asset = selectedAsset();
  if (!asset) return;

  const oldId = asset.id;
  const newId = slug($("assetId").value);

  if (state.assets.some(a => a.id === newId && a !== asset)) {
    notify("An asset already uses that ID.");
    return;
  }

  asset.id = newId;
  asset.name = $("assetName").value.trim() || "Unnamed Asset";
  asset.category = $("assetCategory").value;
  asset.image = $("assetPath").value.trim();

  asset.columns = Math.max(1, Math.floor(number($("columns").value, 10)));
  asset.rows = Math.max(1, Math.floor(number($("rows").value, 5)));
  asset.frameWidth = Math.max(1, Math.floor(number($("frameWidth").value, 256)));
  asset.frameHeight = Math.max(1, Math.floor(number($("frameHeight").value, 256)));
  asset.anchorX = Math.max(0, Math.min(1, Number($("anchorX").value)));
  asset.anchorY = Math.max(0, Math.min(1, Number($("anchorY").value)));

  if (oldId !== newId && state.images.has(oldId)) {
    state.images.set(newId, state.images.get(oldId));
    state.images.delete(oldId);
  }

  state.selectedId = newId;

  asset.animations.forEach(animation => {
    animation.row = Math.min(animation.row, asset.rows - 1);
    animation.start = Math.min(animation.start, asset.columns - 1);
    animation.end = Math.min(animation.end, asset.columns - 1);
  });

  persist();
  renderAll();
  notify("Asset configuration saved.");
}

/* =====================================================
   ANIMATIONS
===================================================== */

function renderAnimations() {
  const container = $("animationList");
  container.replaceChildren();

  const asset = selectedAsset();
  if (!asset) return;

  asset.animations.forEach((animation, index) => {
    const card = document.createElement("div");
    card.className = "animation-row";

    const heading = document.createElement("h4");
    heading.textContent = `Animation ${index + 1}`;
    card.appendChild(heading);

    const fields = [
      ["Name", "name", "text"],
      ["Row (0-based)", "row", "number"],
      ["Start Frame", "start", "number"],
      ["End Frame", "end", "number"],
      ["FPS", "fps", "number"]
    ];

    fields.forEach(([labelText, key, type]) => {
      const label = document.createElement("label");
      label.textContent = labelText;

      const input = document.createElement("input");
      input.type = type;
      input.value = animation[key];

      input.addEventListener("change", () => {
        if (key === "name") {
          animation.name = input.value.trim() || animation.name;
          animation.id = slug(animation.name);
        } else {
          const max = key === "row"
            ? asset.rows - 1
            : key === "fps" ? 60 : asset.columns - 1;

          animation[key] = Math.max(
            key === "fps" ? 1 : 0,
            Math.min(max, Number(input.value) || 0)
          );
        }

        persist();
        renderAnimationSelect();
        updateJsonPreview();
      });

      label.appendChild(input);
      card.appendChild(label);
    });

    const loopLabel = document.createElement("label");
    loopLabel.className = "checkline";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = animation.loop;

    checkbox.addEventListener("change", () => {
      animation.loop = checkbox.checked;
      persist();
      updateJsonPreview();
    });

    loopLabel.append(checkbox, document.createTextNode(" Loop animation"));
    card.appendChild(loopLabel);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn danger small remove-animation";
    remove.textContent = "Remove";

    remove.addEventListener("click", () => {
      asset.animations.splice(index, 1);
      state.animationIndex = 0;
      persist();
      renderAll();
    });

    card.appendChild(remove);
    container.appendChild(card);
  });
}

function addAnimation() {
  const asset = selectedAsset();
  if (!asset) return;

  asset.animations.push({
    id: `animation-${asset.animations.length + 1}`,
    name: `Animation ${asset.animations.length + 1}`,
    row: 0,
    start: 0,
    end: asset.columns - 1,
    fps: 8,
    loop: true
  });

  persist();
  renderAll();
}

function renderAnimationSelect() {
  const select = $("animationSelect");
  select.replaceChildren();

  const asset = selectedAsset();
  if (!asset) return;

  asset.animations.forEach((animation, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent = animation.name;
    select.appendChild(option);
  });

  state.animationIndex = Math.min(
    state.animationIndex,
    Math.max(0, asset.animations.length - 1)
  );

  select.value = state.animationIndex;

  const animation = selectedAnimation();
  $("fpsInput").value = animation?.fps || 8;
}

function updateJsonPreview() {
  $("jsonPreview").textContent =
    JSON.stringify(selectedAsset() || {}, null, 2);
}

/* =====================================================
   CANVAS INSPECTOR
===================================================== */

function renderCanvas() {
  const asset = selectedAsset();
  const image = asset && state.images.get(asset.id);

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (!asset || !image) {
    ctx.fillStyle = "#64748b";
    ctx.font = "20px Arial";
    ctx.textAlign = "center";
    ctx.fillText(
      asset ? "Upload image again to preview" : "Upload a sprite sheet to begin",
      canvas.width / 2,
      canvas.height / 2
    );
    return;
  }

  const padding = 20;
  const availableWidth = canvas.width - padding * 2;
  const availableHeight = canvas.height - padding * 2;

  if (state.view === "sheet") {
    const scale = Math.min(
      availableWidth / image.naturalWidth,
      availableHeight / image.naturalHeight
    );

    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const x = (canvas.width - width) / 2;
    const y = (canvas.height - height) / 2;

    ctx.drawImage(image, x, y, width, height);

    if (state.grid) {
      ctx.strokeStyle = "rgba(255,150,0,.85)";
      ctx.lineWidth = 1;

      for (let col = 0; col <= asset.columns; col++) {
        const lineX = x + col * asset.frameWidth * scale;
        ctx.beginPath();
        ctx.moveTo(lineX, y);
        ctx.lineTo(lineX, y + height);
        ctx.stroke();
      }

      for (let row = 0; row <= asset.rows; row++) {
        const lineY = y + row * asset.frameHeight * scale;
        ctx.beginPath();
        ctx.moveTo(x, lineY);
        ctx.lineTo(x + width, lineY);
        ctx.stroke();
      }
    }
  } else {
    const animation = selectedAnimation();
    const row = animation?.row || 0;

    const sourceX = state.frame * asset.frameWidth;
    const sourceY = row * asset.frameHeight;

    const scale = Math.min(
      availableWidth / asset.frameWidth,
      availableHeight / asset.frameHeight
    );

    const width = asset.frameWidth * scale;
    const height = asset.frameHeight * scale;

    ctx.drawImage(
      image,
      sourceX, sourceY,
      asset.frameWidth, asset.frameHeight,
      (canvas.width - width) / 2,
      (canvas.height - height) / 2,
      width, height
    );
  }

  const animation = selectedAnimation();
  const row = animation?.row || 0;

  $("framePosition").textContent =
    `Row ${row + 1} · Frame ${state.frame + 1}`;

  $("frameCoordinates").textContent =
    `X: ${state.frame * asset.frameWidth} · Y: ${row * asset.frameHeight}`;
}

/* =====================================================
   PLAYBACK
===================================================== */

function setFrame(frame) {
  const animation = selectedAnimation();
  if (!animation) return;

  state.frame = Math.max(
    animation.start,
    Math.min(animation.end, frame)
  );

  $("frameSlider").value = state.frame;
  $("frameNumber").textContent = state.frame + 1;
  renderCanvas();
}

function renderTimeline() {
  const animation = selectedAnimation();

  $("frameSlider").min = animation?.start || 0;
  $("frameSlider").max = animation?.end || 0;

  setFrame(animation?.start || 0);
}

function animationLoop(time) {
  if (!state.lastTime) state.lastTime = time;

  const delta = Math.min(time - state.lastTime, 250);
  state.lastTime = time;

  const animation = selectedAnimation();

  if (state.playing && animation) {
    state.accumulator += delta;

    const interval = 1000 / animation.fps;

    if (state.accumulator >= interval) {
      state.accumulator %= interval;

      if (state.frame < animation.end) {
        state.frame++;
      } else if (animation.loop) {
        state.frame = animation.start;
      } else {
        state.playing = false;
        $("playPause").textContent = "Play";
      }

      $("frameSlider").value = state.frame;
      $("frameNumber").textContent = state.frame + 1;
    }
  }

  renderCanvas();
  requestAnimationFrame(animationLoop);
}

/* =====================================================
   JSON IMPORT / EXPORT
===================================================== */

function downloadJson(filename, data) {
  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportRegistry() {
  downloadJson("gotime-sprite-registry.json", {
    version: 1,
    generator: "Go Time Sprite Registry Studio",
    assets: state.assets
  });
}

function exportSelected() {
  const asset = selectedAsset();
  if (!asset) return notify("Select an asset first.");

  downloadJson(`${asset.id}.json`, asset);
}

async function importRegistry(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    const parsed = JSON.parse(await file.text());

    const assets = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.assets)
        ? parsed.assets
        : [parsed];

    if (assets.length > MAX_ASSETS) {
      throw new Error("Too many assets.");
    }

    state.assets = assets.map(normalizeAsset);
    state.images.clear();
    state.selectedId = state.assets[0]?.id || null;

    persist();
    renderAll();
    notify("Registry imported. Re-upload images to preview them.");
  } catch (error) {
    notify(`Import failed: ${error.message}`);
  }

  event.target.value = "";
}

/* =====================================================
   MODULE REGISTRY
===================================================== */

export const GoTimeSpriteStudio = {
  getAssets() {
    return clone(state.assets);
  },

  getSelectedAsset() {
    return clone(selectedAsset());
  },

  registerModule(name, module) {
    if (!name || modules.has(name)) {
      throw new Error("Invalid or duplicate module name.");
    }

    modules.set(name, module);

    if (typeof module.init === "function") {
      module.init(this);
    }
  },

  getModule(name) {
    return modules.get(name);
  },

  refresh() {
    renderAll();
  }
};

/* =====================================================
   RENDER ALL
===================================================== */

function renderAll() {
  renderAssetList();
  renderConfiguration();
  renderAnimationSelect();
  renderTimeline();
  renderCanvas();
}

/* =====================================================
   INITIALIZATION
===================================================== */

function initialize() {
  loadSaved();

  $("spriteUpload").addEventListener("change", uploadSprites);
  $("assetSearch").addEventListener("input", renderAssetList);
  $("categoryFilter").addEventListener("change", renderAssetList);

  $("assetForm").addEventListener("submit", saveConfiguration);
  $("addAnimation").addEventListener("click", addAnimation);

  $("animationSelect").addEventListener("change", event => {
    state.animationIndex = Number(event.target.value);
    state.accumulator = 0;
    renderTimeline();
  });

  $("fpsInput").addEventListener("change", event => {
    const animation = selectedAnimation();
    if (!animation) return;

    animation.fps = Math.max(
      1,
      Math.min(60, Number(event.target.value) || 8)
    );

    persist();
    updateJsonPreview();
  });

  $("viewSheet").addEventListener("click", () => {
    state.view = "sheet";
    $("viewSheet").classList.add("active");
    $("viewFrame").classList.remove("active");
    renderCanvas();
  });

  $("viewFrame").addEventListener("click", () => {
    state.view = "frame";
    $("viewFrame").classList.add("active");
    $("viewSheet").classList.remove("active");
    renderCanvas();
  });

  $("toggleGrid").addEventListener("click", () => {
    state.grid = !state.grid;
    $("toggleGrid").classList.toggle("active", state.grid);
    renderCanvas();
  });

  $("frameSlider").addEventListener("input", event => {
    state.playing = false;
    $("playPause").textContent = "Play";
    setFrame(Number(event.target.value));
  });

  $("previousFrame").addEventListener("click", () => {
    state.playing = false;
    $("playPause").textContent = "Play";
    setFrame(state.frame - 1);
  });

  $("nextFrame").addEventListener("click", () => {
    state.playing = false;
    $("playPause").textContent = "Play";
    setFrame(state.frame + 1);
  });

  $("playPause").addEventListener("click", () => {
    state.playing = !state.playing;
    $("playPause").textContent = state.playing ? "Pause" : "Play";
    state.view = "frame";
    $("viewFrame").classList.add("active");
    $("viewSheet").classList.remove("active");
  });

  $("saveProject").addEventListener("click", () => {
    if (persist()) notify("Project metadata saved locally.");
  });

  $("exportRegistry").addEventListener("click", exportRegistry);
  $("exportAsset").addEventListener("click", exportSelected);
  $("importRegistry").addEventListener("change", importRegistry);

  $("clearRegistry").addEventListener("click", () => {
    if (!confirm("Clear the entire sprite registry?")) return;

    state.assets = [];
    state.images.clear();
    state.selectedId = null;
    state.playing = false;

    persist();
    renderAll();
    notify("Registry cleared.");
  });

  renderAll();
  requestAnimationFrame(animationLoop);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initialize, {
    once: true
  });
} else {
  initialize();
}
