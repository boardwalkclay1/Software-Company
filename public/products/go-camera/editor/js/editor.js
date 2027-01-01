/**
 * GO TIME STUDIO - EDITOR ENGINE
 * Go Time Software
 *
 * Photos and videos are drawn on one canvas, so rotation, crop,
 * filters, adjustments and text look the same in preview and export.
 * Video clips are non-destructive segments of the source file.
 *
 * Original media remains untouched.
 */

import { createLayerManager } from "./layers.js";
import { createHistoryManager } from "./history.js";
import { FILTER_PRESETS } from "./filters.js";
import { FONTS, loadFont } from "./fonts.js";
import {
  createSegments,
  indexAt,
  indexFrom,
  splitSegments,
  removeSegment,
  trimSegment
} from "./segments.js";

export const ADJUSTMENTS = {
  brightness: { min: 0, max: 200, initial: 100 },
  contrast: { min: 0, max: 200, initial: 100 },
  saturation: { min: 0, max: 200, initial: 100 },
  hue: { min: -180, max: 180, initial: 0 },
  blur: { min: 0, max: 20, initial: 0 },
  sepia: { min: 0, max: 100, initial: 0 },
  vignette: { min: 0, max: 100, initial: 0 }
};

export const TEXT_STYLES = {
  title: { label: "Title", font: "anton", size: 14, color: "#ffffff", bold: false, italic: false, outline: true, background: false, shadow: true, y: 0.16 },
  caption: { label: "Caption", font: "montserrat", size: 6, color: "#ffffff", bold: true, italic: false, outline: false, background: true, shadow: false, y: 0.86 },
  subtitle: { label: "Subtitle", font: "oswald", size: 5, color: "#ffe600", bold: false, italic: false, outline: true, background: false, shadow: false, y: 0.92 },
  neon: { label: "Neon", font: "pacifico", size: 11, color: "#3cf5ff", bold: false, italic: false, outline: false, background: false, shadow: true, y: 0.5 }
};

const FULL_FRAME = { x: 0, y: 0, w: 1, h: 1 };
const MIN_CROP = 0.05;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function resizeCropByPercent(current, value) {
  const percent = Number(value);
  if (!Number.isFinite(percent) || percent <= -100 || percent >= 100) {
    throw new Error("Crop adjustment must be greater than -100 and less than 100 percent.");
  }
  const factor = 1 - percent / 100;
  const w = current.w * factor;
  const h = current.h * factor;
  const x = current.x + (current.w - w) / 2;
  const y = current.y + (current.h - h) / 2;
  if (w < MIN_CROP || h < MIN_CROP || x < -1e-9 || y < -1e-9 ||
      x + w > 1 + 1e-9 || y + h > 1 + 1e-9) {
    throw new Error("That adjustment would move the crop outside the image or make it too small.");
  }
  return { x: Math.max(0, x), y: Math.max(0, y), w, h };
}

const initialAdjustments = () => Object.fromEntries(
  Object.entries(ADJUSTMENTS).map(([name, range]) => [name, range.initial])
);

export function createStudioEditor({
  canvas,
  video,
  onStatus = null,
  onHistoryChange = null,
  onChange = null,
  onPlayback = null
} = {}) {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Editor canvas is required.");
  }

  if (!(video instanceof HTMLVideoElement)) {
    throw new Error("Video element is required.");
  }

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas 2D is unavailable.");
  }

  const layers = createLayerManager();
  const history = createHistoryManager({ limit: 50, onChange: onHistoryChange });
  const resources = new Map();
  const textBounds = new Map();

  let mediaType = null;
  let mediaURL = null;
  let sourceId = 1;
  let textId = 1;
  let generation = 0;

  let base = { width: 0, height: 0 };
  let adjustments = initialAdjustments();
  let filter = "original";
  let filterStrength = 100;
  let rotation = 0;
  let flipX = false;
  let flipY = false;
  let straighten = 0;
  let crop = null;
  let texts = [];
  let segments = [];

  let comparing = false;
  let cropDraft = null;
  let cropRatio = null;
  let selectedTextId = null;
  let activeSegment = 0;
  let frame = null;
  let exporting = false;

  const status = text => onStatus?.(text);
  const changed = () => onChange?.();

  function requireMedia(type = null) {
    if (!mediaType) throw new Error("Open a photo or video first.");
    if (type && mediaType !== type) throw new Error(`Open a ${type} first.`);
    if (exporting) throw new Error("Wait for the export to finish.");
  }

  /* STATE AND HISTORY */

  function getState() {
    return structuredClone({
      mediaType,
      layers: layers.serialize(),
      adjustments,
      filter,
      filterStrength,
      rotation,
      flipX,
      flipY,
      straighten,
      crop,
      texts,
      segments
    });
  }

  function commit() {
    history.commit(getState());
    render();
    changed();
  }

  function applyState(snapshot) {
    if (!snapshot || snapshot.mediaType !== mediaType) return false;

    layers.restore(snapshot.layers);
    ({ adjustments, filter, filterStrength, rotation, flipX, flipY, straighten, crop, texts, segments } =
      structuredClone(snapshot));

    cropDraft = null;
    activeSegment = indexFrom(segments, video.currentTime);
    render();
    changed();
    return true;
  }

  function undo() {
    requireMedia();
    const applied = applyState(history.undo());
    if (applied) status("Undo");
    return applied;
  }

  function redo() {
    requireMedia();
    const applied = applyState(history.redo());
    if (applied) status("Redo");
    return applied;
  }

  /* RENDERING */

  function sourceSize() {
    return mediaType === "video"
      ? { width: video.videoWidth, height: video.videoHeight }
      : base;
  }

  /** Size of the rotated, uncropped picture. */
  function frameSize() {
    const { width, height } = sourceSize();
    return rotation % 180 ? { width: height, height: width } : { width, height };
  }

  function cssFilter(preset = filter, scale = 1) {
    const { brightness, contrast, saturation, hue, blur, sepia } = adjustments;
    const presetFilter = FILTER_PRESETS[preset].filter;

    return [
      `brightness(${brightness}%)`,
      `contrast(${contrast}%)`,
      `saturate(${saturation}%)`,
      sepia ? `sepia(${sepia}%)` : "",
      hue ? `hue-rotate(${hue}deg)` : "",
      blur ? `blur(${(blur * scale).toFixed(2)}px)` : "",
      presetFilter === "none" ? "" : presetFilter
    ].filter(Boolean).join(" ");
  }

  function drawSource(target, alpha = 1) {
    const { width, height } = sourceSize();
    const rotated = frameSize();
    const angle = straighten * Math.PI / 180;
    /* Enlarge while straightening so no empty corners appear. */
    const cover = Math.cos(Math.abs(angle)) + Math.sin(Math.abs(angle)) *
      Math.max(rotated.width / rotated.height, rotated.height / rotated.width);

    target.translate(rotated.width / 2, rotated.height / 2);
    target.rotate(angle);
    target.scale(flipX ? -cover : cover, flipY ? -cover : cover);
    target.rotate(rotation * Math.PI / 180);
    target.translate(-width / 2, -height / 2);

    if (mediaType === "video") {
      target.globalAlpha = alpha;
      if (video.readyState >= 2) target.drawImage(video, 0, 0, width, height);
      return;
    }

    for (const layer of layers.getLayers()) {
      const source = resources.get(layer.sourceId);
      if (!layer.visible || !source) continue;

      target.globalAlpha = clamp(Number(layer.opacity) || 0, 0, 1) * alpha;
      target.drawImage(
        source,
        layer.x,
        layer.y,
        layer.width || source.width,
        layer.height || source.height
      );
    }
  }

  function drawText(item) {
    const size = canvas.height * item.size / 100;
    const lines = item.text.split("\n");
    const lineHeight = size * 1.2;
    const x = canvas.width * item.x;
    const top = canvas.height * item.y - lineHeight * lines.length / 2;

    context.save();
    context.globalAlpha = (item.opacity ?? 100) / 100;
    context.font = `${item.italic ? "italic " : ""}${item.bold ? "bold " : ""}` +
      `${size}px ${FONTS[item.font].family}`;
    context.textAlign = "center";
    context.textBaseline = "middle";

    const width = Math.max(...lines.map(line => context.measureText(line).width));
    const bounds = {
      x: x - width / 2 - size * 0.25,
      y: top,
      w: width + size * 0.5,
      h: lineHeight * lines.length
    };
    textBounds.set(item.id, bounds);

    if (item.background) {
      context.fillStyle = "rgba(0, 0, 0, 0.55)";
      context.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
    }

    lines.forEach((line, index) => {
      const y = top + lineHeight * (index + 0.5);

      if (item.shadow) {
        context.shadowColor = "rgba(0, 0, 0, 0.75)";
        context.shadowBlur = size / 5;
        context.shadowOffsetY = size / 12;
      }

      if (item.outline) {
        context.lineJoin = "round";
        context.lineWidth = size / 8;
        context.strokeStyle = item.color.toLowerCase() === "#000000" ? "#ffffff" : "#000000";
        context.strokeText(line, x, y);
      }

      context.fillStyle = item.color;
      context.fillText(line, x, y);
    });

    context.restore();
  }

  function drawCropOverlay() {
    const x = cropDraft.x * canvas.width;
    const y = cropDraft.y * canvas.height;
    const w = cropDraft.w * canvas.width;
    const h = cropDraft.h * canvas.height;
    const handle = Math.max(canvas.width, canvas.height) / 45;

    context.save();
    context.fillStyle = "rgba(0, 0, 0, 0.6)";
    context.beginPath();
    context.rect(0, 0, canvas.width, canvas.height);
    context.rect(x, y, w, h);
    context.fill("evenodd");

    /* Rule-of-thirds guides. */
    context.strokeStyle = "rgba(255, 255, 255, 0.5)";
    context.lineWidth = Math.max(1, handle / 12);
    context.beginPath();
    for (const part of [1 / 3, 2 / 3]) {
      context.moveTo(x + w * part, y);
      context.lineTo(x + w * part, y + h);
      context.moveTo(x, y + h * part);
      context.lineTo(x + w, y + h * part);
    }
    context.stroke();

    context.strokeStyle = "#ffba25";
    context.lineWidth = handle / 5;
    context.strokeRect(x, y, w, h);

    context.fillStyle = "#ffba25";
    for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
      context.fillRect(cx - handle / 2, cy - handle / 2, handle, handle);
    }
    context.restore();
  }

  function render() {
    if (!mediaType) return false;

    const full = frameSize();
    if (!full.width || !full.height) return false;

    /* While cropping, show the whole picture with the selection on top. */
    const region = cropDraft ? FULL_FRAME : crop ?? FULL_FRAME;
    const even = value => mediaType === "video"
      ? Math.max(2, Math.round(value / 2) * 2)
      : Math.max(1, Math.round(value));
    const width = even(full.width * region.w);
    const height = even(full.height * region.h);

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const paint = (css, alpha) => {
      context.save();
      context.filter = css;
      context.translate(-region.x * full.width, -region.y * full.height);
      drawSource(context, alpha);
      context.restore();
    };

    context.clearRect(0, 0, width, height);
    if (comparing) {
      paint("none", 1);
    } else if (filter !== "original" && filterStrength < 100) {
      paint(cssFilter("original", width / 1000), 1);
      paint(cssFilter(filter, width / 1000), filterStrength / 100);
    } else {
      paint(cssFilter(filter, width / 1000), 1);
    }

    if (adjustments.vignette && !comparing) {
      const radius = Math.hypot(width, height) / 2;
      const shade = context.createRadialGradient(
        width / 2, height / 2, radius * 0.35,
        width / 2, height / 2, radius
      );
      shade.addColorStop(0, "rgba(0, 0, 0, 0)");
      shade.addColorStop(1, `rgba(0, 0, 0, ${adjustments.vignette / 100})`);
      context.fillStyle = shade;
      context.fillRect(0, 0, width, height);
    }

    textBounds.clear();
    if (cropDraft) drawCropOverlay();
    else texts.forEach(drawText);

    return true;
  }

  /** Small preview of the current picture with a given filter preset. */
  function drawThumbnail(target, preset) {
    const full = frameSize();
    const ctx = target.getContext("2d");
    const scale = Math.max(target.width / full.width, target.height / full.height);

    ctx.clearRect(0, 0, target.width, target.height);
    ctx.save();
    ctx.filter = cssFilter(preset, 0.1);
    ctx.translate(
      (target.width - full.width * scale) / 2,
      (target.height - full.height * scale) / 2
    );
    ctx.scale(scale, scale);
    drawSource(ctx);
    ctx.restore();
  }

  /* IMPORT */

  function stopLoop() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  }

  function resetState() {
    stopLoop();
    for (const resource of resources.values()) resource.close?.();
    resources.clear();
    textBounds.clear();

    video.pause();
    video.removeAttribute("src");
    video.load();
    if (mediaURL) URL.revokeObjectURL(mediaURL);
    mediaURL = null;

    layers.clear();
    history.clear();

    mediaType = null;
    base = { width: 0, height: 0 };
    adjustments = initialAdjustments();
    filter = "original";
    filterStrength = 100;
    rotation = 0;
    flipX = false;
    flipY = false;
    straighten = 0;
    comparing = false;
    crop = null;
    cropDraft = null;
    cropRatio = null;
    texts = [];
    segments = [];
    selectedTextId = null;
    activeSegment = 0;
    video.playbackRate = 1;
    context.clearRect(0, 0, canvas.width, canvas.height);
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

    const id = `source-${sourceId++}`;
    resources.set(id, bitmap);
    layers.addLayer({
      name: file.name,
      type: "image",
      sourceId: id,
      width: bitmap.width,
      height: bitmap.height
    });

    base = { width: bitmap.width, height: bitmap.height };
    mediaType = "photo";
    history.initialize(getState());
    render();
    return true;
  }

  function nextEvent(name) {
    return new Promise((resolve, reject) => {
      const done = error => {
        clearTimeout(timer);
        video.removeEventListener(name, onEvent);
        video.removeEventListener("error", onError);
        if (error) reject(error);
        else resolve();
      };
      const onEvent = () => done();
      const onError = () => done(new Error("This video could not be read."));
      const timer = setTimeout(() => done(new Error("Video took too long to load.")), 15000);

      video.addEventListener(name, onEvent);
      video.addEventListener("error", onError);
    });
  }

  async function seekAndWait(time) {
    const seeked = nextEvent("seeked");
    video.currentTime = time;
    await seeked;
  }

  async function loadVideo(file) {
    if (!file?.type?.startsWith("video/")) {
      throw new Error("Select a valid video.");
    }

    const version = ++generation;
    resetState();

    mediaURL = URL.createObjectURL(file);
    video.preload = "auto";

    const metadata = nextEvent("loadedmetadata");
    video.src = mediaURL;
    await metadata;

    /* Browser-recorded WebM reports no duration until seeked past the end. */
    if (!Number.isFinite(video.duration)) await seekAndWait(1e101);
    if (version !== generation) return false;

    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error("This video has no readable length.");
    }

    await seekAndWait(Math.min(0.001, duration));
    if (version !== generation) return false;

    mediaType = "video";
    segments = createSegments(duration);
    history.initialize(getState());
    render();
    return true;
  }

  /* ADJUSTMENTS, FILTERS, ROTATION */

  /** preview: draw without adding an undo step (used while dragging sliders). */
  function setAdjustment(name, value, { preview = false } = {}) {
    requireMedia();

    const range = ADJUSTMENTS[name];
    if (!range) throw new Error("Unknown adjustment.");

    const number = Number(value);
    if (!Number.isFinite(number) || number < range.min || number > range.max) {
      throw new Error(`${name} must be between ${range.min} and ${range.max}.`);
    }

    adjustments[name] = number;
    if (preview) render();
    else commit();
    return number;
  }

  function resetAdjustments() {
    requireMedia();
    adjustments = initialAdjustments();
    commit();
    return { ...adjustments };
  }

  function setFilter(id) {
    requireMedia();
    if (!FILTER_PRESETS[id]) throw new Error("Unknown filter.");
    filter = id;
    commit();
    status(`Filter: ${FILTER_PRESETS[id].label}`);
    return id;
  }

  function setFilterStrength(value, { preview = false } = {}) {
    requireMedia();
    if (!Number.isFinite(Number(value))) throw new Error("Choose a strength from 0 to 100.");
    filterStrength = clamp(Number(value), 0, 100);
    if (preview) render();
    else commit();
    return filterStrength;
  }

  function flip(axis) {
    requireMedia();
    if (axis !== "horizontal" && axis !== "vertical") {
      throw new Error("Choose horizontal or vertical.");
    }

    if (axis === "horizontal") flipX = !flipX;
    else flipY = !flipY;
    /* Straighten runs outside the mirror, so reflect its angle too. */
    straighten = -straighten || 0;
    if (crop) {
      crop = axis === "horizontal"
        ? { ...crop, x: 1 - crop.x - crop.w }
        : { ...crop, y: 1 - crop.y - crop.h };
    }

    cropDraft = null;
    commit();
    status(`Flipped ${axis === "horizontal" ? "left to right" : "top to bottom"}`);
    return true;
  }

  function setStraighten(value, { preview = false } = {}) {
    requireMedia();
    if (!Number.isFinite(Number(value))) throw new Error("Choose an angle from -45 to 45.");
    straighten = clamp(Number(value), -45, 45);
    if (preview) render();
    else commit();
    return straighten;
  }

  /** Temporarily shows the picture without colour edits. Not part of history. */
  function setCompare(value) {
    if (!mediaType || exporting) return false;
    comparing = Boolean(value);
    render();
    return comparing;
  }

  /** Nudges brightness, contrast and saturation from the picture's levels. */
  function autoEnhance() {
    requireMedia();
    const sample = document.createElement("canvas");
    sample.width = 64;
    sample.height = 64;
    const ctx = sample.getContext("2d", { willReadFrequently: true });
    const full = frameSize();
    ctx.scale(sample.width / full.width, sample.height / full.height);
    drawSource(ctx);
    const { data } = ctx.getImageData(0, 0, sample.width, sample.height);

    let sum = 0;
    let squares = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue;
      const light = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      sum += light;
      squares += light * light;
      count++;
    }
    if (!count) throw new Error("There is no picture to enhance yet.");

    const mean = sum / count;
    const deviation = Math.sqrt(Math.max(0, squares / count - mean * mean));
    adjustments = {
      ...adjustments,
      brightness: Math.round(clamp(12800 / Math.max(mean, 1), 85, 130)),
      contrast: Math.round(clamp(6000 / Math.max(deviation, 1), 95, 130)),
      saturation: 112
    };
    commit();
    status("Auto enhance applied");
    return { ...adjustments };
  }

  /** Removes every visual and clip edit. Undo brings them back. */
  function resetAll() {
    requireMedia();
    adjustments = initialAdjustments();
    filter = "original";
    filterStrength = 100;
    rotation = 0;
    flipX = false;
    flipY = false;
    straighten = 0;
    crop = null;
    cropDraft = null;
    cropRatio = null;
    texts = [];
    selectedTextId = null;
    if (mediaType === "video") {
      segments = createSegments(video.duration);
      activeSegment = indexFrom(segments, video.currentTime);
      video.playbackRate = 1;
    }
    commit();
    status("All edits reset");
    return true;
  }

  function rotatePhoto(direction) {
    requireMedia();
    if (direction !== "left" && direction !== "right") {
      throw new Error("Choose left or right rotation.");
    }

    /* A single mirror reverses the on-screen direction of the source rotation. */
    const clockwise = (direction === "right") !== (flipX !== flipY);
    rotation = (rotation + (clockwise ? 90 : 270)) % 360;

    if (crop) {
      const { x, y, w, h } = crop;
      crop = direction === "right"
        ? { x: 1 - y - h, y: x, w: h, h: w }
        : { x: y, y: 1 - x - w, w: h, h: w };
    }

    cropDraft = null;
    commit();
    return rotation;
  }

  /* CROP */

  function centeredCrop(ratio) {
    if (!ratio) return { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };

    const { width, height } = frameSize();
    const relative = ratio * height / width;
    const w = Math.min(1, relative);
    const h = Math.min(1, 1 / relative);
    return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
  }

  function startCrop() {
    requireMedia();
    video.pause();
    cropDraft = crop ? { ...crop } : centeredCrop(cropRatio);
    render();
    return { ...cropDraft };
  }

  /** ratio is width / height in pixels, or null for freeform. */
  function setCropRatio(ratio) {
    requireMedia();
    if (ratio !== null && !(Number.isFinite(ratio) && ratio > 0)) {
      throw new Error("Unknown crop shape.");
    }

    video.pause();
    cropRatio = ratio;
    cropDraft = centeredCrop(ratio);
    render();
    return { ...cropDraft };
  }

  function adjustCropPercent(value) {
    requireMedia();
    const current = cropDraft ?? crop ?? FULL_FRAME;
    const adjusted = resizeCropByPercent(current, value);
    video.pause();
    cropDraft = adjusted;
    render();
    status("Crop adjusted. Apply crop to keep it.");
    return { ...cropDraft };
  }

  /** Moves the draft, or drags one corner ("nw", "ne", "sw", "se"). */
  function dragCrop(start, mode, dx, dy) {
    if (!cropDraft) return;

    if (mode === "move") {
      cropDraft = {
        ...start,
        x: clamp(start.x + dx, 0, 1 - start.w),
        y: clamp(start.y + dy, 0, 1 - start.h)
      };
    } else {
      const west = mode.includes("w");
      const north = mode.includes("n");
      const anchorX = west ? start.x + start.w : start.x;
      const anchorY = north ? start.y + start.h : start.y;
      const maxW = west ? anchorX : 1 - anchorX;
      const maxH = north ? anchorY : 1 - anchorY;

      let w = clamp(start.w + (west ? -dx : dx), MIN_CROP, maxW);
      let h = clamp(start.h + (north ? -dy : dy), MIN_CROP, maxH);

      if (cropRatio) {
        const { width, height } = frameSize();
        const relative = cropRatio * height / width;
        w = Math.min(w, maxH * relative);
        h = w / relative;
      }

      cropDraft = {
        x: west ? anchorX - w : anchorX,
        y: north ? anchorY - h : anchorY,
        w,
        h
      };
    }

    render();
  }

  function applyCrop() {
    requireMedia();
    if (!cropDraft) throw new Error("Choose a crop area first.");

    crop = { ...cropDraft };
    cropDraft = null;
    commit();
    status("Crop applied");
    return { ...crop };
  }

  function cancelCrop() {
    if (!cropDraft) return false;
    cropDraft = null;
    render();
    changed();
    return true;
  }

  function resetCrop() {
    requireMedia();
    crop = null;
    cropDraft = null;
    cropRatio = null;
    commit();
    status("Crop removed");
    return true;
  }

  /* TEXT */

  function selectedText() {
    return texts.find(item => item.id === selectedTextId) ?? texts.at(-1) ?? null;
  }

  function requireText() {
    const item = selectedText();
    if (!item) throw new Error("Add some text first.");
    return item;
  }

  function addText(properties = {}) {
    requireMedia();
    cancelCrop();

    const item = {
      id: `text-${textId++}`,
      text: "Your text",
      font: "montserrat",
      color: "#ffffff",
      size: 8,
      x: 0.5,
      y: 0.5,
      bold: false,
      italic: false,
      outline: true,
      background: false,
      shadow: false,
      opacity: 100,
      ...properties
    };

    texts.push(item);
    selectedTextId = item.id;
    commit();
    loadFont(item.font).then(render);
    return { ...item };
  }

  function updateText(changes, { preview = false } = {}) {
    requireMedia();
    const item = requireText();
    const next = { ...changes };

    if (next.font && !FONTS[next.font]) throw new Error("Unknown font.");
    if (next.color && !/^#[0-9a-f]{6}$/i.test(next.color)) {
      throw new Error("Unknown text colour.");
    }
    if (next.size !== undefined) next.size = clamp(Number(next.size) || 8, 2, 40);
    if (next.opacity !== undefined) next.opacity = clamp(Number(next.opacity) || 0, 10, 100);

    Object.assign(item, next);
    selectedTextId = item.id;
    if (preview) render();
    else commit();
    if (next.font) loadFont(next.font).then(render);
    return { ...item };
  }

  function duplicateText() {
    requireMedia();
    const item = requireText();
    return addText({ ...item, id: `text-${textId++}`, y: Math.min(0.95, item.y + 0.1) });
  }

  /** Restyles the selected text, or adds new text in that style. */
  function applyTextStyle(name) {
    requireMedia();
    const style = TEXT_STYLES[name];
    if (!style) throw new Error("Unknown text style.");
    const { label, y, ...properties } = style;

    if (!selectedText()) return addText({ ...properties, y, text: label });
    const result = updateText(properties);
    loadFont(properties.font).then(render);
    return result;
  }

  function removeText() {
    requireMedia();
    const item = requireText();
    texts = texts.filter(other => other.id !== item.id);
    selectedTextId = null;
    commit();
    return true;
  }

  function selectText(id) {
    selectedTextId = id;
  }

  /** Topmost text at a canvas pixel position. */
  function textAt(x, y) {
    const item = [...texts].reverse().find(entry => {
      const box = textBounds.get(entry.id);
      return box && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
    });
    return item ? { ...item } : null;
  }

  /* VIDEO PLAYBACK */

  /** Skips removed gaps and stops after the last clip. */
  function followSegments() {
    if (exporting || video.paused) return;

    const segment = segments[activeSegment];
    if (!segment) return;

    if (video.currentTime >= segment.end - 0.03) {
      if (segments[activeSegment + 1]) {
        video.currentTime = segments[++activeSegment].start;
      } else {
        video.pause();
      }
    } else if (video.currentTime < segment.start - 0.05) {
      video.currentTime = segment.start;
    }
  }

  function tick() {
    followSegments();
    render();
    onPlayback?.();
    frame = video.paused ? null : requestAnimationFrame(tick);
  }

  video.addEventListener("play", () => {
    stopLoop();
    if (mediaType === "video" && !exporting) tick();
  });
  video.addEventListener("pause", () => onPlayback?.());
  video.addEventListener("timeupdate", () => {
    if (mediaType !== "video" || exporting) return;
    followSegments();
    onPlayback?.();
  });
  video.addEventListener("seeked", () => {
    if (mediaType === "video") render();
  });

  async function playElement() {
    try {
      await video.play();
    } catch (error) {
      if (error.name !== "NotAllowedError") throw error;
      /* Browsers block unmuted playback without a tap. */
      video.muted = true;
      await video.play();
      status("Playing muted. Use the Audio tool to unmute.");
    }
  }

  async function play() {
    requireMedia("video");
    cancelCrop();

    const time = video.currentTime;
    const atEnd = time >= segments.at(-1).end - 0.05;
    activeSegment = atEnd ? 0 : indexFrom(segments, time);

    const segment = segments[activeSegment];
    if (atEnd || time < segment.start) video.currentTime = segment.start;

    await playElement();
    return true;
  }

  function pause() {
    requireMedia("video");
    video.pause();
    return true;
  }

  function seek(time) {
    requireMedia("video");
    const value = clamp(Number(time) || 0, 0, video.duration);
    activeSegment = indexFrom(segments, value);
    video.currentTime = value;
    onPlayback?.();
    return value;
  }

  function stop() {
    pause();
    return seek(segments[0].start);
  }

  function playSegment(number) {
    requireMedia("video");
    const segment = segments[Number(number) - 1];
    if (!segment) throw new Error("That clip number does not exist.");
    seek(segment.start);
    return play();
  }

  /* CLIP EDITING */

  function setSegments(next, message) {
    segments = next;
    activeSegment = indexFrom(segments, video.currentTime);
    commit();
    status(message);
    return segments.map(segment => ({ ...segment }));
  }

  function splitAt(time = video.currentTime) {
    requireMedia("video");
    const next = splitSegments(segments, Number(time));
    return setSegments(next, `Split into ${next.length} clips`);
  }

  /** Splits the clip under the playhead into equal parts. */
  function splitIntoParts(count) {
    requireMedia("video");
    const parts = Number(count);
    if (!Number.isInteger(parts) || parts < 2 || parts > 20) {
      throw new Error("Choose between 2 and 20 parts.");
    }

    const index = indexAt(segments, video.currentTime);
    if (index < 0) throw new Error("Move the playhead inside a clip first.");
    const { start, end } = segments[index];
    let next = segments;
    for (let part = 1; part < parts; part++) {
      next = splitSegments(next, start + (end - start) * part / parts);
    }
    return setSegments(next, `Clip ${index + 1} split into ${parts} parts`);
  }

  function deleteSegment(number = null) {
    requireMedia("video");
    const index = number === null ? indexAt(segments, video.currentTime) : Number(number) - 1;
    const result = setSegments(removeSegment(segments, index), `Clip ${index + 1} deleted`);
    seek(segments[Math.min(index, segments.length - 1)].start);
    return result;
  }

  function trimStartHere() {
    requireMedia("video");
    return setSegments(trimSegment(segments, video.currentTime, "start"), "Clip start trimmed");
  }

  function trimEndHere() {
    requireMedia("video");
    return setSegments(trimSegment(segments, video.currentTime, "end"), "Clip end trimmed");
  }

  function resetSegments() {
    requireMedia("video");
    return setSegments(createSegments(video.duration), "Original video restored");
  }

  /* EXPORT */

  /** PNG of exactly what is on screen, for photos or the current video frame. */
  function snapshot() {
    requireMedia();
    cancelCrop();
    comparing = false;
    render();

    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error("Photo export failed."));
      }, "image/png");
    });
  }

  function exportPhoto() {
    requireMedia("photo");
    return snapshot();
  }

  /** Records the edited video in real time, pausing the recorder between clips. */
  async function exportVideo() {
    requireMedia("video");

    if (!canvas.captureStream || typeof MediaRecorder === "undefined") {
      throw new Error("This browser cannot export video.");
    }

    const mime = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]
      .find(type => MediaRecorder.isTypeSupported(type));
    if (!mime) throw new Error("This browser cannot record video.");

    cancelCrop();
    comparing = false;
    video.pause();
    exporting = true;

    const version = generation;
    const stream = canvas.captureStream(30);
    const source = video.captureStream?.() ?? video.mozCaptureStream?.();
    const chunks = [];
    let recorder = null;

    const playUntil = end => new Promise((resolve, reject) => {
      const check = () => {
        if (version !== generation) return reject(new Error("Export cancelled."));
        render();
        if (video.ended || video.currentTime >= end - 0.03) return resolve();
        if (video.paused) return reject(new Error("Export was interrupted."));
        requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });

    try {
      for (const [index, segment] of segments.entries()) {
        video.pause();
        if (Math.abs(video.currentTime - segment.start) > 0.01) {
          await seekAndWait(segment.start);
        }
        render();
        await playElement();

        if (!recorder) {
          source?.getAudioTracks().forEach(track => stream.addTrack(track));
          recorder = new MediaRecorder(stream, { mimeType: mime });
          recorder.ondataavailable = event => {
            if (event.data.size) chunks.push(event.data);
          };
          recorder.start(250);
        } else {
          recorder.resume();
        }

        status(`Exporting clip ${index + 1} of ${segments.length}… keep this tab open`);
        await playUntil(segment.end);
        recorder.pause();
      }

      const stopped = new Promise(resolve => { recorder.onstop = resolve; });
      recorder.stop();
      await stopped;

      const blob = new Blob(chunks, { type: mime.split(";")[0] });
      if (!blob.size) throw new Error("No video was recorded.");
      return blob;
    } finally {
      exporting = false;
      video.pause();
      if (recorder && recorder.state !== "inactive") recorder.stop();
      stream.getTracks().forEach(track => track.stop());
    }
  }

  function destroy() {
    ++generation;
    resetState();
  }

  return {
    layers,
    history,

    getState,
    getMediaType: () => mediaType,
    getSegments: () => segments.map(segment => ({ ...segment })),
    getActiveSegment: () => indexAt(segments, video.currentTime),
    getDuration: () => mediaType === "video" ? video.duration : 0,
    getSelectedText: () => {
      const item = selectedText();
      return item ? { ...item } : null;
    },
    getCropDraft: () => cropDraft && { ...cropDraft },
    getCropRatio: () => cropRatio,
    isExporting: () => exporting,

    loadPhoto,
    loadVideo,

    render,
    renderLayers: render,
    drawThumbnail,

    setAdjustment,
    resetAdjustments,
    setFilter,
    setFilterStrength,
    flip,
    setStraighten,
    setCompare,
    isComparing: () => comparing,
    autoEnhance,
    resetAll,
    duplicateText,
    applyTextStyle,
    splitIntoParts,
    snapshot,
    rotatePhoto,

    startCrop,
    setCropRatio,
    adjustCropPercent,
    dragCrop,
    applyCrop,
    cancelCrop,
    resetCrop,

    addText,
    updateText,
    removeText,
    selectText,
    textAt,

    play,
    pause,
    stop,
    seek,
    playSegment,
    splitAt,
    deleteSegment,
    trimStartHere,
    trimEndHere,
    resetSegments,

    commit,
    undo,
    redo,

    exportPhoto,
    exportVideo,
    destroy
  };
}
