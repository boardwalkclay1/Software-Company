/**
 * GO CAMERA - MENU TOUCH CONTROLLER
 * Go Time Software
 *
 * Handles touch and pointer interactions for:
 * - Controls menu
 * - Settings panel
 * - Zoom slider and zoom toggle
 * - Photo timer
 * - Microphone audio
 * - Location metadata
 * - Category selection
 *
 * Camera operations are delegated to index.js
 * and the existing camera module.
 *
 * Voice commands remain in settings-actions.js.
 */

import {
  getSettings,
  updateSettings,
  syncSettingsControls,
  renderSettingsHelp
} from "./settings.js";
import { getCategories } from "./categories.js";

/* DOM HELPERS */

function getElement(id) {
  return document.getElementById(id);
}

function isVisible(element) {
  if (!element) return false;

  return (
    !element.hidden &&
    !element.classList.contains("hidden")
  );
}

function setVisible(element, visible) {
  if (!element) return;

  element.hidden = !visible;
  element.classList.toggle("hidden", !visible);
}

/* MENU CONTROLLER */

export function createMenu({
  camera,
  showSettings,
  setControls,
  onError = console.error
} = {}) {
  if (!camera) {
    throw new Error(
      "[Go Camera] Menu requires a camera instance."
    );
  }

  const listeners = [];
  let destroyed = false;

  const elements = {
    controlsMenu: getElement("controlsMenu"),
    settingsPanel: getElement("settingsPanel"),

    openSettings: getElement("openSettings"),
    closeSettings: getElement("closeSettings"),

    controlsToggle: getElement("controlsToggle"),
    closeControls: getElement("closeControls"),

    zoomToggle: getElement("zoomToggle"),
    zoomSlider: getElement("zoomSlider"),
    zoomValue: getElement("zoomValue"),

    timerSetting: getElement("timerSetting"),
    audioSetting: getElement("audioSetting"),
    locationSetting: getElement("locationSetting"),
    categorySetting: getElement("categorySetting")
  };

  /* EVENT MANAGEMENT */

  function listen(element, event, handler) {
    if (!element) return;

    element.addEventListener(event, handler);

    listeners.push(() => {
      element.removeEventListener(event, handler);
    });
  }

  function report(error) {
    console.error(
      "[Go Camera] Menu action failed:",
      error
    );

    if (typeof onError === "function") {
      onError(error);
    }
  }

  /* CONTROLS MENU */

  function openControlsMenu() {
    if (typeof setControls === "function") {
      setControls(true);
    } else {
      setVisible(elements.controlsMenu, true);
    }
  }

  function closeControlsMenu() {
    if (typeof setControls === "function") {
      setControls(false);
    } else {
      setVisible(elements.controlsMenu, false);
    }
  }

  function toggleControlsMenu() {
    const visible = isVisible(elements.controlsMenu);

    if (typeof setControls === "function") {
      setControls(!visible);
    } else {
      setVisible(elements.controlsMenu, !visible);
    }
  }

  /* SETTINGS PANEL */

  function openSettingsPanel() {
    if (typeof showSettings === "function") {
      showSettings(true);
    } else {
      setVisible(elements.settingsPanel, true);
    }

    syncSettingsControls();
  }

  function closeSettingsPanel() {
    if (typeof showSettings === "function") {
      showSettings(false);
    } else {
      setVisible(elements.settingsPanel, false);
    }
  }

  /* ZOOM */

  function getZoomCapabilities() {
    const track =
      typeof camera.getVideoTrack === "function"
        ? camera.getVideoTrack()
        : null;

    if (!track) return null;

    const capabilities =
      typeof track.getCapabilities === "function"
        ? track.getCapabilities()
        : null;

    return capabilities?.zoom || null;
  }

  function configureZoomSlider() {
    const slider = elements.zoomSlider;

    if (!slider) return;

    const capabilities = getZoomCapabilities();

    if (capabilities) {
      slider.min = String(capabilities.min);
      slider.max = String(capabilities.max);
      slider.step = String(capabilities.step || 0.01);
      slider.disabled = false;

      const settings = getSettings();
      const savedZoom = Number(camera.getVideoTrack()?.getSettings?.().zoom ?? settings.camera.zoomLevel);

      const safeZoom = Math.max(
        capabilities.min,
        Math.min(capabilities.max, savedZoom)
      );

      slider.value = String(safeZoom);
      if (elements.zoomValue) elements.zoomValue.textContent = `${safeZoom.toFixed(2)}×`;
    } else {
      slider.disabled = true;
      slider.title = "Hardware zoom unavailable";
    }
  }

  async function applyZoom(value) {
    if (typeof camera.setZoom !== "function") {
      throw new Error(
        "Camera zoom is unavailable."
      );
    }

    const level = Number(value);

    if (!Number.isFinite(level) || level <= 0) {
      throw new Error("Invalid zoom value.");
    }

    const applied = await camera.setZoom(level);
    if (elements.zoomValue) elements.zoomValue.textContent = `${applied.toFixed(2)}×`;

    updateSettings("camera", {
      zoomLevel: level
    });
  }

  function toggleZoomControl() {
    const slider = elements.zoomSlider;

    if (!slider) return;

    const visible = isVisible(slider);

    setVisible(slider, !visible);

    if (!visible) {
      configureZoomSlider();
    }
  }

  /* CAMERA PREFERENCES */

  function updateTimer() {
    const value = Number(
      elements.timerSetting?.value
    );

    if (!Number.isInteger(value)) return;

    updateSettings("camera", {
      timerSeconds: value
    });
  }

  async function updateAudio() {
    const enabled = Boolean(
      elements.audioSetting?.checked
    );

    try {
      if (typeof camera.setAudio === "function") {
        await camera.setAudio(enabled);
      }

      updateSettings("camera", {
        audioEnabled: enabled
      });
    } catch (error) {
      syncSettingsControls();
      report(error);
    }
  }

  function updateLocation() {
    updateSettings("metadata", {
      saveLocation: Boolean(
        elements.locationSetting?.checked
      )
    });
  }

  function updateCategory() {
    updateSettings("metadata", {
      category:
        elements.categorySetting?.value ||
        "Uncategorized"
    });
  }

  function refreshCategories() {
    const select = elements.categorySetting;
    if (!select) return;
    const categories = getCategories();
    select.replaceChildren(...categories.map(category => new Option(category, category)));
    const saved = getSettings().metadata.category;
    select.value = categories.includes(saved) ? saved : "Uncategorized";
  }

  /* TOUCH EVENT WIRING */

  listen(
    elements.controlsToggle,
    "click",
    toggleControlsMenu
  );

  listen(
    elements.closeControls,
    "click",
    closeControlsMenu
  );

  listen(
    elements.openSettings,
    "click",
    openSettingsPanel
  );

  listen(
    elements.closeSettings,
    "click",
    closeSettingsPanel
  );

  listen(
    elements.zoomToggle,
    "click",
    toggleZoomControl
  );

  listen(
    elements.zoomSlider,
    "input",
    event => {
      applyZoom(event.target.value).catch(report);
    }
  );

  listen(
    elements.timerSetting,
    "change",
    updateTimer
  );

  listen(
    elements.audioSetting,
    "change",
    updateAudio
  );

  listen(
    elements.locationSetting,
    "change",
    updateLocation
  );

  listen(
    elements.categorySetting,
    "change",
    updateCategory
  );

  /* INITIALIZATION */

  refreshCategories();
  syncSettingsControls();

  if (elements.settingsPanel) {
    renderSettingsHelp(elements.settingsPanel);
  }

  configureZoomSlider();

  /* PUBLIC API */

  return {
    openControlsMenu,
    closeControlsMenu,
    toggleControlsMenu,

    openSettingsPanel,
    closeSettingsPanel,

    toggleZoomControl,
    configureZoomSlider,
    applyZoom,

    refresh() {
      if (destroyed) return;

      refreshCategories();
      syncSettingsControls();
      configureZoomSlider();
    },

    destroy() {
      if (destroyed) return;

      destroyed = true;

      for (const removeListener of listeners) {
        removeListener();
      }

      listeners.length = 0;
    }
  };
}
