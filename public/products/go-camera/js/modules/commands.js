/**
 * GO CAMERA - COMMAND REGISTRY
 * Go Time Software
 *
 * JSON-driven command registration and matching.
 *
 * Supports:
 * - Existing module manifest
 * - Built-in commands
 * - User customizations
 * - Custom commands
 * - Fixed spoken phrases
 * - Parameterized spoken phrases
 * - Numbered media selection
 * - Multiple-number selection
 * - Number ranges
 *
 * No additional imports.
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
    .replace(/(^|\s)-(?=\d)/g, "$1negative ")
    .replace(/(?<=\d)\.(?=\d)/g, " decimalpoint ")
    .replace(/[-–—]/g, " ")
    .replace(/[^\p{L}\p{N}_\s{},]/gu, " ")
    .replace(/\s+decimalpoint\s+/g, ".")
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

    const defaultPhrases = [...command.phrases];
    const savedPhrases = [...custom.phrases];

    const defaultNormalized = new Set(
      defaultPhrases.map(normalize)
    );

    const savedAreOldDefaults = savedPhrases.every(
      phrase => defaultNormalized.has(normalize(phrase))
    );

    let phrases = savedAreOldDefaults
      ? [...defaultPhrases]
      : [...savedPhrases];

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

/* NUMBER PARSING */

const NUMBER_WORDS = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20
};

function parseNumber(value) {
  const text = String(value || "")
    .toLowerCase()
    .trim();

  if (/^\d+$/.test(text)) {
    return Number(text);
  }

  if (
    Object.prototype.hasOwnProperty.call(
      NUMBER_WORDS,
      text
    )
  ) {
    return NUMBER_WORDS[text];
  }

  return null;
}

/* How speech engines often mishear a number spoken after "view". */
const VIEW_HOMOPHONES = { won: 1, to: 2, too: 2, for: 4, ate: 8 };

/* "twenty one" -> "21" so it fits a single placeholder. */
function joinCompoundNumbers(text) {
  const tens = ["twenty", "thirty", "forty", "fifty",
    "sixty", "seventy", "eighty", "ninety"];
  const units = Object.keys(NUMBER_WORDS).slice(1, 10);

  return text.replace(
    new RegExp(`\\b(${tens.join("|")})(?: (${units.join("|")}))?\\b`, "g"),
    (match, ten, unit) =>
      String((tens.indexOf(ten) + 2) * 10 + (NUMBER_WORDS[unit] || 0))
  );
}

function parseNumberList(value) {
  const text = String(value || "")
    .toLowerCase()
    .replace(/\band\b/g, ",")
    .replace(/[,]+/g, " ")
    .trim();

  const parts = text.split(/\s+/).filter(Boolean);
  const numbers = [];

  for (const part of parts) {
    const number = parseNumber(part);

    if (
      number === null ||
      !Number.isInteger(number) ||
      number < 1
    ) {
      return null;
    }

    numbers.push(number);
  }

  return numbers.length
    ? [...new Set(numbers)]
    : null;
}

/* PARAMETERIZED PHRASE MATCHING */

function escapeRegex(value) {
  return String(value)
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildPhrasePattern(phrase) {
  const tokens = [];
  const placeholder = /\{([a-zA-Z]+)\}/g;

  let pattern = "^";
  let lastIndex = 0;
  let match;

  while ((match = placeholder.exec(phrase)) !== null) {
    const literal = phrase.slice(lastIndex, match.index);

    if (lastIndex > 0 && /^\s/.test(literal)) {
      pattern += "\\s+";
    }
    pattern += escapeRegex(normalize(literal))
      .replace(/\s+/g, "\\s+");

    if (literal && /\s$/.test(literal)) {
      pattern += "\\s+";
    }

    const name = match[1].toLowerCase();
    tokens.push(name);

    pattern += "(.+?)";

    lastIndex = match.index + match[0].length;
  }

  const tail = phrase.slice(lastIndex);

  if (lastIndex > 0 && /^\s/.test(tail)) {
    pattern += "\\s+";
  }
  pattern += escapeRegex(normalize(tail))
    .replace(/\s+/g, "\\s+");

  return {
    regex: new RegExp(pattern + "$", "i"),
    tokens
  };
}

function matchParameterizedPhrase(spoken, phrase) {
  if (!phrase.includes("{")) {
    return null;
  }

  const { regex, tokens } = buildPhrasePattern(phrase);
  const match = spoken.match(regex);

  if (!match) return null;

  const parameters = {};

  for (let index = 0; index < tokens.length; index++) {
    const name = tokens[index];
    const raw = match[index + 1];

    if (name === "numbers") {
      const numbers = parseNumberList(raw);

      if (!numbers) return null;

      parameters.numbers = numbers;
      continue;
    }

    if (
      ["number", "count", "start", "end", "index"]
        .includes(name)
    ) {
      const number = parseNumber(raw) ??
        (/^view\b/i.test(phrase) ? VIEW_HOMOPHONES[raw] ?? null : null);

      if (number === null) return null;

      parameters[name] = number;

      if (name === "number") {
        parameters.index = number;
      }

      continue;
    }

    parameters[name] = raw;
  }

  return parameters;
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

  /*
   * Fixed phrases take priority.
   */

  for (const command of list) {
    if (command.enabled === false) continue;

    for (const phrase of command.phrases) {
      if (phrase.includes("{")) continue;

      if (normalize(phrase) === spoken) {
        return clone(command);
      }
    }
  }

  /*
   * Parameterized phrases are matched next.
   */

  for (const command of list) {
    if (command.enabled === false) continue;

    for (const phrase of command.phrases) {
      if (!phrase.includes("{")) continue;

      const parameters = matchParameterizedPhrase(
        joinCompoundNumbers(spoken),
        phrase
      );

      if (!parameters) continue;

      if (command.action === "renamePhoto" && "name" in parameters) {
        const { regex, tokens } = buildPhrasePattern(phrase);
        const original = String(transcript).trim().match(regex);
        const nameIndex = tokens.indexOf("name");
        if (original && nameIndex !== -1) parameters.name = original[nameIndex + 1].trim();
      }

      return {
        ...clone(command),
        ...parameters
      };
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
    throw new Error(
      "Custom command ID already exists."
    );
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
