/**
 * GO CAMERA - VIDEO RECORDING CONTROLLER
 * Go Time Software
 *
 * Video recording only.
 * No automatic recording during startup.
 * Supports JSON-configured timed recording.
 *
 * Checks microphone audio before recording.
 * Preserves existing public methods.
 */
import { renderSlowMotion } from "./slow-motion.js";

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
    this.captureMode = "standard";
    this.onProgress = options.onProgress || (() => {});
  }

  /* STATUS */

  isRecording() {
    return Boolean(this.camera?.recording);
  }

  /* AUDIO VALIDATION */

  validateAudio() {
    if (!this.camera?.audioEnabled) {
      throw new Error(
        "Video microphone is disabled. Enable audio before recording."
      );
    }

    const stream = this.camera.stream;

    if (!stream) {
      throw new Error(
        "Camera is not running."
      );
    }

    const audioTracks = stream.getAudioTracks();

    const activeTrack = audioTracks.find(track =>
      track.readyState === "live" &&
      track.enabled
    );

    if (!activeTrack) {
      throw new Error(
        "No active microphone track. Check microphone permission and restart the camera."
      );
    }

    return activeTrack;
  }

  /* START RECORDING */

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
      /*
       * Require microphone audio before starting.
       * This prevents silent recordings.
       */

      this.validateAudio();

      // Recording begins only after explicit user action.
      await this.camera.startRecording();

      this.captureMode = this.camera.creativeMode || "standard";
      this.startedAt = Date.now();
      this.onStatus("recording");

      if (seconds > 0) {
        this.timeoutId = setTimeout(() => {
          this.timeoutId = null;

          this.stop().catch(error => {
            console.error(
              "[Go Camera] Timed recording:",
              error
            );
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

  /* STOP RECORDING */

  async stop() {
    if (this.destroyed) {
      throw new Error("Recorder is unavailable.");
    }

    if (this.busy) {
      return null;
    }

    if (!this.isRecording()) {
      throw new Error("No active recording.");
    }

    this.busy = true;

    clearTimeout(this.timeoutId);
    this.timeoutId = null;

    try {
      let blob = await this.camera.stopRecording();

      if (!(blob instanceof Blob) || !blob.size) {
        throw new Error(
          "Recording stopped without valid video data."
        );
      }

      if (this.captureMode === "slow-motion") {
        this.onProgress("Rendering slow motion with audio. Keep this tab visible.");
        try {
          blob = await renderSlowMotion(blob);
        } catch (error) {
          await this.onComplete(blob);
          throw new Error(`Slow-motion export failed; the original video was saved: ${error.message}`);
        }
      }

      /*
       * onComplete saves the recording using
       * the existing Go Camera storage system.
       */

      await this.onComplete(blob);

      this.onStatus("saved");
      if (this.captureMode === "live-cinema" && this.camera.processInterrupted) {
        this.onProgress("Video saved, but frames may be missing because the tab was hidden.");
      }
      this.startedAt = null;

      return blob;
    } catch (error) {
      this.onError(error);
      throw error;
    } finally {
      this.busy = false;
    }
  }

  /* TIMED RECORDING */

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

  /* ELAPSED TIME */

  getElapsedSeconds() {
    if (!this.startedAt) {
      return 0;
    }

    return Math.floor(
      (Date.now() - this.startedAt) / 1000
    );
  }

  /* CLEANUP */

  destroy() {
    clearTimeout(this.timeoutId);
    this.timeoutId = null;

    this.destroyed = true;
    this.startedAt = null;
  }
}
