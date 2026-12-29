/**
 * GO CAMERA - CAMERA ACTIONS
 * Go Time Software
 *
 * Connects JSON commands to camera feature modules.
 * Dispatcher integration comes last.
 */

import { createZoomActions } from "./camera-zoom-actions.js";
import { createCinemaActions } from "./camera-cinema-actions.js";
import { createModeActions } from "./camera-mode-actions.js";
import { createPortraitActions } from "./camera-portrait-actions.js";
import { createQualityActions } from "./camera-quality-actions.js";

export function createCameraActions(context) {
  const {
    camera,
    ensureCamera,
    updateStatus,
    message,
    setControls
  } = context;

  const zoom = createZoomActions(context);
  const cinema = createCinemaActions(context);
  const modes = createModeActions(context);
  const portrait = createPortraitActions(context);
  const quality = createQualityActions(context);

  async function startCamera() {
    await ensureCamera();
    updateStatus();
    message("Camera ready");
  }

  async function stopCamera() {
    if (camera.recording) {
      throw new Error("Stop recording before closing camera.");
    }

    await camera.stop();
    updateStatus();
    message("Camera off");
  }

  async function switchCamera() {
    if (camera.recording) {
      throw new Error("Stop recording before switching cameras.");
    }

    await ensureCamera();

    const capabilities = await camera.switchCamera();

    updateStatus();
    message("Camera switched");

    return capabilities;
  }

  async function setFacing(command) {
    if (camera.recording) {
      throw new Error("Stop recording before switching cameras.");
    }

    await ensureCamera();

    if (typeof camera.setFacing !== "function") {
      throw new Error("Camera facing control is not available yet.");
    }

    const result = await camera.setFacing(command.facing);

    updateStatus();
    message("Camera direction updated");

    return result;
  }

  async function setTorch(command) {
    await ensureCamera();

    await camera.setTorch(Boolean(command.enabledValue));

    updateStatus();

    message(
      command.enabledValue ? "Flash on" : "Flash off"
    );
  }

  async function setAudio(command) {
    if (camera.recording) {
      throw new Error("Stop recording before changing audio.");
    }

    const result = await camera.setAudio(
      Boolean(command.enabledValue)
    );

    updateStatus();

    message(
      command.enabledValue ? "Audio on" : "Audio off"
    );

    return result;
  }

  function toggleMirror() {
    const preview = camera.video;

    if (!preview) {
      throw new Error("Camera preview unavailable.");
    }

    const mirrored = preview.classList.toggle("mirrored");

    message(mirrored ? "Mirror on" : "Mirror off");

    return mirrored;
  }

  function setMirror(command) {
    const preview = camera.video;

    if (!preview) {
      throw new Error("Camera preview unavailable.");
    }

    const enabled = Boolean(command.enabledValue);

    preview.classList.toggle("mirrored", enabled);

    message(enabled ? "Mirror on" : "Mirror off");

    return enabled;
  }

  function showControls() {
    setControls(true);
    message("Controls opened");
  }

  function hideControls() {
    setControls(false);
    message("Controls hidden");
  }

  function getCameraStatus() {
    const status = {
      active: Boolean(camera.stream),
      recording: Boolean(camera.recording),
      audio: Boolean(camera.audioEnabled),
      torch: Boolean(camera.torchEnabled),
      mirrored: Boolean(
        camera.video?.classList.contains("mirrored")
      )
    };

    message(
      status.active
        ? "Camera active"
        : "Camera off"
    );

    return status;
  }

  async function resetCamera() {
    if (camera.recording) {
      throw new Error("Stop recording before resetting camera.");
    }

    await cinema.stopCinematicZoom();

    await zoom.resetZoom();

    setMirror({ enabledValue: false });

    if (camera.torchEnabled) {
      await setTorch({ enabledValue: false });
    }

    await modes.setCameraMode({
      mode: "standard"
    });

    updateStatus();
    message("Camera settings reset");
  }

  return {
    startCamera,
    stopCamera,
    switchCamera,
    setFacing,
    setTorch,
    setAudio,
    toggleMirror,
    setMirror,
    showControls,
    hideControls,
    getCameraStatus,
    resetCamera,

    ...zoom,
    ...cinema,
    ...modes,
    ...portrait,
    ...quality
  };
}
