/*
 * GO TIME WIDGET MAKER
 * Main Controller
 *
 * Modular version 2
 */

import {
  removeBackground
} from "./modules/background-remover.js";

import {
  createHotspot,
  normalizeRect,
  moveHotspot,
  resizeHotspot,
  duplicateHotspot,
  findOverlaps
} from "./modules/hotspot-editor.js";

import {
  createProject,
  downloadProject,
  importProject
} from "./modules/project-manager.js";

import {
  FEATURES,
  getFeature,
  createActionRuntime
} from "./modules/action-engine.js";

import {
  downloadWidget,
  downloadWidgetGuide
} from "./modules/widget-exporter.js";

const $ = id => document.getElementById(id);

const state = {
  name: "My Interactive Widget",
  image: null,
  hotspots: [],
  selectedId: null,
  mode: "edit",
  drawing: false,
  nextId: 1,
  busy: false,
  backgroundColor: "transparent"
};

const stage = $("widgetStage");
const image = $("widgetImage");
const hotspotLayer = $("hotspotLayer");
const drawBox = $("drawBox");

const runtime = createActionRuntime(stage);

let drawStart = null;
let drawMode = false;
let dragging = null;

function status(message) {
  $("statusText").textContent = message;
}

function selectedHotspot() {
  return state.hotspots.find(
    item => item.id === state.selectedId
  );
}

function updateButtons() {
  const ready = Boolean(state.image);

  $("addHotspotBtn").disabled =
    !ready || state.busy || state.mode !== "edit";

  $("removeBackgroundBtn").disabled =
    !ready || state.busy;

  $("saveBtn").disabled = !ready || state.busy;
  $("exportBtn").disabled = !ready || state.busy;
}

function renderFeatureLibrary() {
  const library = $("featureLibrary");
  const selector = $("hotspotAction");

  library.replaceChildren();
  selector.replaceChildren();

  for (const feature of FEATURES) {
    const card = document.createElement("div");
    card.className = "feature-card";

    const title = document.createElement("strong");
    title.textContent = feature.name;

    const description = document.createElement("p");
    description.textContent = feature.description;

    card.append(title, description);
    library.append(card);

    const option = document.createElement("option");
    option.value = feature.id;
    option.textContent = feature.name;

    selector.append(option);
  }
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(
      new Error("Unable to read image.")
    );

    reader.readAsDataURL(file);
  });
}

function decodeImage(source) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => resolve(img);
    img.onerror = () => reject(
      new Error("Unable to decode image.")
    );

    img.src = source;
  });
}

async function loadImage(file) {
  if (!file || state.busy) return;

  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    alert("Choose a PNG, JPG or WebP image.");
    return;
  }

  if (file.size > 15 * 1024 * 1024) {
    alert("Image must be smaller than 15 MB.");
    return;
  }

  state.busy = true;
  updateButtons();

  try {
    const dataURL = await readFile(file);
    await decodeImage(dataURL);

    state.image = dataURL;
    state.hotspots = [];
    state.selectedId = null;
    state.nextId = 1;

    image.src = dataURL;
    image.hidden = false;

    $("emptyState").hidden = true;
    $("imageInfo").textContent = file.name;

    runtime.reset();
    setMode("edit");
    render();

    status("Image loaded. Ready to create interactive areas.");

  } catch (error) {
    alert(error.message);
    status("Image upload failed.");

  } finally {
    state.busy = false;
    updateButtons();
  }
}

async function processBackground() {
  if (!state.image || state.busy) return;

  const input = prompt(
    "Background color tolerance (0-255):",
    "45"
  );

  if (input === null) return;

  const tolerance = Number(input);

  if (!Number.isFinite(tolerance) || tolerance < 0 || tolerance > 255) {
    alert("Enter a number from 0 to 255.");
    return;
  }

  state.busy = true;
  updateButtons();
  status("Removing background...");

  try {
    const result = await removeBackground(
      state.image,
      {
        tolerance,
        feather: 1
      }
    );

    state.image = result.dataURL;
    image.src = result.dataURL;

    status(
      `Background processed. ${result.removedPixels} pixels removed.`
    );

  } catch (error) {
    console.error(error);
    alert(error.message);
    status("Background removal failed.");

  } finally {
    state.busy = false;
    updateButtons();
  }
}

function setMode(mode) {
  state.mode = mode;
  drawMode = false;
  state.drawing = false;
  dragging = null;
  drawBox.hidden = true;

  $("editModeBtn").classList.toggle(
    "active", mode === "edit"
  );

  $("testModeBtn").classList.toggle(
    "active", mode === "test"
  );

  $("modeLabel").textContent =
    mode === "edit" ? "Edit Mode" : "Live Test Mode";

  if (mode === "edit") {
    runtime.reset();
  }

  render();
}

function pointFromEvent(event) {
  const rect = stage.getBoundingClientRect();

  return {
    x: Math.max(0, Math.min(100,
      (event.clientX - rect.left) / rect.width * 100
    )),
    y: Math.max(0, Math.min(100,
      (event.clientY - rect.top) / rect.height * 100
    ))
  };
}

function updateDrawBox(start, end) {
  Object.assign(drawBox.style, {
    left: Math.min(start.x, end.x) + "%",
    top: Math.min(start.y, end.y) + "%",
    width: Math.abs(end.x - start.x) + "%",
    height: Math.abs(end.y - start.y) + "%"
  });
}

function beginDrawing() {
  if (!state.image || state.mode !== "edit") return;

  drawMode = true;
  status("Drag over the image to create an interactive area.");
}

stage.addEventListener("pointerdown", event => {
  if (!drawMode || state.mode !== "edit") return;

  event.preventDefault();

  drawStart = pointFromEvent(event);
  state.drawing = true;

  stage.setPointerCapture(event.pointerId);

  drawBox.hidden = false;
  updateDrawBox(drawStart, drawStart);
});

stage.addEventListener("pointermove", event => {
  if (state.drawing && drawStart) {
    updateDrawBox(drawStart, pointFromEvent(event));
    return;
  }

  if (!dragging) return;

  const hotspot = state.hotspots.find(
    item => item.id === dragging.id
  );

  if (!hotspot) return;

  const point = pointFromEvent(event);

  const deltaX = point.x - dragging.start.x;
  const deltaY = point.y - dragging.start.y;

  const moved = moveHotspot(
    dragging.original,
    deltaX,
    deltaY
  );

  Object.assign(hotspot, moved);
  renderHotspots();
});

stage.addEventListener("pointerup", event => {
  if (dragging) {
    dragging = null;
    render();
    status("Interactive area moved.");
    return;
  }

  if (!state.drawing || !drawStart) return;

  const end = pointFromEvent(event);

  const x = Math.min(drawStart.x, end.x);
  const y = Math.min(drawStart.y, end.y);
  const width = Math.abs(end.x - drawStart.x);
  const height = Math.abs(end.y - drawStart.y);

  state.drawing = false;
  drawMode = false;
  drawStart = null;
  drawBox.hidden = true;

  if (width < 1 || height < 1) {
    status("Area too small. Draw a larger region.");
    return;
  }

  const hotspot = createHotspot({
    id: state.nextId++,
    name: `Area ${state.nextId - 1}`,
    x,
    y,
    width,
    height,
    action: "message",
    value: "Hello from my widget!"
  });

  state.hotspots.push(hotspot);
  state.selectedId = hotspot.id;

  render();
  status("Interactive area created.");
});

stage.addEventListener("pointercancel", () => {
  dragging = null;
  state.drawing = false;
  drawMode = false;
  drawStart = null;
  drawBox.hidden = true;
});

function renderHotspots() {
  hotspotLayer.replaceChildren();

  for (const hotspot of state.hotspots) {
    const element = document.createElement("div");
    element.className = "hotspot";

    if (state.mode === "test") {
      element.classList.add("test");

      if (hotspot.showOutline) {
        element.classList.add("visible-outline");
      }
    }

    if (
      state.mode === "edit" &&
      hotspot.id === state.selectedId
    ) {
      element.classList.add("selected");
    }

    Object.assign(element.style, {
      left: hotspot.x + "%",
      top: hotspot.y + "%",
      width: hotspot.width + "%",
      height: hotspot.height + "%"
    });

    element.title = hotspot.name;

    element.addEventListener("pointerdown", event => {
      if (state.mode !== "edit" || drawMode) return;

      event.preventDefault();
      event.stopPropagation();

      state.selectedId = hotspot.id;

      dragging = {
        id: hotspot.id,
        start: pointFromEvent(event),
        original: { ...hotspot }
      };

      stage.setPointerCapture(event.pointerId);
    });

    element.addEventListener("click", () => {
      if (state.mode === "test") {
        runtime.execute(hotspot);
      } else if (!drawMode) {
        state.selectedId = hotspot.id;
        render();
      }
    });

    hotspotLayer.append(element);
  }
}

function renderHotspotList() {
  const list = $("hotspotList");
  list.replaceChildren();

  if (!state.hotspots.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No interactive areas yet.";
    list.append(empty);
    return;
  }

  for (const hotspot of state.hotspots) {
    const button = document.createElement("button");
    button.className = "hotspot-item";

    if (hotspot.id === state.selectedId) {
      button.classList.add("selected");
    }

    const title = document.createElement("strong");
    title.textContent = hotspot.name;

    const detail = document.createElement("small");
    detail.textContent = getFeature(hotspot.action).name;

    button.append(title, detail);

    button.addEventListener("click", () => {
      state.selectedId = hotspot.id;
      setMode("edit");
    });

    list.append(button);
  }
}

function renderProperties() {
  const hotspot = selectedHotspot();

  $("noSelection").hidden = Boolean(hotspot);
  $("propertiesEditor").hidden = !hotspot;

  if (!hotspot) return;

  $("hotspotName").value = hotspot.name;
  $("hotspotAction").value = hotspot.action;
  $("hotspotValue").value = hotspot.value;
  $("showHotspot").checked = hotspot.showOutline;
  $("actionHelp").textContent = getFeature(hotspot.action).help;
}

function render() {
  renderHotspots();
  renderHotspotList();
  renderProperties();

  $("hotspotCount").textContent =
    `${state.hotspots.length} interactive areas`;

  updateButtons();
}

function updateSelected(property, value) {
  const hotspot = selectedHotspot();
  if (!hotspot) return;

  hotspot[property] = value;
  render();
}

function setupPrecisionControls() {
  const editor = $("propertiesEditor");

  const section = document.createElement("div");
  section.className = "section";

  const title = document.createElement("h2");
  title.textContent = "Precision Position";

  section.append(title);

  const fields = [
    ["x", "Left %"],
    ["y", "Top %"],
    ["width", "Width %"],
    ["height", "Height %"]
  ];

  const inputs = {};

  for (const [key, label] of fields) {
    const field = document.createElement("div");
    field.className = "field";

    const text = document.createElement("label");
    text.textContent = label;

    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.max = "100";
    input.step = "0.1";

    input.addEventListener("change", () => {
      const hotspot = selectedHotspot();
      if (!hotspot) return;

      const updated = normalizeRect({
        x: key === "x" ? Number(input.value) : hotspot.x,
        y: key === "y" ? Number(input.value) : hotspot.y,
        width: key === "width" ? Number(input.value) : hotspot.width,
        height: key === "height" ? Number(input.value) : hotspot.height
      });

      Object.assign(hotspot, updated);
      render();
      refresh();
    });

    field.append(text, input);
    section.append(field);
    inputs[key] = input;
  }

  const duplicate = document.createElement("button");
  duplicate.className = "btn secondary full";
  duplicate.textContent = "Duplicate Area";

  duplicate.addEventListener("click", () => {
    const hotspot = selectedHotspot();
    if (!hotspot) return;

    const copy = duplicateHotspot(
      hotspot,
      state.nextId++
    );

    state.hotspots.push(copy);
    state.selectedId = copy.id;

    render();
    refresh();
  });

  section.append(duplicate);
  editor.append(section);

  function refresh() {
    const hotspot = selectedHotspot();
    if (!hotspot) return;

    for (const key of Object.keys(inputs)) {
      inputs[key].value = Number(
        hotspot[key].toFixed(2)
      );
    }
  }

  return refresh;
}

const refreshPrecision = setupPrecisionControls();

const originalRenderProperties = renderProperties;

renderProperties = function () {
  originalRenderProperties();
  refreshPrecision();
};

$("hotspotName").addEventListener("change", event => {
  updateSelected(
    "name",
    event.target.value.trim() || "Area"
  );
});

$("hotspotAction").addEventListener("change", event => {
  const hotspot = selectedHotspot();
  if (!hotspot) return;

  hotspot.action = event.target.value;
  hotspot.value = "";

  render();
});

$("hotspotValue").addEventListener("change", event => {
  updateSelected("value", event.target.value);
});

$("showHotspot").addEventListener("change", event => {
  updateSelected("showOutline", event.target.checked);
});

$("deleteHotspotBtn").addEventListener("click", () => {
  state.hotspots = state.hotspots.filter(
    item => item.id !== state.selectedId
  );

  state.selectedId = null;
  render();

  status("Interactive area deleted.");
});

function currentProject() {
  return createProject({
    name: $("widgetName").value,
    image: state.image,
    hotspots: state.hotspots,
    backgroundColor: state.backgroundColor
  });
}

function resetProject() {
  state.image = null;
  state.hotspots = [];
  state.selectedId = null;
  state.nextId = 1;

  image.removeAttribute("src");
  image.hidden = true;

  $("imageInput").value = "";
  $("imageInfo").textContent = "No image uploaded";
  $("widgetName").value = "My Interactive Widget";
  $("emptyState").hidden = false;

  runtime.reset();
  setMode("edit");
  render();

  status("New widget ready.");
}

function setupProjectImport() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.hidden = true;

  const button = document.createElement("button");
  button.className = "btn secondary";
  button.textContent = "Open Project";

  $("saveBtn").insertAdjacentElement("afterend", button);
  document.body.append(input);

  button.addEventListener("click", () => input.click());

  input.addEventListener("change", async () => {
    const file = input.files[0];
    if (!file) return;

    try {
      const project = await importProject(file);
      await decodeImage(project.image);

      state.image = project.image;
      state.hotspots = project.hotspots;
      state.selectedId = null;
      state.nextId = Math.max(
        1,
        ...state.hotspots.map(item => item.id + 1)
      );

      $("widgetName").value = project.name;
      $("imageInfo").textContent = "Restored project";
      $("emptyState").hidden = true;

      image.src = project.image;
      image.hidden = false;

      runtime.reset();
      setMode("edit");
      render();

      status("Project restored successfully.");

    } catch (error) {
      alert(error.message);
      status("Unable to open project.");
    }

    input.value = "";
  });
}

function setupGuideButton() {
  const button = document.createElement("button");
  button.className = "btn secondary";
  button.textContent = "Download Guide";

  $("exportBtn").insertAdjacentElement("afterend", button);

  button.addEventListener("click", () => {
    if (!state.image) {
      alert("Create a widget first.");
      return;
    }

    downloadWidgetGuide(currentProject());
    status("Widget usage guide downloaded.");
  });
}

function setupOverlapCheck() {
  const button = document.createElement("button");
  button.className = "btn secondary full";
  button.textContent = "Check Overlapping Areas";

  $("addHotspotBtn").insertAdjacentElement("afterend", button);

  button.addEventListener("click", () => {
    const overlaps = findOverlaps(state.hotspots);

    if (!overlaps.length) {
      alert("No overlapping interactive areas found.");
    } else {
      alert(
        `${overlaps.length} overlapping area pairs found.\n\n` +
        overlaps.map(
          pair => `Area ${pair.firstId} and Area ${pair.secondId}`
        ).join("\n")
      );
    }
  });
}

$("imageInput").addEventListener("change", event => {
  loadImage(event.target.files[0]);
});

$("removeBackgroundBtn").addEventListener(
  "click",
  processBackground
);

$("addHotspotBtn").addEventListener(
  "click",
  beginDrawing
);

$("editModeBtn").addEventListener("click", () => {
  setMode("edit");
});

$("testModeBtn").addEventListener("click", () => {
  setMode("test");
  status("Live Test: click the interactive areas.");
});

$("saveBtn").addEventListener("click", () => {
  if (!state.image) return;

  try {
    downloadProject(currentProject());
    status("Editable project downloaded.");
  } catch (error) {
    alert(error.message);
  }
});

$("exportBtn").addEventListener("click", () => {
  if (!state.image) return;

  try {
    downloadWidget(currentProject());
    status("Standalone widget downloaded.");
  } catch (error) {
    alert(error.message);
  }
});

$("newBtn").addEventListener("click", () => {
  if (!confirm("Start a new widget? Unsaved work will be lost.")) {
    return;
  }

  resetProject();
});

$("widgetName").addEventListener("change", event => {
  state.name = event.target.value;
});

renderFeatureLibrary();
setupProjectImport();
setupGuideButton();
setupOverlapCheck();

setMode("edit");
render();

status("Widget Maker ready.");
