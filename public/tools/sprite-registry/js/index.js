"use strict";

/*
========================================
GO TIME SPRITE REGISTRY STUDIO
MAIN MODULE LOADER

Only imports and initializes modules.
All application logic lives in /modules/.
========================================
*/

import { initCore, state, selectedAsset, persist, refresh } from "./modules/core.js";
import { initAssets } from "./modules/assets.js";
import { initAnimations } from "./modules/animations.js";
import { initCanvas, renderCanvas, animationLoop } from "./modules/canvas.js";
import { initRegistryIO } from "./modules/registry-io.js";
import { initDragDrop } from "./modules/drag-and-drop.js";
import { initAnchorEditor } from "./modules/anchor-editor.js";
import { initBulkImport } from "./modules/bulk-import.js";

function initialize() {
  const anchorEditor = initAnchorEditor({
    getAsset: selectedAsset,
    onChange(anchor) {
      Object.assign(selectedAsset(), anchor);
      persist();
      refresh.run();
    }
  });
  anchorEditor?.setEnabled(true);

  initAssets();
  initAnimations();
  initCanvas(anchorEditor);
  initRegistryIO();
  initDragDrop();
  initBulkImport();
  initCore();

  // Redraws the canvas every frame and advances playback.
  state.lastTime = 0;
  renderCanvas();
  requestAnimationFrame(animationLoop);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initialize, {
    once: true
  });
} else {
  initialize();
}
