/**
 * GO CAMERA - USER SETTINGS
 * Go Time Software
 *
 * Persistent camera, voice, metadata, gallery,
 * sharing, appearance, zoom, and legal settings.
 *
 * Works with menu.js and settings-actions.js.
 * No hardcoded spoken phrases.
 */

const STORAGE_KEY = "go-camera-settings";
const PAGES_PATH = "/products/go-camera/pages/";

export const SETTINGS_PAGES = {
  howToGuide: `${PAGES_PATH}how%20-to-guide.html`,
  privacyPolicy: `${PAGES_PATH}privacy.html`,
  termsOfService: `${PAGES_PATH}terms.html`
};

export const DEFAULT_SETTINGS = {
  camera: {
    facingMode: "environment",
    defaultMode: "photo",
    photoQuality: 0.92,
    timerSeconds: 0,
    audioEnabled: true,
    torchEnabled: false,
    zoomLevel: 1,
    zoomStep: 0.5
  },

  voice: {
    enabled: true,
    language: "en-US",
    showTranscript: true,
    announceCommands: false
  },

  metadata: {
    saveDate: true,
    saveTime: true,
    saveLocation: false,
    category: "Uncategorized",
    tags: [],
    notes: ""
  },

  gallery: {
    defaultFilter: "all",
    sortBy: "newest",
    showFileNames: false
  },

  sharing: {
    removeLocationBeforeSharing: true,
    useNativeShare: true
  },

  appearance: {
    theme: "dark",
    accentColor: "#ff858b",
    backgroundColor: "#08090b",
    surfaceColor: "#202226",
    textColor: "#f2f2f2",
    fontFamily: "system-ui",
    showQuickControls: true
  }
};

/* HELPERS */

function isRecord(value) {
  return Boolean(
    value &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function mergeSettings(saved = {}) {
  const source = isRecord(saved) ? saved : {};
  const merged = {};

  for (const section of Object.keys(DEFAULT_SETTINGS)) {
    merged[section] = {
      ...clone(DEFAULT_SETTINGS[section]),
      ...(isRecord(source[section]) ? source[section] : {})
    };
  }

  return merged;
}

function getElement(id) {
  if (typeof document === "undefined") {
    return null;
  }

  return document.getElementById(id);
}

function setControlValue(id, value) {
  const control = getElement(id);

  if (!control) {
    return;
  }

  if (control.type === "checkbox") {
    control.checked = Boolean(value);
  } else if (
    value !== undefined &&
    value !== null
  ) {
    control.value = String(value);
  }
}

/* SETTINGS STORAGE */

export function getSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return mergeSettings();
    }

    return mergeSettings(JSON.parse(raw));
  } catch (error) {
    console.warn(
      "[Go Camera] Could not load settings:",
      error
    );

    return mergeSettings();
  }
}

export function saveSettings(settings) {
  const merged = mergeSettings(settings);

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(merged)
    );
  } catch (error) {
    console.warn(
      "[Go Camera] Could not save settings:",
      error
    );

    throw error;
  }

  syncSettingsControls(merged);

  return merged;
}

export function updateSettings(
  section,
  changes = {}
) {
  if (
    !Object.prototype.hasOwnProperty.call(
      DEFAULT_SETTINGS,
      section
    )
  ) {
    throw new Error(
      `Unknown settings section: ${section}`
    );
  }

  if (!isRecord(changes)) {
    throw new Error(
      "Settings changes must be an object."
    );
  }

  const settings = getSettings();

  settings[section] = {
    ...settings[section],
    ...changes
  };

  return saveSettings(settings);
}

export function resetSettings() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.warn(
      "[Go Camera] Could not reset settings:",
      error
    );

    throw error;
  }

  const defaults = mergeSettings();

  syncSettingsControls(defaults);

  return defaults;
}

export function exportSettings() {
  return JSON.stringify(
    getSettings(),
    null,
    2
  );
}

export function importSettings(json) {
  let imported;

  try {
    imported = JSON.parse(json);
  } catch {
    throw new Error(
      "Invalid settings JSON."
    );
  }

  if (!isRecord(imported)) {
    throw new Error(
      "Settings must be a JSON object."
    );
  }

  return saveSettings(imported);
}

/* CONTROL SYNCHRONIZATION */

export function syncSettingsControls(
  settings = getSettings()
) {
  if (typeof document === "undefined") {
    return settings;
  }

  setControlValue(
    "timerSetting",
    settings.camera.timerSeconds
  );

  setControlValue(
    "audioSetting",
    settings.camera.audioEnabled
  );

  setControlValue(
    "locationSetting",
    settings.metadata.saveLocation
  );

  setControlValue(
    "categorySetting",
    settings.metadata.category
  );

  /* ZOOM */

  const zoomSlider = getElement("zoomSlider");

  if (zoomSlider) {
    const savedZoom = Number(
      settings.camera.zoomLevel
    );

    if (Number.isFinite(savedZoom)) {
      const minimum = Number(zoomSlider.min);
      const maximum = Number(zoomSlider.max);

      const safeMinimum = Number.isFinite(minimum)
        ? minimum
        : 1;

      const safeMaximum = Number.isFinite(maximum)
        ? maximum
        : 20;

      zoomSlider.value = String(
        Math.max(
          safeMinimum,
          Math.min(safeMaximum, savedZoom)
        )
      );
    }
  }

  /* VOICE TRANSCRIPT */

  const transcript = getElement(
    "voiceTranscript"
  );

  if (transcript) {
    transcript.hidden =
      settings.voice.showTranscript === false;
  }

  return settings;
}

/* CAMERA PREFERENCES */

export function setPhotoTimer(seconds) {
  const value = Number(seconds);

  if (
    !Number.isInteger(value) ||
    value < 0 ||
    value > 60
  ) {
    throw new Error(
      "Photo timer must be between 0 and 60 seconds."
    );
  }

  return updateSettings("camera", {
    timerSeconds: value
  });
}

export function setAudioPreference(enabled) {
  return updateSettings("camera", {
    audioEnabled: Boolean(enabled)
  });
}

export function setCameraMode(mode) {
  if (
    mode !== "photo" &&
    mode !== "video"
  ) {
    throw new Error(
      "Invalid camera mode."
    );
  }

  return updateSettings("camera", {
    defaultMode: mode
  });
}

export function setZoomPreference(level) {
  const value = Number(level);

  if (
    !Number.isFinite(value) ||
    value <= 0
  ) {
    throw new Error(
      "Invalid zoom level."
    );
  }

  return updateSettings("camera", {
    zoomLevel: value
  });
}

/* METADATA PREFERENCES */

export function setLocationPreference(enabled) {
  return updateSettings("metadata", {
    saveLocation: Boolean(enabled)
  });
}

/* VOICE PREFERENCES */

export function setVoicePreference(enabled) {
  return updateSettings("voice", {
    enabled: Boolean(enabled)
  });
}

/* SETTINGS PANEL */

export function isSettingsPanelOpen() {
  const panel = getElement(
    "settingsPanel"
  );

  return Boolean(
    panel &&
    !panel.classList.contains("hidden")
  );
}

export function getSettingsPanel() {
  return getElement(
    "settingsPanel"
  );
}

/* HELP AND LEGAL NAVIGATION */

export function getSettingsPages() {
  return [
    {
      id: "how-to-guide",
      title: "How-to Guide",
      description: "Learn how to use Go Camera.",
      url: SETTINGS_PAGES.howToGuide
    },
    {
      id: "privacy-policy",
      title: "Privacy Policy",
      description: "Learn about permissions and your data.",
      url: SETTINGS_PAGES.privacyPolicy
    },
    {
      id: "terms-of-service",
      title: "Terms of Service",
      description: "Read the terms for using Go Camera.",
      url: SETTINGS_PAGES.termsOfService
    }
  ];
}

/* RENDER HELP AND LEGAL LINKS */

export function renderSettingsHelp(target) {
  if (typeof document === "undefined") {
    throw new Error(
      "Settings help requires a browser document."
    );
  }

  const container =
    typeof target === "string"
      ? document.querySelector(target)
      : target;

  if (!(container instanceof HTMLElement)) {
    throw new Error(
      "A valid settings container is required."
    );
  }

  /*
   * Prevent duplicate Help & Legal sections.
   */

  const previous = container.querySelector(
    '[data-go-camera-help="true"]'
  );

  if (previous) {
    previous.remove();
  }

  const section = document.createElement(
    "section"
  );

  section.className =
    "settings-section settings-help";

  section.dataset.goCameraHelp = "true";

  const heading = document.createElement(
    "h2"
  );

  heading.textContent = "Help & Legal";

  const navigation = document.createElement(
    "nav"
  );

  navigation.className =
    "settings-help-links";

  navigation.setAttribute(
    "aria-label",
    "Help and legal pages"
  );

  for (const page of getSettingsPages()) {
    const link = document.createElement(
      "a"
    );

    link.href = page.url;
    link.className = "settings-help-link";
    link.dataset.page = page.id;

    const title = document.createElement(
      "strong"
    );

    title.textContent = page.title;

    const description = document.createElement(
      "span"
    );

    description.textContent =
      page.description;

    link.append(
      title,
      description
    );

    navigation.append(link);
  }

  section.append(
    heading,
    navigation
  );

  container.append(section);

  return section;
}
