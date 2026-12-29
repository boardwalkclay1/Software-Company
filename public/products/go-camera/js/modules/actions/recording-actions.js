/**
 * GO CAMERA - RECORDING ACTIONS
 * Go Time Software
 *
 * Uses existing GoRecorder and GoCamera modules.
 *
 * Start, stop, timed recording, microphone checks,
 * recording status and elapsed-time reporting.
 *
 * No hardcoded spoken phrases.
 * No additional imports.
 */

export function createRecordingActions(context) {
  const {
    recorder,
    camera,
    ensureCamera,
    setMode,
    ghost,
    updateStatus,
    message
  } = context;

  const MAX_DURATION = 3600;

  /* HELPERS */

  function validateDuration(value) {
    const duration = Number(value);

    if (
      !Number.isFinite(duration) ||
      duration < 1 ||
      duration > MAX_DURATION
    ) {
      throw new Error(
        `Recording duration must be between 1 and ${MAX_DURATION} seconds.`
      );
    }

    return duration;
  }

  function getDuration(command = {}) {
    if (
      command.minutes !== undefined &&
      command.minutes !== null
    ) {
      return validateDuration(
        Number(command.minutes) * 60
      );
    }

    return validateDuration(
      command.duration ?? 10
    );
  }

  function validateMicrophone() {
    if (!camera.audioEnabled) {
      throw new Error(
        "Microphone is disabled. Enable audio before recording."
      );
    }

    const audioTrack = camera.stream
      ?.getAudioTracks()
      .find(track =>
        track.readyState === "live" &&
        track.enabled
      );

    if (!audioTrack) {
      throw new Error(
        "No active microphone track. Check microphone permission."
      );
    }

    return audioTrack;
  }

  async function prepareRecording() {
    if (recorder.isRecording()) {
      throw new Error("Already recording.");
    }

    /*
     * Switch to video mode before starting.
     * The existing setMode() in index.js
     * updates the camera mode and UI.
     */

    setMode("video");

    await ensureCamera();

    /*
     * Video recording requires a live microphone.
     * The preview itself remains muted.
     */

    validateMicrophone();
  }

  /* ACTION HANDLERS */

  return {
    async startRecording() {
      await prepareRecording();

      await recorder.start();

      ghost.recordingStarted();
      updateStatus();

      message("Recording started");
      return true;
    },

    async stopRecording() {
      if (!recorder.isRecording()) {
        message("No recording is active");
        return false;
      }

      await recorder.stop();

      ghost.recordingStopped();
      updateStatus();

      message("Recording stopped and saved");
      return true;
    },

    async timedRecording(command = {}) {
      const duration = getDuration(command);

      await prepareRecording();

      await recorder.recordFor(duration);

      ghost.recordingStarted();
      updateStatus();

      message(`Recording for ${duration} seconds`);
      return true;
    },

    async getRecordingStatus() {
      const recording = recorder.isRecording();

      message(
        recording
          ? "Video recording is active"
          : "Video recording is not active"
      );

      return {
        recording,
        audioEnabled: Boolean(camera.audioEnabled)
      };
    },

    async getRecordingDuration() {
      const seconds = recorder.getElapsedSeconds();

      if (!recorder.isRecording()) {
        message("No recording is active");

        return {
          recording: false,
          seconds: 0
        };
      }

      const minutes = Math.floor(seconds / 60);
      const remainder = seconds % 60;

      message(
        `Recording time ${minutes} minutes ${remainder} seconds`
      );

      return {
        recording: true,
        seconds,
        minutes
      };
    }
  };
}
