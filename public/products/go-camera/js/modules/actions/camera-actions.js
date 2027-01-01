/**
 * GO CAMERA - CAMERA ACTIONS
 * Go Time Software
 *
 * Single camera actions module.
 * No additional imports.
 */

import { GoMediaManager } from "../media-manager.js";

export function createCameraActions(context) {
  const {
    camera,
    ensureCamera,
    updateStatus,
    message,
    setControls
  } = context;

  const $ = id => document.getElementById(id);

  const state = {
    mode: "standard",
    quality: "high",
    faceDetection: false,
    portraitBlur: false,
    grid: false,
    level: false,
    zoomDuration: 10,
    zoomTimer: null,
    zoomToken: 0
  };

  const supportedModes = new Set([
    "standard",
    "live-cinema",
    "pro",
    "portrait",
    "night",
    "sports",
    "macro",
    "landscape",
    "monochrome",
    "document",
    "timelapse",
    "slow-motion",
    "hdr",
    "custom"
  ]);

  function notify(text) {
    if (typeof message === "function") {
      message(text);
    }
  }

  function refresh() {
    if (typeof updateStatus === "function") {
      updateStatus();
    }
  }

  function requireStopped() {
    if (camera.recording) {
      throw new Error("Stop recording before changing this setting.");
    }
  }

  async function requireCamera() {
    await ensureCamera();

    const track = camera.stream?.getVideoTracks?.()[0];

    if (!track) {
      throw new Error("Camera video track unavailable.");
    }

    return track;
  }

  function capabilities(track) {
    return typeof track.getCapabilities === "function"
      ? track.getCapabilities()
      : {};
  }

  function trackSettings(track) {
    return typeof track.getSettings === "function"
      ? track.getSettings()
      : {};
  }

  /* SAFE CAMERA CONSTRAINTS */

  async function applyCameraConstraint(property, value) {
    const track = await requireCamera();
    const caps = capabilities(track);

    if (!(property in caps)) {
      throw new Error(`${property} is not supported on this device.`);
    }

    const constraint = {};
    constraint[property] = value;

    await track.applyConstraints({
      advanced: [constraint]
    });

    return trackSettings(track)[property];
  }

  /* ZOOM */

  function zoomRange(track) {
    const zoom = capabilities(track).zoom;

    if (
      !zoom ||
      !Number.isFinite(zoom.min) ||
      !Number.isFinite(zoom.max)
    ) {
      throw new Error("Hardware zoom is unavailable.");
    }

    return zoom;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function syncZoom(value) {
    const slider = $("zoomSlider");
    const label = $("zoomValue");

    if (slider) {
      slider.value = String(value);
    }

    if (label) {
      label.textContent = `${Number(value).toFixed(2)}×`;
    }
  }

  async function setZoomValue(value) {
    const track = await requireCamera();
    const range = zoomRange(track);
    const numeric = Number(value);

    if (!Number.isFinite(numeric)) {
      throw new Error("Invalid zoom value.");
    }

    const target = clamp(numeric, range.min, range.max);

    await camera.setZoom(target);
    syncZoom(target);

    return target;
  }

  function currentZoom(track) {
    const range = zoomRange(track);
    return Number(trackSettings(track).zoom ?? range.min);
  }

  async function zoomBy(direction, step = 0.1) {
    const track = await requireCamera();
    const range = zoomRange(track);

    const value = currentZoom(track) + direction * Number(step);

    return setZoomValue(clamp(value, range.min, range.max));
  }

  async function setZoomPercentValue(percent) {
    const track = await requireCamera();
    const range = zoomRange(track);
    const numeric = parsePercent(percent);

    if (numeric < 0) {
      return adjustZoomPercentValue("out", -numeric);
    }
    const target =
      range.min + (range.max - range.min) * numeric / 100;

    return setZoomValue(target);
  }

  function parsePercent(value) {
    const text = String(value).trim().toLowerCase();
    const sign = /^(negative|minus)\s+/.test(text) ? -1 : 1;
    const unsigned = text.replace(/^(negative|minus)\s+/, "");
    const numeric = /^-?\d+(?:\.\d+)?$/.test(unsigned)
      ? Number(unsigned)
      : unsigned === "zero" ? 0 : GoMediaManager.prototype.parseNumber(unsigned);
    if (numeric === null || !Number.isFinite(numeric) || Math.abs(numeric) > 100) {
      throw new Error("Zoom percentage must be between -100 and 100.");
    }
    return numeric * sign;
  }

  async function adjustZoomPercentValue(direction, percent) {
    const track = await requireCamera();
    const range = zoomRange(track);
    const numeric = parsePercent(percent);

    const current = currentZoom(track);
    const amount =
      (range.max - range.min) * numeric / 100;

    return setZoomValue(
      current + (direction === "out" ? -amount : amount)
    );
  }

  /* CINEMATIC ZOOM */

  function stopZoomMotion() {
    state.zoomToken++;

    if (state.zoomTimer !== null) {
      clearTimeout(state.zoomTimer);
      state.zoomTimer = null;
    }
  }

  async function animateZoom(from, to, durationSeconds, token) {
    const duration = Math.max(0.1, Number(durationSeconds)) * 1000;
    const started = performance.now();

    return new Promise((resolve, reject) => {
      async function frame() {
        if (token !== state.zoomToken || !camera.recording) {
          resolve(false);
          return;
        }

        const progress = clamp(
          (performance.now() - started) / duration,
          0,
          1
        );

        const eased = progress * progress * (3 - 2 * progress);
        const value = from + (to - from) * eased;

        try {
          await setZoomValue(value);
        } catch (error) {
          reject(error);
          return;
        }

        if (token !== state.zoomToken || !camera.recording) {
          resolve(false);
          return;
        }

        if (progress >= 1) {
          resolve(true);
          return;
        }

        state.zoomTimer = setTimeout(frame, 80);
      }

      frame();
    });
  }

  async function cinematicZoom(direction, duration) {
    const track = await requireCamera();

    if (!camera.recording) {
      throw new Error("Start recording before cinematic zoom.");
    }

    const range = zoomRange(track);

    stopZoomMotion();
    const token = state.zoomToken;

    if (direction === "in") {
      return animateZoom(
        currentZoom(track),
        range.max,
        duration,
        token
      );
    }

    if (direction === "out") {
      return animateZoom(
        currentZoom(track),
        range.min,
        duration,
        token
      );
    }

    if (direction === "pulse") {
      while (token === state.zoomToken && camera.recording) {
        const from = currentZoom(track);

        const target =
          Math.abs(from - range.max) < Math.abs(from - range.min)
            ? range.min
            : range.max;

        const completed = await animateZoom(
          from,
          target,
          duration,
          token
        );

        if (!completed) break;
      }

      return;
    }

    throw new Error("Unknown cinematic zoom direction.");
  }

  /* CAMERA CONTROLS */

  async function setFacingValue(facing) {
    requireStopped();
    await ensureCamera();

    if (typeof camera.setFacing !== "function") {
      throw new Error("Direct camera selection is not supported yet.");
    }

    const result = await camera.setFacing(facing);

    refresh();
    return result;
  }

  function setMirrorValue(enabled) {
    if (!camera.video) {
      throw new Error("Camera preview unavailable.");
    }

    const active = Boolean(enabled);

    camera.video.classList.toggle("mirrored", active);

    notify(active ? "Mirror on" : "Mirror off");

    return active;
  }

  async function adjustNumericConstraint(property, direction, step) {
    const track = await requireCamera();
    const range = capabilities(track)[property];

    if (!range || !Number.isFinite(range.min)) {
      throw new Error(`${property} is unavailable.`);
    }

    const current = Number(
      trackSettings(track)[property] ?? range.min
    );

    const delta = Number(step) || range.step || 0.1;

    const target = clamp(
      current + (
        direction === "down" || direction === "near"
          ? -delta
          : delta
      ),
      range.min,
      range.max
    );

    return applyCameraConstraint(property, target);
  }

  /* COMPOSITION OVERLAYS */

  function ensureOverlay(className) {
    const stage = $("cameraStage");

    if (!stage) {
      throw new Error("Camera stage unavailable.");
    }

    let overlay = stage.querySelector(`.${className}`);

    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = className;
      overlay.setAttribute("aria-hidden", "true");

      Object.assign(overlay.style, {
        position: "absolute",
        inset: "0",
        pointerEvents: "none",
        zIndex: "5"
      });

      stage.append(overlay);
    }

    return overlay;
  }

  function setGridValue(enabled) {
    const overlay = ensureOverlay("go-camera-grid");

    overlay.style.display = enabled ? "block" : "none";

    overlay.style.backgroundImage = enabled
      ? "linear-gradient(to right, transparent 33.2%, rgba(255,255,255,.35) 33.3%, transparent 33.5%, transparent 66.5%, rgba(255,255,255,.35) 66.6%, transparent 66.8%), linear-gradient(to bottom, transparent 33.2%, rgba(255,255,255,.35) 33.3%, transparent 33.5%, transparent 66.5%, rgba(255,255,255,.35) 66.6%, transparent 66.8%)"
      : "none";

    state.grid = Boolean(enabled);
    return state.grid;
  }

  function setLevelValue(enabled) {
    const overlay = ensureOverlay("go-camera-level");

    overlay.style.display = enabled ? "block" : "none";

    overlay.style.background = enabled
      ? "linear-gradient(to bottom, transparent calc(50% - 1px), rgba(0,200,255,.6) 50%, transparent calc(50% + 1px))"
      : "none";

    state.level = Boolean(enabled);
    return state.level;
  }

  /* ACTION HANDLERS */

  return {
    async startCamera() {
      await ensureCamera();
      refresh();
      notify("Camera ready");
    },

    async stopCamera() {
      requireStopped();
      stopZoomMotion();

      await camera.stop();
      refresh();
      notify("Camera off");
    },

    async switchCamera() {
      requireStopped();
      await ensureCamera();

      const result = await camera.switchCamera();

      refresh();
      notify("Camera switched");
      return result;
    },

    async setFacing(command = {}) {
      return setFacingValue(command.facing || "environment");
    },

    async setTorch(command = {}) {
      await ensureCamera();
      await camera.setTorch(Boolean(command.enabledValue));

      refresh();
      notify(command.enabledValue ? "Flash on" : "Flash off");
    },

    async setAudio(command = {}) {
      requireStopped();

      const result = await camera.setAudio(
        Boolean(command.enabledValue)
      );

      refresh();
      notify(command.enabledValue ? "Audio on" : "Audio off");

      return result;
    },

    async toggleMirror() {
      const mirrored = camera.video?.classList.contains("mirrored");
      return setMirrorValue(!mirrored);
    },

    async setMirror(command = {}) {
      return setMirrorValue(command.enabledValue);
    },

    async zoomIn(command = {}) {
      return zoomBy(1, command.step ?? 0.1);
    },

    async zoomOut(command = {}) {
      return zoomBy(-1, command.step ?? 0.1);
    },

    async setZoom(command = {}) {
      return setZoomValue(command.level);
    },

    async setZoomPercent(command = {}) {
      return setZoomPercentValue(command.percent);
    },

    async adjustZoomPercent(command = {}) {
      return adjustZoomPercentValue(
        command.direction || "in",
        command.percent ?? 10
      );
    },

    async setZoomLimit(command = {}) {
      const track = await requireCamera();
      const range = zoomRange(track);

      return setZoomValue(
        command.limit === "max" ? range.max : range.min
      );
    },

    async resetZoom() {
      const track = await requireCamera();
      const range = zoomRange(track);

      return setZoomValue(clamp(1, range.min, range.max));
    },

    async startCinematicZoom(command = {}) {
      const duration =
        command.durationSeconds ?? state.zoomDuration;

      return cinematicZoom(
        command.direction || "in",
        duration
      );
    },

    async stopCinematicZoom() {
      stopZoomMotion();
      notify("Zoom stopped");
    },

    async setZoomDuration(command = {}) {
      const seconds = clamp(Number(command.seconds), 2, 60);

      if (!Number.isFinite(seconds)) {
        throw new Error("Invalid zoom duration.");
      }

      state.zoomDuration = seconds;
      notify(`Zoom duration ${seconds} seconds`);
    },

    async setCameraMode(command = {}) {
      const next = command.mode || "standard";

      if (!supportedModes.has(next)) {
        throw new Error("Unknown camera mode.");
      }

      requireStopped();

      if (!["standard", "live-cinema", "portrait", "slow-motion"].includes(next)) {
        throw new Error(`${next} mode is not implemented yet.`);
      }

      if (typeof camera.setCreativeMode === "function") {
        if (next !== "standard") await ensureCamera();
        await camera.setCreativeMode(next);
      } else if (next !== "standard") {
        throw new Error("Cinematic capture is unavailable.");
      }
      if (next === "live-cinema" || next === "slow-motion") context.setMode?.("video");
      state.mode = next;
      notify(next === "live-cinema"
        ? "Cinema mode: color-graded video. Keep this tab visible while recording."
        : next === "portrait" ? "Portrait mode: camera background blur enabled."
          : next === "slow-motion" ? "Slow motion: video and audio export at half speed. Keep this tab visible."
          : "Standard mode selected.");

      return next;
    },

    async setFocusMode(command = {}) {
      return applyCameraConstraint(
        "focusMode",
        command.mode || "auto"
      );
    },

    async adjustFocus(command = {}) {
      return adjustNumericConstraint(
        "focusDistance",
        command.direction || "near",
        command.step
      );
    },

    async setExposureMode(command = {}) {
      return applyCameraConstraint(
        "exposureMode",
        command.mode || "auto"
      );
    },

    async adjustExposure(command = {}) {
      return adjustNumericConstraint(
        "exposureCompensation",
        command.direction || "up",
        command.step
      );
    },

    async setWhiteBalance(command = {}) {
      return applyCameraConstraint(
        "whiteBalanceMode",
        command.mode || "auto"
      );
    },

    async setPhotoQuality(command = {}) {
      const quality = command.quality || "high";

      if (!["standard", "high", "maximum"].includes(quality)) {
        throw new Error("Unknown photo quality.");
      }

      state.quality = quality;
      notify(`${quality} photo quality selected`);

      return quality;
    },

    async setFaceDetection(command = {}) {
      state.faceDetection = Boolean(command.enabledValue);

      notify(
        state.faceDetection
          ? "Face detection selected; processing not installed"
          : "Face detection off"
      );

      return state.faceDetection;
    },

    async setPortraitBlur(command = {}) {
      state.portraitBlur = Boolean(command.enabledValue);

      notify(
        state.portraitBlur
          ? "Portrait blur selected; processing not installed"
          : "Portrait blur off"
      );

      return state.portraitBlur;
    },

    async setGrid(command = {}) {
      return setGridValue(command.enabledValue);
    },

    async setLevel(command = {}) {
      return setLevelValue(command.enabledValue);
    },

    async showControls() {
      setControls(true);
    },

    async hideControls() {
      setControls(false);
    },

    async getCameraStatus() {
      const status = {
        active: Boolean(camera.stream),
        recording: Boolean(camera.recording),
        mode: state.mode,
        quality: state.quality,
        audio: Boolean(camera.audioEnabled),
        torch: Boolean(camera.torchEnabled),
        mirrored: Boolean(
          camera.video?.classList.contains("mirrored")
        ),
        faceDetection: state.faceDetection,
        portraitBlur: state.portraitBlur
      };

      notify(status.active ? "Camera active" : "Camera off");
      return status;
    },

    async resetCamera() {
      requireStopped();
      stopZoomMotion();

      try {
        const track = await requireCamera();
        const range = zoomRange(track);
        await setZoomValue(clamp(1, range.min, range.max));
      } catch (error) {
        console.warn("[Go Camera] Zoom reset unavailable:", error);
      }

      setMirrorValue(false);
      setGridValue(false);
      setLevelValue(false);

      state.mode = "standard";
      state.quality = "high";
      state.faceDetection = false;
      state.portraitBlur = false;
      state.zoomDuration = 10;

      if (camera.torchEnabled) {
        await camera.setTorch(false);
      }

      refresh();
      notify("Camera settings reset");
    }
  };
}
