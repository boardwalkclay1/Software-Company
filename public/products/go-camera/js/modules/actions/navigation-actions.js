/**
 * GO CAMERA - NAVIGATION ACTIONS
 * Go Time Software
 */

export function createNavigationActions(context) {
  const {
    showGallery,
    showSettings,
    setControls,
    ensureCamera,
    message
  } = context;

  return {
    async openCamera() {
      await showGallery(false);
      showSettings(false);
      setControls(false);

      await ensureCamera();

      message("Camera ready");
    },

    async openGallery(command) {
      await showGallery(true, command.filter || "all");
    },

    async openSettings() {
      showSettings(true);
    },

    async closeSettings() {
      showSettings(false);
    },

    async showControls() {
      setControls(true);
    },

    async hideControls() {
      setControls(false);
    }
  };
}
