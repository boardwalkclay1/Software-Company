/**
 * GO CAMERA - USER SETTINGS
 * Go Time Software
 *
 * Persistent settings for:
 * - Camera and video
 * - Voice recognition
 * - Photo timer
 * - Microphone audio
 * - Location and metadata
 * - Gallery and sharing
 * - Appearance
 * - Settings navigation
 * - Hardware zoom preferences
 * - Help and legal pages
 *
 * Works with settings-actions.js.
 * No hardcoded spoken phrases.
 */

const STORAGE_KEY = "go-camera-settings";
const PAGES_PATH = "/products/go-camera/pages/";

export const SETTINGS_PAGES = {
  howToGuide: `${PAGES_PATH}how-to-guide.html`,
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

function getElement(id)
