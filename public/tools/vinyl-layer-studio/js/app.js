import {
  loadImageFile,
  fitImageToCanvas
} from "./modules/image-processor.js";

import {
  separateColors
} from "./modules/color-separator.js";

import {
  traceLayers
} from "./modules/vector-tracer.js";

import {
  exportCombinedSVG,
  exportIndividualSVGs
} from "./modules/svg-exporter.js";

import {
  createLayerState,
  moveLayer,
  toggleLayer,
  recolorLayer
} from "./modules/layer-manager.js";

const $ = id => document.getElementById(id);

const state = {
  source: null,
  layers: [],
  view: "original",
  zoom: 1,
  busy: false,
  selectedLayerId: null
};

const canvas = $("previewCanvas");
const ctx = canvas.getContext("2d");

function status(message) {
  $("statusText").textContent = message;
}

function updateButtons() {
  const hasImage = !!state.source;
  const hasLayers = state.layers.length > 0;

  $("processBtn").disabled = !hasImage || state.busy;

  [
    "exportCombinedBtn",
    "exportCombinedSideBtn",
    "exportLayersBtn"
  ].forEach(id => {
    $(id).disabled = !hasLayers || state.busy;
  });
}

function clearLayers() {
  state.layers = [];
  state.selectedLayerId = null;

  $("layerList").innerHTML =
    '<div class="no-layers">Generate layers to see them here.</div>';

  $("paletteList").replaceChildren();
  $("layerCount").textContent = "0";

  updateButtons();
}

function setView(view) {
  state.view = view;

  document.querySelectorAll(".view-btn").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.view === view
    );
  });

  render();
}

function setZoom(value) {
  state.zoom = Math.max(0.1, Math.min(4, value));

  $("zoomValue").textContent =
    Math.round(state.zoom * 100) + "%";

  render();
}

function render() {
  if (!state.source) return;

  const {
    width,
    height,
    canvas: original
  } = state.source;

  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  canvas.style.width =
    Math.round(width * state.zoom) + "px";

  canvas.style.height =
    Math.round(height * state.zoom) + "px";

  ctx.clearRect(0, 0, width, height);

  if (state.view === "original" || !state.layers.length) {
    ctx.drawImage(original, 0, 0);
    return;
  }

  const visible = state.layers.filter(layer => layer.visible);

  let layersToRender;

  if (state.view === "separated") {
    const selected = visible.find(
      layer => layer.id === state.selectedLayerId
    );

    layersToRender = selected
      ? [selected]
      : visible.slice(0, 1);
  } else {
    layersToRender = visible.slice().reverse();
  }

  for (const layer of layersToRender) {
    if (!layer.path) continue;

    try {
      const path = new Path2D(layer.path);

      ctx.fillStyle = layer.color;
      ctx.fill(path, "evenodd");
    } catch (error) {
      console.error("Layer rendering error:", layer.id, error);
    }
  }
}

function renderPalette() {
  const palette = $("paletteList");
  palette.replaceChildren();

  for (const layer of state.layers) {
    const color = document.createElement("div");

    color.className = "palette-color";
    color.style.background = layer.color;
    color.title = layer.color;

    palette.append(color);
  }
}

function renderLayerList() {
  const list = $("layerList");

  list.replaceChildren();

  $("layerCount").textContent = state.layers.length;

  if (!state.layers.length) {
    list.innerHTML =
      '<div class="no-layers">Generate layers to see them here.</div>';

    renderPalette();
    return;
  }

  state.layers.forEach((layer, index) => {
    const item = document.createElement("div");

    item.className =
      "layer-item" +
      (layer.visible ? "" : " hidden-layer");

    if (layer.id === state.selectedLayerId) {
      item.style.borderColor = "#ffbf32";
    }

    const swatch = document.createElement("input");

    swatch.type = "color";
    swatch.value = layer.color;
    swatch.className = "layer-swatch";
    swatch.title = "Change layer color";

    swatch.addEventListener("input", () => {
      state.layers = recolorLayer(
        state.layers,
        layer.id,
        swatch.value
      );

      render();
      renderPalette();
      details.textContent =
        `${swatch.value} • ${layer.shapeCount || 0} shapes`;
    });

    const info = document.createElement("div");
    info.className = "layer-info";
    info.style.cursor = "pointer";

    const name = document.createElement("strong");
    name.textContent = layer.name || `Layer ${index + 1}`;

    const details = document.createElement("small");
    details.textContent =
      `${layer.color} • ${layer.shapeCount || 0} shapes`;

    info.append(name, details);

    info.addEventListener("click", () => {
      state.selectedLayerId = layer.id;

      renderLayerList();

      if (state.view === "separated") {
        render();
      }
    });

    const actions = document.createElement("div");
    actions.className = "layer-actions";

    const addAction = (label, title, callback) => {
      const button = document.createElement("button");

      button.type = "button";
      button.textContent = label;
      button.title = title;

      button.addEventListener("click", callback);

      actions.append(button);
    };

    addAction(
      layer.visible ? "Hide" : "Show",
      "Toggle layer visibility",
      () => {
        state.layers = toggleLayer(
          state.layers,
          layer.id
        );

        renderLayerList();
        render();
      }
    );

    addAction("↑", "Move layer up", () => {
      state.layers = moveLayer(
        state.layers,
        index,
        -1
      );

      renderLayerList();
      render();
    });

    addAction("↓", "Move layer down", () => {
      state.layers = moveLayer(
        state.layers,
        index,
        1
      );

      renderLayerList();
      render();
    });

    item.append(swatch, info, actions);
    list.append(item);
  });

  renderPalette();
}

async function importImage(file) {
  if (!file || state.busy) return;

  try {
    state.busy = true;
    updateButtons();

    status("Loading image...");

    const source = await loadImageFile(file);

    state.source = source;
    clearLayers();

    $("fileInfo").textContent = file.name;

    $("imageDimensions").textContent =
      `${source.width} × ${source.height}px`;

    $("emptyState").style.display = "none";
    $("canvasHolder").style.display = "block";

    setView("original");

    const area = $("canvasArea");

    setZoom(
      fitImageToCanvas(
        source.width,
        source.height,
        Math.max(100, area.clientWidth - 60),
        Math.max(100, area.clientHeight - 60)
      )
    );

    status("Image loaded. Ready to generate layers.");

  } catch (error) {
    status("Image error: " + error.message);
    console.error(error);
    alert(error.message);

  } finally {
    state.busy = false;
    updateButtons();
  }
}

async function generateLayers() {
  if (!state.source || state.busy) return;

  state.busy = true;
  updateButtons();

  try {
    status("Separating image colors...");

    await new Promise(resolve => setTimeout(resolve, 30));

    const options = {
      colorCount: Number($("colorCount").value),
      smoothing: Number($("smoothing").value),
      minArea: Number($("minArea").value),
      backgroundMode: $("backgroundMode").value,
      includeBackground: $("includeBackground").checked
    };

    const separated = await separateColors(
      state.source,
      options
    );

    status("Tracing precision vector paths...");

    await new Promise(resolve => setTimeout(resolve, 30));

    const traced = await traceLayers(
      separated,
      options
    );

    state.layers = createLayerState(traced);

    state.selectedLayerId =
      state.layers.length ? state.layers[0].id : null;

    renderLayerList();
    setView("stacked");

    status(
      `${state.layers.length} SVG cutting layers generated.`
    );

  } catch (error) {
    status("Processing failed: " + error.message);
    console.error(error);
    alert(error.message);

  } finally {
    state.busy = false;
    updateButtons();
  }
}

function exportOptions() {
  return {
    width: state.source.width,
    height: state.source.height,
    designWidth: Number($("designWidth").value),
    registrationMarks: $("registrationMarks").checked
  };
}

function combinedExport() {
  if (!state.layers.length || state.busy) return;

  try {
    exportCombinedSVG(
      state.layers,
      exportOptions()
    );

    status("Combined SVG export started.");
  } catch (error) {
    status("SVG export failed: " + error.message);
    console.error(error);
  }
}

function individualExport() {
  if (!state.layers.length || state.busy) return;

  try {
    exportIndividualSVGs(
      state.layers,
      exportOptions()
    );

    status("Individual SVG layer export started.");
  } catch (error) {
    status("Layer export failed: " + error.message);
    console.error(error);
  }
}

function reset() {
  if (state.busy) return;

  state.source = null;
  state.zoom = 1;
  state.view = "original";
  state.selectedLayerId = null;

  canvas.width = 1;
  canvas.height = 1;

  $("imageInput").value = "";
  $("fileInfo").textContent = "No image loaded";
  $("imageDimensions").textContent = "No canvas";

  $("emptyState").style.display = "block";
  $("canvasHolder").style.display = "none";
  $("zoomValue").textContent = "100%";

  clearLayers();
  setView("original");

  status("Ready to import an image");
}

$("imageInput").addEventListener("change", event => {
  importImage(event.target.files[0]);
});

const dropZone = $("dropZone");

dropZone.addEventListener("dragover", event => {
  event.preventDefault();
  dropZone.classList.add("dragover");
});

dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("dragover");
});

dropZone.addEventListener("drop", event => {
  event.preventDefault();
  dropZone.classList.remove("dragover");

  importImage(event.dataTransfer.files[0]);
});

$("processBtn").addEventListener("click", generateLayers);
$("resetBtn").addEventListener("click", reset);

$("colorCount").addEventListener("input", event => {
  $("colorCountValue").textContent = event.target.value;
});

$("smoothing").addEventListener("input", event => {
  $("smoothingValue").textContent =
    event.target.value + "%";
});

document.querySelectorAll(".view-btn").forEach(button => {
  button.addEventListener("click", () => {
    setView(button.dataset.view);
  });
});

$("zoomInBtn").addEventListener("click", () => {
  setZoom(state.zoom * 1.25);
});

$("zoomOutBtn").addEventListener("click", () => {
  setZoom(state.zoom / 1.25);
});

$("fitBtn").addEventListener("click", () => {
  if (!state.source) return;

  const area = $("canvasArea");

  setZoom(
    fitImageToCanvas(
      state.source.width,
      state.source.height,
      Math.max(100, area.clientWidth - 60),
      Math.max(100, area.clientHeight - 60)
    )
  );
});

$("exportCombinedBtn").addEventListener(
  "click",
  combinedExport
);

$("exportCombinedSideBtn").addEventListener(
  "click",
  combinedExport
);

$("exportLayersBtn").addEventListener(
  "click",
  individualExport
);
