/**
 * Go Camera - Recording Controller
 * Works with the existing GoCamera engine.
 */

export class GoRecorder {
  constructor(camera, options = {}) {
    this.camera = camera;
    this.onComplete = options.onComplete || (async () => {});
    this.onStatus = options.onStatus || (() => {});
    this.onError = options.onError || (() => {});

    this.timeoutId = null;
    this.busy = false;
  }

  async start(duration = 0) {
    if (this.busy || this.camera.recording) {
      throw new Error("Recording is already active.");
    }

    this.camera.startRecording();
    this.onStatus("recording");

    if (duration > 0) {
      this.timeoutId = setTimeout(() => {
        this.stop().catch(error => this.onError(error));
      }, duration * 1000);
    }
  }

  async stop() {
    if (this.busy) return;

    if (!this.camera.recording) {
      throw new Error("No active recording.");
    }

    this.busy = true;
    clearTimeout(this.timeoutId);
    this.timeoutId = null;

    try {
      const blob = await this.camera.stopRecording();

      await this.onComplete(blob);
      this.onStatus("saved");

      return blob;
    } catch (error) {
      this.onError(error);
      throw error;
    } finally {
      this.busy = false;
    }
  }

  async recordFor(seconds) {
    const duration = Number(seconds);

    if (![10, 20, 30].includes(duration)) {
      throw new Error("Choose 10, 20, or 30 seconds.");
    }

    return this.start(duration);
  }

  isRecording() {
    return Boolean(this.camera.recording);
  }

  destroy() {
    clearTimeout(this.timeoutId);
    this.timeoutId = null;
  }
}
