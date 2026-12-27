/**
 * Go Camera - User Settings
 * Persistent preferences for capture, voice and metadata.
 */

const STORAGE_KEY = "go-camera-settings";

export const DEFAULT_SETTINGS = {
  camera: {
    facingMode: "environment",
    defaultMode: "photo",
    photoQuality: 0.92,
    timerSeconds: 0,
    audioEnabled: true,
    torchEnabled: false
  },

  voice: {
    enabled: false,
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
    accentColor: "#ffba25",
    showQuickControls: true
  }
};

function mergeSettings(saved = {}) {
  return {
    camera: {
      ...DEFAULT_SETTINGS.camera,
      ...saved.camera
    },
    voice: {
      ...DEFAULT_SETTINGS.voice,
      ...saved.voice
    },
    metadata: {
      ...DEFAULT_SETTINGS.metadata,
      ...saved.metadata
    },
    gallery: {
      ...DEFAULT_SETTINGS.gallery,
      ...saved.gallery
    },
    sharing: {
      ...DEFAULT_SETTINGS.sharing,
      ...saved.sharing
    },
    appearance: {
      ...DEFAULT_SETTINGS.appearance,
      ...saved.appearance
    }
  };
}

export function getSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return mergeSettings(saved || {});
  } catch (error) {
    console.warn("Could not load settings:", error);
    return mergeSettings();
  }
}

export function saveSettings(settings) {
  const merged = mergeSettings(settings);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  return merged;
}

export function updateSettings(section, changes = {}) {
  if (!(section in DEFAULT_SETTINGS)) {
    throw new Error("Unknown settings section.");
  }

  const settings = getSettings();

  settings[section] = {
    ...settings[section],
    ...changes
  };

  return saveSettings(settings);
}

export function resetSettings() {
  localStorage.removeItem(STORAGE_KEY);
  return mergeSettings();
}

export function exportSettings() {
  return JSON.stringify(getSettings(), null, 2);
}

export function importSettings(json) {
  let imported;

  try {
    imported = JSON.parse(json);
  } catch {
    throw new Error("Invalid settings JSON.");
  }

  if (!imported || typeof imported !== "object" || Array.isArray(imported)) {
    throw new Error("Settings must be a JSON object.");
  }

  return saveSettings(imported);
}
