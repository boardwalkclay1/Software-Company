import { loadImageFile, fitImageToCanvas } from "./image-processor.js";
import { separateColors } from "./color-separator.js";
import { traceLayers } from "./vector-tracer.js";
import {
  exportCombinedSVG,
  exportIndividualSVGs
} from "./svg-exporter.js";
import {
  createLayerState,
  moveLayer,
  toggleLayer,
  recolorLayer
} from "./layer-manager.js";

const $ = id => document.getElementById(id);

const state = {
  source: null,
  layers: [],
  view: "original",
  zoom: 1,
  busy: false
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
  ["exportCombinedBtn", "exportCombinedSideBtn", "exportLayersBtn"]
    .forEach(id => $(id).disabled = !hasLayers || state.busy);
}

function clearLayers() {
  state.layers = [];
  $("layerList").innerHTML = '<div class="no-layers">Generate layers to see them here.</div>';
  $("paletteList").replaceChildren();
  $("layerCount").textContent = "0";
  updateButtons();
}

function setView(view) {
  state.view = view;
  document.querySelectorAll(".view-btn").forEach(button => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  render();
}

function setZoom(value) {
  state.zoom = Math.max(0.1, Math.min(4, value));
  $("zoomValue").textContent = Math.round(state.zoom * 100) + "%";
  render();
}

function render() {
  if (!state.source) return;
  const { width, height, canvas: original } = state.source;
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = Math.round(width * state.zoom) + "px";
  canvas.style.height = Math.round(height * state.zoom) + "px";
  ctx.clearRect(0, 0, width, height);

  if (state.view === "original" || !state.layers.length) {
    ctx.drawImage(original, 0, 0);
    return;
  }

  const visible = state.layers.filter(layer => layer.visible);
  const layers = state.view === "separated"
    ? visible.slice(0, 1)
    : visible.slice().reverse();

  for (const layer of layers) {
    if (!layer.path) continue;
    const path = new Path2D(layer.path);
    ctx.fillStyle = layer.color;
    ctx.fill(path, "evenodd");
  }
}

function renderLayerList() {
  const list = $("layerList");
  list.replaceChildren();
  $("paletteList").replaceChildren();
  $("layerCount").textContent = state.layers.length;

  state.layers.forEach((layer, index) => {
    const item = document.createElement("div");
    item.className = "layer-item" + (layer.visible ? "" : " hidden-layer");

    const swatch = document.createElement("input");
    swatch.type = "color";
    swatch.value = layer.color;
    swatch.className = "layer-swatch";
    swatch.title = "Change layer color";
    swatch.addEventListener("input", () => {
      state.layers = recolorLayer(state.layers, layer.id, swatch.value);
      render();
      renderPalette();
    });

    const info = document.createElement("div");
    info.className = "layer-info";
    const name = document.createElement("strong");
    name.textContent = `Layer ${index + 1}`;
    const details = document.createElement("small");
    details.textContent = `${layer.color} • ${layer.shapeCount || 0} shapes`;
    info.append(name, details);

    const actions = document.createElement("div");
    actions.className = "layer-actions";

    const addAction = (label, title, callback) => {
      const button = document.createElement("button");
      button.textContent = label;
      button.title = title;
      button.addEventListener("click", callback);
      actions.append(button);
    };

    addAction(layer.visible ? "Hide" : "Show", "Toggle layer", () => {
      state.layers = toggleLayer(state.layers, layer.id);
      renderLayerList();
      render();
    });
    addAction("↑", "Move up", () => {
      state.layers = moveLayer(state.layers, index, -1);
      renderLayerList();
      render();
    });
    addAction("↓", "Move down", () => {
      state.layers = moveLayer(state.layers, index, 1);
      renderLayerList();
      render();
    });

    item.append(swatch, info, actions);
    list.append(item);
  });

  renderPalette();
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

async function importImage(file) {
  if (!file) return;
  try {
    state.busy = true;
    updateButtons();
    status("Loading image...");
    state.source = await loadImageFile(file);
    clearLayers();
    $("fileInfo").textContent = file.name;
    $("imageDimensions").textContent =
      `${state.source.width} × ${state.source.height}px`;
    $("emptyState").style.display = "none";
    $("canvasHolder").style.display = "block";
    setView("original");

    const area = $("canvasArea");
    setZoom(fitImageToCanvas(
      state.source.width,
      state.source.height,
      Math.max(100, area.clientWidth - 60),
      Math.max(100, area.clientHeight - 60)
    ));
    status("Image loaded. Ready to generate layers.");
  } catch (error) {
    status("Image error: " + error.message);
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
  status("Separating colors...");

  try {
    // Yield to the browser so the status can repaint.
    await new Promise(resolve => setTimeout(resolve, 30));

    const options = {
      colorCount: Number($("colorCount").value),
      smoothing: Number($("smoothing").value),
      minArea: Number($("minArea").value),
      backgroundMode: $("backgroundMode").value,
      includeBackground: $("includeBackground").checked
    };

    const separated = await separateColors(state.source, options);
    status("Tracing vector cut paths...");
    await new Promise(resolve => setTimeout(resolve, 30));

    const traced = await traceLayers(separated, options);
    state.layers = createLayerState(traced);

    renderLayerList();
    setView("stacked");
    status(`${state.layers.length} SVG layers generated.`);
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

function reset() {
  state.source = null;
  state.zoom = 1;
  state.view = "original";
  state.busy = false;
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
  $("smoothingValue").textContent = event.target.value + "%";
});

document.querySelectorAll(".view-btn").forEach(button => {
  button.addEventListener("click", () => setView(button.dataset.view));
});

$("zoomInBtn").addEventListener("click", () => setZoom(state.zoom * 1.25));
$("zoomOutBtn").addEventListener("click", () => setZoom(state.zoom / 1.25));
$("fitBtn").addEventListener("click", () => {
  if (!state.source) return;
  const area = $("canvasArea");
  setZoom(fitImageToCanvas(
    state.source.width,
    state.source.height,
    area.clientWidth - 60,
    area.clientHeight - 60
  ));
});

function combinedExport() {
  if (!state.layers.length) return;
  exportCombinedSVG(state.layers, exportOptions());
}
$("exportCombinedBtn").addEventListener("click", combinedExport);
$("exportCombinedSideBtn").addEventListener("click", combinedExport);
$("exportLayersBtn").addEventListener("click", () => {
  if (state.layers.length) {
    exportIndividualSVGs(state.layers, exportOptions());
  }
});

updateButtons();
