/**
 * Go Camera - JSON Bootstrap
 * Loads configuration files before starting the application.
 *
 * Existing user preferences take priority.
 * Missing local settings are initialized from JSON.
 */

const CONFIG_FILES = [
  {
    url: "./data/defaults.json",
    storageKey: "go-camera-settings",
    validate: data =>
      data !== null &&
      typeof data === "object" &&
      !Array.isArray(data) &&
      data.camera &&
      data.voice &&
      data.metadata
  },
  {
    url: "./data/commands.json",
    storageKey: "go-camera-commands",
    validate: data =>
      Array.isArray(data) &&
      data.every(item =>
        typeof item.id === "string" &&
        typeof item.action === "string" &&
        Array.isArray(item.phrases)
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

async function loadConfiguration(config) {
  const response = await fetch(config.url, {
    cache: "no-cache"
  });

  if (!response.ok) {
    throw new Error(
      `Unable to load ${config.url}: ${response.status}`
    );
  }

  const data = await response.json();

  if (!config.validate(data)) {
    throw new Error(`Invalid configuration: ${config.url}`);
  }

  // Keep existing user customizations.
  const existing = localStorage.getItem(config.storageKey);

  if (existing !== null) {
    try {
      const parsed = JSON.parse(existing);

      if (config.validate(parsed)) {
        console.info(
          `[Go Camera] Using saved ${config.storageKey}`
        );
        return;
      }
    } catch {
      console.warn(
        `[Go Camera] Invalid saved ${config.storageKey}`
      );
    }
  }

  localStorage.setItem(
    config.storageKey,
    JSON.stringify(data)
  );

  console.info(
    `[Go Camera] Initialized ${config.storageKey}`
  );
}

async function startGoCamera() {
  try {
    await Promise.all(
      CONFIG_FILES.map(loadConfiguration)
    );

    console.info("[Go Camera] JSON configuration loaded");
  } catch (error) {
    console.warn(
      "[Go Camera] Configuration fallback:",
      error.message
    );
  }

  // Load the existing main controller only after
  // configuration initialization finishes.
  await import("../index.js");
}

startGoCamera().catch(error => {
  console.error("[Go Camera] Startup failed:", error);

  const hint = document.getElementById("captureHint");

  if (hint) {
    hint.textContent = "Go Camera could not start.";
  }
})
