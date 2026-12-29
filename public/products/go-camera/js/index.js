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

const
