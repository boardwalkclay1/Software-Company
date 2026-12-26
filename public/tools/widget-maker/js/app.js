/*
 * GO TIME WIDGET MAKER
 * Main Application Controller
 *
 * Core:
 * - Photo upload
 * - Rectangle hotspots
 * - Feature library
 * - Property editor
 * - Live testing
 * - Project JSON download
 * - Standalone HTML export
 *
 * Future modules belong in ./modules/
 */

const $ = id => document.getElementById(id);

const FEATURES = [
  {
    id: "message",
    name: "Show Message",
    description: "Display a popup message.",
    help: "Enter the message to display when clicked."
  },
  {
    id: "link",
    name: "Open Website",
    description: "Open a website in a new tab.",
    help: "Enter a complete HTTPS website URL."
  },
  {
    id: "toggle",
    name: "Toggle Information",
    description: "Show or hide a text panel.",
    help: "Enter the information that should appear."
  },
  {
    id: "counter",
    name: "Counter",
    description: "Increase a number with each click.",
    help: "Enter an optional label for the counter."
  },
  {
    id: "color",
    name: "Change Background",
    description: "Change the widget background color.",
    help: "Enter a CSS color, such as #ffbf32."
  }
];

const state = {
  name: "My Interactive Widget",
  image: null,
  hotspots: [],
  selectedId: null,
  mode: "edit",
  drawing: false,
  nextId: 1
};

const stage = $("widgetStage");
const image = $("widgetImage");
const hotspotLayer = $("hotspotLayer");
const drawBox = $("drawBox");

let drawStart = null;
let drawMode = false;

function status(message) {
  $("statusText").textContent = message;
}

function selectedHotspot() {
  return state.hotspots.find(
    item => item.id === state.selectedId
  );
}

function featureById(id) {
  return FEATURES.find(item => item.id === id) || FEATURES[0];
}

function createFeatureLibrary() {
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

function updateButtons() {
  const hasImage = Boolean(state.image);

  $("addHotspotBtn").disabled =
    !hasImage || state.mode !== "edit";

  $("exportBtn").disabled = !hasImage;
  $("saveBtn").disabled = !hasImage;
}

async function loadImage(file) {
  if (!file) return;

  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    alert("Please upload PNG, JPG, or WebP.");
    return;
  }

  if (file.size > 15 * 1024 * 1024) {
    alert("Please choose an image smaller than 15 MB.");
    return;
  }

  try {
    const dataURL = await readFile(file);

    await new Promise((resolve, reject) => {
      const testImage = new Image();

      testImage.onload = resolve;
      testImage.onerror = () => reject(
        new Error("Unable to decode image.")
      );

      testImage.src = dataURL;
    });

    state.image = dataURL;
    state.hotspots = [];
    state.selectedId = null;
    state.nextId = 1;

    image.src = dataURL;
    image.hidden = false;

    $("emptyState").hidden = true;
    $("imageInfo").textContent = file.name;

    setMode("edit");
    render();

    status("Image loaded. Draw your first interactive area.");
  } catch (error) {
    alert(error.message);
    status("Image upload failed.");
  }
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(
      new Error("Unable to read the image.")
    );

    reader.readAsDataURL(file);
  });
}

function setMode(mode) {
  state.mode = mode;
  drawMode = false;
  state.drawing = false;
  drawBox.hidden = true;

  $("editModeBtn").classList.toggle(
    "active", mode === "edit"
  );

  $("testModeBtn").classList.toggle(
    "active", mode === "test"
  );

  $("modeLabel").textContent =
    mode === "edit" ? "Edit Mode" : "Live Test Mode";

  updateButtons();
  render();
}

function pointFromEvent(event) {
  const rect = stage.getBoundingClientRect();

  return {
    x: Math.max(0, Math.min(100,
      ((event.clientX - rect.left) / rect.width) * 100
    )),
    y: Math.max(0, Math.min(100,
      ((event.clientY - rect.top) / rect.height) * 100
    ))
  };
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
  if (!state.drawing || !drawStart) return;

  updateDrawBox(drawStart, pointFromEvent(event));
});

stage.addEventListener("pointerup", event => {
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

  const hotspot = {
    id: state.nextId++,
    name: `Area ${state.nextId - 1}`,
    x,
    y,
    width,
    height,
    action: "message",
    value: "Hello from my widget!",
    showOutline: false
  };

  state.hotspots.push(hotspot);
  state.selectedId = hotspot.id;

  render();
  status("Interactive area created.");
});

stage.addEventListener("pointercancel", () => {
  state.drawing = false;
  drawMode = false;
  drawStart = null;
  drawBox.hidden = true;
});

function updateDrawBox(start, end) {
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);

  Object.assign(drawBox.style, {
    left: x + "%",
    top: y + "%",
    width: Math.abs(end.x - start.x) + "%",
    height: Math.abs(end.y - start.y) + "%"
  });
}

function render() {
  renderHotspots();
  renderHotspotList();
  renderProperties();

  $("hotspotCount").textContent =
    `${state.hotspots.length} interactive areas`;

  updateButtons();
}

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

    element.addEventListener("click", () => {
      if (state.mode === "test") {
        executeAction(hotspot);
      } else {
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

    const details = document.createElement("small");
    details.textContent = featureById(hotspot.action).name;

    button.append(title, details);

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

  $("actionHelp").textContent =
    featureById(hotspot.action).help;
}

function updateSelected(property, value) {
  const hotspot = selectedHotspot();
  if (!hotspot) return;

  hotspot[property] = value;
  render();
}

$("hotspotName").addEventListener("change", event => {
  updateSelected("name", event.target.value.trim() || "Area");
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

/*
 * SHARED ACTION ENGINE
 * Used by the editor and exported widget.
 */

function actionRuntimeSource() {
  return `
    const counters = new Map();

    function executeWidgetAction(hotspot, root) {
      const value = hotspot.value || "";

      switch (hotspot.action) {
        case "message":
          window.alert(value || "Button clicked!");
          break;

        case "link": {
          try {
            const url = new URL(value);
            if (!["https:", "http:"].includes(url.protocol)) {
              throw new Error("Invalid protocol");
            }
            window.open(url.href, "_blank", "noopener,noreferrer");
          } catch {
            window.alert("Enter a valid website URL.");
          }
          break;
        }

        case "toggle": {
          let panel = root.querySelector(".widget-info-panel");

          if (!panel) {
            panel = document.createElement("div");
            panel.className = "widget-info-panel";
            root.append(panel);
          }

          if (panel.dataset.activeId === String(hotspot.id)) {
            panel.remove();
          } else {
            panel.textContent = value || hotspot.name;
            panel.dataset.activeId = String(hotspot.id);
          }
          break;
        }

        case "counter": {
          const count = (counters.get(hotspot.id) || 0) + 1;
          counters.set(hotspot.id, count);

          let panel = root.querySelector(".widget-info-panel");

          if (!panel) {
            panel = document.createElement("div");
            panel.className = "widget-info-panel";
            root.append(panel);
          }

          panel.textContent = (value || hotspot.name) + ": " + count;
          panel.dataset.activeId = "";
          break;
        }

        case "color": {
          const color = value.trim();

          if (
            window.CSS &&
            CSS.supports("background-color", color)
          ) {
            root.style.backgroundColor = color;
          } else {
            window.alert("Enter a valid CSS color.");
          }
          break;
        }
      }
    }
  `;
}

const liveCounters = new Map();

function executeAction(hotspot) {
  const value = hotspot.value || "";

  switch (hotspot.action) {
    case "message":
      alert(value || "Button clicked!");
      break;

    case "link":
      try {
        const url = new URL(value);

        if (!["http:", "https:"].includes(url.protocol)) {
          throw new Error("Invalid URL");
        }

        window.open(url.href, "_blank", "noopener,noreferrer");
      } catch {
        alert("Enter a valid website URL.");
      }
      break;

    case "toggle":
      showLivePanel(
        value || hotspot.name,
        hotspot.id,
        true
      );
      break;

    case "counter": {
      const count = (liveCounters.get(hotspot.id) || 0) + 1;
      liveCounters.set(hotspot.id, count);

      showLivePanel(
        `${value || hotspot.name}: ${count}`,
        hotspot.id,
        false
      );
      break;
    }

    case "color":
      if (CSS.supports("background-color", value)) {
        stage.style.backgroundColor = value;
      } else {
        alert("Enter a valid CSS color.");
      }
      break;
  }
}

function showLivePanel(text, id, toggle) {
  let panel = stage.querySelector(".widget-info-panel");

  if (toggle && panel && panel.dataset.activeId === String(id)) {
    panel.remove();
    return;
  }

  if (!panel) {
    panel = document.createElement("div");
    panel.className = "widget-info-panel";
    stage.append(panel);
  }

  Object.assign(panel.style, {
    position: "absolute",
    left: "5%",
    right: "5%",
    bottom: "5%",
    background: "#111e",
    color: "#fff",
    padding: "12px",
    borderRadius: "8px",
    textAlign: "center",
    pointerEvents: "none"
  });

  panel.textContent = text;
  panel.dataset.activeId = toggle ? String(id) : "";
}

/*
 * PROJECT SAVE
 */

function projectData() {
  return {
    version: 1,
    name: $("widgetName").value,
    image: state.image,
    hotspots: state.hotspots.map(item => ({ ...item }))
  };
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;

  document.body.append(anchor);
  anchor.click();
  anchor.remove();

  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function safeFilename(value) {
  return String(value || "widget")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "widget";
}

function saveProject() {
  if (!state.image) return;

  const json = JSON.stringify(projectData(), null, 2);

  downloadBlob(
    new Blob([json], { type: "application/json" }),
    safeFilename($("widgetName").value) + "-project.json"
  );

  status("Editable project downloaded.");
}

/*
 * STANDALONE HTML EXPORT
 */

function buildWidgetHTML() {
  const project = projectData();

  // Escape HTML-sensitive characters inside embedded JSON.
  const json = JSON.stringify(project)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");

  const runtime = actionRuntimeSource();

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Interactive Widget</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:transparent;font-family:Arial,sans-serif}
.widget-root{position:relative;width:100%;max-width:900px;margin:auto}
.widget-image{display:block;width:100%;height:auto}
.widget-hotspot{position:absolute;border:2px solid transparent;background:transparent;cursor:pointer;padding:0}
.widget-hotspot:focus-visible{outline:3px solid #ffbf32}
.widget-hotspot.visible{border:2px dashed #ffbf32;background:#ffbf3222}
.widget-info-panel{position:absolute;bottom:5%;left:5%;right:5%;padding:12px;border-radius:8px;background:#111e;color:#fff;text-align:center;pointer-events:none}
</style>
</head>
<body>
<div class="widget-root" id="widgetRoot">
  <img class="widget-image" id="widgetImage" alt="Interactive widget">
</div>

<script id="widgetData" type="application/json">${json}</script>
<script>
${runtime}

const project = JSON.parse(
  document.getElementById("widgetData").textContent
);

const root = document.getElementById("widgetRoot");
document.getElementById("widgetImage").src = project.image;

for (const hotspot of project.hotspots) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "widget-hotspot";
  button.setAttribute("aria-label", hotspot.name);

  if (hotspot.showOutline) button.classList.add("visible");

  button.style.left = hotspot.x + "%";
  button.style.top = hotspot.y + "%";
  button.style.width = hotspot.width + "%";
  button.style.height = hotspot.height + "%";

  button.addEventListener("click", () => {
    executeWidgetAction(hotspot, root);
  });

  root.append(button);
}
<\/script>
</body>
</html>`;
}

function exportWidget() {
  if (!state.image) {
    alert("Upload an image first.");
    return;
  }

  const html = buildWidgetHTML();

  downloadBlob(
    new Blob([html], { type: "text/html;charset=utf-8" }),
    safeFilename($("widgetName").value) + ".html"
  );

  status("Standalone HTML widget downloaded.");
}

/*
 * APP CONTROLS
 */

$("imageInput").addEventListener("change", event => {
  loadImage(event.target.files[0]);
});

$("addHotspotBtn").addEventListener("click", beginDrawing);

$("editModeBtn").addEventListener("click", () => {
  setMode("edit");
});

$("testModeBtn").addEventListener("click", () => {
  setMode("test");
  status("Live Test: click the interactive areas.");
});

$("saveBtn").addEventListener("click", saveProject);
$("exportBtn").addEventListener("click", exportWidget);

$("newBtn").addEventListener("click", () => {
  if (!confirm("Start a new widget? Unsaved work will be lost.")) {
    return;
  }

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

  stage.style.backgroundColor = "";
  stage.querySelector(".widget-info-panel")?.remove();

  liveCounters.clear();

  setMode("edit");
  render();

  status("New widget ready.");
});

$("widgetName").addEventListener("change", event => {
  state.name = event.target.value;
});

createFeatureLibrary();
updateButtons();
render();
