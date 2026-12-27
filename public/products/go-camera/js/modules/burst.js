/**
 * Go Camera - Burst Photo Controller
 * Capture sequences of 1 to 10 photos.
 */

export class GoBurst {
  constructor(camera, options = {}) {
    this.camera = camera;
    this.onPhoto = options.onPhoto || (async () => {});
    this.onProgress = options.onProgress || (() => {});
    this.onComplete = options.onComplete || (() => {});

    this.active = false;
    this.cancelled = false;
  }

  async capture(count = 1, interval = 500) {
    const total = Number(count);
    const delay = Number(interval);

    if (!Number.isInteger(total) || total < 1 || total > 10) {
      throw new Error("Photo count must be between 1 and 10.");
    }

    if (!Number.isFinite(delay) || delay < 0) {
      throw new Error("Invalid capture interval.");
    }

    if (this.active) {
      throw new Error("A photo sequence is already running.");
    }

    if (!this.camera.stream || this.camera.recording) {
      throw new Error("Camera must be ready and not recording.");
    }

    this.active = true;
    this.cancelled = false;

    const photos = [];

    try {
      for (let i = 0; i < total; i++) {
        if (this.cancelled) break;

        const blob = await this.camera.takePhoto();
        photos.push(blob);

        await this.onPhoto(blob, i + 1, total);
        this.onProgress(i + 1, total);

        if (i < total - 1 && !this.cancelled) {
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }

      this.onComplete(photos);
      return photos;
    } finally {
      this.active = false;
    }
  }

  cancel() {
    this.cancelled = true;
  }

  isActive() {
    return this.active;
  }
}
