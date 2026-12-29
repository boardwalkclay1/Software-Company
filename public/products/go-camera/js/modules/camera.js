/**
 * GO CAMERA - CAMERA ENGINE
 * Go Time Software
 *
 * Camera access, photos, torch, zoom,
 * microphone audio and video recording.
 *
 * Preserves existing public methods.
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

  /* CAMERA START */

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "Camera access requires HTTPS or localhost and a supported browser."
      );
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

    // Never play microphone audio through the live preview.
    this.video.muted = true;
    this.video.playsInline = true;

    await this.video.play();

    return this.getCapabilities();
  }

  /* CAMERA STOP */

  async stop() {
    if (this.recording) {
      throw new Error(
        "Stop recording before closing the camera."
      );
    }

    if (this.recordingTimerId !== null) {
      clearInterval(this.recordingTimerId);
      this.recordingTimerId = null;
    }

    this.stream?.getTracks().forEach(track => track.stop());

    this.stream = null;
    this.video.srcObject = null;
    this.torchEnabled = false;
  }

  /* TRACKS */

  getVideoTrack() {
    return this.stream?.getVideoTracks()[0] || null;
  }

  getAudioTrack() {
    return this.stream?.getAudioTracks()[0] || null;
  }

  getCapabilities() {
    const track = this.getVideoTrack();
    return track?.getCapabilities?.() || {};
  }

  /* SWITCH CAMERA */

  async switchCamera() {
    if (this.recording) {
      throw new Error(
        "Stop recording before switching cameras."
      );
    }

    this.facingMode =
      this.facingMode === "environment"
        ? "user"
        : "environment";

    return this.start();
  }

  /* TORCH */

  async setTorch(enabled) {
    const track = this.getVideoTrack();
    const capabilities = this.getCapabilities();

    if (!track || !capabilities.torch) {
      throw new Error(
        "Torch control is not supported on this camera."
      );
    }

    await track.applyConstraints({
      advanced: [{ torch: Boolean(enabled) }]
    });

    this.torchEnabled = Boolean(enabled);
  }

  /* ZOOM */

  async setZoom(value) {
    const track = this.getVideoTrack();
    const zoom = this.getCapabilities().zoom;

    if (!track || !zoom) {
      throw new Error(
        "Zoom control is unavailable on this camera."
      );
    }

    const level = Math.max(
      zoom.min,
      Math.min(zoom.max, Number(value))
    );

    await track.applyConstraints({
      advanced: [{ zoom: level }]
    });

    return level;
  }

  /* PHOTO */

  async takePhoto() {
    if (!this.stream || !this.video.videoWidth) {
      throw new Error("Camera is not ready.");
    }

    const canvas = this.canvas;

    canvas.width = this.video.videoWidth;
    canvas.height = this.video.videoHeight;

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Photo canvas is unavailable.");
    }

    context.drawImage(
      this.video,
      0,
      0,
      canvas.width,
      canvas.height
    );

    return new Promise((resolve, reject) => {
      canvas.toBlob(
        blob => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error("Photo capture failed."));
          }
        },
        "image/jpeg",
        0.92
      );
    });
  }

  /* MICROPHONE AUDIO */

  async setAudio(enabled) {
    if (this.recording) {
      throw new Error(
        "Stop recording before changing audio."
      );
    }

    const next = Boolean(enabled);

    if (this.audioEnabled === next) {
      return this.getCapabilities();
    }

    this.audioEnabled = next;

    if (this.stream) {
      return this.start();
    }

    return {};
  }

  /* VIDEO RECORDING */

  startRecording() {
    if (!this.stream) {
      throw new Error("Start the camera first.");
    }

    if (this.recording) {
      return;
    }

    if (typeof MediaRecorder === "undefined") {
      throw new Error(
        "Video recording is not supported in this browser."
      );
    }

    const videoTrack = this.getVideoTrack();

    if (!videoTrack || videoTrack.readyState !== "live") {
      throw new Error("No active video track.");
    }

    /*
     * Check microphone availability before recording.
     * The live preview remains muted to prevent feedback.
     */

    if (this.audioEnabled) {
      const audioTrack = this.getAudioTrack();

      if (
        !audioTrack ||
        audioTrack.readyState !== "live" ||
        !audioTrack.enabled
      ) {
        throw new Error(
          "Microphone audio is enabled but no live audio track is available."
        );
      }
    }

    const types = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4"
    ];

    const mimeType = types.find(type =>
      MediaRecorder.isTypeSupported(type)
    );

    const options = mimeType
      ? { mimeType }
      : undefined;

    this.chunks = [];

    this.recorder = new MediaRecorder(
      this.stream,
      options
    );

    this.recorder.ondataavailable = event => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.recorder.start(1000);

    this.recording = true;
    this.recordingStarted = Date.now();

    this.recordingTimerId = setInterval(() => {
      const seconds = Math.floor(
        (Date.now() - this.recordingStarted) / 1000
      );

      this.onTimer?.(seconds);
    }, 250);
  }

  /* STOP RECORDING */

  stopRecording() {
    return new Promise((resolve, reject) => {
      if (!this.recorder || !this.recording) {
        reject(new Error("No active recording."));
        return;
      }

      const recorder = this.recorder;

      recorder.onstop = () => {
        if (this.recordingTimerId !== null) {
          clearInterval(this.recordingTimerId);
          this.recordingTimerId = null;
        }

        this.recording = false;
        this.recorder = null;

        const type = recorder.mimeType || "video/webm";

        const blob = new Blob(this.chunks, {
          type
        });

        this.chunks = [];

        resolve(blob);
      };

      recorder.onerror = event => {
        if (this.recordingTimerId !== null) {
          clearInterval(this.recordingTimerId);
          this.recordingTimerId = null;
        }

        this.recording = false;
        this.recorder = null;

        reject(
          event.error || new Error("Recording failed.")
        );
      };

      recorder.stop();
    });
  }
}

/* DOWNLOAD MEDIA */

export function downloadMedia(blob, filename) {
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60000);
}
