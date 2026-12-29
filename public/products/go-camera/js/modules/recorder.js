/**
 * GO CAMERA - VIDEO RECORDING CONTROLLER
 * Go Time Software
 *
 * Video recording only.
 * No automatic recording during startup.
 * Supports JSON-configured timed recording.
 */

export class GoRecorder {
  constructor(camera, options = {}) {
    this.camera = camera;

    this.onComplete = options.onComplete || (async () => {});
    this.onStatus = options.onStatus || (() => {});
    this.onError = options.onError || (() => {});

    this.timeoutId = null;
    this.busy = false;
    this.starting = false;
    this.destroyed = false;

    this.maxDuration = 3600;
    this.startedAt = null;
  }

  isRecording() {
    return Boolean(this.camera?.recording);
  }

  async start(duration = 0) {
    if (this.destroyed) {
      throw new Error("Recorder is unavailable.");
    }

    if (this.busy || this.starting || this.isRecording()) {
      throw new Error("Recording is already active.");
    }

    const seconds = Number(duration);

    if (
      !Number.isFinite(seconds) ||
      seconds < 0 ||
      seconds > this.maxDuration
    ) {
      throw new Error(
        `Recording duration must be between 0 and ${this.maxDuration} seconds.`
      );
    }

    this.starting = true;

    try {
      // Video capture begins only when explicitly requested.
      await this.camera.startRecording();

      this.startedAt = Date.now();
      this.onStatus("recording");

      if (seconds > 0) {
        this.timeoutId = setTimeout(() => {
          this.timeoutId = null;

          this.stop().catch(error => {
            console.error("[Go Camera] Timed recording:", error);
          });
        }, seconds * 1000);
      }

      return true;
    } catch (error) {
      this.onError(error);
      throw error;
    } finally {
      this.starting = false;
    }
  }

  async stop() {
    if (this.destroyed) {
      throw new Error("Recorder is unavailable.");
    }

    if (this.busy) return null;

    if (!this.isRecording()) {
      throw new Error("No active recording.");
    }

    this.busy = true;

    clearTimeout(this.timeoutId);
    this.timeoutId = null;

    try {
      const blob = await this.camera.stopRecording();

      if (!(blob instanceof Blob) || !blob.size) {
        throw new Error(
          "Recording stopped without valid video data."
        );
      }

      await this.onComplete(blob);

      this.onStatus("saved");
      this.startedAt = null;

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

    if (
      !Number.isFinite(duration) ||
      duration < 1 ||
      duration > this.maxDuration
    ) {
      throw new Error(
        `Choose a recording duration from 1 to ${this.maxDuration} seconds.`
      );
    }

    return this.start(duration);
  }

  getElapsedSeconds() {
    if (!this.startedAt) return 0;

    return Math.floor(
      (Date.now() - this.startedAt) / 1000
    );
  }

  destroy() {
    clearTimeout(this.timeoutId);
    this.timeoutId = null;

    this.destroyed = true;
    this.startedAt = null;
  }
}
