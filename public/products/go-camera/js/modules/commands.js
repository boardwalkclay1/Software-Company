/**
 * GO CAMERA - COMMAND REGISTRY
 * Go Time Software
 *
 * JSON-driven command registration.
 * No hardcoded spoken commands.
 */

const BASE_PATH = "/products/go-camera/data/commands/";
const MANIFEST_URL = `${BASE_PATH}manifest.json`;
const STORAGE_KEY = "go-camera-commands";

let defaults = [];
let commands = [];
let loaded = false;

/* HELPERS */

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\w\s{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function validCommand(command) {
  return Boolean(
    command &&
    typeof command.id === "string" &&
    command.id.trim() &&
    typeof command.action === "string" &&
    command.action.trim() &&
    Array.isArray(command.phrases) &&
    command.phrases.every(
      phrase => typeof phrase === "string"
    )
  );
}

async function fetchJSON(url) {
  const response = await fetch(url, {
    cache: "no-cache"
  });

  if (!response.ok) {
    throw new Error(
      `Could not load ${url}: HTTP ${response.status}`
    );
  }

  return response.json();
}

/* MANIFEST */

async function loadManifest() {
  const manifest = await fetchJSON(MANIFEST_URL);

  if (!manifest || !Array.isArray(manifest.modules)) {
    throw new Error("Invalid command manifest.");
  }

  const files = manifest.modules
    .filter(item =>
      item &&
      item.enabled !== false &&
      typeof item.file === "string" &&
      /^[a-z0-9-]+\.json$/i.test(item.file)
    );

  if (!files.length) {
    throw new Error("Command manifest has no enabled files.");
  }

  return files;
}

/* LOAD COMMAND FILE */

async function loadCommandFile(entry) {
  const data = await fetchJSON(
    `${BASE_PATH}${entry.file}`
  );

  if (!data || !Array.isArray(data.commands)) {
    throw new Error(
      `Invalid commands in ${entry.file}`
    );
  }

  const valid = data.commands.filter(validCommand);

  if (valid.length !== data.commands.length) {
    console.warn(
      `[Go Camera] Invalid commands skipped in ${entry.file}`
    );
  }

  return valid.map(command => ({
    ...command,
    module: data.module || entry.id,
    enabled: command.enabled !== false,
    phrases: command.phrases
      .map(phrase => phrase.trim())
      .filter(Boolean)
  }));
}

/* SAVED CUSTOMIZATIONS */

function readSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) return [];

    const saved = JSON.parse(raw);

    return Array.isArray(saved)
      ? saved.filter(validCommand)
      : [];
  } catch (error) {
    console.warn("[Go Camera] Saved commands unavailable:", error);
    return [];
  }
}

function mergeCommands(base, saved) {
  const savedMap = new Map(
    saved.map(item => [item.id, item])
  );

  const merged = base.map(command => {
    const custom = savedMap.get(command.id);

    if (!custom) return clone(command);

    return {
      ...command,
      phrases: [...custom.phrases],
      enabled: custom.enabled !== false
    };
  });

  // Preserve user-created commands only.
  for (const custom of saved) {
    if (
      custom.module === "custom" &&
      !merged.some(item => item.id === custom.id)
    ) {
      merged.push(clone(custom));
    }
  }

  return merged;
}

/* DEDUPLICATION */

function deduplicateCommands(items) {
  const ids = new Set();
  const phrases = new Map();
  const result = [];

  for (const command of items) {
    if (ids.has(command.id)) {
      console.warn(
        `[Go Camera] Duplicate command ID: ${command.id}`
      );
      continue;
    }

    ids.add(command.id);

    const unique = [];

    for (const phrase of command.phrases) {
      const key = normalize(phrase);

      if (!key) continue;

      if (phrases.has(key)) {
        console.warn(
          `[Go Camera] Duplicate phrase "${phrase}" in ${command.id}; owned by ${phrases.get(key)}`
        );
        continue;
      }

      phrases.set(key, command.id);
      unique.push(phrase);
    }

    result.push({
      ...command,
      phrases: unique
    });
  }

  return result;
}

/* INITIALIZE */

export async function loadCommands() {
  const manifest = await loadManifest();

  const results = await Promise.allSettled(
    manifest.map(loadCommandFile)
  );

  const combined = [];

  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      combined.push(...result.value);
    } else {
      console.warn(
        `[Go Camera] Failed: ${manifest[index].file}`,
        result.reason
      );
    }
  });

  if (!combined.length) {
    throw new Error(
      "No voice commands could be loaded."
    );
  }

  defaults = deduplicateCommands(combined);

  commands = deduplicateCommands(
    mergeCommands(defaults, readSaved())
  );

  loaded = true;

  console.info(
    `[Go Camera] Loaded ${commands.length} commands from ${manifest.length} files`
  );

  return getCommands();
}

/* PUBLIC REGISTRY */

export function getCommands() {
  return clone(commands);
}

export function isRegistryLoaded() {
  return loaded;
}

export function saveCommands(updated) {
  if (
    !Array.isArray(updated) ||
    !updated.every(validCommand)
  ) {
    throw new Error("Invalid command list.");
  }

  commands = deduplicateCommands(updated);

  // Save user-editable overrides, not duplicated JSON definitions.
  const overrides = commands.map(command => ({
    id: command.id,
    action: command.action,
    module: command.module,
    phrases: [...command.phrases],
    enabled: command.enabled
  }));

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(overrides)
  );

  return getCommands();
}

export function resetCommands() {
  if (!loaded) {
    throw new Error("Load commands first.");
  }

  localStorage.removeItem(STORAGE_KEY);
  commands = clone(defaults);

  return getCommands();
}

/* COMMAND MATCHING */

export function matchCommand(transcript, list = commands) {
  const spoken = normalize(transcript);

  if (!spoken) return null;

  for (const command of list) {
    if (command.enabled === false) continue;

    for (const phrase of command.phrases) {
      // Dynamic templates belong to voiceparcer.js.
      if (phrase.includes("{")) continue;

      if (normalize(phrase) === spoken) {
        return clone(command);
      }
    }
  }

  return null;
}

/* EDIT COMMANDS */

export function updateCommand(id, changes = {}) {
  const updated = getCommands();

  const index = updated.findIndex(
    item => item.id === id
  );

  if (index === -1) {
    throw new Error("Command not found.");
  }

  if (Array.isArray(changes.phrases)) {
    updated[index].phrases = changes.phrases
      .map(value => String(value).trim())
      .filter(Boolean);
  }

  if (typeof changes.enabled === "boolean") {
    updated[index].enabled = changes.enabled;
  }

  saveCommands(updated);

  return getCommands().find(item => item.id === id);
}

export function addCommand(command) {
  if (!validCommand(command)) {
    throw new Error("Invalid command.");
  }

  const updated = getCommands();

  if (updated.some(item => item.id === command.id)) {
    throw new Error("Command ID already exists.");
  }

  updated.push({
    ...command,
    module: "custom",
    enabled: command.enabled !== false
  });

  return saveCommands(updated);
}

export function removeCommand(id) {
  const updated = getCommands();

  const command = updated.find(item => item.id === id);

  if (!command) {
    throw new Error("Command not found.");
  }

  if (command.module !== "custom") {
    throw new Error(
      "Built-in commands cannot be removed. Disable them instead."
    );
  }

  return saveCommands(
    updated.filter(item => item.id !== id)
  );
}
