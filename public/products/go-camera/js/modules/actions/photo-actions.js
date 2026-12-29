/**
 * GO CAMERA - PHOTO ACTIONS
 * Go Time Software
 *
 * Uses existing GoCamera and GoBurst modules.
 *
 * Supports:
 * - Single photo capture
 * - Burst photography
 * - Timed photo sequences
 * - Photo/video mode switching
 * - Photos during video recording
 *
 * No hardcoded spoken phrases.
 * No additional modules.
 */

export function createPhotoActions(context) {
  const {
    burst,
    camera,
    ensureCamera,
    ghost,
    message,
    setMode,
    updateStatus,
    getSettings,
    createMetadata,
    goStorage,
    refreshGallery
  } = context;

  const MAX_PHOTOS = 10;
  const MAX_INTERVAL_MS = 60000;

  /* HELPERS */

  function readNumber(value, fallback) {
    if (
      value === undefined ||
      value === null ||
      value === ""
    ) {
      return fallback;
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
      throw new Error("Invalid numeric photo parameter.");
    }

    return number;
  }

  function readInterval(command = {}) {
    if (
      command.intervalMs !== undefined &&
      command.intervalMs !== null
    ) {
      return readNumber(command.intervalMs, 500);
    }

    const seconds = readNumber(command.interval, 0.5);
    return seconds * 1000;
  }

  function validateCapture(count, intervalMs) {
    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > MAX_PHOTOS
    ) {
      throw new Error("Choose 1 to 10 photos.");
    }

    if (
      !Number.isFinite(intervalMs) ||
      intervalMs < 0 ||
      intervalMs > MAX_INTERVAL_MS
    ) {
      throw new Error(
        "Photo interval must be between 0 and 60 seconds."
      );
    }
  }

  /* SAVE SINGLE PHOTO */

  async function savePhoto(blob) {
    if (!(blob instanceof Blob) || !blob.size) {
      throw new Error("Photo capture produced no image.");
    }

    await goStorage.open();

    const settings = getSettings();
    const metadata = await createMetadata(settings.metadata);

    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, "-");

    await goStorage.save(blob, {
      ...metadata,
      type: "photo",
      name: `go-camera-photo-${stamp}.jpg`
    });

    /*
     * Refresh Gallery after saving.
     * The existing Gallery handles rendering.
     */

    if (typeof refreshGallery === "function") {
      await refreshGallery();
    }
  }

  /* SINGLE PHOTO */

  async function captureSinglePhoto() {
    await ensureCamera();

    const blob = await camera.takePhoto();

    await savePhoto(blob);

    ghost.photoTaken();
    message("Photo captured and saved");

    return blob;
  }

  /* MULTIPLE PHOTOS */

  async function capturePhotos(count, intervalMs) {
    validateCapture(count, intervalMs);

    if (burst.active) {
      throw new Error("Photo capture is already running.");
    }

    if (camera.recording) {
      throw new Error(
        "Burst photography is unavailable during video recording."
      );
    }

    await ensureCamera();

    await burst.capture(count, intervalMs);

    ghost.photoTaken();

    message(
      count === 1
        ? "Photo captured"
        : `${count} photos captured`
    );

    return true;
  }

  /* MODE SWITCHING */

  function switchMode(command = {}) {
    const nextMode = command.mode;

    if (
      nextMode !== "photo" &&
      nextMode !== "video"
    ) {
      throw new Error("Invalid camera mode.");
    }

    if (camera.recording) {
      throw new Error(
        "Stop recording before switching camera modes."
      );
    }

    setMode(nextMode);
    updateStatus();

    message(
      nextMode === "photo"
        ? "Photo mode ready"
        : "Video mode ready"
    );

    return nextMode;
  }

  /* REGISTER ACTIONS */

  return {
    async takePhoto() {
      return captureSinglePhoto();
    },

    async takePhotos(command = {}) {
      const count = readNumber(command.count, 1);
      const intervalMs = readInterval(command);

      if (count === 1) {
        return captureSinglePhoto();
      }

      return capturePhotos(count, intervalMs);
    },

    async setMode(command = {}) {
      return switchMode(command);
    }
  };
}
