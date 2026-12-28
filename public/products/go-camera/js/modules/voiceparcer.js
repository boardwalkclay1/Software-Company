/**
 * GO CAMERA - ADVANCED JSON VOICE PARSER
 * Go Time Software
 *
 * Interprets variable speech patterns from JSON.
 * Fixed commands remain in data/commands/.
 */

const DEFAULT_URL = "./data/voice-patterns.json";

let configuration = null;
let compiledPatterns = [];

function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[-–—]/g, " ")
    .replace(/[.,!?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseNumber(value) {
  const text = normalize(value);

  if (!text) return null;

  const direct = Number(text);

  if (Number.isFinite(direct)) {
    return direct;
  }

  const numbers = configuration?.numbers || {};

  if (Object.prototype.hasOwnProperty.call(numbers, text)) {
    return numbers[text];
  }

  const tokens = text.split(" ");

  // Spoken decimal: "three point five"
  if (tokens.includes("point")) {
    const index = tokens.indexOf("point");
    const whole = parseNumber(tokens.slice(0, index).join(" "));
    const decimals = tokens.slice(index + 1)
      .map(token => numbers[token]);

    if (
      whole !== null &&
      decimals.length &&
      decimals.every(value =>
        Number.isInteger(value) &&
        value >= 0 &&
        value <= 9
      )
    ) {
      return Number(`${whole}.${decimals.join("")}`);
    }

    return null;
  }

  // Spoken fractions.
  if (text === "half") return 0.5;
  if (text === "quarter") return 0.25;

  if (text.endsWith(" and a half")) {
    const whole = parseNumber(
      text.replace(/ and a half$/, "")
    );

    return whole === null ? null : whole + 0.5;
  }

  let total = 0;
  let current = 0;
  let found = false;

  for (const token of tokens) {
    if (token === "and") continue;

    const number = numbers[token];

    if (number === undefined) {
      return null;
    }

    found = true;

    if (number === 100) {
      current = (current || 1) * 100;
    } else {
      current += number;
    }
  }

  total += current;
  return found ? total : null;
}

function compilePhrase(phrase, pattern) {
  const names = [];
  const parts = String(phrase)
    .trim()
    .split(/(\{[a-zA-Z]+\})/g);

  let expression = "^";

  for (const part of parts) {
    const placeholder = part.match(/^\{([a-zA-Z]+)\}$/);

    if (placeholder) {
      const name = placeholder[1];
      const definition = pattern.parameters?.[name] ||
        configuration.parameters?.[name] || {};

      names.push(name);

      if (definition.type === "string") {
        expression += "(.+?)";
      } else {
        expression += "([a-z0-9.\\s-]+?)";
      }
    } else {
      expression += escapeRegex(normalize(part))
        .replace(/\s+/g, "\\s+");
    }
  }

  expression += "$";

  return {
    regex: new RegExp(expression, "i"),
    names
  };
}

function validateValue(value, definition = {}) {
  if (definition.type === "string") {
    const text = String(value || "").trim();

    if (!text) return null;

    if (
      definition.maxLength &&
      text.length > definition.maxLength
    ) {
      return null;
    }

    return text;
  }

  const number = parseNumber(value);

  if (number === null) return null;

  if (
    definition.type === "integer" &&
    !Number.isInteger(number)
  ) {
    return null;
  }

  if (
    definition.min !== undefined &&
    number < definition.min
  ) {
    return null;
  }

  if (
    definition.max !== undefined &&
    number > definition.max
  ) {
    return null;
  }

  return number;
}

export async function loadVoicePatterns(url = DEFAULT_URL) {
  const response = await fetch(url, {
    cache: "no-cache"
  });

  if (!response.ok) {
    throw new Error(
      `Voice patterns unavailable: HTTP ${response.status}`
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
      compiledPatterns.push({
        pattern,
        phrase,
        ...compilePhrase(phrase, pattern)
      });
    }
  }

  console.info(
    `[Go Camera] ${compiledPatterns.length} natural voice patterns loaded`
  );

  return configuration;
}

export function getVoicePatterns() {
  return configuration;
}

export function parseVoiceCommand(transcript) {
  if (!configuration) return null;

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

    entry.names.forEach((name, index) => {
      const definition =
        pattern.parameters?.[name] ||
        configuration.parameters?.[name] ||
        {};

      const value = validateValue(
        match[index + 1],
        definition
      );

      if (value === null) {
        valid = false;
        return;
      }

      result[name] = value;
    });

    if (!valid) continue;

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

    /* PHOTO INTERVAL */

    if (result.action === "takePhotos") {
      result.count ??=
        configuration.defaults?.photoCount ?? 1;

      result.interval ??=
        configuration.defaults?.photoIntervalSeconds ?? 0.5;

      result.intervalMs = Math.round(
        result.interval * 1000
      );
    }

    /* RECORDING DURATION */

    if (result.action === "timedRecording") {
      if (entry.phrase.includes("minutes")) {
        result.duration *= 60;
      }

      const max =
        configuration.defaults?.maximumRecordingSeconds ?? 3600;

      if (result.duration > max || result.duration < 1) {
        continue;
      }
    }

    /* VIDEO SEEK DIRECTION */

    if (result.action === "seekVideo") {
      const backwards =
        entry.phrase.startsWith("rewind") ||
        entry.phrase.startsWith("go back");

      result.seconds = backwards
        ? -Math.abs(result.seek)
        : Math.abs(result.seek);
    }

    return result;
  }

  return null;
}

export function resetVoicePatterns() {
  configuration = null;
  compiledPatterns = [];
}
