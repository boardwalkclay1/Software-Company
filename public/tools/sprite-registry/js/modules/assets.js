"use strict";

/*
====================================================
GO TIME SPRITE REGISTRY
ASSET MANAGEMENT MODULE
====================================================
*/

import {
  $,
  state,
  MAX_ASSETS,
  MAX_IMAGE_SIZE,
  slug,
  clamp,
  positiveInteger,
  normalizedAnchor,
  normalizeAsset,
  persist,
  notify,
  selectedAsset,
  setPlaying,
  refresh
} from "./core.js";

import { validateAsset } from "./validator.js";

function uniqueId(base) {
  const original = slug(base);
  let id = original;
  let suffix = 2;

  while (state.assets.some(asset => asset.id === id)) {
    id = `${original}-${suffix++}`;
  }

  return id;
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
      reject(new Error("Image could not be decoded."));
    };

    image.src = url;
  });
}

async function uploadSprites(event) {
  const files = Array.from(event.target.files || []);

  let added = 0;
  let rejected = 0;

  for (const file of files) {
    if (state.assets.length >= MAX_ASSETS) {
      notify(`Maximum ${MAX_ASSETS} assets reached.`);
      break;
    }

    if (
      !["image/png", "image/webp"].includes(file.type) ||
      file.size > MAX_IMAGE_SIZE
    ) {
      rejected++;
      continue;
    }

    try {
      const image = await loadImageFile(file);
      const id = uniqueId(file.name);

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

      added++;
    } catch (error) {
      console.error("Sprite upload failed:", file.name, error);
      rejected++;
    }
  }

  event.target.value = "";

  state.animationIndex = 0;
  state.frame = 0;
  setPlaying(false);

  persist();
  refresh.run();

  notify(`${added} sheet(s) added, ${rejected} rejected.`);
}

export function renderAssetList() {
  const container = $("assetList");
  if (!container) return;

  container.replaceChildren();

  const search = $("assetSearch").value.trim().toLowerCase();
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
    subtitle.textContent =
      `${asset.category} · ${asset.columns}×${asset.rows}`;

    info.append(title, subtitle);
    button.append(icon, info);

    button.addEventListener("click", () => {
      state.selectedId = asset.id;
      state.animationIndex = 0;
      state.frame = 0;
      setPlaying(false);
      refresh.run();
    });

    container.appendChild(button);
  });
}

export function renderConfiguration() {
  const asset = selectedAsset();

  $("selectedAssetTitle").textContent =
    asset?.name || "No Asset Selected";

  if (!asset) {
    $("assetForm").reset();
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
}

export function saveConfiguration(event) {
  event.preventDefault();

  const asset = selectedAsset();
  if (!asset) return;

  const oldId = asset.id;
  const newId = slug($("assetId").value);

  if (state.assets.some(a => a !== asset && a.id === newId)) {
    notify("Another asset already uses that ID.");
    return;
  }

  asset.id = newId;
  asset.name = $("assetName").value.trim() || "Unnamed Asset";
  asset.category = $("assetCategory").value;
  asset.image = $("assetPath").value.trim();
  asset.columns = clamp(
    positiveInteger($("columns").value, 10), 1, 100
  );
  asset.rows = clamp(
    positiveInteger($("rows").value, 5), 1, 100
  );
  asset.frameWidth = positiveInteger($("frameWidth").value, 256);
  asset.frameHeight = positiveInteger($("frameHeight").value, 256);
  asset.anchorX = normalizedAnchor($("anchorX").value);
  asset.anchorY = normalizedAnchor($("anchorY").value);

  if (oldId !== newId && state.images.has(oldId)) {
    state.images.set(newId, state.images.get(oldId));
    state.images.delete(oldId);
  }

  state.selectedId = newId;

  asset.animations.forEach(animation => {
    animation.row = clamp(animation.row, 0, asset.rows - 1);
    animation.start = clamp(animation.start, 0, asset.columns - 1);
    animation.end = clamp(animation.end, 0, asset.columns - 1);
  });

  persist();
  refresh.run();

  const result = validateAsset(asset);

  notify(
    result.valid
      ? "Asset configuration saved."
      : `Saved with validation errors: ${result.errors.join(" | ")}`
  );
}

export function initAssets() {
  $("spriteUpload").addEventListener("change", uploadSprites);
  $("assetSearch").addEventListener("input", renderAssetList);
  $("categoryFilter").addEventListener("change", renderAssetList);
  $("assetForm").addEventListener("submit", saveConfiguration);
}
