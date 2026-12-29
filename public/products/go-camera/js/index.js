/**
 * GO CAMERA - JSON BOOTSTRAP
 * Go Time Software
 *
 * Loads JSON configuration before the main application.
 * Uses the modular command registry.
 * Never starts camera, microphone, or recording.
 */

import { loadCommands } from "./commands.js";
import { loadVoicePatterns } from "./voiceparcer.js";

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
    throw new Error(
      `${url}: HTTP ${response.status}`
    );
  }

  return response.json();
}

async function loadConfiguration(config) {
  try {
    const data = await fetchJSON(config.url);

    if (!config.validate(data)) {
      throw new Error(
        `Invalid JSON structure: ${config.url}`
      );
    }

    let existing = null;

    try {
      const saved = localStorage.getItem(
        config.storageKey
      );

      if (saved !== null) {
        existing = JSON.parse(saved);
      }
    } catch (error) {
      console.warn(
        `[Go Camera] Invalid saved configuration: ${config.storageKey}`,
        error
      );
    }

    if (
      existing !== null &&
      config.validate(existing)
    ) {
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

async function initializeCommands() {
  try {
    const commands = await loadCommands();

    console.info(
      `[Go Camera] Loaded ${commands.length} voice commands`
    );

    return true;
  } catch (error) {
    console.error(
      "[Go Camera] Command registry failed:",
      error
    );

    return false;
  }
}

async function initializeVoicePatterns() {
  try {
    const patterns = await loadVoicePatterns(
      "./data/voice-patterns.json"
    );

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

  // Initialize persistent preferences and categories.
  await Promise.all(
    CONFIG_FILES.map(loadConfiguration)
  );

  // Load commands and dynamic speech patterns.
  const [commandsReady, patternsReady] = await Promise.all([
    initializeCommands(),
    initializeVoicePatterns()
  ]);

  if (!commandsReady) {
    console.warn(
      "[Go Camera] Fixed voice commands are unavailable."
    );
  }

  if (!patternsReady) {
    console.warn(
      "[Go Camera] Dynamic voice commands are unavailable."
    );
  }

  // Start the main controller after configuration is ready.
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
