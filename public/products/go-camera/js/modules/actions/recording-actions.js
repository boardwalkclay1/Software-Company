/**
 * GO CAMERA - RECORDING ACTIONS
 * Uses the existing GoRecorder module.
 */

export function createRecordingActions(context) {
  const {
    recorder,
    ensureCamera,
    setMode,
    ghost,
    updateStatus,
    message
  } = context;

  return {
    async startRecording() {
      await ensureCamera();

      if (recorder.isRecording()) {
        throw new Error("Already recording.");
      }

      setMode("video");
      await recorder.start();

      ghost.recordingStarted();
      updateStatus();
      message("Recording started");
    },

    async stopRecording() {
      if (!recorder.isRecording()) return;

      await recorder.stop();

      ghost.recordingStopped();
      updateStatus();
      message("Recording stopped");
    },

    async timedRecording(command) {
      const duration = Number(command.duration);

      if (
        !Number.isFinite(duration) ||
        duration <= 0 ||
        duration > 3600
      ) {
        throw new Error("Invalid recording duration.");
      }

      await ensureCamera();
      setMode("video");

      await recorder.recordFor(duration);

      ghost.recordingStarted();
      updateStatus();

      message(`Recording for ${duration} seconds`);
    }
  };
}
