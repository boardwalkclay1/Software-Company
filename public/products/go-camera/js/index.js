/**
 * GO CAMERA - MAIN CONNECTOR
 * Go Time Software
 *
 * bootstrap.js loads JSON before importing this file.
 *
 * Splash presentation is managed by splash.js.
 * Camera and microphone permissions start automatically.
 *
 * Menu touch controls are managed by menu.js.
 * Voice commands remain JSON-driven.
 *
 * Go Time Studio opens as a separate editor.
 * Selected Gallery media is handed off through gallery.js.
 *
 * No second tap.
 * No automatic video or voice-note recording.
 */

import { GoCamera } from "./modules/camera.js";
import { GoRecorder } from "./modules/recorder.js";
import { GoBurst } from "./modules/burst.js";
import { GoVoice } from "./modules/voice.js";
import { createCommandBook } from "./modules/command-book.js";
import { initializeAppearance } from "./modules/appearance.js";
import { createPhotoshoot } from "./modules/photoshoot.js";
import { createQuickEditor } from "./modules/quick-edit.js";
import { createPanorama } from "./modules/panorama.js";
import { localizedCommands, populateLanguageSelect } from "./modules/languages.js";
import { enterFullscreen, exitFullscreen, toggleFullscreen } from "./modules/fullscreen.js";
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
  updateSettings
} from "./modules/settings.js";

import { createMenu } from "./modules/menu.js";

import {
  getCommands,
  saveCommands,
  resetCommands
} from "./modules/commands.js";

import {
  initializeActions,
  dispatchAction,
  hasAction,
  registerActions
} from "/products/go-camera/js/modules/actions/dispatcher.js";

import {
  GoSplash,
  isSplashEnabled,
  setSplashEnabled
} from "./modules/splash.js";

/* DOM */

const $ = id => document.getElementById(id);
initializeAppearance();

const app = $("goCameraApp");

const camera = new GoCamera(
  $("cameraPreview"),
  $("photoCanvas")
);

const gallery = new GoGallery($("galleryGrid"));
const ghost = new GoGhostIcon($("menuToggleBtn"));
const gallerySortSetting = $("gallerySortSetting");
gallerySortSetting.value = gallery.sortBy;
gallerySortSetting.addEventListener("change", () => {
  try {
    gallery.setSortBy(gallerySortSetting.value);
  } catch (error) {
    gallerySortSetting.value = gallery.sortBy;
    report(error);
  }
});

/* STATE */

let settings = getSettings();
let commands = getCommands();
let mode = settings.camera.defaultMode || "photo";

let cameraStarting = null;
let voiceStarted = false;
let storageReady = false;
let storageStarting = null;
let menu = null;

/* MESSAGES */

const message = text => {
  if ($("captureHint")) {
    $("captureHint").textContent = text;
  }
};

const report = error => {
  console.error("[Go Camera]", error);

  message(
    error?.message || String(error)
  );

  ghost.error();
};

/* GO TIME STUDIO */

const EDITOR_PATH = "/products/go-camera/editor/";

async function openStudio() {
  if (camera.recording) {
    message("Stop recording before opening Studio.");
    return false;
  }

  if (voiceNotes.isRecording()) {
    message("Stop the voice note before opening Studio.");
    return false;
  }

  try {
    if (gallery.selected.size > 0) {
      await ensureStorage();
      return await gallery.editSelected();
    }

    if (gallery.viewerItemId != null) {
      await ensureStorage();

      const item = await goStorage.get(
        gallery.viewerItemId
      );

      if (item && ["photo", "video"].includes(item.type)) {
        return await gallery.editItem(item.id);
      }
    }

    sessionStorage.removeItem("go-time-studio-media");

    window.location.href = EDITOR_PATH;
    return true;

  } catch (error) {
    report(error);
    return false;
  }
}

/* CAMERA STATUS */

const updateStatus = () => {
  const recording = Boolean(camera.recording);

  $("captureBtn")?.classList.toggle(
    "recording",
    recording
  );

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
      camera.stream
        ? "Stop Camera"
        : "Start Camera";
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
    const stream = await cameraStarting;

    if (menu) {
      menu.refresh();
    }

    return stream;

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

  const stream = await ensureCamera();
  try {
    sessionStorage.setItem("go-camera-media-access", "granted");
  } catch (error) {
    console.warn("[Go Camera] Could not remember this session:", error);
  }
  return stream;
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
  if (!app) return;

  app.classList.toggle(
    "controls-open",
    Boolean(open)
  );

  $("menuToggleBtn")?.setAttribute(
    "aria-expanded",
    String(Boolean(open))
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

async function showGallery(
  open,
  filter = "all"
) {
  $("galleryPanel")?.classList.toggle(
    "hidden",
    !open
  );

  $("cameraStage")?.classList.toggle(
    "hidden",
    open
  );

  $("menuToggleBtn")?.classList.toggle(
    "hidden",
    open
  );

  if (open) {
    setControls(false);

    $("settingsPanel")?.classList.add(
      "hidden"
    );

    await refreshGallery();

    gallery.setFilter(filter);
  } else {
    gallery.closeViewer();
  }
}

/* SETTINGS */

function showSettings(open) {
  $("settingsPanel")?.classList.toggle(
    "hidden",
    !open
  );

  if (open) {
    setControls(false);
  }

  if (open && menu) {
    menu.refresh();
  }
}

/* MEDIA STORAGE */

async function saveCapture(blob, type) {
  await ensureStorage();

  settings = getSettings();

  const metadata = await createMetadata(
    settings.metadata
  );

  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-");

  const extension =
    type === "photo"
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
  onComplete: blob =>
    saveCapture(blob, "video"),

  onStatus: updateStatus,
  onProgress: message,
  onError: report
});

const burst = new GoBurst(camera, {
  onPhoto: blob =>
    saveCapture(blob, "photo"),

  onProgress: (current, total) =>
    message(`Photo ${current} of ${total}`),

  onComplete: photos =>
    message(`${photos.length} photos saved`)
});

const voiceNotes = new GoVoiceNotes({
  onSaved: () =>
    refreshGallery().catch(report),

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
  saveCapture,
  updateStatus,
  message,
  report,

  setMode,
  setControls,
  showGallery,
  showSettings,
  refreshGallery,

  openStudio,

  editGalleryItem: id =>
    gallery.editItem(id),

  editGallerySelected: () =>
    gallery.editSelected(),

  editGalleryItems: ids =>
    gallery.editItems(ids),

  selectGalleryNumbers: (numbers, type = null) =>
    gallery.selectByNumbers(numbers, type),

  selectGalleryRange: (start, end, type = null) =>
    gallery.selectRange(start, end, type)
};

initializeActions(context);
const photoshoot = createPhotoshoot({ ensureCamera, camera, recorder, saveCapture, message, report });
const quickEdit = createQuickEditor({ gallery, message });
const panorama = createPanorama({ camera, ensureCamera, saveCapture, message, report });
gallery.onQuickEdit = quickEdit.open;
registerActions({
  openPhotoshootSetup: () => photoshoot.open(),
  startPhotoshoot: () => photoshoot.start(),
  cancelPhotoshoot: () => photoshoot.cancel(),
  setPhotoshootStep: command => photoshoot.setStep(command.number, command.type),
  setPhotoshootInterval: command => photoshoot.setTiming("interval", command.number),
  setPhotoshootDuration: command => photoshoot.setTiming("duration", command.number),
  enterFullscreen,
  exitFullscreen
}, "photoshoot");
registerActions({
  openQuickEdit: () => quickEdit.open(),
  quickRotateLeft: () => quickEdit.rotate("left"),
  quickRotateRight: () => quickEdit.rotate("right"),
  quickCropSquare: () => quickEdit.cropSquare(),
  quickApplyFilter: command => quickEdit.filter(command.filter),
  quickUndo: () => quickEdit.undo(),
  quickSave: () => quickEdit.save(),
  quickClose: () => quickEdit.close()
}, "quick-edit");
registerActions({
  openPanorama: () => panorama.open(),
  capturePanoramaFrame: () => panorama.capture(),
  finishPanorama: () => panorama.finish(),
  cancelPanorama: () => panorama.cancel()
}, "panorama");
const commandBook = createCommandBook(() => [...localizedCommands(getSettings().voice.language, "camera"), ...getCommands()]
  .filter(command => hasAction(command.action) || command.action === "stopListening")
  .map(command => ({
    ...command,
    unavailable: command.action === "setCameraMode" && command.mode &&
      !["standard", "live-cinema", "portrait", "slow-motion"].includes(command.mode)
  })), { scope: "camera", trigger: $("commandBookBtn") });
registerActions({ openCommandBook: () => commandBook.open() }, "command-book");
registerActions({
  takeSelfie: async () => {
    await dispatchAction({ action: "setFacing", facing: "user" }, context);
    return dispatchAction({ action: "takePhoto" }, context);
  }
}, "selfie");
$("photoshootSetupBtn").addEventListener("click", () => photoshoot.open());
$("fullscreenBtn").addEventListener("click", () => toggleFullscreen().catch(report));
$("panoramaBtn").addEventListener("click", () => {
  try { panorama.open(); } catch (error) { report(error); }
});
for (const [id, mode] of [
  ["cinemaModeBtn", "live-cinema"],
  ["portraitModeBtn", "portrait"],
  ["slowMotionModeBtn", "slow-motion"],
  ["standardModeBtn", "standard"]
]) {
  $(id).addEventListener("click", () => dispatchAction({ action: "setCameraMode", mode }, context).catch(report));
}

/* VOICE */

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
populateLanguageSelect($("voiceLanguage"), settings.voice.language);
$("voiceLanguage").addEventListener("change", event => {
  try {
    settings = updateSettings("voice", { language: event.target.value });
    voice.setLanguage(settings.voice.language);
    message("Speech language changed. Basic translated phrases appear in the command book.");
  } catch (error) { report(error); }
});

/* GALLERY VOICE CONFIRMATION */

gallery.onPendingDeleteChange = pending => {
  voice.setConfirmationPending(
    Boolean(pending)
  );
};

/* VOICE STARTUP */

function startVoiceCommands() {
  if (!voice.isSupported()) {
    if ($("voiceBtn")) {
      $("voiceBtn").disabled = true;
    }

    message(
      "Camera ready. Voice commands unavailable."
    );

    return;
  }

  if (voiceStarted) {
    return;
  }

  if (!settings.voice.enabled) {
    message("Camera ready. Voice commands are off.");
    return;
  }

  try {
    voice.start();

    voiceStarted = true;

    updateStatus();

    message(
      "Go Camera ready. Voice commands listening."
    );

  } catch (error) {
    console.warn(
      "[Go Camera] Voice startup unavailable:",
      error
    );

    message(
      "Camera ready. Tap Voice to enable commands."
    );
  }
}

/* MENU MODULE */

function initializeMenu() {
  if (menu) {
    menu.destroy();
    menu = null;
  }

  menu = createMenu({
    camera,
    showSettings,
    setControls,
    onError: report
  });

  menu.refresh();

  return menu;
}

/* MAIN MENU BUTTONS */

$("menuToggleBtn")?.addEventListener(
  "click",
  () => {
    setControls(
      !app.classList.contains("controls-open")
    );
  }
);

$("settingsBtn")?.addEventListener(
  "click",
  () => {
    showSettings(true);
  }
);

$("closeSettingsBtn")?.addEventListener(
  "click",
  () => {
    showSettings(false);
  }
);

/* GO TIME STUDIO BUTTONS */

$("studioBtn")?.addEventListener(
  "click",
  () => {
    openStudio().catch(report);
  }
);

$("editPhotoBtn")?.addEventListener(
  "click",
  () => {
    openStudio().catch(report);
  }
);

$("editVideoBtn")?.addEventListener(
  "click",
  () => {
    openStudio().catch(report);
  }
);

/* CAMERA BUTTON */

$("startCameraBtn")?.addEventListener(
  "click",
  () => {
    Promise.resolve(
      camera.stream
        ? camera.stop()
        : ensureCamera()
    )
      .then(() => {
        updateStatus();

        if (menu) {
          menu.refresh();
        }
      })
      .catch(report);
  }
);

/* CAPTURE BUTTON */

$("captureBtn")?.addEventListener(
  "click",
  () => {
    const action = camera.recording
      ? "stopRecording"
      : mode === "video"
        ? "startRecording"
        : "takePhoto";

    dispatchAction(
      { action },
      context
    ).catch(report);
  }
);

/* CAMERA MODE BUTTONS */

document.querySelectorAll(".mode-btn").forEach(button => {
  button.addEventListener("click", () => {
    try {
      setMode(button.dataset.mode);
    } catch (error) {
      report(error);
    }
  });
});

/* GALLERY BUTTONS */

$("galleryBtn")?.addEventListener(
  "click",
  () => {
    showGallery(true).catch(report);
  }
);

$("closeGalleryBtn")?.addEventListener(
  "click",
  () => {
    showGallery(false).catch(report);
  }
);

document.querySelectorAll(".filter-btn").forEach(button => {
  button.addEventListener("click", () => {
    gallery.setFilter(
      button.dataset.filter
    );
  });
});

/* VOICE CONTROLS */

$("voiceBtn")?.addEventListener(
  "click",
  () => {
    try {
      if (voiceNotes.isRecording()) {
        throw new Error(
          "Stop the voice note first."
        );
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
  }
);

/* VOICE NOTES */

let resumeVoiceAfterNote = false;

// Recognition pauses while a note records, so commands are not captured in it.
async function startVoiceNoteCapture() {
  const resume = voice.enabled;
  voice.stop();
  voiceStarted = false;

  try {
    await voiceNotes.start();
  } catch (error) {
    if (resume) {
      voice.start();
      voiceStarted = true;
    }
    throw error;
  }

  resumeVoiceAfterNote = resume;
  message("Recording voice note. Tap Stop Voice Note to save.");
}

registerActions({ startVoiceNote: startVoiceNoteCapture }, "voice-notes");

$("startVoiceNoteBtn")?.addEventListener(
  "click",
  () => {
    startVoiceNoteCapture().catch(report);
  }
);

$("stopVoiceNoteBtn")?.addEventListener(
  "click",
  () => {
    voiceNotes.stop().then(() => {
      if (!resumeVoiceAfterNote) return;
      resumeVoiceAfterNote = false;
      voice.start();
      voiceStarted = true;
      updateStatus();
    }).catch(report);
  }
);

/* CAMERA QUICK CONTROLS */

$("flashBtn")?.addEventListener(
  "click",
  () => {
    dispatchAction({
      action: "setTorch",
      enabledValue: !camera.torchEnabled
    }, context).catch(report);
  }
);

$("switchCameraBtn")?.addEventListener(
  "click",
  () => {
    dispatchAction({
      action: "switchCamera"
    }, context)
      .then(() => {
        if (menu) {
          menu.refresh();
        }
      })
      .catch(report);
  }
);

$("audioBtn")?.addEventListener(
  "click",
  () => {
    dispatchAction({
      action: "setAudio",
      enabledValue: !camera.audioEnabled
    }, context).catch(report);
  }
);

/* SPLASH SETTING */

$("splashSetting")?.addEventListener(
  "change",
  event => {
    setSplashEnabled(
      event.target.checked
    );

    message(
      event.target.checked
        ? "Splash screen enabled"
        : "Splash screen disabled"
    );
  }
);

/* CATEGORY CREATION */

$("addCategoryBtn")?.addEventListener(
  "click",
  () => {
    try {
      const input = $("newCategoryInput");

      if (!input) {
        return;
      }

      const name = input.value.trim();

      addCategory(name);

      settings = updateSettings("metadata", {
        category: name
      });

      input.value = "";

      if (menu) {
        menu.refresh();
      }

    } catch (error) {
      report(error);
    }
  }
);

/* COMMAND SETTINGS */

function renderCommandSettings() {
  const editor = $("commandEditor");
  editor.replaceChildren();
  const groups = new Map();
  for (const command of commands) {
    const category = command.module || "other";
    if (!groups.has(category)) {
      const group = document.createElement("details");
      const title = document.createElement("summary");
      title.textContent = category.replace(/[-_]/g, " ");
      group.append(title);
      groups.set(category, group);
      editor.append(group);
    }
    const label = document.createElement("label");
    label.className = "command-setting";
    const title = document.createElement("span");
    title.textContent = command.id.replace(/[-_]/g, " ");
    const enabled = document.createElement("input");
    enabled.type = "checkbox";
    enabled.checked = command.enabled !== false;
    enabled.setAttribute("aria-label", `Enable ${command.id}`);
    enabled.addEventListener("change", () => { command.enabled = enabled.checked; });
    const phrases = document.createElement("input");
    phrases.type = "text";
    phrases.value = command.phrases.join("; ");
    phrases.setAttribute("aria-label", `Phrases for ${command.id}`);
    phrases.addEventListener("input", () => {
      command.phrases = phrases.value.split(";").map(value => value.trim()).filter(Boolean);
    });
    label.append(title, enabled, phrases);
    groups.get(category).append(label);
  }
}

renderCommandSettings();

$("saveCommandsBtn")?.addEventListener(
  "click",
  () => {
    try {
      if (commands.some(command => command.enabled !== false && !command.phrases.length)) {
        throw new Error("Every enabled command needs at least one phrase.");
      }
      commands = saveCommands(commands);

      voice.setCommands(commands);
      renderCommandSettings();
      $("commandSettingsStatus").textContent = "Commands saved.";

      message("Commands saved");

    } catch (error) {
      $("commandSettingsStatus").textContent = error.message;
      report(error);
    }
  }
);

$("resetCommandsBtn")?.addEventListener(
  "click",
  () => {
    try {
      commands = resetCommands();

      voice.setCommands(commands);
      renderCommandSettings();
      $("commandSettingsStatus").textContent = "Default commands restored.";

      message("Commands reset");

    } catch (error) {
      $("commandSettingsStatus").textContent = error.message;
      report(error);
    }
  }
);

/* SPLASH */

const splash = new GoSplash({
  onEnter: async () => {
    await requestCameraAndMicrophone();
    updateStatus();
  }
});

/* STARTUP */

async function initialize() {
  camera.audioEnabled = true;

  initializeMenu();

  if ($("splashSetting")) {
    $("splashSetting").checked =
      isSplashEnabled();
  }

  if ($("audioSetting")) {
    $("audioSetting").checked = true;
  }

  settings = getSettings();

  setControls(false);
  ghost.idle();

  try {
    await splash.start();

    if (menu) {
      menu.refresh();
    }

    startVoiceCommands();

  } catch (error) {
    report(error);
  }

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

/* START APPLICATION */

initialize().catch(report);
