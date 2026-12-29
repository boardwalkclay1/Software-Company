/**
 * GO CAMERA - MAIN CONNECTOR
 * Go Time Software
 *
 * bootstrap.js loads JSON before importing this file.
 *
 * Splash presentation is managed by splash.js.
 * Camera and microphone permissions start automatically.
 *
 * No second tap.
 * No automatic video or voice-note recording.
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
let voiceStarted = false;
let storageReady = false;
let storageStarting = null;

/* MESSAGES */

const message = text => {
  if ($("captureHint")) {
    $("captureHint").textContent = text;
  }
};

const report = error => {
  console.error("[Go Camera]", error);
  message(error?.message || String(error));
  ghost.error();
};

/* CAMERA STATUS */

const updateStatus = () => {
  const recording = Boolean(camera.recording);

  $("captureBtn")?.classList.toggle("recording", recording);

  $("voiceBtn")?.classList.toggle(
    "active",
    Boolean(context.voice?.enabled)
  );

  $("recordingTimer")?.classList.toggle(
    "hidden",
    !recording
  );

  if ($("startCameraBtn")) {
    $("startCameraBtn").textContent =
      camera.stream ? "Stop Camera" : "Start Camera";
  }
};

/* CAMERA */

async function ensureCamera() {
  if (camera.stream) {
    return camera.stream;
  }

  if (cameraStarting) {
    return cameraStarting;
  }

  cameraStarting = camera.start();

  try {
    return await cameraStarting;
  } finally {
    cameraStarting = null;
  }
}

async function requestCameraAndMicrophone() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(
      "Camera and microphone access requires a supported browser and HTTPS."
    );
  }

  const permissionStream =
    await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true
    });

  permissionStream.getTracks().forEach(track => {
    track.stop();
  });

  return ensureCamera();
}

/* CAMERA MODE */

function setMode(next) {
  if (camera.recording) {
    return;
  }

  if (next !== "photo" && next !== "video") {
    throw new Error("Invalid camera mode.");
  }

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

/* CONTROLS */

function setControls(open) {
  app.classList.toggle("controls-open", open);

  $("menuToggleBtn")?.setAttribute(
    "aria-expanded",
    String(open)
  );
}

/* STORAGE */

async function ensureStorage() {
  if (storageReady) {
    return;
  }

  if (!storageStarting) {
    storageStarting = goStorage.open();
  }

  try {
    await storageStarting;
    storageReady = true;
  } finally {
    storageStarting = null;
  }
}

/* GALLERY */

async function refreshGallery() {
  await ensureStorage();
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

/* SETTINGS PANEL */

function showSettings(open) {
  $("settingsPanel")?.classList.toggle("hidden", !open);

  if (open) {
    setControls(false);
  }
}

/* MEDIA STORAGE */

async function saveCapture(blob, type) {
  await ensureStorage();

  const metadata = await createMetadata(settings.metadata);

  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-");

  const extension = type === "photo"
    ? "jpg"
    : blob.type.includes("mp4")
      ? "mp4"
      : "webm";

  await goStorage.save(blob, {
    ...metadata,
    type,
    name: `go-camera-${type}-${stamp}.${extension}`
  });

  message(
    `${type === "photo" ? "Photo" : "Video"} saved`
  );
}

/* FEATURE MODULES */

const recorder = new GoRecorder(camera, {
  onComplete: blob => saveCapture(blob, "video"),
  onStatus: updateStatus,
  onError: report
});

const burst = new GoBurst(camera, {
  onPhoto: blob => saveCapture(blob, "photo"),

  onProgress: (current, total) => {
    message(`Photo ${current} of ${total}`);
  },

  onComplete: photos => {
    message(`${photos.length} photos saved`);
  }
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

/* ACTION DISPATCHER */

initializeActions(context);

/* VOICE COMMANDS */

const voice = new GoVoice({
  language: settings.voice.language,
  commands,

  onCommand: command => {
    return dispatchAction(command, context);
  },

  onTranscript: transcript => {
    if ($("voiceTranscript")) {
      $("voiceTranscript").textContent =
        `Heard: ${transcript}`;
    }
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

  onError: report
});

context.voice = voice;

/* VOICE STARTUP */

function startVoiceCommands() {
  if (!voice.isSupported()) {
    if ($("voiceBtn")) {
      $("voiceBtn").disabled = true;
    }

    message("Camera ready. Voice commands unavailable.");
    return;
  }

  if (voiceStarted) {
    return;
  }

  try {
    voice.start();
    voiceStarted = true;

    settings = updateSettings("voice", {
      enabled: true
    });

    updateStatus();

    message("Go Camera ready. Voice commands listening.");
  } catch (error) {
    console.warn(
      "[Go Camera] Voice startup unavailable:",
      error
    );

    message("Camera ready. Tap Voice to enable commands.");
  }
}

/* MENU */

$("menuToggleBtn")?.addEventListener("click", () => {
  setControls(
    !app.classList.contains("controls-open")
  );
});

/* CAMERA START AND STOP */

$("startCameraBtn")?.addEventListener("click", () => {
  const operation = camera.stream
    ? camera.stop()
    : ensureCamera();

  Promise.resolve(operation)
    .then(updateStatus)
    .catch(report);
});

/* CAPTURE */

$("captureBtn")?.addEventListener("click", () => {
  const action = camera.recording
    ? "stopRecording"
    : mode === "video"
      ? "startRecording"
      : "takePhoto";

  dispatchAction({ action }, context).catch(report);
});

/* MODE BUTTONS */

document.querySelectorAll(".mode-btn").forEach(button => {
  button.addEventListener("click", () => {
    try {
      setMode(button.dataset.mode);
    } catch (error) {
      report(error);
    }
  });
});

/* SETTINGS NAVIGATION */

$("settingsBtn")?.addEventListener("click", () => {
  showSettings(true);
});

$("closeSettingsBtn")?.addEventListener("click", () => {
  showSettings(false);
});

/* GALLERY NAVIGATION */

$("galleryBtn")?.addEventListener("click", () => {
  showGallery(true).catch(report);
});

$("closeGalleryBtn")?.addEventListener("click", () => {
  showGallery(false).catch(report);
});

/* GALLERY FILTERS */

document.querySelectorAll(".filter-btn").forEach(button => {
  button.addEventListener("click", () => {
    gallery.setFilter(button.dataset.filter);
  });
});

/* VOICE CONTROL */

$("voiceBtn")?.addEventListener("click", () => {
  try {
    if (voiceNotes.isRecording()) {
      throw new Error("Stop the voice note first.");
    }

    const enabled = voice.toggle();

    settings = updateSettings("voice", {
      enabled
    });

    voiceStarted = enabled;

    updateStatus();
  } catch (error) {
    report(error);
  }
});

/* VOICE NOTES */

$("startVoiceNoteBtn")?.addEventListener("click", () => {
  voice.stop();
  voiceStarted = false;

  voiceNotes.start().catch(report);
});

$("stopVoiceNoteBtn")?.addEventListener("click", () => {
  voiceNotes.stop().catch(report);
});

/* FLASH */

$("flashBtn")?.addEventListener("click", () => {
  dispatchAction({
    action: "setTorch",
    enabledValue: !camera.torchEnabled
  }, context).catch(report);
});

/* SWITCH CAMERA */

$("switchCameraBtn")?.addEventListener("click", () => {
  dispatchAction({
    action: "switchCamera"
  }, context).catch(report);
});

/* AUDIO */

$("audioBtn")?.addEventListener("click", () => {
  dispatchAction({
    action: "setAudio",
    enabledValue: !camera.audioEnabled
  }, context).catch(report);
});

/* ZOOM */

$("zoomSlider")?.addEventListener("change", event => {
  camera.setZoom(
    Number(event.target.value)
  ).catch(report);
});

/* SPLASH SETTING */

$("splashSetting")?.addEventListener("change", event => {
  setSplashEnabled(event.target.checked);

  message(
    event.target.checked
      ? "Splash screen enabled"
      : "Splash screen disabled"
  );
});

/* TIMER SETTING */

$("timerSetting")?.addEventListener("change", event => {
  settings = updateSettings("camera", {
    timerSeconds: Number(event.target.value)
  });
});

/* AUDIO SETTING */

$("audioSetting")?.addEventListener("change", event => {
  dispatchAction({
    action: "setAudio",
    enabledValue: event.target.checked
  }, context).catch(report);
});

/* LOCATION SETTING */

$("locationSetting")?.addEventListener("change", event => {
  settings = updateSettings("metadata", {
    saveLocation: event.target.checked
  });
});

/* CATEGORY SETTING */

$("categorySetting")?.addEventListener("change", event => {
  settings = updateSettings("metadata", {
    category: event.target.value
  });
});

/* ADD CATEGORY */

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

/* SAVE COMMANDS */

$("saveCommandsBtn")?.addEventListener("click", () => {
  try {
    commands = saveCommands(commands);
    voice.setCommands(commands);

    message("Commands saved");
  } catch (error) {
    report(error);
  }
});

/* RESET COMMANDS */

$("resetCommandsBtn")?.addEventListener("click", () => {
  try {
    commands = resetCommands();
    voice.setCommands(commands);

    message("Commands reset");
  } catch (error) {
    report(error);
  }
});

/* SPLASH CONTROLLER */

const splash = new GoSplash({
  onEnter: async () => {
    await requestCameraAndMicrophone();
    updateStatus();
  }
});

/* STARTUP */

async function initialize() {
  camera.audioEnabled = false;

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

  if ($("timerSetting")) {
    $("timerSetting").value = String(
      settings.camera.timerSeconds ?? 0
    );
  }

  setControls(false);
  ghost.idle();

  /*
   * splash.js controls the splash.
   * Camera and microphone permissions are requested
   * through the existing onEnter callback.
   */

  try {
    await splash.start();
    startVoiceCommands();
  } catch (error) {
    report(error);
  }

  /*
   * Gallery initialization remains independent
   * of camera permissions.
   */

  try {
    await refreshGallery();
  } catch (error) {
    console.error(
      "[Go Camera] Gallery initialization failed:",
      error
    );

    message("Gallery unavailable.");
  }
}

initialize().catch(report);
