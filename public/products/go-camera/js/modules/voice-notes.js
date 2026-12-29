/**
 * GO CAMERA - VOICE NOTES
 * Go Time Software
 *
 * Audio-only recording.
 * Separate from voice command recognition.
 *
 * Permission does not start recording.
 * Recording requires an explicit start() call.
 */

import { goStorage } from "./storage.js";

export class GoVoiceNotes {
  constructor(options = {}) {
    this.recorder = null;
    this.stream = null;
    this.chunks = [];

    this.recording = false;
    this.starting = false;
    this.stopping = false;
    this.destroyed = false;

    this.permissionGranted = false;

    this.onStart = options.onStart || (() => {});
    this.onStop = options.onStop || (() => {});
    this.onSaved = options.onSaved || (() => {});
    this.onError = options.onError || (() => {});
  }

  isSupported() {
    return Boolean(
      navigator.mediaDevices?.getUserMedia &&
      window.MediaRecorder
    );
  }

  isRecording() {
    return this.recording;
  }

  /**
   * Request microphone permission only.
   * Does not create or start a recording.
   */
  async requestPermission() {
    if (!this.isSupported()) {
      throw new Error(
        "Voice notes are not supported in this browser."
      );
    }

    if (this.destroyed) {
      throw new Error("Voice Notes is unavailable.");
    }

    let stream = null;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false
      });

      this.permissionGranted = true;

      return true;
    } catch (error) {
      this.permissionGranted = false;
      this.onError(error);
      throw error;
    } finally {
      // Permission is granted, but microphone capture stops.
      stream?.getTracks().forEach(track => track.stop());
    }
  }

  /**
   * Explicit recording trigger.
   * Only called from a Record Voice Note action.
   */
  async start() {
    if (!this.isSupported()) {
      throw new Error(
        "Voice notes are not supported in this browser."
      );
    }

    if (this.destroyed) {
      throw new Error("Voice Notes is unavailable.");
    }

    if (this.recording || this.starting || this.stopping) {
      throw new Error("A voice note is already active.");
    }

    this.starting = true;

    try {
      // Microphone access occurs only when start is requested.
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false
      });

      if (this.destroyed) {
        throw new Error("Voice Notes was closed.");
      }

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4"
      ];

      const mimeType = preferredTypes.find(type =>
        MediaRecorder.isTypeSupported(type)
      );

      this.recorder = mimeType
        ? new MediaRecorder(this.stream, { mimeType })
        : new MediaRecorder(this.stream);

      this.chunks = [];

      this.recorder.ondataavailable = event => {
        if (event.data?.size > 0) {
          this.chunks.push(event.data);
        }
      };

      this.recorder.start();

      this.recording = true;
      this.permissionGranted = true;

      this.onStart();

      return true;
    } catch (error) {
      this.cleanup();
      this.onError(error);
      throw error;
    } finally {
      this.starting = false;
    }
  }

  /**
   * Stop and save the current voice note.
   */
  async stop(name = "") {
    if (!this.recorder || !this.recording) {
      return null;
    }

    if (this.stopping) return null;

    this.stopping = true;

    const recorder = this.recorder;

    return new Promise((resolve, reject) => {
      recorder.onerror = event => {
        const error = event.error ||
          new Error("Voice note recording failed.");

        this.cleanup();
        this.onError(error);
        reject(error);
      };

      recorder.onstop = async () => {
        try {
          const mimeType = recorder.mimeType || "audio/webm";

          const blob = new Blob(this.chunks, {
            type: mimeType
          });

          if (!blob.size) {
            throw new Error("Voice note is empty.");
          }

          const stamp = new Date()
            .toISOString()
            .replace(/[:.]/g, "-");

          const extension = mimeType.includes("mp4")
            ? "m4a"
            : mimeType.includes("ogg")
              ? "ogg"
              : "webm";

          const fileName = String(name).trim() ||
            `go-camera-voice-note-${stamp}.${extension}`;

          const saved = await goStorage.save(blob, {
            name: fileName,
            type: "audio",
            category: "Voice Notes",
            createdAt: new Date().toISOString(),
            favorite: false,
            tags: []
          });

          this.cleanup();

          this.onStop();
          this.onSaved(saved);

          resolve(saved);
        } catch (error) {
          this.cleanup();
          this.onError(error);
          reject(error);
        }
      };

      try {
        recorder.stop();
        this.recording = false;
      } catch (error) {
        this.cleanup();
        this.onError(error);
        reject(error);
      }
    });
  }

  /**
   * Manual toggle only.
   */
  async toggle() {
    if (this.recording) {
      return this.stop();
    }

    await this.start();
    return null;
  }

  /**
   * Stop microphone tracks and reset recorder state.
   */
  cleanup() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
    }

    this.stream = null;
    this.recorder = null;
    this.chunks = [];

    this.recording = false;
    this.starting = false;
    this.stopping = false;
  }

  /**
   * Shut down without saving an unfinished note.
   */
  destroy() {
    this.destroyed = true;

    if (this.recorder?.state === "recording") {
      this.recorder.onstop = null;
      this.recorder.onerror = null;

      try {
        this.recorder.stop();
      } catch (error) {
        console.warn(
          "[Go Camera] Voice Notes shutdown:",
          error
        );
      }
    }

    this.cleanup();
  }
}
