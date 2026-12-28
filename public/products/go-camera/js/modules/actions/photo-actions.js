/**
 * GO CAMERA - PHOTO ACTIONS
 * Uses the existing GoBurst module.
 */

export function createPhotoActions(context) {
  const {
    burst,
    camera,
    ensureCamera,
    ghost,
    message
  } = context;

  return {
    async takePhoto() {
      await capturePhotos(1, 0);
    },

    async takePhotos(command) {
      const count = Number(command.count || 1);
      const interval = Number(command.intervalMs ?? 500);

      await capturePhotos(count, interval);
    }
  };

  async function capturePhotos(count, intervalMs) {
    if (camera.recording || burst.active) {
      throw new Error("Camera is busy.");
    }

    if (!Number.isInteger(count) || count < 1 || count > 10) {
      throw new Error("Choose 1 to 10 photos.");
    }

    if (
      !Number.isFinite(intervalMs) ||
      intervalMs < 0 ||
      intervalMs > 60000
    ) {
      throw new Error("Invalid photo interval.");
    }

    await ensureCamera();

    await burst.capture(count, intervalMs);

    ghost.photoTaken();
    message(`${count} photo(s) captured`);
  }
}
