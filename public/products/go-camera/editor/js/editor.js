/**
 * GO TIME STUDIO - EDITOR ENGINE
 * Go Time Software
 *
 * Unified photo and video project controller.
 *
 * Supports:
 * - Photo and video imports
 * - Gallery media handoff
 * - Photo layers
 * - Non-destructive adjustments
 * - Undo and redo
 * - Photo export
 *
 * Original media remains untouched.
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
  let galleryMediaId = null;

  let adjustments = {
    brightness: 100,
    contrast: 100,
    saturation: 100
  };

  let filter = "none";
  let rotation = 0;

  /* STATUS */

  function status(text) {
    onStatus?.(text);
  }

  /* MEDIA INFORMATION */

  function getMediaType() {
    return mediaType;
  }

  function getMediaFile() {
    return mediaFile;
  }

  function getGalleryMediaId() {
    return galleryMediaId;
  }

  /* STATE */

  function getState() {
    return {
      mediaType,
      width: canvas.width,
      height: canvas.height,
      layers: layers.serialize(),
      adjustments: { ...adjustments },
      filter,
      rotation
    };
  }

  function commit() {
    history.commit(getState());
    return getState();
  }

  function applyState(snapshot) {
    if (
      !snapshot ||
      snapshot.mediaType !== mediaType
    ) {
      return false;
    }

    canvas.width = snapshot.width;
    canvas.height = snapshot.height;

    layers.restore(snapshot.layers);

    adjustments = {
      brightness: 100,
      contrast: 100,
      saturation: 100,
      ...snapshot.adjustments
    };

    filter = snapshot.filter || "none";
    rotation = snapshot.rotation || 0;

    renderLayers();
    return true;
  }

  /* RESOURCE MANAGEMENT */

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
    galleryMediaId = null;

    adjustments = {
      brightness: 100,
      contrast: 100,
      saturation: 100
    };

    filter = "none";
    rotation = 0;

    context.clearRect(
      0,
      0,
      canvas.width,
      canvas.height
    );
  }

  /* PHOTO RENDERING */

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

      if (rotation === 90) context.translate(canvas.width, 0);
      if (rotation === 180) context.translate(canvas.width, canvas.height);
      if (rotation === 270) context.translate(0, canvas.height);
      context.rotate(rotation * Math.PI / 180);

      for (const layer of layers.getLayers()) {
        if (!layer.visible) continue;

        const source = resources.get(
          layer.sourceId
        );

        if (!source) continue;

        context.globalAlpha = Math.max(
          0,
          Math.min(
            1,
            Number(layer.opacity) || 0
          )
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

  /* PHOTO IMPORT */

  async function loadPhoto(
    file,
    options = {}
  ) {
    if (!file?.type?.startsWith("image/")) {
      throw new Error(
        "Select a valid photo."
      );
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
    galleryMediaId = options.galleryMediaId ?? null;

    history.initialize(getState());

    renderLayers();

    status(
      `Photo loaded: ${file.name}`
    );

    return true;
  }

  /* VIDEO IMPORT */

  function loadVideo(
    file,
    options = {}
  ) {
    if (!file?.type?.startsWith("video/")) {
      throw new Error(
        "Select a valid video."
      );
    }

    ++generation;
    resetState();

    mediaURL = URL.createObjectURL(file);

    video.src = mediaURL;
    video.load();

    mediaType = "video";
    mediaFile = file;
    galleryMediaId = options.galleryMediaId ?? null;

    history.initialize(getState());

    status(
      `Video loaded: ${file.name}`
    );

    return true;
  }

  /* GALLERY HANDOFF */

  async function loadGalleryMedia(
    item
  ) {
    if (
      !item ||
      !(item.blob instanceof Blob)
    ) {
      throw new Error(
        "Gallery media is unavailable."
      );
    }

    const type =
      item.type === "photo"
        ? "photo"
        : item.type === "video"
          ? "video"
          : null;

    if (!type) {
      throw new Error(
        "Only photos and videos can be edited."
      );
    }

    const extension =
      type === "photo"
        ? "jpg"
        : item.blob.type.includes("mp4")
          ? "mp4"
          : "webm";

    const mime =
      item.blob.type ||
      (type === "photo"
        ? "image/jpeg"
        : "video/webm");

    const file = new File(
      [item.blob],
      item.name || `go-camera-${type}.${extension}`,
      { type: mime }
    );

    const options = {
      galleryMediaId: item.id
    };

    if (type === "photo") {
      return loadPhoto(file, options);
    }

    return loadVideo(file, options);
  }

  /* LAYER EDITING */

  function updateLayer(
    id,
    changes = {}
  ) {
    if (mediaType !== "photo") {
      throw new Error(
        "Open a photo first."
      );
    }

    const result = layers.updateLayer(
      id,
      changes
    );

    if (!result) return null;

    commit();
    renderLayers();

    return result;
  }

  /* PHOTO ADJUSTMENTS */

  function setAdjustment(
    name,
    value
  ) {
    if (
      !Object.prototype.hasOwnProperty.call(
        adjustments,
        name
      )
    ) {
      throw new Error(
        "Unknown adjustment."
      );
    }

    if (mediaType !== "photo") {
      throw new Error(
        "Open a photo first."
      );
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
    if (mediaType !== "photo") {
      throw new Error(
        "Open a photo first."
      );
    }

    adjustments = {
      brightness: 100,
      contrast: 100,
      saturation: 100
    };

    commit();
    renderLayers();

    return { ...adjustments };
  }

  /* FILTER */

  function setFilter(value) {
    if (mediaType !== "photo") {
      throw new Error(
        "Open a photo first."
      );
    }

    filter = String(value || "none");

    commit();
    renderLayers();

    return filter;
  }

  function rotatePhoto(direction) {
    if (mediaType !== "photo") throw new Error("Open a photo first.");
    if (direction !== "left" && direction !== "right") {
      throw new Error("Choose left or right rotation.");
    }
    rotation = (rotation + (direction === "left" ? 270 : 90)) % 360;
    [canvas.width, canvas.height] = [canvas.height, canvas.width];
    commit();
    renderLayers();
    return rotation;
  }

  /* UNDO / REDO */

  function undo() {
    const snapshot = history.undo();

    if (!snapshot) return false;

    applyState(snapshot);
    status("Undo");

    return true;
  }

  function redo() {
    const snapshot = history.redo();

    if (!snapshot) return false;

    applyState(snapshot);
    status("Redo");

    return true;
  }

  /* EXPORT PHOTO */

  function exportPhoto() {
    if (mediaType !== "photo") {
      throw new Error(
        "Open a photo first."
      );
    }

    renderLayers();

    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) {
          resolve(blob);
        } else {
          reject(
            new Error("Photo export failed.")
          );
        }
      }, "image/png");
    });
  }

  /* CLEANUP */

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
    getGalleryMediaId,

    loadPhoto,
    loadVideo,
    loadGalleryMedia,

    renderLayers,
    updateLayer,

    setAdjustment,
    resetAdjustments,
    setFilter,
    rotatePhoto,

    commit,
    undo,
    redo,

    exportPhoto,
    destroy
  };
}
