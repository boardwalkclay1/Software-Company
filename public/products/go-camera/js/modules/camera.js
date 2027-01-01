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
    this.creativeMode = "standard";
    this.processedTrack = null;
    this.processFrame = null;
    this.beforeSlowConstraints = null;
    this.processInterrupted = false;
  }

  async setCreativeMode(mode) {
    if (this.recording) throw new Error("Stop recording before changing camera modes.");
    if (!["standard", "live-cinema", "portrait", "slow-motion"].includes(mode)) throw new Error(`${mode} mode is not implemented yet.`);
    if ((mode === "slow-motion" && this.creativeMode === "portrait") ||
        (mode === "portrait" && this.creativeMode === "slow-motion")) {
      throw new Error("Switch to standard mode before changing between portrait and slow motion.");
    }
    if (mode === "live-cinema") {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      if (!context || !("filter" in context) || !canvas.captureStream) {
        throw new Error("Cinematic capture is not supported by this browser.");
      }
    }
    if (mode === "portrait") {
      const track = this.getVideoTrack();
      const supported = track?.getCapabilities?.().backgroundBlur;
      if (!track?.applyConstraints || !(supported === true || (Array.isArray(supported) && supported.includes(true)))) {
        throw new Error("Portrait background blur is not supported by this camera and browser.");
      }
      await track.applyConstraints({ advanced: [{ backgroundBlur: true }] });
      if (track.getSettings?.().backgroundBlur !== true) {
        await track.applyConstraints({ advanced: [{ backgroundBlur: false }] });
        throw new Error("This camera could not enable portrait background blur.");
      }
    } else if (this.creativeMode === "portrait") {
      const track = this.getVideoTrack();
      if (track) {
        await track.applyConstraints({ advanced: [{ backgroundBlur: false }] });
        if (track.getSettings?.().backgroundBlur === true) {
          throw new Error("This camera could not disable portrait background blur.");
        }
      }
    }
    if (mode === "slow-motion") {
      const probe = document.createElement("video");
      const canvas = document.createElement("canvas");
      if (!(probe.captureStream || probe.mozCaptureStream) || !canvas.captureStream ||
          typeof MediaRecorder === "undefined" ||
          !["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].some(type =>
            MediaRecorder.isTypeSupported(type))) {
        throw new Error("This browser cannot export slow-motion video with audio.");
      }
      const track = this.getVideoTrack();
      const rate = track?.getCapabilities?.().frameRate;
      if (!track?.applyConstraints || !rate || rate.max < 50) {
        throw new Error("Slow motion requires a camera and browser that support at least 50 frames per second.");
      }
      const previous = track.getConstraints?.() || {};
      await track.applyConstraints({ ...previous, frameRate: { min: 50, ideal: 60 } });
      if (!(track.getSettings?.().frameRate >= 50)) {
        await track.applyConstraints(previous);
        throw new Error("The camera could not enable high-frame-rate capture.");
      }
      this.beforeSlowConstraints ??= previous;
    } else if (this.creativeMode === "slow-motion") {
      const track = this.getVideoTrack();
      if (track) await track.applyConstraints(this.beforeSlowConstraints || {});
      this.beforeSlowConstraints = null;
    }
    this.creativeMode = mode;
    this.video.style.filter = mode === "live-cinema" ? "contrast(125%) saturate(85%)" : "";
  }

  stopProcessedCapture() {
    if (this.processFrame !== null) cancelAnimationFrame(this.processFrame);
    this.processFrame = null;
    this.processedTrack?.stop();
    this.processedTrack = null;
  }

  createRecordingStream() {
    if (this.creativeMode !== "live-cinema") return this.stream;
    if (!this.video.videoWidth || !this.video.videoHeight) throw new Error("Camera preview is not ready.");
    const canvas = document.createElement("canvas");
    canvas.width = this.video.videoWidth;
    canvas.height = this.video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context || !("filter" in context) || !canvas.captureStream) {
      throw new Error("Cinematic capture is not supported by this browser.");
    }
    context.filter = "contrast(125%) saturate(85%)";
    const draw = () => {
      context.drawImage(this.video, 0, 0, canvas.width, canvas.height);
      this.processFrame = requestAnimationFrame(draw);
    };
    draw();
    this.processInterrupted = false;
    try {
      const stream = canvas.captureStream(30);
      this.processedTrack = stream.getVideoTracks()[0];
      if (!this.processedTrack) throw new Error("Unable to create cinematic video.");
      for (const track of this.stream.getAudioTracks()) stream.addTrack(track);
      return stream;
    } catch (error) {
      this.stopProcessedCapture();
      throw error;
    }
  }

  /* CAMERA START */

  async start({ exactFacing = false } = {}) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "Camera access requires HTTPS or localhost and a supported browser."
      );
    }

    await this.stop();

    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { [exactFacing ? "exact" : "ideal"]: this.facingMode },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      },
      audio: this.audioEnabled
    });

    if (["portrait", "slow-motion"].includes(this.creativeMode)) {
      try {
        this.beforeSlowConstraints = null;
        await this.setCreativeMode(this.creativeMode);
      } catch (error) {
        this.stream.getTracks().forEach(track => track.stop());
        this.stream = null;
        throw error;
      }
    }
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

  async setFacing(facing) {
    if (!["user", "environment"].includes(facing)) throw new Error("Unknown camera facing.");
    if (this.recording) throw new Error("Stop recording before switching cameras.");
    if (this.stream && this.facingMode === facing &&
        this.getVideoTrack()?.getSettings?.().facingMode === facing) {
      return this.getCapabilities();
    }
    const previous = this.facingMode;
    this.facingMode = facing;
    try {
      return await this.start({ exactFacing: true });
    } catch (error) {
      this.facingMode = previous;
      throw error;
    }
  }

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

    context.filter = this.creativeMode === "live-cinema" ? "contrast(125%) saturate(85%)" : "none";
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
    if (this.creativeMode === "live-cinema" && document.hidden) {
      throw new Error("Keep the tab visible while recording in cinema mode.");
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

    try {
      this.recorder = new MediaRecorder(this.createRecordingStream(), options);
    } catch (error) {
      this.stopProcessedCapture();
      throw error;
    }

    this.recorder.ondataavailable = event => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    if (this.creativeMode === "live-cinema") {
      this.visibilityHandler = () => {
        if (document.hidden && this.recording) this.processInterrupted = true;
      };
      document.addEventListener("visibilitychange", this.visibilityHandler);
    }

    try {
      this.recorder.start(1000);
    } catch (error) {
      this.stopProcessedCapture();
      if (this.visibilityHandler) document.removeEventListener("visibilitychange", this.visibilityHandler);
      this.visibilityHandler = null;
      this.recorder = null;
      throw error;
    }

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
        this.stopProcessedCapture();
        if (this.visibilityHandler) document.removeEventListener("visibilitychange", this.visibilityHandler);
        this.visibilityHandler = null;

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
        this.stopProcessedCapture();
        if (this.visibilityHandler) document.removeEventListener("visibilitychange", this.visibilityHandler);
        this.visibilityHandler = null;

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
