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
import { FILTER_PRESETS } from "./filters.js";
import { goStorage } from "../../js/modules/storage.js";

const $ = id => document.getElementById(id);

const elements = {
  importBtn: $("importBtn"),
  emptyImportBtn: $("emptyImportBtn"),
  mediaInput: $("mediaInput"),
  galleryBtn: $("galleryBtn"),
  galleryPicker: $("galleryPicker"),
  gallerySelect: $("gallerySelect"),
  openGalleryMedia: $("openGalleryMedia"),
  closeGallery: $("closeGallery"),
  voiceBtn: $("voiceBtn"),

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
let galleryItems = [];
let mediaGeneration = 0;
let metadataHandler = null;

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
  tools.selectTool("select");
}

function showVideoWorkspace() {
  elements.emptyState.hidden = true;
  elements.photoCanvas.hidden = true;
  elements.videoPreview.hidden = false;
  elements.timelinePanel.hidden = false;

  elements.mediaTypeLabel.textContent = "Video preview (editing and export unavailable)";
  elements.exportBtn.disabled = true;

  tools.refresh();
  tools.selectTool("select");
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
      slider.value = String(editor.getState().adjustments[name]);

      slider.addEventListener("change", () => {
        try { editor.setAdjustment(name, Number(slider.value)); }
        catch (error) { report(error); }
      });

      label.append(slider);
      panel.append(label);
    }
  } else if (tool.id === "rotate" && currentMediaType === "photo") {
    for (const direction of ["left", "right"]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `Rotate ${direction}`;
      button.addEventListener("click", () => {
        dispatcher.dispatch({ action: "rotatePhoto", direction }).catch(report);
      });
      panel.append(button);
    }
  } else if (tool.id === "filters" && currentMediaType === "photo") {
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Photo filter");
    for (const [id, preset] of Object.entries(FILTER_PRESETS)) {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = preset.label;
      select.append(option);
    }
    select.value = Object.keys(FILTER_PRESETS).find(id =>
      FILTER_PRESETS[id].filter === editor.getState().filter
    ) || "original";
    select.addEventListener("change", () => {
      try { editor.setFilter(FILTER_PRESETS[select.value].filter); }
      catch (error) { report(error); }
    });
    panel.append(select);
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
    const row = document.createElement("button");
    row.type = "button";
    row.className = "studio-layer";
    row.textContent = layer.name;
    row.setAttribute("aria-pressed", String(editor.layers.getActiveLayer()?.id === layer.id));
    row.addEventListener("click", () => {
      editor.layers.selectLayer(layer.id);
      refreshLayers();
    });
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

async function importMedia(file, options = {}) {
  if (!file) return false;
  if (currentMediaType && !window.confirm(
    "Opening another item will replace your current edits. Continue?"
  )) return false;

  const generation = ++mediaGeneration;
  if (metadataHandler) {
    elements.videoPreview.removeEventListener("loadedmetadata", metadataHandler);
    metadataHandler = null;
  }

  if (file.type.startsWith("image/")) {
    const loaded = await editor.loadPhoto(file, options);
    if (!loaded || generation !== mediaGeneration) return;

    currentMediaType = "photo";
    clips.clear();
    timeline.reset();

    showPhotoWorkspace();
    refreshLayers();

  } else if (file.type.startsWith("video/")) {
    metadataHandler = () => {
      metadataHandler = null;
      if (generation === mediaGeneration && Number.isFinite(elements.videoPreview.duration) &&
          elements.videoPreview.duration > 0) {
        clips.clear();
        clips.addClip({
          sourceId: "video-source",
          name: file.name,
          start: 0,
          end: elements.videoPreview.duration
        });
      }
    };
    elements.videoPreview.addEventListener("loadedmetadata", metadataHandler, { once: true });
    editor.loadVideo(file, options);
    currentMediaType = "video";
    clips.clear();
    timeline.reset();
    showVideoWorkspace();
    refreshLayers();

  } else {
    throw new Error("Unsupported media file.");
  }

  setStatus(`Loaded: ${file.name}`);
  return true;
}

async function refreshGallery() {
  galleryItems = (await goStorage.getAll()).filter(item =>
    ["photo", "video"].includes(item.type) && item.blob instanceof Blob
  );
  elements.gallerySelect.replaceChildren();
  for (const item of galleryItems) {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = `${item.name || "Untitled"} (${item.type})`;
    elements.gallerySelect.append(option);
  }
  elements.openGalleryMedia.disabled = !galleryItems.length;
  if (!galleryItems.length) setStatus("No saved photos or videos in Go Camera.");
}

async function openGalleryItem(id) {
  const item = await goStorage.get(id);
  if (!item || !(item.blob instanceof Blob) || !["photo", "video"].includes(item.type)) {
    throw new Error("The selected gallery item is unavailable.");
  }
  const type = item.blob.type || (item.type === "photo" ? "image/jpeg" : "video/webm");
  const file = new File([item.blob], item.name || `go-camera-${item.type}`, { type });
  return importMedia(file, { galleryMediaId: item.id });
}

elements.galleryBtn.addEventListener("click", () => {
  elements.galleryPicker.hidden = false;
  refreshGallery().catch(report);
});
elements.closeGallery.addEventListener("click", () => { elements.galleryPicker.hidden = true; });
elements.openGalleryMedia.addEventListener("click", () => {
  openGalleryItem(elements.gallerySelect.value).catch(report);
});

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
    onStateChange: listening => {
      elements.voiceBtn.textContent = listening ? "Stop Voice" : "Start Voice";
      elements.voiceBtn.setAttribute("aria-pressed", String(listening));
    },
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
  elements.voiceBtn.disabled = !voice.isSupported();
  if (!voice.isSupported()) {
    elements.voiceBtn.title = "Speech recognition is not supported by this browser.";
  }
}

elements.voiceBtn.addEventListener("click", () => {
  try {
    if (voice.isEnabled()) voice.stop();
    else voice.start();
  } catch (error) { report(error); }
});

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

  let voiceError = null;
  try {
    await initializeVoice();
  } catch (error) {
    report(error);
    voiceError = error;
  }

  const handoffText = sessionStorage.getItem("go-time-studio-media");
  if (handoffText) {
    const handoff = JSON.parse(handoffText);
    if (!Array.isArray(handoff.ids) || !handoff.ids.length) {
      throw new Error("Invalid Go Camera gallery selection.");
    }
    await refreshGallery();
    const opened = await openGalleryItem(handoff.ids[0]);
    if (opened) sessionStorage.removeItem("go-time-studio-media");
    if (handoff.ids.length > 1) {
      elements.galleryPicker.hidden = false;
      setStatus("Opened the first item. Use the gallery to open another; the editor handles one item at a time.");
    }
  } else {
    setStatus(voiceError
      ? `Voice setup failed: ${voiceError.message}`
      : voice.isSupported() ? "Go Time Studio ready." : "Ready. Voice recognition is unavailable in this browser.");
  }
}

initialize().catch(report);
