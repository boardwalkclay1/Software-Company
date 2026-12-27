import { GoCamera } from "./modules/camera.js";
import { goStorage } from "./modules/storage.js";
import { GoGallery } from "./modules/gallery.js";
import { createMetadata } from "./modules/metadata.js";
import { GoVoice } from "./modules/voice.js";
import { getCommands, saveCommands, resetCommands } from "./modules/commands.js";
import { getCategories, addCategory } from "./modules/categories.js";
import { getSettings, updateSettings } from "./modules/settings.js";
import { GoRecorder } from "./modules/recorder.js";
import { GoBurst } from "./modules/burst.js";
import { GoMediaSearch } from "./modules/media-search.js";

const $ = id => document.getElementById(id);
const camera = new GoCamera($("cameraPreview"), $("photoCanvas"));
const gallery = new GoGallery($("galleryGrid"));

let settings = getSettings();
let commands = getCommands();
let mode = settings.camera.defaultMode || "photo";
let timerSeconds = settings.camera.timerSeconds || 0;
let busy = false;
let commandBusy = false;
let timedStopPending = false;

function message(text) {
  $("captureHint").textContent = text;
}

function errorMessage(error) {
  message(error?.message || String(error));
}

function filename(type, blob) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const extension = type === "photo"
    ? "jpg"
    : blob.type.includes("mp4") ? "mp4" : "webm";

  return `go-camera-${type}-${stamp}.${extension}`;
}

async function saveCapture(blob, type) {
  const metadata = await createMetadata(settings.metadata);

  const item = await goStorage.save(blob, {
    ...metadata,
    name: filename(type, blob)
  });

  message(`${type === "photo" ? "Photo" : "Video"} saved to Go Gallery`);
  return item;
}

function updateStatus() {
  $("cameraStatus").textContent = camera.recording
    ? "● Recording"
    : camera.stream ? "Camera ready" : "Camera off";

  $("cameraMessage").classList.toggle("hidden", Boolean(camera.stream));
  $("captureBtn").classList.toggle("recording", camera.recording);
  $("captureBtn").classList.toggle("video-mode", mode === "video");
  $("recordingTimer").classList.toggle("hidden", !camera.recording);

  $("startCameraBtn").textContent = camera.stream ? "Stop Camera" : "Start Camera";
  $("audioBtn").classList.toggle("active", camera.audioEnabled);
  $("flashBtn").classList.toggle("active", camera.torchEnabled);
  $("voiceBtn").classList.toggle("active", voice.enabled);

  $("captureBtn").setAttribute(
    "aria-label",
    camera.recording ? "Stop recording" :
    mode === "video" ? "Start recording" : "Take photo"
  );
}

function updateCapabilities(capabilities = {}) {
  $("flashBtn").disabled = !capabilities.torch;

  const slider = $("zoomSlider");

  if (capabilities.zoom) {
    slider.disabled = false;
    slider.min = capabilities.zoom.min;
    slider.max = capabilities.zoom.max;
    slider.step = capabilities.zoom.step || 0.1;
    slider.value = camera.getVideoTrack()?.getSettings().zoom || capabilities.zoom.min;
  } else {
    slider.disabled = true;
    slider.min = 1;
    slider.max = 1;
    slider.value = 1;
  }

  $("zoomValue").textContent = Number(slider.value).toFixed(1) + "×";
}

function setMode(next) {
  if (camera.recording || busy || burst.active) return;
  mode = next;
  updateSettings("camera", { defaultMode: mode });

  document.querySelectorAll(".mode-btn").forEach(button => {
    button.classList.toggle("active", button.dataset.mode === mode);
  });

  updateStatus();
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function ensureCamera() {
  if (camera.stream) return;
  const capabilities = await camera.start();
  updateCapabilities(capabilities);
  updateStatus();
}

async function takePhoto(count = 1) {
  if (camera.recording || burst.active) {
    throw new Error("Camera is busy.");
  }

  await ensureCamera();

  if (timerSeconds) {
    for (let remaining = timerSeconds; remaining > 0; remaining--) {
      message(`Photo in ${remaining}...`);
      await wait(1000);
    }
  }

  await burst.capture(count, 500);
}

const recorder = new GoRecorder(camera, {
  onComplete: async blob => {
    await saveCapture(blob, "video");
    updateStatus();
  },
  onStatus: () => updateStatus(),
  onError: errorMessage
});

const burst = new GoBurst(camera, {
  onPhoto: async blob => saveCapture(blob, "photo"),
  onProgress: (current, total) => {
    message(`Saved photo ${current} of ${total}`);
  },
  onComplete: photos => {
    message(`${photos.length} photo(s) saved`);
  }
});

async function startRecording(seconds = 0) {
  if (busy || burst.active || recorder.isRecording()) {
    throw new Error("Camera is busy.");
  }

  await ensureCamera();
  setMode("video");

  if (seconds) {
    await recorder.recordFor(seconds);
  } else {
    await recorder.start();
  }

  message(seconds ? `Recording for ${seconds} seconds` : "Recording video");
  updateStatus();
}

async function stopRecording() {
  if (!recorder.isRecording()) return;
  await recorder.stop();
  updateStatus();
}

async function toggleCamera() {
  if (busy || camera.recording || burst.active) return;
  busy = true;

  try {
    if (camera.stream) {
      await camera.stop();
      updateCapabilities();
      message("Camera stopped");
    } else {
      await ensureCamera();
      message("Camera ready");
    }
  } catch (error) {
    errorMessage(error);
  } finally {
    busy = false;
    updateStatus();
  }
}

async function capture() {
  if (busy || burst.active) return;

  try {
    if (camera.recording) {
      await stopRecording();
    } else if (mode === "video") {
      await startRecording();
    } else {
      busy = true;
      await takePhoto();
    }
  } catch (error) {
    errorMessage(error);
  } finally {
    busy = false;
    updateStatus();
  }
}

async function switchCamera() {
  if (camera.recording || busy || burst.active) return;

  busy = true;
  try {
    const capabilities = await camera.switchCamera();
    updateCapabilities(capabilities);
    message("Camera switched");
  } finally {
    busy = false;
    updateStatus();
  }
}

async function changeAudio(enabled) {
  if (camera.recording || busy) {
    throw new Error("Stop recording before changing audio.");
  }

  busy = true;
  try {
    const capabilities = await camera.setAudio(enabled);
    updateCapabilities(capabilities);
    updateSettings("camera", { audioEnabled: enabled });
    $("audioSetting").checked = camera.audioEnabled;
  } finally {
    busy = false;
    updateStatus();
  }
}

async function setTorch(enabled) {
  await ensureCamera();
  await camera.setTorch(enabled);
  updateStatus();
  message(enabled ? "Torch on" : "Torch off");
}

async function adjustZoom(direction) {
  const slider = $("zoomSlider");
  if (slider.disabled) throw new Error("Zoom unavailable.");

  const value = Number(slider.value) + direction * Number(slider.step || 0.1);
  const result = await camera.setZoom(value);
  slider.value = result;
  $("zoomValue").textContent = result.toFixed(1) + "×";
}

async function executeVoiceCommand(command) {
  if (commandBusy) return;
  commandBusy = true;

  try {
    switch (command.action) {
      case "startRecording":
        await startRecording();
        break;
      case "stopRecording":
        await stopRecording();
        break;
      case "timedRecording":
        await startRecording(command.duration);
        break;
      case "takePhoto":
        await takePhoto(1);
        break;
      case "takePhotos":
        await takePhoto(command.count);
        break;
      case "setTorch":
        await setTorch(command.enabledValue);
        break;
      case "setAudio":
        await changeAudio(command.enabledValue);
        break;
      case "switchCamera":
        await switchCamera();
        break;
      case "zoomIn":
        await adjustZoom(1);
        break;
      case "zoomOut":
        await adjustZoom(-1);
        break;
    }
  } catch (error) {
    errorMessage(error);
  } finally {
    commandBusy = false;
    updateStatus();
  }
}

const voice = new GoVoice({
  language: settings.voice.language,
  commands,
  onCommand: executeVoiceCommand,
  onTranscript: transcript => {
    $("voiceTranscript").textContent = `Heard: ${transcript}`;
  },
  onStatus: status => {
    $("voiceBtn").classList.toggle("active", status === "listening");
  },
  onError: error => {
    message(`Voice: ${error}`);
    updateStatus();
  }
});

camera.onTimer = seconds => {
  const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
  const remainder = String(seconds % 60).padStart(2, "0");
  $("recordingTimer").textContent = `● ${minutes}:${remainder}`;
};

function renderCategories() {
  const select = $("categorySetting");
  select.replaceChildren();

  getCategories().forEach(category => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    select.appendChild(option);
  });

  select.value = settings.metadata.category;
  if (!select.value) select.value = "Uncategorized";
}

function renderCommands() {
  const editor = $("commandEditor");
  editor.replaceChildren();

  commands.forEach(command => {
    const row = document.createElement("div");
    row.className = "command-row";
    row.dataset.id = command.id;

    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = command.enabled;
    checkbox.className = "command-enabled";

    const name = document.createElement("strong");
    name.textContent = command.id.replace(/-/g, " ");

    label.append(checkbox, name);

    const input = document.createElement("input");
    input.type = "text";
    input.className = "command-phrases";
    input.value = command.phrases.join(", ");
    input.setAttribute("aria-label", `Phrases for ${command.id}`);

    row.append(label, input);
    editor.appendChild(row);
  });
}

async function refreshGallery() {
  await gallery.load();
  const usage = await goStorage.getUsage();
  $("storageInfo").textContent =
    `${usage.count} files · ${(usage.bytes / 1048576).toFixed(1)} MB stored locally`;
}

async function searchGallery() {
  const query = $("gallerySearch").value.trim();

  if (!query) {
    await refreshGallery();
    return;
  }

  gallery.items = await GoMediaSearch.search(query);
  gallery.render();
}

function showGallery(show) {
  $("galleryPanel").classList.toggle("hidden", !show);
  $("cameraStage").classList.toggle("hidden", show);
  $("capturePanel")?.classList.toggle("hidden", show);
  if (show) refreshGallery().catch(errorMessage);
}

$("startCameraBtn").addEventListener("click", toggleCamera);
$("captureBtn").addEventListener("click", capture);

document.querySelectorAll(".mode-btn").forEach(button => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
});

$("settingsBtn").addEventListener("click", () => {
  $("settingsPanel").classList.toggle("hidden");
});

$("closeSettingsBtn").addEventListener("click", () => {
  $("settingsPanel").classList.add("hidden");
});

$("galleryBtn").addEventListener("click", () => showGallery(true));
$("closeGalleryBtn").addEventListener("click", () => showGallery(false));

document.querySelectorAll(".filter-btn").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".filter-btn").forEach(b => {
      b.classList.toggle("active", b === button);
    });
    gallery.setFilter(button.dataset.filter);
  });
});

$("searchGalleryBtn").addEventListener("click", () => {
  searchGallery().catch(errorMessage);
});

$("timerSetting").addEventListener("change", event => {
  timerSeconds = Number(event.target.value);
  updateSettings("camera", { timerSeconds });
});

$("timerBtn").addEventListener("click", () => {
  const choices = [0, 3, 5, 10];
  timerSeconds = choices[(choices.indexOf(timerSeconds) + 1) % choices.length];
  $("timerSetting").value = String(timerSeconds);
  updateSettings("camera", { timerSeconds });
  message(timerSeconds ? `Timer: ${timerSeconds}s` : "Timer off");
});

$("audioBtn").addEventListener("click", () => {
  changeAudio(!camera.audioEnabled).catch(errorMessage);
});

$("audioSetting").addEventListener("change", event => {
  changeAudio(event.target.checked).catch(errorMessage);
});

$("switchCameraBtn").addEventListener("click", () => {
  switchCamera().catch(errorMessage);
});

$("flashBtn").addEventListener("click", () => {
  setTorch(!camera.torchEnabled).catch(errorMessage);
});

$("zoomSlider").addEventListener("input", async event => {
  try {
    const value = await camera.setZoom(event.target.value);
    $("zoomValue").textContent = value.toFixed(1) + "×";
  } catch (error) {
    errorMessage(error);
  }
});

$("voiceBtn").addEventListener("click", () => {
  try {
    voice.toggle();
    updateSettings("voice", { enabled: voice.enabled });
    updateStatus();
  } catch (error) {
    errorMessage(error);
  }
});

$("locationSetting").addEventListener("change", event => {
  settings = updateSettings("metadata", {
    saveLocation: event.target.checked
  });
});

$("categorySetting").addEventListener("change", event => {
  settings = updateSettings("metadata", {
    category: event.target.value
  });
});

$("addCategoryBtn").addEventListener("click", () => {
  try {
    const name = $("newCategoryInput").value.trim();
    addCategory(name);
    settings = updateSettings("metadata", { category: name });
    $("newCategoryInput").value = "";
    renderCategories();
  } catch (error) {
    errorMessage(error);
  }
});

$("saveCommandsBtn").addEventListener("click", () => {
  const rows = [...document.querySelectorAll(".command-row")];

  commands = commands.map(command => {
    const row = rows.find(item => item.dataset.id === command.id);
    return {
      ...command,
      enabled: row.querySelector(".command-enabled").checked,
      phrases: row.querySelector(".command-phrases").value
        .split(",")
        .map(value => value.trim())
        .filter(Boolean)
    };
  });

  saveCommands(commands);
  voice.setCommands(commands);
  message("Voice commands saved");
});

$("resetCommandsBtn").addEventListener("click", () => {
  commands = resetCommands();
  voice.setCommands(commands);
  renderCommands();
  message("Default commands restored");
});

async function initialize() {
  camera.audioEnabled = settings.camera.audioEnabled;
  $("audioSetting").checked = camera.audioEnabled;
  $("locationSetting").checked = settings.metadata.saveLocation;
  $("timerSetting").value = String(timerSeconds);

  renderCategories();
  renderCommands();
  setMode(mode);

  if (!voice.isSupported()) {
    $("voiceBtn").disabled = true;
    $("voiceBtn").title = "Voice recognition unavailable";
  }

  try {
    await goStorage.open();
    await refreshGallery();
    message("Go Camera ready");
  } catch (error) {
    errorMessage(error);
  }

  updateStatus();
}

initialize();
