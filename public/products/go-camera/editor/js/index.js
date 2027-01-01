/**
 * GO TIME STUDIO - MAIN CONNECTOR
 * Go Time Software
 *
 * Unified photo and video editing workspace.
 * JSON-driven voice and action routing.
 */

import { createStudioEditor } from "./editor.js";
import { createStudioTools } from "./tools.js";
import { createStudioPanels } from "./panels.js";
import { createGalleryPicker } from "./gallery-picker.js";
import { createStudioDispatcher } from "./actions/dispatcher.js";
import { loadStudioActionRegistry } from "./actions/registry.js";
import { createStudioVoice } from "./voice.js";
import { createCommandBook } from "../../js/modules/command-book.js";
import { initializeAppearance } from "../../js/modules/appearance.js";
import { toggleFullscreen } from "../../js/modules/fullscreen.js";
import { localizedCommands, populateLanguageSelect } from "../../js/modules/languages.js";
import { getSettings, updateSettings } from "../../js/modules/settings.js";
import { shouldResumeVoice, setVoicePreference } from "./voice-preferences.js";
import { createVoiceActionBridge } from "./actions/voice-actions.js";
import { createAudioEngine } from "./audio.js";
import { goStorage } from "../../js/modules/storage.js";

const $ = id => document.getElementById(id);
initializeAppearance();

const elements = Object.fromEntries([
  "importBtn", "emptyImportBtn", "mediaInput", "galleryBtn", "galleryPicker",
  "galleryGrid", "galleryFilter", "galleryPlayer", "closeGallery", "voiceBtn",
  "emptyState", "photoCanvas", "videoPreview", "transport", "playBtn",
  "seekSlider", "timeLabel", "mediaTypeLabel", "studioStatus", "timelinePanel",
  "timelineTracks", "timelineDuration", "layersSection", "layersPanel",
  "propertiesPanel", "toolList", "undoBtn", "redoBtn", "exportBtn"
].map(id => [id, $(id)]));

const canvas = elements.photoCanvas;
const video = elements.videoPreview;

let voice = null;
let voiceBridge = null;
let commandBook = null;
let mediaGeneration = 0;
let timelineZoom = 1;
let playhead = null;
let drag = null;

function setStatus(text) {
  elements.studioStatus.textContent = text;
}

function report(error) {
  console.error("[Go Time Studio]", error);
  setStatus(error?.message || String(error));
}
$("fullscreenBtn").addEventListener("click", () => toggleFullscreen().catch(report));

/* EDITOR */

const editor = createStudioEditor({
  canvas,
  video,
  onStatus: setStatus,
  onHistoryChange: state => {
    elements.undoBtn.disabled = !state.canUndo;
    elements.redoBtn.disabled = !state.canRedo;
  },
  onChange: handleChange,
  onPlayback: updatePlayback
});

const audio = createAudioEngine({ video });

const tools = createStudioTools({
  container: elements.toolList,
  propertiesPanel: elements.propertiesPanel,
  getMediaType: () => editor.getMediaType(),
  onSelect: tool => {
    if (tool.id !== "crop") editor.cancelCrop();
    else if (editor.getMediaType() && !editor.getCropDraft()) editor.startCrop();
    panels.render(tool);
  }
});

const panels = createStudioPanels({
  panel: elements.propertiesPanel,
  editor,
  audio,
  video,
  report
});

const picker = createGalleryPicker({
  root: elements.galleryPicker,
  grid: elements.galleryGrid,
  filterSelect: elements.galleryFilter,
  closeButton: elements.closeGallery,
  player: elements.galleryPlayer,
  storage: goStorage,
  onOpen: openGalleryItem,
  onStatus: setStatus,
  onError: report
});

function activeTool() {
  return tools.getAvailableTools().find(tool => tool.id === tools.getActiveTool());
}

function handleChange() {
  if (tools.getActiveTool() === "crop" && !editor.getCropDraft()) {
    tools.selectTool("select");
  } else if (!panels.isQuiet()) {
    panels.render(activeTool());
  }

  refreshLayers();
  refreshTimeline();
  refreshQuickBar();
}

function refreshQuickBar() {
  const empty = !editor.getMediaType();
  for (const button of $("quickBar").querySelectorAll("button")) button.disabled = empty;
  $("compareBtn").setAttribute("aria-pressed", String(editor.isComparing()));
}

/* WORKSPACE */

function showWorkspace() {
  const type = editor.getMediaType();

  elements.emptyState.hidden = Boolean(type);
  canvas.hidden = !type;
  elements.transport.hidden = type !== "video";
  elements.timelinePanel.hidden = type !== "video";
  elements.layersSection.hidden = type === "video";
  elements.exportBtn.disabled = !type;
  elements.mediaTypeLabel.textContent = type
    ? type === "photo" ? "Photo Editing" : "Video Editing"
    : "No media loaded";

  tools.refresh();
  tools.selectTool("select");
  refreshLayers();
  refreshTimeline();
  refreshQuickBar();
  updatePlayback();
}

function changeLayers(change) {
  try {
    change();
    editor.commit();
  } catch (error) { report(error); }
  refreshLayers();
}

function layerControls(layer) {
  const controls = document.createElement("div");
  controls.className = "layer-controls";

  const button = (label, action) => {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = label;
    control.setAttribute("aria-label", `${label} ${layer.name}`);
    control.addEventListener("click", () => changeLayers(action));
    controls.append(control);
  };
  button(layer.visible ? "Hide" : "Show",
    () => editor.layers.updateLayer(layer.id, { visible: !layer.visible }));
  button("Duplicate",
    () => editor.layers.addLayer({ ...layer, name: `${layer.name} copy` }));
  button("Delete", () => editor.layers.removeLayer(layer.id));

  const opacity = document.createElement("input");
  opacity.type = "range";
  opacity.min = "0";
  opacity.max = "100";
  opacity.value = String(Math.round(layer.opacity * 100));
  opacity.setAttribute("aria-label", `${layer.name} opacity`);
  opacity.addEventListener("change", () => changeLayers(
    () => editor.layers.updateLayer(layer.id, { opacity: opacity.value / 100 })));
  controls.append(opacity);

  return controls;
}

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
    row.textContent = layer.visible ? layer.name : `${layer.name} (hidden)`;
    row.setAttribute("aria-pressed", String(editor.layers.getActiveLayer()?.id === layer.id));
    row.addEventListener("click", () => {
      editor.layers.selectLayer(layer.id);
      refreshLayers();
    });
    elements.layersPanel.append(row, layerControls(layer));
  }
}

/* TRANSPORT AND TIMELINE */

function formatTime(seconds) {
  const safe = Number.isFinite(seconds) ? seconds : 0;
  const minutes = String(Math.floor(safe / 60)).padStart(2, "0");
  return `${minutes}:${(safe % 60).toFixed(1).padStart(4, "0")}`;
}

function refreshTimeline() {
  elements.timelineTracks.replaceChildren();
  playhead = null;
  if (editor.getMediaType() !== "video") return;

  const duration = editor.getDuration();
  const track = document.createElement("div");
  track.className = "timeline-track";
  track.style.width = `${timelineZoom * 100}%`;

  editor.getSegments().forEach((segment, index) => {
    const block = document.createElement("div");
    block.className = "timeline-segment";
    block.style.left = `${segment.start / duration * 100}%`;
    block.style.width = `${(segment.end - segment.start) / duration * 100}%`;
    block.textContent = `${index + 1}`;
    block.title = `Clip ${index + 1}: ${formatTime(segment.start)} – ${formatTime(segment.end)}`;
    track.append(block);
  });

  playhead = document.createElement("div");
  playhead.className = "timeline-playhead";
  track.append(playhead);

  track.addEventListener("click", event => {
    const rect = track.getBoundingClientRect();
    try { editor.seek((event.clientX - rect.left) / rect.width * duration); }
    catch (error) { report(error); }
  });

  elements.timelineTracks.append(track);
  updatePlayback();
}

function updatePlayback() {
  if (editor.getMediaType() !== "video") return;

  const duration = editor.getDuration();
  const time = video.currentTime;
  const label = `${formatTime(time)} / ${formatTime(duration)}`;

  elements.playBtn.textContent = video.paused ? "▶ Play" : "❚❚ Pause";
  elements.seekSlider.max = String(duration);
  elements.seekSlider.value = String(time);
  elements.timeLabel.textContent = label;
  elements.timelineDuration.textContent = `${editor.getSegments().length} clip(s) · ${label}`;
  if (playhead) playhead.style.left = `${time / duration * 100}%`;
}

function zoomTimeline(direction) {
  const step = /out|smaller|less/.test(direction) ? 0.5 : 2;
  timelineZoom = Math.max(1, Math.min(8, timelineZoom * step));
  refreshTimeline();
  return timelineZoom;
}

elements.playBtn.addEventListener("click", () => {
  Promise.resolve()
    .then(() => video.paused ? editor.play() : editor.pause())
    .catch(report);
});

elements.seekSlider.addEventListener("input", () => {
  try { editor.seek(Number(elements.seekSlider.value)); }
  catch (error) { report(error); }
});

/* DRAGGING CROP AND TEXT ON THE CANVAS */

/** Pointer position in canvas pixels, allowing for object-fit letterboxing. */
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / canvas.width, rect.height / canvas.height);

  return {
    x: (event.clientX - rect.left - (rect.width - canvas.width * scale) / 2) / scale,
    y: (event.clientY - rect.top - (rect.height - canvas.height * scale) / 2) / scale,
    scale
  };
}

canvas.addEventListener("pointerdown", event => {
  if (!editor.getMediaType() || editor.isExporting()) return;

  const point = canvasPoint(event);
  const crop = editor.getCropDraft();

  if (crop) {
    const reach = 28 / point.scale;
    const near = (x, y) => Math.hypot(point.x - x * canvas.width, point.y - y * canvas.height) < reach;
    const corner = [
      ["nw", crop.x, crop.y],
      ["ne", crop.x + crop.w, crop.y],
      ["sw", crop.x, crop.y + crop.h],
      ["se", crop.x + crop.w, crop.y + crop.h]
    ].find(([, x, y]) => near(x, y));

    drag = { crop, mode: corner?.[0] ?? "move", start: point };
  } else {
    const item = editor.textAt(point.x, point.y);
    if (!item) return;

    editor.selectText(item.id);
    tools.selectTool("text");
    drag = { item, start: point, moved: false };
  }

  canvas.setPointerCapture(event.pointerId);
  event.preventDefault();
});

canvas.addEventListener("pointermove", event => {
  if (!drag) return;

  const point = canvasPoint(event);
  const dx = (point.x - drag.start.x) / canvas.width;
  const dy = (point.y - drag.start.y) / canvas.height;

  if (drag.crop) {
    editor.dragCrop(drag.crop, drag.mode, dx, dy);
    return;
  }

  drag.moved = true;
  editor.updateText({
    x: Math.max(0, Math.min(1, drag.item.x + dx)),
    y: Math.max(0, Math.min(1, drag.item.y + dy))
  }, { preview: true });
});

function endDrag() {
  if (drag?.moved) editor.commit();
  drag = null;
}

canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

/* IMPORT */

async function importMedia(file) {
  if (!file) return false;
  if (editor.isExporting()) throw new Error("Wait for the export to finish.");
  if (editor.history.canUndo() && !window.confirm(
    "Opening another item will replace your current edits. Continue?"
  )) return false;

  const type = file.type.split("/")[0];
  if (type !== "image" && type !== "video") throw new Error("Unsupported media file.");

  const generation = ++mediaGeneration;
  setStatus(`Loading ${file.name}…`);

  try {
    const loaded = type === "image"
      ? await editor.loadPhoto(file)
      : await editor.loadVideo(file);
    if (!loaded || generation !== mediaGeneration) return false;
  } catch (error) {
    if (generation === mediaGeneration) showWorkspace();
    throw error;
  }

  timelineZoom = 1;
  showWorkspace();
  setStatus(`Loaded: ${file.name}`);
  return true;
}

async function openGalleryItem(item) {
  const type = item.blob.type || (item.type === "photo" ? "image/jpeg" : "video/webm");
  return importMedia(new File([item.blob], item.name || `go-camera-${item.type}`, { type }));
}

elements.galleryBtn.addEventListener("click", () => {
  picker.open().catch(report);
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

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function takeSnapshot() {
  const blob = await editor.snapshot();
  download(blob, `go-time-snapshot-${Date.now()}.png`);
  setStatus("Snapshot saved.");
  return blob;
}

/* EXPORT */

async function exportCurrentMedia() {
  const type = editor.getMediaType();
  if (!type) throw new Error("Open a photo or video first.");

  elements.exportBtn.disabled = true;

  try {
    const blob = type === "photo" ? await editor.exportPhoto() : await editor.exportVideo();
    const extension = type === "photo" ? "png" : blob.type.includes("mp4") ? "mp4" : "webm";
    download(blob, `go-time-${type}.${extension}`);
    setStatus(`${type === "photo" ? "Photo" : "Video"} exported.`);
    return blob;
  } finally {
    elements.exportBtn.disabled = !editor.getMediaType();
    render();
  }
}

function render() {
  editor.render();
  updatePlayback();
}

elements.exportBtn.addEventListener("click", () => {
  exportCurrentMedia().catch(report);
});

/* DISPATCHER */

const dispatcher = createStudioDispatcher({
  editor,
  tools,
  picker,
  video,
  timeline: { zoom: zoomTimeline },
  audio,
  refreshLayers,
  exportCurrentMedia,
  takeSnapshot,
  openCommandBook: () => commandBook?.open(),
  confirmLeave: () => !editor.history.canUndo() ||
    window.confirm("Leave the editor? Unexported edits will be lost."),
  toolsPanel: document.querySelector(".studio-toolbar"),
  layersPanel: document.querySelector(".studio-properties"),
  timelinePanel: elements.timelinePanel,
  onError: report
});

/* QUICK ACTIONS AND KEYBOARD */

function runAction(action) {
  dispatcher.dispatch(action).catch(report);
}

$("autoEnhanceBtn").addEventListener("click", () => {
  try { editor.autoEnhance(); }
  catch (error) { report(error); }
});
$("compareBtn").addEventListener("click", () => {
  try {
    editor.setCompare(!editor.isComparing());
    refreshQuickBar();
  } catch (error) { report(error); }
});
$("resetAllBtn").addEventListener("click", () => {
  try { editor.resetAll(); }
  catch (error) { report(error); }
});
$("snapshotBtn").addEventListener("click", () => takeSnapshot().catch(report));

document.addEventListener("keydown", event => {
  if (!editor.getMediaType() || editor.isExporting() || !elements.galleryPicker.hidden) return;
  if (event.target.closest?.("input, select, textarea, dialog")) return;

  const key = event.key.toLowerCase();
  let action = null;

  if (event.ctrlKey || event.metaKey) {
    if (key === "z") action = event.shiftKey ? "redo" : "undo";
    else if (key === "y") action = "redo";
  } else if (!event.altKey) {
    if (key === " " && editor.getMediaType() === "video") {
      // A focused button already handles Space itself.
      if (event.target.closest?.("button")) return;
      event.preventDefault();
      elements.playBtn.click();
    } else if (key === "s" && editor.getMediaType() === "video") {
      try { editor.splitAt(); } catch (error) { report(error); }
    } else if (key === "delete" || key === "backspace") action = "deleteSelection";
    else if (key === "c") tools.selectTool("crop");
    else if (key === "t") tools.selectTool("text");
    else if (key === "enter" && editor.getCropDraft() && !event.target.closest?.("button")) {
      editor.applyCrop();
    } else if (key === "escape") tools.selectTool("select");
  }

  if (action) {
    event.preventDefault();
    runAction(action);
  }
});

/* UNDO / REDO */

elements.undoBtn.addEventListener("click", () => {
  runAction("undo");
});

elements.redoBtn.addEventListener("click", () => {
  runAction("redo");
});

/* JSON AND VOICE */

async function initializeVoice() {
  const registry = await loadStudioActionRegistry();
  dispatcher.setRegistry(registry);

  voiceBridge = createVoiceActionBridge({
    dispatcher,
    registry,
    onStatus: setStatus,
    onError: report
  });

  voice = createStudioVoice({
    language: getSettings().voice.language,
    onCommand: command => voiceBridge.execute(command),
    onStatus: setStatus,
    onStateChange: listening => {
      elements.voiceBtn.textContent = listening ? "Stop Voice" : "Start Voice";
      elements.voiceBtn.setAttribute("aria-pressed", String(listening));
    },
    onTranscript: transcript =>
      console.info("[Go Time Studio] Heard:", transcript),
    onError: report
  });

  await voice.initialize();
  const languageSelect = $("voiceLanguage");
  populateLanguageSelect(languageSelect, getSettings().voice.language);
  languageSelect.addEventListener("change", () => {
    try {
      updateSettings("voice", { language: languageSelect.value });
      voice.setLanguage(languageSelect.value);
      setStatus("Speech language changed. Basic translated phrases appear in the command book.");
    } catch (error) { report(error); }
  });
  commandBook = createCommandBook(() => {
    const groups = new Map();
    for (const command of localizedCommands(getSettings().voice.language, "studio")) {
      groups.set(command.id, command);
    }
    for (const command of voice.getCommands()) {
      const definition = registry.getAction(command.action);
      if (!definition || !dispatcher.hasAction(definition.handler)) continue;
      const key = `${command.module}:${command.id}`;
      if (!groups.has(key)) groups.set(key, { module: command.module, action: command.action, phrases: [] });
      groups.get(key).phrases.push(command.phrase);
    }
    return [...groups.values()];
  }, { scope: "studio" });
  if (!voice.isSupported()) {
    elements.voiceBtn.title = "Speech recognition is not supported by this browser.";
    return;
  }
  try {
    if (await shouldResumeVoice()) voice.start();
  } finally {
    elements.voiceBtn.disabled = false;
  }
}

elements.voiceBtn.addEventListener("click", () => {
  try {
    if (voice.isEnabled()) voice.stop();
    else voice.start();
    setVoicePreference(voice.isEnabled());
  } catch (error) { report(error); }
});

/* CLEANUP */

window.addEventListener("pagehide", () => {
  voice?.stop();
  picker.destroy();
  audio.destroy();
  editor.destroy();
});

/* STARTUP */

async function initialize() {
  showWorkspace();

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
    const item = await goStorage.get(handoff.ids[0]);
    if (!item?.blob) throw new Error("The selected gallery item is unavailable.");

    if (await openGalleryItem(item)) sessionStorage.removeItem("go-time-studio-media");
    if (handoff.ids.length > 1) {
      await picker.open();
      setStatus("Opened the first item. Say “view” and a number to open another.");
    }
  } else {
    setStatus(voiceError
      ? `Voice setup failed: ${voiceError.message}`
      : voice.isEnabled() ? "Go Time Studio ready. Voice commands listening."
        : voice.isSupported() ? "Go Time Studio ready. Use Start Voice to enable commands."
          : "Ready. Voice recognition is unavailable in this browser.");
  }
}

initialize().catch(report);
