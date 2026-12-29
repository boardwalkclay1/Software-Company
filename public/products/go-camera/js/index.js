/**
 * GO CAMERA - MAIN CONNECTOR
 * Go Time Software
 *
 * bootstrap.js loads JSON before importing this file.
 * Splash controls camera entry and permissions.
 * Does not automatically record video or voice notes.
 */

import { GoCamera } from "./modules/camera.js";
import { GoRecorder } from "./modules/recorder.js";
import { GoBurst } from "./modules/burst.js";
import { GoVoice } from "./modules/voice.js";
import { GoVoiceNotes } from "./modules/voice-notes.js";
import { GoGallery } from "./modules/gallery.js";
import { goStorage } from "./modules/storage.js";
import { GoGhostIcon } from "./modules/ghost-icon.js";
import { createMetadata } from "./modules/metadata.js";
import { GoMediaSearch } from "./modules/media-search.js";
import { GoOrganizer } from "./modules/organizer.js";
import { getCategories, addCategory } from "./modules/categories.js";
import {
  getSettings,
  updateSettings,
  renderSettingsHelp
} from "./modules/settings.js";
import {
  getCommands,
  saveCommands,
  resetCommands
} from "./modules/commands.js";
import {
  initializeActions,
  dispatchAction
} from "/products/go-camera/js/modules/actions/dispatcher.js";

/* NEW SPLASH MODULE */
import {
  GoSplash,
  isSplashEnabled,
  setSplashEnabled
} from "./modules/splash.js";

const $ = id => document.getElementById(id);

const app = $("goCameraApp");
const camera = new GoCamera($("cameraPreview"), $("photoCanvas"));
const gallery = new GoGallery($("galleryGrid"));
const ghost = new GoGhostIcon($("menuToggleBtn"));

let settings = getSettings();
let commands = getCommands();
let mode = settings.camera.defaultMode || "photo";
let cameraStarting = null;

const message = text => {
  if ($("captureHint")) $("captureHint").textContent = text;
};

const report = error => {
  console.error("[Go Camera]", error);
  message(error?.message || String(error));
  ghost.error();
};

const updateStatus = () => {
  const recording = Boolean(camera.recording);

  if ($("cameraStatus")) {
    $("cameraStatus").textContent = recording
      ? "● Recording"
      : camera.stream ? "Camera ready" : "Camera off";
  }

  $("captureBtn")?.classList.toggle("recording", recording);
  $("voiceBtn")?.classList.toggle("active", voice.enabled);
  $("recordingTimer")?.classList.toggle("hidden", !recording);

  if ($("startCameraBtn")) {
    $("startCameraBtn").textContent =
      camera.stream ? "Stop Camera" : "Start Camera";
  }
};

/* CAMERA */

async function ensureCamera() {
  if (camera.stream) return;
  if (cameraStarting) return cameraStarting;

  cameraStarting = camera.start();

  try {
    return await cameraStarting;
  } finally {
    cameraStarting = null;
  }
}

function setMode(next) {
  if (camera.recording) return;

  mode = next;
  settings = updateSettings("camera", {
    defaultMode: next
  });

  document.querySelectorAll(".mode-btn").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.mode === next
    );
  });

  updateStatus();
}

function setControls(open) {
  app.classList.toggle("controls-open", open);

  $("menuToggleBtn")?.setAttribute(
    "aria-expanded",
    String(open)
  );
}

/* GALLERY */

async function refreshGallery() {
  await gallery.load();

  const usage = await goStorage.getUsage();

  if ($("storageInfo")) {
    $("storageInfo").textContent =
      `${usage.count} files · ${(usage.bytes / 1048576).toFixed(1)} MB`;
  }
}

async function showGallery(open, filter = "all") {
  $("galleryPanel")?.classList.toggle("hidden", !open);
  $("cameraStage")?.classList.toggle("hidden", open);
  $("menuToggleBtn")?.classList.toggle("hidden", open);

  if (open) {
    setControls(false);
    $("settingsPanel")?.classList.add("hidden");
    await refreshGallery();
    gallery.setFilter(filter);
  } else {
    gallery.closeViewer();
  }
}

function showSettings(open) {
  $("settingsPanel")?.classList.toggle("hidden", !open);
  if (open) setControls(false);
}

/* MEDIA STORAGE */

async function saveCapture(blob, type) {
  const metadata = await createMetadata(settings.metadata);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");

  const extension = type === "photo"
    ? "jpg"
    : blob.type.includes("mp4") ? "mp4" : "webm";

  await goStorage.save(blob, {
    ...metadata,
    type,
    name: `go-camera-${type}-${stamp}.${extension}`
  });

  message(`${type === "photo" ? "Photo" : "Video"} saved`);
}

/* FEATURE MODULES */

const recorder = new GoRecorder(camera, {
  onComplete: blob => saveCapture(blob, "video"),
  onStatus: updateStatus,
  onError: report
});

const burst = new GoBurst(camera, {
  onPhoto: blob => saveCapture(blob, "photo"),
  onProgress: (current, total) =>
    message(`Photo ${current} of ${total}`),
  onComplete: photos =>
    message(`${photos.length} photos saved`)
});

const voiceNotes = new GoVoiceNotes({
  onSaved: () => refreshGallery().catch(report),
  onError: report
});

/* ACTION CONTEXT */

const context = {
  camera,
  recorder,
  burst,
  gallery,
  storage: goStorage,
  goStorage,
  ghost,
  voiceNotes,
  GoMediaSearch,
  GoOrganizer,
  getCategories,
  addCategory,
  getSettings,
  updateSettings,
  createMetadata,
  ensureCamera,
  updateStatus,
  message,
  report,
  setMode,
  setControls,
  showGallery,
  showSettings,
  refreshGallery
};

initializeActions(context);

/* VOICE COMMANDS */

const voice = new GoVoice({
  language: settings.voice.language,
  commands,

  onCommand: command =>
    dispatchAction(command, context),

  onTranscript: transcript => {
    if ($("voiceTranscript")) {
      $("voiceTranscript").textContent =
        `Heard: ${transcript}`;
    }
  },

  onStatus: status => {
    if (status === "listening") ghost.listening();
    else if (status === "hearing") ghost.hearing();
    else if (status === "processing") ghost.processing();
    else if (status === "error") ghost.error();
    else if (status === "stopped") ghost.idle();
  },

  onError: report
});

context.voice = voice;

/* UI CONNECTIONS */

$("menuToggleBtn")?.addEventListener("click", () => {
  setControls(!app.classList.contains("controls-open"));
});

$("startCameraBtn")?.addEventListener("click", () => {
  (camera.stream ? camera.stop() : ensureCamera())
    .then(updateStatus)
    .catch(report);
});

$("captureBtn")?.addEventListener("click", () => {
  const action = camera.recording
    ? "stopRecording"
    : mode === "video"
      ? "startRecording"
      : "takePhoto";

  dispatchAction({ action }, context).catch(report);
});

document.querySelectorAll(".mode-btn").forEach(button => {
  button.addEventListener("click", () => {
    setMode(button.dataset.mode);
  });
});

$("settingsBtn")?.addEventListener("click", () => showSettings(true));
$("closeSettingsBtn")?.addEventListener("click", () => showSettings(false));

$("galleryBtn")?.addEventListener("click", () => {
  showGallery(true).catch(report);
});

$("closeGalleryBtn")?.addEventListener("click", () => {
  showGallery(false).catch(report);
});

document.querySelectorAll(".filter-btn").forEach(button => {
  button.addEventListener("click", () => {
    gallery.setFilter(button.dataset.filter);
  });
});

$("voiceBtn")?.addEventListener("click", () => {
  try {
    if (voiceNotes.isRecording()) {
      throw new Error("Stop the voice note first.");
    }

    const enabled = voice.toggle();

    settings = updateSettings("voice", { enabled });
    updateStatus();
  } catch (error) {
    report(error);
  }
});

$("startVoiceNoteBtn")?.addEventListener("click", () => {
  voice.stop();
  voiceNotes.start().catch(report);
});

$("stopVoiceNoteBtn")?.addEventListener("click", () => {
  voiceNotes.stop().catch(report);
});

$("flashBtn")?.addEventListener("click", () => {
  dispatchAction({
    action: "setTorch",
    enabledValue: !camera.torchEnabled
  }, context).catch(report);
});

$("switchCameraBtn")?.addEventListener("click", () => {
  dispatchAction({
    action: "switchCamera"
  }, context).catch(report);
});

$("audioBtn")?.addEventListener("click", () => {
  dispatchAction({
    action: "setAudio",
    enabledValue: !camera.audioEnabled
  }, context).catch(report);
});

$("zoomSlider")?.addEventListener("change", event => {
  camera.setZoom(Number(event.target.value)).catch(report);
});

/* SETTINGS */

$("splashSetting")?.addEventListener("change", event => {
  setSplashEnabled(event.target.checked);
  message(
    event.target.checked
      ? "Splash screen enabled"
      : "Splash screen disabled"
  );
});

$("timerSetting")?.addEventListener("change", event => {
  settings = updateSettings("camera", {
    timerSeconds: Number(event.target.value)
  });
});

$("audioSetting")?.addEventListener("change", event => {
  dispatchAction({
    action: "setAudio",
    enabledValue: event.target.checked
  }, context).catch(report);
});

$("locationSetting")?.addEventListener("change", event => {
  settings = updateSettings("metadata", {
    saveLocation: event.target.checked
  });
});

$("categorySetting")?.addEventListener("change", event => {
  settings = updateSettings("metadata", {
    category: event.target.value
  });
});

$("addCategoryBtn")?.addEventListener("click", () => {
  try {
    const name = $("newCategoryInput").value.trim();

    addCategory(name);

    settings = updateSettings("metadata", {
      category: name
    });

    $("newCategoryInput").value = "";
  } catch (error) {
    report(error);
  }
});

$("saveCommandsBtn")?.addEventListener("click", () => {
  saveCommands(commands);
  voice.setCommands(commands);
  message("Commands saved");
});

$("resetCommandsBtn")?.addEventListener("click", () => {
  commands = resetCommands();
  voice.setCommands(commands);
  message("Commands reset");
});

/* SPLASH + STARTUP */

const splash = new GoSplash({
  onEnter: async () => {
    await ensureCamera();
    updateStatus();
  }
});

async function initialize() {
  camera.audioEnabled = false;

  await goStorage.open();
  await refreshGallery();

  if ($("settingsPanel")) {
    renderSettingsHelp($("settingsPanel"));
  }

  if ($("splashSetting")) {
    $("splashSetting").checked = isSplashEnabled();
  }

  if ($("audioSetting")) {
    $("audioSetting").checked = false;
  }

  if ($("locationSetting")) {
    $("locationSetting").checked =
      settings.metadata.saveLocation;
  }

  setControls(false);
  ghost.idle();

  // Splash now controls the first camera permission request.
  try {
    await splash.start();
  } catch (error) {
    report(error);
    message("Camera access needed. Tap Start Camera.");
  }

  // Start voice commands after the camera entry flow.
  if (camera.stream && voice.isSupported()) {
    try {
      voice.start();

      settings = updateSettings("voice", {
        enabled: true
      });

      message("Go Camera ready. Voice commands listening.");
    } catch (error) {
      console.warn(
        "[Go Camera] Automatic voice listening unavailable:",
        error
      );

      message("Tap Voice to enable voice commands.");
    }
  } else if (!voice.isSupported()) {
    if ($("voiceBtn")) {
      $("voiceBtn").disabled = true;
    }

    message("Camera ready. Voice commands unavailable.");
  }

  updateStatus();
}

initialize().catch(report);
