/**
 * GO TIME STUDIO - EDITOR ENGINE
 * Go Time Software
 *
 * Unified photo and video project controller.
 * Keeps original media resources separate
 * from serializable editing history.
 */

import { createLayerManager } from "./layers.js";
import { createHistoryManager } from "./history.js";

export function createStudioEditor({
  canvas,
  video,
  onStatus = null,
  onHistoryChange = null
} = {}) {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Photo canvas is required.");
  }

  if (!(video instanceof HTMLVideoElement)) {
    throw new Error("Video preview is required.");
  }

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas 2D is unavailable.");
  }

  const layers = createLayerManager();

  const history = createHistoryManager({
    limit: 50,
    onChange: onHistoryChange
  });

  const resources = new Map();

  let mediaType = null;
  let mediaFile = null;
  let mediaURL = null;
  let sourceId = 1;
  let generation = 0;

  let adjustments = {
    brightness: 100,
    contrast: 100,
    saturation: 100
  };

  let filter = "none";

  function status(text) {
    onStatus?.(text);
  }

  function getMediaType() {
    return mediaType;
  }

  function getMediaFile() {
    return mediaFile;
  }

  function getState() {
    return {
      mediaType,
      width: canvas.width,
      height: canvas.height,
      layers: layers.serialize(),
      adjustments: { ...adjustments },
      filter
    };
  }

  function commit() {
    history.commit(getState());
  }

  function releaseResources() {
    for (const resource of resources.values()) {
      resource.close?.();
    }

    resources.clear();
  }

  function releaseVideo() {
    video.pause();
    video.removeAttribute("src");
    video.load();

    if (mediaURL) {
      URL.revokeObjectURL(mediaURL);
      mediaURL = null;
    }
  }

  function resetState() {
    releaseResources();
    releaseVideo();

    layers.clear();
    history.clear();

    mediaType = null;
    mediaFile = null;

    adjustments = {
      brightness: 100,
      contrast: 100,
      saturation: 100
    };

    filter = "none";

    context.clearRect(
      0,
      0,
      canvas.width,
      canvas.height
    );
  }

  function renderLayers() {
    if (mediaType !== "photo") {
      return false;
    }

    context.save();

    try {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
      );

      context.filter = [
        `brightness(${adjustments.brightness}%)`,
        `contrast(${adjustments.contrast}%)`,
        `saturate(${adjustments.saturation}%)`,
        filter
      ].join(" ");

      for (const layer of layers.getLayers()) {
        if (!layer.visible) continue;

        const source = resources.get(layer.sourceId);

        if (!source) continue;

        context.globalAlpha = Math.max(
          0,
          Math.min(1, Number(layer.opacity) || 0)
        );

        context.drawImage(
          source,
          layer.x,
          layer.y,
          layer.width || source.width,
          layer.height || source.height
        );
      }
    } finally {
      context.restore();
    }

    return true;
  }

  async function loadPhoto(file) {
    if (!file?.type?.startsWith("image/")) {
      throw new Error("Select a valid photo.");
    }

    const version = ++generation;
    const bitmap = await createImageBitmap(file);

    if (version !== generation) {
      bitmap.close();
      return false;
    }

    resetState();

    canvas.width = bitmap.width;
    canvas.height = bitmap.height;

    const id = `source-${sourceId++}`;
    resources.set(id, bitmap);

    layers.addLayer({
      name: file.name,
      type: "image",
      source: null,
      sourceId: id,
      width: bitmap.width,
      height: bitmap.height
    });

    mediaType = "photo";
    mediaFile = file;

    history.initialize(getState());

    renderLayers();
    status(`Photo loaded: ${file.name}`);

    return true;
  }

  function loadVideo(file) {
    if (!file?.type?.startsWith("video/")) {
      throw new Error("Select a valid video.");
    }

    ++generation;
    resetState();

    mediaURL = URL.createObjectURL(file);

    video.src = mediaURL;
    video.load();

    mediaType = "video";
    mediaFile = file;

    history.initialize(getState());

    status(`Video loaded: ${file.name}`);

    return true;
  }

  function restoreState(snapshot) {
    if (!snapshot) return false;

    if (snapshot.mediaType !== mediaType) {
      return false;
    }

    canvas.width = snapshot.width;
    canvas.height = snapshot.height;

    layers.restore(snapshot.layers);

    adjustments = {
      ...snapshot.adjustments
    };

    filter = snapshot.filter || "none";

    renderLayers();
    return true;
  }

  function undo() {
    const snapshot = history.undo();

    if (!snapshot) return false;

    restoreState(snapshot);
    status("Undo");

    return true;
  }

  function redo() {
    const snapshot = history.redo();

    if (!snapshot) return false;

    restoreState(snapshot);
    status("Redo");

    return true;
  }

  function updateLayer(id, changes = {}) {
    const result = layers.updateLayer(id, changes);

    if (!result) return null;

    commit();
    renderLayers();

    return result;
  }

  function setAdjustment(name, value) {
    if (!Object.prototype.hasOwnProperty.call(
      adjustments,
      name
    )) {
      throw new Error("Unknown adjustment.");
    }

    if (mediaType !== "photo") {
      throw new Error("Open a photo first.");
    }

    const number = Number(value);

    if (
      !Number.isFinite(number) ||
      number < 0 ||
      number > 200
    ) {
      throw new Error(
        "Adjustment must be between 0 and 200."
      );
    }

    adjustments[name] = number;

    commit();
    renderLayers();

    return number;
  }

  function resetAdjustments() {
    adjustments = {
      brightness: 100,
      contrast: 100,
      saturation: 100
    };

    commit();
    renderLayers();

    return { ...adjustments };
  }

  function setFilter(value) {
    if (mediaType !== "photo") {
      throw new Error("Open a photo first.");
    }

    filter = String(value || "none");

    commit();
    renderLayers();

    return filter;
  }

  function exportPhoto() {
    if (mediaType !== "photo") {
      throw new Error("Open a photo first.");
    }

    renderLayers();

    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Photo export failed."));
        }
      }, "image/png");
    });
  }

  function destroy() {
    ++generation;
    resetState();
  }

  return {
    layers,
    history,
    getState,
    getMediaType,
    getMediaFile,
    loadPhoto,
    loadVideo,
    renderLayers,
    updateLayer,
    setAdjustment,
    resetAdjustments,
    setFilter,
    commit,
    undo,
    redo,
    exportPhoto,
    destroy
  };
}
