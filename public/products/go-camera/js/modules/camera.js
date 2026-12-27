/**
 * Go Camera - Camera engine
 * Handles camera access, photos, torch, zoom and video recording.
 * Gallery persistence will be connected in the storage module.
 */

export class GoCamera {
  constructor(videoElement, canvasElement) {
    this.video = videoElement;
    this.canvas = canvasElement;
    this.stream = null;
    this.recorder = null;
    this.chunks = [];
    this.facingMode = "environment";
    this.audioEnabled = true;
    this.torchEnabled = false;
    this.recording = false;
    this.recordingStarted = 0;
    this.recordingTimerId = null;
    this.onTimer = null;
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera access requires HTTPS or localhost and a supported browser.");
    }

    await this.stop();

    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: this.facingMode },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      },
      audio: this.audioEnabled
    });

    this.video.srcObject = this.stream;
    await this.video.play();
    return this.getCapabilities();
  }

  async stop() {
    if (this.recording) {
      throw new Error("Stop recording before closing the camera.");
    }

    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.torchEnabled = false;
  }

  getVideoTrack() {
    return this.stream?.getVideoTracks()[0] || null;
  }

  getCapabilities() {
    const track = this.getVideoTrack();
    return track?.getCapabilities?.() || {};
  }

  async switchCamera() {
    if (this.recording) throw new Error("Stop recording before switching cameras.");
    this.facingMode = this.facingMode === "environment" ? "user" : "environment";
    return this.start();
  }

  async setTorch(enabled) {
    const track = this.getVideoTrack();
    const capabilities = this.getCapabilities();

    if (!track || !capabilities.torch) {
      throw new Error("Torch control is not supported on this camera.");
    }

    await track.applyConstraints({
      advanced: [{ torch: Boolean(enabled) }]
    });

    this.torchEnabled = Boolean(enabled);
  }

  async setZoom(value) {
    const track = this.getVideoTrack();
    const zoom = this.getCapabilities().zoom;

    if (!track || !zoom) {
      throw new Error("Zoom control is unavailable on this camera.");
    }

    const level = Math.max(zoom.min, Math.min(zoom.max, Number(value)));
    await track.applyConstraints({ advanced: [{ zoom: level }] });
    return level;
  }

  async takePhoto() {
    if (!this.stream || !this.video.videoWidth) {
      throw new Error("Camera is not ready.");
    }

    const canvas = this.canvas;
    canvas.width = this.video.videoWidth;
    canvas.height = this.video.videoHeight;

    const context = canvas.getContext("2d");
    context.drawImage(this.video, 0, 0, canvas.width, canvas.height);

    return new Promise((resolve, reject) => {
      canvas.toBlob(
        blob => blob ? resolve(blob) : reject(new Error("Photo capture failed.")),
        "image/jpeg",
        0.92
      );
    });
  }

  async setAudio(enabled) {
    if (this.recording) {
      throw new Error("Stop recording before changing audio.");
    }

    this.audioEnabled = Boolean(enabled);
    if (this.stream) return this.start();
    return {};
  }

  startRecording() {
    if (!this.stream) throw new Error("Start the camera first.");
    if (this.recording) return;

    if (typeof MediaRecorder === "undefined") {
      throw new Error("Video recording is not supported in this browser.");
    }

    const types = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4"
    ];

    const mimeType = types.find(type => MediaRecorder.isTypeSupported(type));
    const options = mimeType ? { mimeType } : undefined;

    this.chunks = [];
    this.recorder = new MediaRecorder(this.stream, options);

    this.recorder.ondataavailable = event => {
      if (event.data.size > 0) this.chunks.push(event.data);
    };

    this.recorder.start(1000);
    this.recording = true;
    this.recordingStarted = Date.now();

    this.recordingTimerId = setInterval(() => {
      this.onTimer?.(Math.floor((Date.now() - this.recordingStarted) / 1000));
    }, 250);
  }

  stopRecording() {
    return new Promise((resolve, reject) => {
      if (!this.recorder || !this.recording) {
        reject(new Error("No active recording."));
        return;
      }

      const recorder = this.recorder;

      recorder.onstop = () => {
        clearInterval(this.recordingTimerId);
        this.recording = false;
        this.recorder = null;

        const type = recorder.mimeType || "video/webm";
        resolve(new Blob(this.chunks, { type }));
        this.chunks = [];
      };

      recorder.onerror = event => {
        clearInterval(this.recordingTimerId);
        this.recording = false;
        reject(event.error || new Error("Recording failed."));
      };

      recorder.stop();
    });
  }
}

export function downloadMedia(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
