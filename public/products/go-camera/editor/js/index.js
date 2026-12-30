/**
 * GO TIME STUDIO - MAIN CONNECTOR
 * Go Time Software
 *
 * Unified photo and video editing workspace.
 * JSON-driven voice and action routing.
 */

import { createStudioEditor } from "./editor.js";
import { createStudioTools } from "./tools.js";
import { createStudioDispatcher } from "./actions/dispatcher.js";
import { loadStudioActionRegistry } from "./actions/registry.js";
import { createStudioVoice } from "./voice.js";
import { createVoiceActionBridge } from "./actions/voice-actions.js";

import { createVideoPreview } from "./preview.js";
import { createTimelineEngine } from "./timeline.js";
import { createClipEngine } from "./clips.js";
import { createAudioEngine } from "./audio.js";

const $ = id => document.getElementById(id);

const elements = {
  importBtn: $("importBtn"),
  emptyImportBtn: $("emptyImportBtn"),
  mediaInput: $("mediaInput"),

  emptyState: $("emptyState"),
  photoCanvas: $("photoCanvas"),
  videoPreview: $("videoPreview"),

  mediaTypeLabel: $("mediaTypeLabel"),
  studioStatus: $("studioStatus"),

  timelinePanel: $("timelinePanel"),
  timelineTracks: $("timelineTracks"),
  timelineDuration: $("timelineDuration"),

  layersPanel: $("layersPanel"),
  propertiesPanel: $("propertiesPanel"),
  toolList: $("toolList"),

  undoBtn: $("undoBtn"),
  redoBtn: $("redoBtn"),
  exportBtn: $("exportBtn")
};

let currentMediaType = null;
let voice = null;
let voiceBridge = null;
let actionRegistry = null;

function setStatus(text) {
  elements.studioStatus.textContent = text;
}

function report(error) {
  console.error("[Go Time Studio]", error);
  setStatus(error?.message || String(error));
}

/* EDITOR */

const editor = createStudioEditor({
  canvas: elements.photoCanvas,
  video: elements.videoPreview,
  onStatus: setStatus,
  onHistoryChange: state => {
    elements.undoBtn.disabled = !state.canUndo;
    elements.redoBtn.disabled = !state.canRedo;
  }
});

/* VIDEO ENGINES */

const timeline = createTimelineEngine();

const clips = createClipEngine({
  onChange: refreshTimeline
});

const preview = createVideoPreview({
  video: elements.videoPreview,
  onStatus: setStatus,
  onTimeChange: ({ currentTime, duration }) => {
    timeline.setDuration(duration);
    timeline.seek(currentTime);
    updateTimelineLabel(currentTime, duration);
  }
});

const audio = createAudioEngine({
  video: elements.videoPreview
});

/* TOOL MANAGER */

const tools = createStudioTools({
  container: elements.toolList,
  propertiesPanel: elements.propertiesPanel,
  getMediaType: () => currentMediaType,
  onSelect: showToolProperties
});

/* UI */

function showEmptyState() {
  elements.emptyState.hidden = false;
  elements.photoCanvas.hidden = true;
  elements.videoPreview.hidden = true;
  elements.timelinePanel.hidden = true;

  elements.mediaTypeLabel.textContent = "No media loaded";
  elements.exportBtn.disabled = true;

  tools.refresh();
}

function showPhotoWorkspace() {
  elements.emptyState.hidden = true;
  elements.photoCanvas.hidden = false;
  elements.videoPreview.hidden = true;
  elements.timelinePanel.hidden = true;

  elements.mediaTypeLabel.textContent = "Photo Editing";
  elements.exportBtn.disabled = false;

  tools.refresh();
}

function showVideoWorkspace() {
  elements.emptyState.hidden = true;
  elements.photoCanvas.hidden = true;
  elements.videoPreview.hidden = false;
  elements.timelinePanel.hidden = false;

  elements.mediaTypeLabel.textContent = "Video Editing";
  elements.exportBtn.disabled = true;

  tools.refresh();
}

/* PROPERTIES */

function showToolProperties(tool) {
  const panel = elements.propertiesPanel;
  panel.replaceChildren();

  const heading = document.createElement("h3");
  heading.textContent = tool.label;
  panel.append(heading);

  if (tool.id === "adjust" && currentMediaType === "photo") {
    for (const name of ["brightness", "contrast", "saturation"]) {
      const label = document.createElement("label");
      label.textContent = name;

      const slider = document.createElement("input");
      slider.type = "range";
      slider.min = "0";
      slider.max = "200";
      slider.value = "100";

      slider.addEventListener("change", () => {
        editor.setAdjustment(name, Number(slider.value));
      });

      label.append(slider);
      panel.append(label);
    }
  } else if (tool.id === "audio" && currentMediaType === "video") {
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = "100";
    slider.value = "100";

    slider.addEventListener("input", () => {
      audio.setVolume(Number(slider.value));
    });

    panel.append(slider);
  } else {
    const text = document.createElement("p");
    text.textContent = "Select an available editing operation.";
    panel.append(text);
  }
}

/* LAYERS */

function refreshLayers() {
  elements.layersPanel.replaceChildren();

  const items = editor.layers.getLayers();

  if (!items.length) {
    elements.layersPanel.textContent = "No layers yet.";
    return;
  }

  for (const layer of items) {
    const row = document.createElement("div");
    row.className = "studio-layer";
    row.textContent = layer.name;
    elements.layersPanel.append(row);
  }
}

/* TIMELINE */

function formatTime(seconds) {
  const safe = Number.isFinite(seconds)
    ? Math.floor(seconds)
    : 0;

  return (
    String(Math.floor(safe / 60)).padStart(2, "0") +
    ":" +
    String(safe % 60).padStart(2, "0")
  );
}

function updateTimelineLabel(current, duration) {
  elements.timelineDuration.textContent =
    `${formatTime(current)} / ${formatTime(duration)}`;
}

function refreshTimeline() {
  elements.timelineTracks.replaceChildren();

  for (const clip of clips.getClips()) {
    const row = document.createElement("div");
    row.className = "studio-clip";
    row.textContent =
      `${clip.name} (${formatTime(clip.start)} - ${formatTime(clip.end)})`;

    row.addEventListener("click", () => {
      clips.selectClip(clip.id);
    });

    elements.timelineTracks.append(row);
  }
}

/* IMPORT */

async function importMedia(file) {
  if (!file) return;

  if (file.type.startsWith("image/")) {
    await editor.loadPhoto(file);

    currentMediaType = "photo";
    clips.clear();
    timeline.reset();

    showPhotoWorkspace();
    refreshLayers();

  } else if (file.type.startsWith("video/")) {
    editor.loadVideo(file);

    currentMediaType = "video";
    clips.clear();

    showVideoWorkspace();
    refreshLayers();

    elements.videoPreview.addEventListener(
      "loadedmetadata",
      () => {
        clips.clear();

        clips.addClip({
          sourceId: "video-source",
          name: file.name,
          start: 0,
          end: elements.videoPreview.duration
        });
      },
      { once: true }
    );

  } else {
    throw new Error("Unsupported media file.");
  }

  setStatus(`Loaded: ${file.name}`);
}

function openFilePicker() {
  elements.mediaInput.click();
}

elements.importBtn.addEventListener("click", openFilePicker);
elements.emptyImportBtn.addEventListener("click", openFilePicker);

elements.mediaInput.addEventListener("change", event => {
  const file = event.target.files?.[0];

  importMedia(file).catch(report);

  event.target.value = "";
});

/* EXPORT */

async function exportCurrentMedia() {
  if (currentMediaType !== "photo") {
    throw new Error(
      "Video compositor and export are not connected yet."
    );
  }

  const blob = await editor.exportPhoto();
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = "go-time-photo.png";

  document.body.append(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 60000);

  setStatus("Photo exported.");
}

elements.exportBtn.addEventListener("click", () => {
  exportCurrentMedia().catch(report);
});

/* UNDO / REDO */

elements.undoBtn.addEventListener("click", () => {
  dispatcher.dispatch("undo")
    .then(refreshLayers)
    .catch(report);
});

elements.redoBtn.addEventListener("click", () => {
  dispatcher.dispatch("redo")
    .then(refreshLayers)
    .catch(report);
});

/* DISPATCHER */

const dispatcher = createStudioDispatcher({
  editor,
  tools,
  video: elements.videoPreview,
  clips,
  timeline,
  audio,
  refreshLayers,
  exportCurrentMedia,
  toolsPanel: document.querySelector(".studio-toolbar"),
  layersPanel: document.querySelector(".studio-properties"),
  timelinePanel: elements.timelinePanel,
  onError: report
});

/* JSON AND VOICE */

async function initializeVoice() {
  actionRegistry = await loadStudioActionRegistry();
  dispatcher.setRegistry(actionRegistry);

  voiceBridge = createVoiceActionBridge({
    dispatcher,
    registry: actionRegistry,
    onStatus: setStatus,
    onError: report
  });

  voice = createStudioVoice({
    onCommand: command => voiceBridge.execute(command),
    onStatus: setStatus,
    onTranscript: transcript =>
      console.info("[Go Time Studio] Heard:", transcript),
    onError: report
  });

  await voice.initialize();

  /*
   * Voice recognition is intentionally not
   * started automatically.
   *
   * A future Voice button will call voice.start().
   */
}

/* CLEANUP */

window.addEventListener("pagehide", () => {
  voice?.stop();
  preview.destroy();
  audio.destroy();
  editor.destroy();
});

/* STARTUP */

async function initialize() {
  showEmptyState();

  try {
    await initializeVoice();
  } catch (error) {
    console.warn(
      "[Go Time Studio] Voice setup unavailable:",
      error
    );
  }

  setStatus("Go Time Studio ready.");
}

initialize().catch(report);
