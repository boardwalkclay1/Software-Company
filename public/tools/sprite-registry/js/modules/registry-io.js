"use strict";

/*
====================================================
GO TIME SPRITE REGISTRY
JSON REGISTRY INPUT / OUTPUT MODULE
====================================================
*/

import {
  $,
  state,
  MAX_ASSETS,
  normalizeAsset,
  selectedAsset,
  persist,
  notify,
  setPlaying,
  refresh
} from "./core.js";

import {
  validateAsset,
  validateRegistry
} from "./validator.js";

export function updateJsonPreview() {
  $("jsonPreview").textContent =
    JSON.stringify(selectedAsset() || {}, null, 2);
}

function downloadJson(filename, data) {
  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function validateCurrentRegistry() {
  const result = validateRegistry(state.assets);

  if (result.valid) {
    notify(
      `Validation passed for ${result.assetCount} assets. ` +
      `${result.warnings.length} warning(s).`
    );
  } else {
    notify(
      `Validation failed: ${result.errors.slice(0, 5).join(" | ")}`
    );
  }

  console.log("Registry validation:", result);
  return result;
}

function exportRegistry() {
  const result = validateCurrentRegistry();
  if (!result.valid) return;

  downloadJson("gotime-sprite-registry.json", {
    version: 1,
    generator: "Go Time Sprite Registry Studio",
    assets: state.assets
  });

  notify("Validated registry exported.");
}

function exportSelected() {
  const asset = selectedAsset();
  if (!asset) return notify("Select an asset first.");

  const result = validateAsset(asset);

  if (!result.valid) {
    notify(`Export blocked: ${result.errors.join(" | ")}`);
    return;
  }

  downloadJson(`${asset.id}.json`, asset);
  notify("Selected asset exported.");
}

async function importRegistry(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    if (file.size > 5 * 1024 * 1024) {
      throw new Error("JSON file must be 5 MB or smaller.");
    }

    const data = JSON.parse(await file.text());
    const entries = Array.isArray(data)
      ? data
      : Array.isArray(data.assets) ? data.assets : [data];

    if (!entries.every(entry => entry && entry.id)) {
      throw new Error("This file is not a sprite registry.");
    }

    for (const entry of entries) {
      const asset = normalizeAsset(entry);
      const index = state.assets.findIndex(a => a.id === asset.id);

      if (index >= 0) {
        state.assets[index] = asset;
      } else if (state.assets.length < MAX_ASSETS) {
        state.assets.push(asset);
      }

      state.selectedId = asset.id;
    }

    state.animationIndex = 0;
    state.frame = 0;
    setPlaying(false);
    persist();
    refresh.run();
    notify(`${entries.length} asset(s) imported.`);
  } catch (error) {
    notify(`Import failed: ${error.message}`);
  } finally {
    event.target.value = "";
  }
}

function clearRegistry() {
  if (!state.assets.length || !confirm("Remove every asset from the registry?")) {
    return;
  }

  state.assets = [];
  state.images.clear();
  state.selectedId = null;
  setPlaying(false);
  persist();
  refresh.run();
  notify("Registry cleared.");
}

export function initRegistryIO() {
  $("exportRegistry").addEventListener("click", exportRegistry);
  $("exportAsset").addEventListener("click", exportSelected);
  $("importRegistry").addEventListener("change", importRegistry);
  $("clearRegistry").addEventListener("click", clearRegistry);
  $("saveProject").addEventListener("click", () => {
    if (persist()) notify("Project saved in this browser.");
  });
}

