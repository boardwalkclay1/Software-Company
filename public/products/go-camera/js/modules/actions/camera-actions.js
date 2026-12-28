/**
 * GO CAMERA - CAMERA ACTIONS
 * Uses the existing GoCamera engine.
 */

export function createCameraActions(context) {
  const { camera, ensureCamera, updateStatus, message } = context;

  return {
    async switchCamera() {
      if (camera.recording) {
        throw new Error("Stop recording before switching cameras.");
      }

      await ensureCamera();
      const capabilities = await camera.switchCamera();

      updateStatus();
      message("Camera switched");

      return capabilities;
    },

    async setTorch(command) {
      await ensureCamera();

      await camera.setTorch(command.enabledValue);
      updateStatus();

      message(
        command.enabledValue ? "Flash on" : "Flash off"
      );
    },

    async setAudio(command) {
      if (camera.recording) {
        throw new Error("Stop recording before changing audio.");
      }

      const capabilities = await camera.setAudio(
        command.enabledValue
      );

      updateStatus();
      message(
        command.enabledValue ? "Audio on" : "Audio off"
      );

      return capabilities;
    },

    async zoomIn() {
      return changeZoom(1);
    },

    async zoomOut() {
      return changeZoom(-1);
    },

    async toggleMirror() {
      const preview = camera.video;
      const mirrored = preview.classList.toggle("mirrored");

      message(mirrored ? "Mirror on" : "Mirror off");
      return mirrored;
    }
  };

  async function changeZoom(direction) {
    const slider = document.getElementById("zoomSlider");

    if (slider.disabled) {
      throw new Error("Zoom unavailable.");
    }

    const step = Number(slider.step) || 0.1;
    const value = Number(slider.value) + direction * step;

    const result = await camera.setZoom(value);

    slider.value = result;

    document.getElementById("zoomValue").textContent =
      `${result.toFixed(1)}×`;

    return result;
  }
}
