/**
 * GO CAMERA - MAIN CONTROLLER
 * Go Time Software
 *
 * Modular application controller.
 * Camera, video, voice commands and voice notes
 * remain independent.
 */

import { GoCamera } from "./modules/camera.js";
import { goStorage } from "./modules/storage.js";
import { GoGallery } from "./modules/gallery.js";
import { createMetadata } from "./modules/metadata.js";
import { GoVoice } from "./modules/voice.js";

import {
  getCommands,
  saveCommands,
  resetCommands
} from "./modules/commands.js";

import {
  getCategories,
  addCategory
} from "./modules/categories.js";

import {
  getSettings,
  updateSettings,
  renderSettingsHelp
} from "./modules/settings.js";

import { GoRecorder } from "./modules/recorder.js";
import { GoBurst } from "./modules/burst.js";
import { GoMediaSearch } from "./modules/media-search.js";
import { GoOrganizer } from "./modules/organizer.js";
import { GoGhostIcon } from "./modules/ghost-icon.js";
import { GoVoiceNotes } from "./modules/voice-notes.js";

const $ = id => document.getElementById(id);

const app = $("goCameraApp");

const camera = new GoCamera(
  $("cameraPreview"),
  $("photoCanvas")
);

const gallery = new GoGallery($("galleryGrid"));
const ghost = new GoGhostIcon($("menuToggleBtn"));

let settings = getSettings();
let commands = getCommands();

let mode = settings.camera.defaultMode || "photo";
let timerSeconds = settings.camera.timerSeconds || 0;

let busy = false;
let commandBusy = false;
let cameraStarting = null;
let selectedMediaId = null;

const wait = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

/* HELPERS */

function message(text) {
  const element = $("captureHint");
  if (element) element.textContent = text;
}

function report(error) {
  console.error("[Go Camera]", error);
  message(error?.message || String(error));
  ghost.error();
}

function savePreference(section, changes) {
  settings = updateSettings(section, changes);
}

function filename(type, blob) {
  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-");

  const extension = type === "photo"
    ? "jpg"
    : blob.type.includes("mp4") ? "mp4" : "webm";

  return `go-camera-${type}-${stamp}.${extension}`;
}

async function saveCapture(blob, type) {
  ghost.saving();

  const metadata = await createMetadata(settings.metadata);

  const item = await goStorage.save(blob, {
    ...metadata,
    name: filename(type, blob),
    type
  });

  message(
    `${type === "photo" ? "Photo" : "Video"} saved`
  );

  if (type === "photo") {
    ghost.photoTaken();
  } else {
    ghost.recordingStopped();
  }

  return item;
}

/* CAMERA STATUS */

function updateStatus() {
  const active = Boolean(camera.stream);

  $("cameraStatus").textContent = camera.recording
    ? "● Recording"
    : active ? "Camera ready" : "Camera off";

  $("cameraMessage").classList.toggle("hidden", active);

  $("captureBtn").classList.toggle(
    "recording",
    camera.recording
  );

  $("captureBtn").classList.toggle(
    "video-mode",
    mode === "video"
  );

  $("recordingTimer").classList.toggle(
    "hidden",
    !camera.recording
  );

  $("startCameraBtn").textContent = active
    ? "Stop Camera"
    : "Start Camera";

  $("audioBtn").classList.toggle(
    "active",
    camera.audioEnabled
  );

  $("flashBtn").classList.toggle(
    "active",
    camera.torchEnabled
  );

  $("voiceBtn").classList.toggle(
    "active",
    voice.enabled
  );

  $("captureBtn").setAttribute(
    "aria-label",
    camera.recording
      ? "Stop recording"
      : mode === "video"
        ? "Start recording"
        : "Take photo"
  );
}

function updateCapabilities(capabilities = {}) {
  $("flashBtn").disabled = !capabilities.torch;

  const slider = $("zoomSlider");
  const zoom = capabilities.zoom;

  slider.disabled = !zoom;
  slider.min = zoom?.min ?? 1;
  slider.max = zoom?.max ?? 1;
  slider.step = zoom?.step || 0.1;

  slider.value = zoom
    ? camera.getVideoTrack()?.getSettings().zoom ?? zoom.min
    : 1;

  $("zoomValue").textContent =
    `${Number(slider.value).toFixed(1)}×`;
}

/* CAMERA CONTROL */

async function ensureCamera() {
  if (camera.stream) return;
  if (cameraStarting) return cameraStarting;

  cameraStarting = (async () => {
    const capabilities = await camera.start();
    updateCapabilities(capabilities);
    updateStatus();
  })();

  try {
    await cameraStarting;
  } finally {
    cameraStarting = null;
  }
}

async function toggleCamera() {
  if (
    busy ||
    camera.recording ||
    burst.active ||
    voiceNotes.isRecording()
  ) {
    return;
  }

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
    report(error);
  } finally {
    busy = false;
    updateStatus();
  }
}

async function switchCamera() {
  if (busy || camera.recording || burst.active) {
    throw new Error("Camera is busy.");
  }

  busy = true;

  try {
    updateCapabilities(
      await camera.switchCamera()
    );

    message("Camera switched");
  } finally {
    busy = false;
    updateStatus();
  }
}

async function changeAudio(enabled) {
  if (busy || camera.recording) {
    throw new Error(
      "Stop recording before changing audio."
    );
  }

  busy = true;

  try {
    updateCapabilities(
      await camera.setAudio(enabled)
    );

    savePreference("camera", {
      audioEnabled: enabled
    });
  } finally {
    busy = false;

    $("audioSetting").checked =
      camera.audioEnabled;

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

  if (slider.disabled) {
    throw new Error("Zoom unavailable.");
  }

  const value =
    Number(slider.value) +
    direction * Number(slider.step || 0.1);

  const result = await camera.setZoom(value);

  slider.value = result;

  $("zoomValue").textContent =
    `${result.toFixed(1)}×`;
}

function setMode(next) {
  if (
    camera.recording ||
    busy ||
    burst.active ||
    voiceNotes.isRecording()
  ) {
    return;
  }

  mode = next;

  savePreference("camera", {
    defaultMode: mode
  });

  document.querySelectorAll(".mode-btn")
    .forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.mode === mode
      );
    });

  updateStatus();
}

/* VIDEO AND PHOTO CONTROLLERS */

const recorder = new GoRecorder(camera, {
  onComplete: async blob => {
    await saveCapture(blob, "video");
  },
  onStatus: () => updateStatus(),
  onError: report
});

const burst = new GoBurst(camera, {
  onPhoto: async blob => {
    await saveCapture(blob, "photo");
  },
  onProgress: (current, total) => {
    message(`Photo ${current} of ${total}`);
  },
  onComplete: photos => {
    message(`${photos.length} photo(s) saved`);
  }
});

/* VOICE NOTES CONTROLLER */

const voiceNotes = new GoVoiceNotes({
  onStart: () => {
    message("Voice note recording");
  },

  onStop: () => {
    message("Voice note stopped");
  },

  onSaved: async () => {
    message("Voice note saved");

    try {
      await refreshGallery();
    } catch (error) {
      report(error);
    }
  },

  onError: report
});

/* PHOTO CAPTURE */

async function takePhoto(count = 1, intervalMs = 500) {
  if (
    busy ||
    camera.recording ||
    burst.active ||
    voiceNotes.isRecording()
  ) {
    throw new Error("Camera is busy.");
  }

  busy = true;

  try {
    await ensureCamera();

    for (let i = timerSeconds; i > 0; i--) {
      message(`Photo in ${i}...`);
      await wait(1000);
    }

    await burst.capture(count, intervalMs);
  } finally {
    busy = false;
    updateStatus();
  }
}

/* VIDEO RECORDING */

async function startRecording(seconds = 0) {
  if (
    busy ||
    burst.active ||
    recorder.isRecording() ||
    voiceNotes.isRecording()
  ) {
    throw new Error("Camera is busy.");
  }

  await ensureCamera();
  setMode("video");

  if (seconds > 0) {
    await recorder.recordFor(seconds);
  } else {
    await recorder.start();
  }

  ghost.recordingStarted();

  message(
    seconds
      ? `Recording for ${seconds} seconds`
      : "Recording video"
  );

  updateStatus();
}

async function stopRecording() {
  if (!recorder.isRecording()) return;

  await recorder.stop();
  updateStatus();
}

/* VOICE NOTE RECORDING */

async function startVoiceNote() {
  if (
    camera.recording ||
    burst.active ||
    busy ||
    voiceNotes.isRecording()
  ) {
    throw new Error(
      "Another recording is already active."
    );
  }

  // Voice recognition and voice-note capture
  // must not compete for the microphone.
  if (voice.enabled) {
    voice.stop();

    savePreference("voice", {
      enabled: false
    });
  }

  await voiceNotes.start();
  updateStatus();
}

async function stopVoiceNote() {
  if (!voiceNotes.isRecording()) return;

  await voiceNotes.stop();
  updateStatus();
}

/* MAIN CAPTURE BUTTON */

async function capture() {
  if (
    busy ||
    burst.active ||
    voiceNotes.isRecording()
  ) {
    return;
  }

  try {
    if (camera.recording) {
      await stopRecording();
    } else if (mode === "video") {
      await startRecording();
    } else {
      await takePhoto();
    }
  } catch (error) {
    report(error);
  } finally {
    updateStatus();
  }
}

/* FULL-SCREEN INTERFACE */

function setControls(open) {
  app.classList.toggle("controls-open", open);

  $("menuToggleBtn").setAttribute(
    "aria-expanded",
    String(open)
  );

  $("menuToggleBtn").setAttribute(
    "aria-label",
    open
      ? "Hide camera controls"
      : "Open camera controls"
  );
}

async function showGallery(open, filter = "all") {
  $("galleryPanel").classList.toggle(
    "hidden",
    !open
  );

  $("cameraStage").classList.toggle(
    "hidden",
    open
  );

  $("menuToggleBtn").classList.toggle(
    "hidden",
    open
  );

  if (open) {
    setControls(false);

    $("settingsPanel").classList.add("hidden");

    await refreshGallery();
    gallery.setFilter(filter);
  } else {
    gallery.closeViewer();

    selectedMediaId = null;
    setControls(false);
  }
}

function showSettings(open) {
  $("settingsPanel").classList.toggle(
    "hidden",
    !open
  );

  if (open) {
    setControls(false);
  }
}

/* GALLERY */

gallery.onSelect = id => {
  selectedMediaId = id;
};

async function refreshGallery() {
  await gallery.load();

  const usage = await goStorage.getUsage();

  $("storageInfo").textContent =
    `${usage.count} files · ${(usage.bytes / 1048576).toFixed(1)} MB`;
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

async function favoriteSelected(favorite) {
  if (!selectedMediaId) {
    throw new Error(
      "Select a photo, video or voice note first."
    );
  }

  await GoOrganizer.setFavorite(
    selectedMediaId,
    favorite
  );

  await refreshGallery();

  message(
    favorite
      ? "Added to favorites"
      : "Removed from favorites"
  );
}

async function deleteSelected() {
  if (!selectedMediaId) {
    throw new Error("Select media first.");
  }

  if (!window.confirm(
    "Permanently delete this media?"
  )) {
    return;
  }

  await goStorage.delete(selectedMediaId);
  selectedMediaId = null;

  gallery.closeViewer();

  await refreshGallery();
  message("Media deleted");
}

/* VOICE COMMAND EXECUTION */

async function executeVoiceCommand(command) {
  if (commandBusy) return;

  commandBusy = true;
  ghost.processing();

  try {
    switch (command.action) {
      case "openGallery":
        await showGallery(
          true,
          command.filter || "all"
        );
        break;

      case "openVoiceNotes":
        await showGallery(true, "audio");
        break;

      case "openCamera":
        await showGallery(false);
        showSettings(false);
        await ensureCamera();
        break;

      case "openSettings":
        showSettings(true);
        break;

      case "closeSettings":
        showSettings(false);
        break;

      case "showControls":
        setControls(true);
        break;

      case "hideControls":
        setControls(false);
        break;

      case "takePhoto":
        await takePhoto(1);
        break;

      case "takePhotos":
        await takePhoto(
          command.count || 1,
          command.intervalMs ?? 500
        );
        break;

      case "startRecording":
        await startRecording();
        break;

      case "stopRecording":
        await stopRecording();
        break;

      case "timedRecording":
        await startRecording(
          command.duration
        );
        break;

      case "startVoiceNote":
        await startVoiceNote();
        break;

      case "stopVoiceNote":
        await stopVoiceNote();
        break;

      case "setTorch":
        await setTorch(
          command.enabledValue
        );
        break;

      case "setAudio":
        await changeAudio(
          command.enabledValue
        );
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

      case "favoriteSelected":
        await favoriteSelected(true);
        break;

      case "unfavoriteSelected":
        await favoriteSelected(false);
        break;

      case "deleteSelected":
        await deleteSelected();
        break;

      case "stopListening":
        voice.stop();
        break;

      default:
        message(
          `Action not connected: ${command.action}`
        );
    }
  } catch (error) {
    report(error);
  } finally {
    commandBusy = false;

    if (camera.recording) {
      ghost.recordingStarted();
    } else if (voice.enabled) {
      ghost.listening();
    } else {
      ghost.idle();
    }

    updateStatus();
  }
}

/* VOICE RECOGNITION */

const voice = new GoVoice({
  language: settings.voice.language,
  commands,

  onCommand: executeVoiceCommand,

  onTranscript: transcript => {
    $("voiceTranscript").textContent =
      `Heard: ${transcript}`;
  },

  onStatus: status => {
    if (status === "listening") {
      ghost.listening();
    } else if (status === "hearing") {
      ghost.hearing();
    } else if (status === "processing") {
      ghost.processing();
    } else if (status === "error") {
      ghost.error();
    } else if (status === "stopped") {
      ghost.idle();
    }
  },

  onSound: hearing => {
    if (hearing) {
      ghost.hearing();
    } else if (voice.enabled) {
      ghost.listening();
    }
  },

  onError: error => {
    ghost.error();
    message(`Voice: ${error}`);
  }
});

/* RECORDING TIMER */

camera.onTimer = seconds => {
  const minutes = String(
    Math.floor(seconds / 60)
  ).padStart(2, "0");

  const remainder = String(
    seconds % 60
  ).padStart(2, "0");

  $("recordingTimer").textContent =
    `● ${minutes}:${remainder}`;
};

/* SETTINGS RENDERING */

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

  if (!select.value) {
    select.value = "Uncategorized";
  }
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

    row.append(label, input);
    editor.appendChild(row);
  });
}

/* EVENT CONNECTIONS */

$("menuToggleBtn").addEventListener(
  "click",
  () => {
    const open = !app.classList.contains(
      "controls-open"
    );

    setControls(open);
  }
);

$("startCameraBtn").addEventListener(
  "click",
  toggleCamera
);

$("captureBtn").addEventListener(
  "click",
  capture
);

document.querySelectorAll(".mode-btn")
  .forEach(button => {
    button.addEventListener("click", () => {
      setMode(button.dataset.mode);
    });
  });

$("settingsBtn").addEventListener(
  "click",
  () => showSettings(true)
);

$("closeSettingsBtn").addEventListener(
  "click",
  () => showSettings(false)
);

$("galleryBtn").addEventListener(
  "click",
  () => showGallery(true).catch(report)
);

$("closeGalleryBtn").addEventListener(
  "click",
  () => showGallery(false).catch(report)
);

document.querySelectorAll(".filter-btn")
  .forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".filter-btn")
        .forEach(item => {
          item.classList.toggle(
            "active",
            item === button
          );
        });

      gallery.setFilter(button.dataset.filter);
    });
  });

$("searchGalleryBtn").addEventListener(
  "click",
  () => searchGallery().catch(report)
);

$("timerSetting").addEventListener(
  "change",
  event => {
    timerSeconds = Number(
      event.target.value
    );

    savePreference("camera", {
      timerSeconds
    });
  }
);

$("timerBtn").addEventListener(
  "click",
  () => {
    const choices = [0, 3, 5, 10];

    timerSeconds =
      choices[
        (choices.indexOf(timerSeconds) + 1) %
        choices.length
      ];

    $("timerSetting").value =
      String(timerSeconds);

    savePreference("camera", {
      timerSeconds
    });
  }
);

$("audioBtn").addEventListener(
  "click",
  () => {
    changeAudio(!camera.audioEnabled)
      .catch(report);
  }
);

$("audioSetting").addEventListener(
  "change",
  event => {
    changeAudio(event.target.checked)
      .catch(report);
  }
);

$("switchCameraBtn").addEventListener(
  "click",
  () => {
    switchCamera().catch(report);
  }
);

$("flashBtn").addEventListener(
  "click",
  () => {
    setTorch(!camera.torchEnabled)
      .catch(report);
  }
);

$("zoomSlider").addEventListener(
  "input",
  event => {
    camera.setZoom(event.target.value)
      .then(value => {
        $("zoomValue").textContent =
          `${value.toFixed(1)}×`;
      })
      .catch(report);
  }
);

/* VOICE BUTTON */

$("voiceBtn").addEventListener(
  "click",
  () => {
    try {
      if (voiceNotes.isRecording()) {
        throw new Error(
          "Stop your voice note before enabling voice commands."
        );
      }

      const listening = voice.toggle();

      savePreference("voice", {
        enabled: listening
      });

      message(
        listening
          ? "Voice commands listening"
          : "Voice commands stopped"
      );

      updateStatus();
    } catch (error) {
      report(error);
    }
  }
);

/* OPTIONAL VOICE NOTE BUTTONS */

$("startVoiceNoteBtn")?.addEventListener(
  "click",
  () => startVoiceNote().catch(report)
);

$("stopVoiceNoteBtn")?.addEventListener(
  "click",
  () => stopVoiceNote().catch(report)
);

/* METADATA SETTINGS */

$("locationSetting").addEventListener(
  "change",
  event => {
    savePreference("metadata", {
      saveLocation: event.target.checked
    });
  }
);

$("categorySetting").addEventListener(
  "change",
  event => {
    savePreference("metadata", {
      category: event.target.value
    });
  }
);

$("addCategoryBtn").addEventListener(
  "click",
  () => {
    try {
      const name = $("newCategoryInput")
        .value.trim();

      addCategory(name);

      savePreference("metadata", {
        category: name
      });

      $("newCategoryInput").value = "";
      renderCategories();
    } catch (error) {
      report(error);
    }
  }
);

/* COMMAND EDITOR */

$("saveCommandsBtn").addEventListener(
  "click",
  () => {
    commands = commands.map(command => {
      const row = [
        ...document.querySelectorAll(".command-row")
      ].find(item =>
        item.dataset.id === command.id
      );

      return {
        ...command,
        enabled: row.querySelector(
          ".command-enabled"
        ).checked,
        phrases: row.querySelector(
          ".command-phrases"
        ).value
          .split(",")
          .map(value => value.trim())
          .filter(Boolean)
      };
    });

    saveCommands(commands);
    voice.setCommands(commands);
    message("Voice commands saved");
  }
);

$("resetCommandsBtn").addEventListener(
  "click",
  () => {
    commands = resetCommands();
    voice.setCommands(commands);
    renderCommands();
    message("Default commands restored");
  }
);

/* STARTUP */

async function initialize() {
  // Do not automatically start camera or microphone.
  camera.audioEnabled = false;

  $("audioSetting").checked = false;

  $("locationSetting").checked =
    settings.metadata.saveLocation;

  $("timerSetting").value =
    String(timerSeconds);

  renderCategories();
  renderCommands();
  renderSettingsHelp($("settingsPanel"));

  document.querySelectorAll(".mode-btn")
    .forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.mode === mode
      );
    });

  setControls(false);
  ghost.idle();

  if (!voice.isSupported()) {
    $("voiceBtn").disabled = true;
  }

  try {
    await goStorage.open();
    await refreshGallery();
  } catch (error) {
    report(error);
  }

  message("Go Camera ready");

  updateStatus();
}

initialize().catch(report);
