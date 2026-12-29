/**
 * GO CAMERA - COMMAND REGISTRY
 * Go Time Software
 *
 * JSON-driven command registration.
 * No hardcoded spoken commands.
 *
 * Preserves:
 * - Existing module manifest
 * - Built-in commands
 * - User customizations
 * - Custom commands
 * - Dynamic voice parser separation
 *
 * No additional imports.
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
    .replace(/[-–—]/g, " ")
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

function commandKey(command) {
  return `${command.module || "unknown"}:${command.id}`;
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

  const files = manifest.modules.filter(item =>
    item &&
    item.enabled !== false &&
    typeof item.file === "string" &&
    /^[a-z0-9-]+\.json$/i.test(item.file)
  );

  if (!files.length) {
    throw new Error(
      "Command manifest has no enabled files."
    );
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
    console.warn(
      "[Go Camera] Saved commands unavailable:",
      error
    );

    return [];
  }
}

/* MERGE COMMANDS */

function mergeCommands(base, saved) {
  const savedMap = new Map();

  for (const item of saved) {
    savedMap.set(commandKey(item), item);
  }

  const merged = base.map(command => {
    const custom = savedMap.get(commandKey(command));

    if (!custom) {
      return clone(command);
    }

    /*
     * Saved commands may come from older versions.
     *
     * Preserve user-disabled commands.
     * Preserve intentional custom phrase edits.
     * Include new default phrases when the saved
     * list is an older subset of the defaults.
     */

    const defaultPhrases = [...command.phrases];
    const savedPhrases = [...custom.phrases];

    const savedNormalized = new Set(
      savedPhrases.map(normalize)
    );

    const defaultNormalized = new Set(
      defaultPhrases.map(normalize)
    );

    const savedAreOldDefaults = savedPhrases.every(
      phrase => defaultNormalized.has(normalize(phrase))
    );

    let phrases;

    if (savedAreOldDefaults) {
      phrases = [...defaultPhrases];
    } else {
      phrases = [...savedPhrases];

      /*
       * Keep user-authored phrases intact.
       * New defaults can be restored explicitly.
       */
    }

    phrases = phrases.filter(
      (phrase, index, array) =>
        array.findIndex(
          other => normalize(other) === normalize(phrase)
        ) === index
    );

    return {
      ...command,
      phrases,
      enabled: custom.enabled !== false
    };
  });

  /* PRESERVE USER-CREATED COMMANDS */

  for (const custom of saved) {
    if (
      custom.module === "custom" &&
      !merged.some(item =>
        commandKey(item) === commandKey(custom)
      )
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
    if (!validCommand(command)) continue;

    const key = commandKey(command);

    /*
     * IDs are unique within their module.
     * Different modules may use the same ID.
     */

    if (ids.has(key)) {
      console.warn(
        `[Go Camera] Duplicate command: ${key}`
      );

      continue;
    }

    ids.add(key);

    const unique = [];

    for (const phrase of command.phrases) {
      const normalized = normalize(phrase);

      if (!normalized) continue;

      /*
       * Dynamic phrases remain available to
       * voiceparcer.js.
       */

      if (phrase.includes("{")) {
        if (
          !unique.some(existing =>
            normalize(existing) === normalized
          )
        ) {
          unique.push(phrase);
        }

        continue;
      }

      /*
       * An identical spoken phrase can only
       * belong to one fixed command.
       *
       * Manifest order determines priority.
       */

      if (phrases.has(normalized)) {
        const owner = phrases.get(normalized);

        if (owner !== key) {
          console.warn(
            `[Go Camera] Duplicate phrase "${phrase}" in ${key}; owned by ${owner}`
          );
        }

        continue;
      }

      phrases.set(normalized, key);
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

/* SAVE COMMANDS */

export function saveCommands(updated) {
  if (
    !Array.isArray(updated) ||
    !updated.every(validCommand)
  ) {
    throw new Error("Invalid command list.");
  }

  commands = deduplicateCommands(updated);

  const overrides = commands.map(command => ({
    id: command.id,
    action: command.action,
    module: command.module,
    phrases: [...command.phrases],
    enabled: command.enabled !== false
  }));

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(overrides)
  );

  return getCommands();
}

/* RESTORE DEFAULTS */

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

  const matches = updated.filter(
    item => item.id === id
  );

  if (!matches.length) {
    throw new Error("Command not found.");
  }

  if (matches.length > 1) {
    throw new Error(
      "Multiple modules use this command ID. Use a module-specific ID."
    );
  }

  const command = matches[0];

  if (Array.isArray(changes.phrases)) {
    command.phrases = changes.phrases
      .map(value => String(value).trim())
      .filter(Boolean);
  }

  if (typeof changes.enabled === "boolean") {
    command.enabled = changes.enabled;
  }

  saveCommands(updated);

  return getCommands().find(item =>
    commandKey(item) === commandKey(command)
  );
}

/* ADD CUSTOM COMMAND */

export function addCommand(command) {
  if (!validCommand(command)) {
    throw new Error("Invalid command.");
  }

  const updated = getCommands();

  if (
    updated.some(item =>
      item.module === "custom" &&
      item.id === command.id
    )
  ) {
    throw new Error("Custom command ID already exists.");
  }

  updated.push({
    ...command,
    module: "custom",
    enabled: command.enabled !== false
  });

  return saveCommands(updated);
}

/* REMOVE CUSTOM COMMAND */

export function removeCommand(id) {
  const updated = getCommands();

  const command = updated.find(item =>
    item.id === id &&
    item.module === "custom"
  );

  if (!command) {
    throw new Error(
      "Custom command not found. Built-in commands must be disabled instead."
    );
  }

  return saveCommands(
    updated.filter(item =>
      !(item.id === id && item.module === "custom")
    )
  );
}
