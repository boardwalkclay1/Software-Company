"use strict";

/*
========================================
GO TIME SPRITE REGISTRY STUDIO
MAIN MODULE LOADER

Only imports and initializes modules.
All application logic lives in /modules/.
========================================
*/

import { initCore } from "./modules/core.js";
import { initAssets } from "./modules/assets.js";
import { initAnimations } from "./modules/animations.js";
import { initCanvas } from "./modules/canvas.js";
import { initRegistryIO } from "./modules/registry-io.js";
import { initDragDrop } from "./modules/drag-drop.js";
import { initValidator } from "./modules/validator.js";
import { initAnchorEditor } from "./modules/anchor-editor.js";
import { initBulkImport } from "./modules/bulk-import.js";

function initialize() {
  initCore();
  initAssets();
  initAnimations();
  initCanvas();
  initRegistryIO();
  initDragDrop();
  initValidator();
  initAnchorEditor();
  initBulkImport();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initialize, {
    once: true
  });
} else {
  initialize();
}
