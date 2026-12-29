/**
 * GO CAMERA - PHOTO ACTIONS
 * Go Time Software
 *
 * Uses existing GoBurst and GoCamera modules.
 * Supports JSON command parameters.
 *
 * No hardcoded spoken phrases.
 * No new modules.
 */

export function createPhotoActions(context) {
  const {
    burst,
    camera,
    ensureCamera,
    ghost,
    message,
    setMode,
    updateStatus
  } = context;

  const MAX_PHOTOS = 10;
  const MAX_INTERVAL_MS = 60000;

  /* HELPERS */

  function readNumber(value, fallback) {
    if (value === undefined || value === null || value === "") {
      return fallback;
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
      throw new Error("Invalid numeric photo parameter.");
    }

    return number;
  }

  function readInterval(command = {}) {
    /*
     * Existing commands can use intervalMs.
     * New JSON commands use interval in seconds.
     */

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
    if (!Number.isInteger(count) || count < 1 || count > MAX_PHOTOS) {
      throw new Error("Choose 1 to 10 photos.");
    }

    if (
      !Number.isFinite(intervalMs) ||
      intervalMs < 0 ||
      intervalMs > MAX_INTERVAL_MS
    ) {
      throw new Error("Photo interval must be between 0 and 60 seconds.");
    }
  }

  /* CAPTURE */

  async function capturePhotos(count, intervalMs) {
    validateCapture(count, intervalMs);

    if (burst.active) {
      throw new Error("Photo capture is already running.");
    }

    /*
     * Preserve the existing GoBurst behavior.
     * Recording compatibility depends on whether
     * GoBurst and GoCamera support shared capture.
     */

    if (camera.recording) {
      throw new Error(
        "Photo capture during video recording is not available."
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
  }

  /* PHOTO MODE */

  function switchMode(command = {}) {
    const nextMode = command.mode;

    if (nextMode !== "photo" && nextMode !== "video") {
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
      await capturePhotos(1, 0);
    },

    async takePhotos(command = {}) {
      const count = readNumber(command.count, 1);
      const intervalMs = readInterval(command);

      await capturePhotos(count, intervalMs);
    },

    async setMode(command = {}) {
      return switchMode(command);
    }
  };
}
