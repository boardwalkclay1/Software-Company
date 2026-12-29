/**
 * GO CAMERA - VOICE NOTES
 * Go Time Software
 *
 * Audio-only notes stored in the media gallery.
 * Separate from voice command recognition.
 */

import { goStorage } from "./storage.js";

export class GoVoiceNotes {
  constructor(options = {}) {
    this.recorder = null;
    this.stream = null;
    this.chunks = [];
    this.recording = false;
    this.starting = false;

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

  async start() {
    if (!this.isSupported()) {
      throw new Error(
        "Voice notes are not supported in this browser."
      );
    }

    if (this.recording || this.starting) {
      throw new Error("A voice note is already active.");
    }

    this.starting = true;

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false
      });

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
      this.onStart();
    } catch (error) {
      this.cleanup();
      this.onError(error);
      throw error;
    } finally {
      this.starting = false;
    }
  }

  async stop(name = "") {
    if (!this.recorder || !this.recording) {
      return null;
    }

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
            : mimeType.includes("ogg") ? "ogg" : "webm";

          const fileName = name.trim() ||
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
        reject(error);
      }
    });
  }

  cleanup() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
    }

    this.stream = null;
    this.recorder = null;
    this.chunks = [];
    this.recording = false;
    this.starting = false;
  }

  async toggle() {
    if (this.recording) {
      return this.stop();
    }

    await this.start();
    return null;
  }

  destroy() {
    if (this.recorder?.state === "recording") {
      this.recorder.onstop = null;
      this.recorder.stop();
    }

    this.cleanup();
  }
}
