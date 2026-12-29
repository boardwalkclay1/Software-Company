/**
 * GO CAMERA - USER SETTINGS
 * Go Time Software
 *
 * Persistent preferences for capture, voice and metadata.
 * Help, privacy and terms navigation.
 */

const STORAGE_KEY = "go-camera-settings";
const PAGES_PATH = "/products/go-camera/pages/";

export const SETTINGS_PAGES = {
  howToGuide: `${PAGES_PATH}how-to-guide/index.html`,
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

/* SETTINGS STORAGE */

function mergeSettings(saved = {}) {
  const source =
    saved && typeof saved === "object" && !Array.isArray(saved)
      ? saved
      : {};

  const merged = {};

  for (const section of Object.keys(DEFAULT_SETTINGS)) {
    const values = source[section];

    merged[section] = {
      ...DEFAULT_SETTINGS[section],
      ...(values &&
      typeof values === "object" &&
      !Array.isArray(values)
        ? values
        : {})
    };
  }

  return merged;
}

export function getSettings() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY)
    );

    return mergeSettings(saved);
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

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(merged)
  );

  return merged;
}

export function updateSettings(section, changes = {}) {
  if (!Object.prototype.hasOwnProperty.call(
    DEFAULT_SETTINGS,
    section
  )) {
    throw new Error("Unknown settings section.");
  }

  if (
    !changes ||
    typeof changes !== "object" ||
    Array.isArray(changes)
  ) {
    throw new Error("Settings changes must be an object.");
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

  if (
    !imported ||
    typeof imported !== "object" ||
    Array.isArray(imported)
  ) {
    throw new Error("Settings must be a JSON object.");
  }

  return saveSettings(imported);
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

/**
 * Renders Help & Legal links into an existing
 * settings panel without replacing other controls.
 *
 * @param {HTMLElement|string} target
 * @returns {HTMLElement}
 */
export function renderSettingsHelp(target) {
  const container =
    typeof target === "string"
      ? document.querySelector(target)
      : target;

  if (!(container instanceof HTMLElement)) {
    throw new Error(
      "A valid settings container is required."
    );
  }

  // Avoid duplicating the section on repeated renders.
  const previous = container.querySelector(
    '[data-go-camera-help="true"]'
  );

  if (previous) {
    previous.remove();
  }

  const section = document.createElement("section");
  section.className = "settings-section settings-help";
  section.dataset.goCameraHelp = "true";

  const heading = document.createElement("h2");
  heading.textContent = "Help & Legal";

  const navigation = document.createElement("nav");
  navigation.className = "settings-help-links";
  navigation.setAttribute(
    "aria-label",
    "Help and legal pages"
  );

  for (const page of getSettingsPages()) {
    const link = document.createElement("a");

    link.href = page.url;
    link.className = "settings-help-link";
    link.dataset.page = page.id;

    const title = document.createElement("strong");
    title.textContent = page.title;

    const description = document.createElement("span");
    description.textContent = page.description;

    link.append(title, description);
    navigation.append(link);
  }

  section.append(heading, navigation);
  container.append(section);

  return section;
}
