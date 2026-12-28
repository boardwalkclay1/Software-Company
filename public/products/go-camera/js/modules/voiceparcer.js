/**
 * GO CAMERA - JSON VOICE PARSER
 * Go Time Software
 *
 * Loads natural-language patterns from JSON.
 * Parses spoken numbers, photo intervals and durations.
 */

const DEFAULT_URL = "./data/voice-patterns.json";

let configuration = null;
let compiledPatterns = [];

function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[.,!?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function convertNumber(value, numbers = {}) {
  const text = normalize(value);

  if (Object.prototype.hasOwnProperty.call(numbers, text)) {
    return numbers[text];
  }

  const numeric = Number(text);

  return Number.isFinite(numeric) ? numeric : null;
}

function compilePhrase(phrase) {
  const parameterNames = [];

  const parts = String(phrase).split(/(\{[a-zA-Z]+\})/g);

  const expression = parts.map(part => {
    const match = part.match(/^\{([a-zA-Z]+)\}$/);

    if (match) {
      parameterNames.push(match[1]);
      return "([a-z0-9]+)";
    }

    return escapeRegex(normalize(part))
      .replace(/\s+/g, "\\s+");
  }).join("");

  return {
    regex: new RegExp(`^${expression}$`, "i"),
    parameterNames
  };
}

export async function loadVoicePatterns(url = DEFAULT_URL) {
  const response = await fetch(url, { cache: "no-cache" });

  if (!response.ok) {
    throw new Error(
      `Voice patterns could not be loaded: ${response.status}`
    );
  }

  const data = await response.json();

  if (
    !data ||
    !Array.isArray(data.patterns) ||
    !data.numbers
  ) {
    throw new Error("Invalid voice patterns JSON.");
  }

  configuration = data;
  compiledPatterns = [];

  for (const pattern of data.patterns) {
    if (pattern.enabled === false) continue;

    for (const phrase of pattern.phrases || []) {
      const compiled = compilePhrase(phrase);

      compiledPatterns.push({
        pattern,
        ...compiled,
        phrase
      });
    }
  }

  return configuration;
}

export function getVoicePatterns() {
  return configuration;
}

export function parseVoiceCommand(transcript) {
  if (!configuration) {
    return null;
  }

  const spoken = normalize(transcript);

  if (!spoken) return null;

  for (const entry of compiledPatterns) {
    const match = spoken.match(entry.regex);

    if (!match) continue;

    const pattern = entry.pattern;

    const result = {
      id: pattern.id,
      action: pattern.action
    };

    if (pattern.filter !== undefined) {
      result.filter = pattern.filter;
    }

    if (pattern.enabledValue !== undefined) {
      result.enabledValue = pattern.enabledValue;
    }

    if (pattern.requiresConfirmation) {
      result.requiresConfirmation = true;
    }

    let valid = true;

    entry.parameterNames.forEach((name, index) => {
      const definition = pattern.parameters?.[name] || {};
      const rawValue = match[index + 1];
      const value = convertNumber(
        rawValue,
        configuration.numbers
      );

      if (value === null) {
        valid = false;
        return;
      }

      if (
        definition.type === "integer" &&
        !Number.isInteger(value)
      ) {
        valid = false;
        return;
      }

      if (
        definition.min !== undefined &&
        value < definition.min
      ) {
        valid = false;
        return;
      }

      if (
        definition.max !== undefined &&
        value > definition.max
      ) {
        valid = false;
        return;
      }

      result[name] = value;
    });

    if (!valid) continue;

    // Apply defaults for parameters not spoken.
    for (const [name, definition] of Object.entries(
      pattern.parameters || {}
    )) {
      if (
        result[name] === undefined &&
        definition.default !== undefined
      ) {
        result[name] = definition.default;
      }
    }

    // Convert photo interval into milliseconds.
    if (result.action === "takePhotos") {
      result.count ??= configuration.defaults?.photoCount || 1;

      result.interval ??=
        configuration.defaults?.photoIntervalSeconds || 0.5;

      result.intervalMs = Math.round(result.interval * 1000);
    }

    // Convert minutes into seconds.
    if (result.action === "timedRecording") {
      if (entry.phrase.includes("minutes")) {
        result.duration *= 60;
      }

      const maximum =
        configuration.defaults?.maximumRecordingSeconds || 3600;

      if (result.duration > maximum) continue;
    }

    return result;
  }

  return null;
}

export function resetVoicePatterns() {
  configuration = null;
  compiledPatterns = [];
}
