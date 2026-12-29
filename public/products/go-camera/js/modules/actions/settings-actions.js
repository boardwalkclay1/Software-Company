/**
 * GO CAMERA - SETTINGS ACTIONS
 * Go Time Software
 *
 * Voice-controlled menus, settings and zoom.
 * Uses existing context functions.
 *
 * No hardcoded spoken phrases.
 * No additional imports.
 */

export function createSettingsActions(context) {
  const {
    camera,
    ensureCamera,
    setControls,
    showSettings,
    updateSettings,
    message
  } = context;

  const $ = id => document.getElementById(id);

  const app = $("goCameraApp");
  const settingsPanel = $("settingsPanel");
  const zoomSlider = $("zoomSlider");

  /* MENU */

  function controlsAreOpen() {
    return Boolean(app?.classList.contains("controls-open"));
  }

  function setMenu(open) {
    setControls(Boolean(open));

    message(open ? "Camera controls opened" : "Camera controls hidden");
    return Boolean(open);
  }

  /* SETTINGS */

  function settingsAreOpen() {
    return Boolean(
      settingsPanel &&
      !settingsPanel.classList.contains("hidden")
    );
  }

  function setSettings(open) {
    showSettings(Boolean(open));
    message(open ? "Settings opened" : "Settings closed");
    return Boolean(open);
  }

  function scrollSettings(command = {}) {
    if (!settingsPanel) {
      throw new Error("Settings panel is unavailable.");
    }

    if (!settingsAreOpen()) {
      showSettings(true);
    }

    const direction = command.direction === "up" ? -1 : 1;
    const distance = Math.max(
      50,
      Math.min(1000, Number(command.distance) || 300)
    );

    settingsPanel.scrollBy({
      top: direction * distance,
      behavior: "smooth"
    });

    return true;
  }

  function navigateSection(command = {}) {
    if (!settingsPanel) {
      throw new Error("Settings panel is unavailable.");
    }

    const section = String(command.section || "").toLowerCase();

    const targets = {
      camera: ["cameraSettings", "cameraSection"],
      voice: ["voiceSettings", "voiceSection"],
      metadata: ["metadataSettings", "metadataSection"]
    };

    if (!targets[section]) {
      throw new Error("Unknown settings section.");
    }

    showSettings(true);

    const target = targets[section]
      .map(id => $(id))
      .find(Boolean);

    if (!target) {
      throw new Error(
        `Settings section ${section} was not found.`
      );
    }

    target.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    message(`${section} settings`);
    return true;
  }

  /* PREFERENCES */

  function setPhotoTimer(command = {}) {
    const seconds = Number(command.seconds);

    if (
      !Number.isInteger(seconds) ||
      seconds < 0 ||
      seconds > 60
    ) {
      throw new Error("Photo timer must be 0 to 60 seconds.");
    }

    updateSettings("camera", {
      timerSeconds: seconds
    });

    if ($("timerSetting")) {
      $("timerSetting").value = String(seconds);
    }

    message(`Photo timer set to ${seconds} seconds`);
    return seconds;
  }

  function setLocationSaving(command = {}) {
    const enabled = command.enabledValue === true;

    updateSettings("metadata", {
      saveLocation: enabled
    });

    if ($("locationSetting")) {
      $("locationSetting").checked = enabled;
    }

    message(enabled ? "Location saving enabled" : "Location saving disabled");
    return enabled;
  }

  function setSplashScreen(command = {}) {
    const enabled = command.enabledValue === true;

    /*
     * Splash visibility is owned by splash.js.
     * The existing splash setting UI dispatches
     * its change event to persist the preference.
     */

    const input = $("splashSetting");

    if (!input) {
      throw new Error("Splash setting is unavailable.");
    }

    input.checked = enabled;
    input.dispatchEvent(new Event("change", {
      bubbles: true
    }));

    return enabled;
  }

  /* ZOOM */

  async function getZoomCapabilities() {
    await ensureCamera();

    const zoom = camera.getCapabilities()?.zoom;

    if (!zoom) {
      throw new Error(
        "Hardware zoom is unavailable on this camera."
      );
    }

    return zoom;
  }

  function updateZoomSlider(value, capabilities) {
    if (!zoomSlider) return;

    zoomSlider.min = String(capabilities.min);
    zoomSlider.max = String(capabilities.max);
    zoomSlider.step = String(capabilities.step || 0.1);
    zoomSlider.value = String(value);
  }

  async function applyZoom(value) {
    const zoom = await getZoomCapabilities();

    const level = Math.max(
      zoom.min,
      Math.min(zoom.max, Number(value))
    );

    if (!Number.isFinite(level)) {
      throw new Error("Invalid zoom level.");
    }

    await camera.setZoom(level);
    updateZoomSlider(level, zoom);

    message(`Zoom set to ${level.toFixed(1)} times`);
    return level;
  }

  async function adjustZoom(command = {}) {
    const zoom = await getZoomCapabilities();
    const track = camera.getVideoTrack();

    const current = track.getSettings().zoom ?? zoom.min;
    const step = Number(command.step) || 0.5;
    const direction = command.direction === "out" ? -1 : 1;

    return applyZoom(current + direction * step);
  }

  async function resetZoom() {
    const zoom = await getZoomCapabilities();

    const normal = Math.max(
      zoom.min,
      Math.min(zoom.max, 1)
    );

    return applyZoom(normal);
  }

  async function showZoomControl() {
    setControls(true);

    if (!zoomSlider) {
      throw new Error("Zoom slider was not found.");
    }

    const zoom = await getZoomCapabilities();
    const current = camera.getVideoTrack()
      .getSettings().zoom ?? zoom.min;

    updateZoomSlider(current, zoom);

    zoomSlider.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });

    message("Zoom control ready");
    return true;
  }

  /* ACTION HANDLERS */

  return {
    async openControlsMenu() {
      return setMenu(true);
    },

    async closeControlsMenu() {
      return setMenu(false);
    },

    async toggleControlsMenu() {
      return setMenu(!controlsAreOpen());
    },

    async openSettings() {
      return setSettings(true);
    },

    async closeSettings() {
      return setSettings(false);
    },

    async scrollSettings(command = {}) {
      return scrollSettings(command);
    },

    async navigateSettingsSection(command = {}) {
      return navigateSection(command);
    },

    async setPhotoTimer(command = {}) {
      return setPhotoTimer(command);
    },

    async setLocationSaving(command = {}) {
      return setLocationSaving(command);
    },

    async setSplashScreen(command = {}) {
      return setSplashScreen(command);
    },

    async adjustZoom(command = {}) {
      return adjustZoom(command);
    },

    async setZoomLevel(command = {}) {
      return applyZoom(command.level);
    },

    async resetZoom() {
      return resetZoom();
    },

    async showZoomControl() {
      return showZoomControl();
    }
  };
}
