/**
 * GO CAMERA - COMMAND REGISTRY
 * Go Time Software
 *
 * No hardcoded voice commands.
 * All command definitions come from JSON.
 */

const STORAGE_KEY = "go-camera-commands";

const COMMAND_FILES = [
  "camera",
  "recording",
  "photos",
  "videos",
  "gallery",
  "navigation"
];

const DATA_PATH = "/products/go-camera/data/commands/";

let defaults = [];
let commands = [];
let loaded = false;

/* NORMALIZATION */

function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\w\s{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

/* VALIDATION */

function validCommand(command) {
  return (
    command &&
    typeof command.id === "string" &&
    command.id.trim() !== "" &&
    typeof command.action === "string" &&
    command.action.trim() !== "" &&
    Array.isArray(command.phrases) &&
    command.phrases.every(
      phrase => typeof phrase === "string"
    )
  );
}

/* LOAD INDIVIDUAL JSON */

async function loadCommandFile(name) {
  const response = await fetch(
    `${DATA_PATH}${name}.json`,
    { cache: "no-cache" }
  );

  if (!response.ok) {
    throw new Error(
      `Could not load ${name}.json: HTTP ${response.status}`
    );
  }

  const data = await response.json();

  if (!data || !Array.isArray(data.commands)) {
    throw new Error(
      `Invalid command file: ${name}.json`
    );
  }

  return data.commands
    .filter(validCommand)
    .map(command => ({
      ...command,
      module: name,
      enabled: command.enabled !== false,
      phrases: command.phrases
        .map(phrase => phrase.trim())
        .filter(Boolean)
    }));
}

/* SAVED USER CUSTOMIZATIONS */

function readSaved() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);

    if (!value) return [];

    const saved = JSON.parse(value);

    return Array.isArray(saved)
      ? saved.filter(validCommand)
      : [];
  } catch (error) {
    console.warn(
      "[Go Camera] Could not read saved commands:",
      error
    );

    return [];
  }
}

/* MERGE COMMANDS */

function mergeCommands(base, saved) {
  const savedMap = new Map(
    saved.map(command => [command.id, command])
  );

  const merged = base.map(command => {
    const custom = savedMap.get(command.id);

    if (!custom) return command;

    // Preserve the action and parameters from JSON.
    // Only user-editable fields override defaults.
    return {
      ...command,
      phrases: [...custom.phrases],
      enabled: custom.enabled !== false
    };
  });

  // Preserve user-added commands.
  for (const custom of saved) {
    if (!merged.some(item => item.id === custom.id)) {
      merged.push(custom);
    }
  }

  return merged;
}

/* REMOVE DUPLICATE COMMAND IDS AND PHRASES */

function deduplicateCommands(items) {
  const seenIds = new Set();
  const seenPhrases = new Set();
  const result = [];

  for (const command of items) {
    if (seenIds.has(command.id)) {
      console.warn(
        `[Go Camera] Duplicate command ID: ${command.id}`
      );
      continue;
    }

    seenIds.add(command.id);

    const phrases = [];

    for (const phrase of command.phrases) {
      const normalized = normalize(phrase);

      if (!normalized || seenPhrases.has(normalized)) {
        continue;
      }

      seenPhrases.add(normalized);
      phrases.push(phrase);
    }

    result.push({
      ...command,
      phrases
    });
  }

  return result;
}

/* INITIALIZE REGISTRY */

export async function loadCommands() {
  const results = await Promise.allSettled(
    COMMAND_FILES.map(loadCommandFile)
  );

  const combined = [];

  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      combined.push(...result.value);
    } else {
      console.warn(
        `[Go Camera] ${COMMAND_FILES[index]}.json failed:`,
        result.reason
      );
    }
  });

  if (!combined.length) {
    throw new Error("No command JSON files could be loaded.");
  }

  defaults = deduplicateCommands(combined);

  commands = deduplicateCommands(
    mergeCommands(defaults, readSaved())
  );

  loaded = true;

  console.info(
    `[Go Camera] Registered ${commands.length} commands`
  );

  return getCommands();
}

/* PUBLIC REGISTRY */

export function getCommands() {
  return clone(commands);
}

export function saveCommands(updated) {
  if (!Array.isArray(updated) || !updated.every(validCommand)) {
    throw new Error("Invalid command list.");
  }

  commands = deduplicateCommands(updated);

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(commands)
  );

  return getCommands();
}

export function resetCommands() {
  if (!loaded) {
    throw new Error("Load commands before resetting.");
  }

  localStorage.removeItem(STORAGE_KEY);

  commands = clone(defaults);

  return getCommands();
}

/* EXACT PHRASE MATCHING */

export function matchCommand(transcript, list = commands) {
  const spoken = normalize(transcript);

  if (!spoken) return null;

  for (const command of list) {
    if (command.enabled === false) continue;

    const matched = command.phrases.some(phrase => {
      // Parameter templates belong to voiceparcer.js.
      if (phrase.includes("{")) return false;

      return normalize(phrase) === spoken;
    });

    if (matched) return command;
  }

  return null;
}

/* EDIT USER COMMANDS */

export function updateCommand(id, changes = {}) {
  const updated = getCommands();

  const index = updated.findIndex(
    command => command.id === id
  );

  if (index === -1) {
    throw new Error("Command not found.");
  }

  if (Array.isArray(changes.phrases)) {
    updated[index].phrases = changes.phrases
      .map(phrase => String(phrase).trim())
      .filter(Boolean);
  }

  if (typeof changes.enabled === "boolean") {
    updated[index].enabled = changes.enabled;
  }

  saveCommands(updated);

  return getCommands().find(
    command => command.id === id
  );
}

export function addCommand(command) {
  if (!validCommand(command)) {
    throw new Error("Invalid command.");
  }

  const updated = getCommands();

  if (updated.some(item => item.id === command.id)) {
    throw new Error("Command ID already exists.");
  }

  // New actions still require an existing action handler.
  updated.push({
    ...command,
    enabled: command.enabled !== false
  });

  return saveCommands(updated);
}

export function removeCommand(id) {
  return saveCommands(
    commands.filter(command => command.id !== id)
  );
}

export function isRegistryLoaded() {
  return loaded;
}
