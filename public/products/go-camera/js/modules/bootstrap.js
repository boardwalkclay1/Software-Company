/**
 * GO CAMERA - JSON BOOTSTRAP
 * Go Time Software
 *
 * Loads configuration before the main application.
 * Preserves user preferences and custom commands.
 */

import { loadVoicePatterns } from "/products/go-camera/js/modules/voiceparcer.js";

const CONFIG_FILES = [
  {
    url: "./data/defaults.json",
    storageKey: "go-camera-settings",
    validate: data =>
      isObject(data) &&
      isObject(data.camera) &&
      isObject(data.voice) &&
      isObject(data.metadata)
  },
  {
    url: "./data/commands.json",
    storageKey: "go-camera-commands",
    validate: data =>
      Array.isArray(data) &&
      data.every(item =>
        isObject(item) &&
        typeof item.id === "string" &&
        typeof item.action === "string" &&
        Array.isArray(item.phrases) &&
        item.phrases.every(phrase => typeof phrase === "string")
      )
  },
  {
    url: "./data/categories.json",
    storageKey: "go-camera-categories",
    validate: data =>
      Array.isArray(data) &&
      data.every(item => typeof item === "string")
  }
];

function isObject(value) {
  return value !== null &&
    typeof value === "object" &&
    !Array.isArray(value);
}

async function fetchJSON(url) {
  const response = await fetch(url, {
    cache: "no-cache"
  });

  if (!response.ok) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }

  return response.json();
}

async function loadConfiguration(config) {
  try {
    const data = await fetchJSON(config.url);

    if (!config.validate(data)) {
      throw new Error(`Invalid JSON structure: ${config.url}`);
    }

    let existing = null;

    try {
      const saved = localStorage.getItem(config.storageKey);

      if (saved !== null) {
        existing = JSON.parse(saved);
      }
    } catch (error) {
      console.warn(
        `[Go Camera] Invalid saved configuration: ${config.storageKey}`,
        error
      );
    }

    // Preserve valid user customizations.
    if (existing !== null && config.validate(existing)) {
      console.info(
        `[Go Camera] Preserved ${config.storageKey}`
      );

      return {
        name: config.storageKey,
        status: "preserved"
      };
    }

    localStorage.setItem(
      config.storageKey,
      JSON.stringify(data)
    );

    console.info(
      `[Go Camera] Initialized ${config.storageKey}`
    );

    return {
      name: config.storageKey,
      status: "initialized"
    };

  } catch (error) {
    console.warn(
      `[Go Camera] Configuration fallback: ${config.url}`,
      error
    );

    return {
      name: config.storageKey,
      status: "fallback",
      error: error.message
    };
  }
}

async function initializeVoicePatterns() {
  try {
    const patterns = await loadVoicePatterns(
      "./data/voice-patterns.json"
    );

    if (
      !patterns ||
      !Array.isArray(patterns.patterns) ||
      !patterns.numbers
    ) {
      throw new Error("Invalid voice patterns configuration.");
    }

    console.info(
      `[Go Camera] Loaded ${patterns.patterns.length} voice patterns`
    );

    return true;

  } catch (error) {
    console.warn(
      "[Go Camera] Voice patterns unavailable:",
      error
    );

    return false;
  }
}

async function startGoCamera() {
  console.info("[Go Camera] Starting...");

  // Initialize independent JSON configurations.
  const results = await Promise.all(
    CONFIG_FILES.map(loadConfiguration)
  );

  // Compile natural-language patterns before the app starts.
  const voiceReady = await initializeVoicePatterns();

  const failed = results.filter(
    result => result.status === "fallback"
  );

  if (failed.length) {
    console.warn(
      `[Go Camera] ${failed.length} configuration file(s) used fallback defaults.`
    );
  }

  if (!voiceReady) {
    console.warn(
      "[Go Camera] Natural-language voice patterns are disabled."
    );
  }

  // Start the existing main controller.
  await import("../index.js");

  console.info("[Go Camera] Startup complete.");
}

startGoCamera().catch(error => {
  console.error("[Go Camera] Startup failed:", error);

  const hint = document.getElementById("captureHint");

  if (hint) {
    hint.textContent = "Go Camera could not start.";
  }

  const cameraMessage = document.getElementById("cameraMessage");

  if (cameraMessage) {
    cameraMessage.textContent =
      "Unable to initialize Go Camera.";
  }
});
