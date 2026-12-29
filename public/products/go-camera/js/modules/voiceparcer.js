/**
 * GO CAMERA - ADVANCED JSON VOICE PARSER
 * Go Time Software
 *
 * Interprets variable spoken commands from JSON.
 * Fixed commands remain in data/commands/.
 *
 * No additional imports.
 */

const DEFAULT_URL = "./data/voice-patterns.json";

let configuration = null;
let compiledPatterns = [];

/* NORMALIZATION */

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

/* SPOKEN NUMBERS */

function parseNumber(value) {
  const text = normalize(value);

  if (!text) return null;

  const direct = Number(text);

  if (Number.isFinite(direct)) {
    return direct;
  }

  const numbers = configuration?.numbers || {};

  if (Object.prototype.hasOwnProperty.call(numbers, text)) {
    const value = Number(numbers[text]);
    return Number.isFinite(value) ? value : null;
  }

  if (text === "half" || text === "a half") return 0.5;
  if (text === "quarter" || text === "a quarter") return 0.25;

  if (text.endsWith(" and a half")) {
    const whole = parseNumber(
      text.replace(/ and a half$/, "")
    );

    return whole === null ? null : whole + 0.5;
  }

  const tokens = text.split(" ");

  /* SPOKEN DECIMALS */

  if (tokens.includes("point")) {
    const index = tokens.indexOf("point");

    const whole = parseNumber(
      tokens.slice(0, index).join(" ")
    );

    const decimals = tokens.slice(index + 1).map(token => {
      if (/^[0-9]$/.test(token)) {
        return Number(token);
      }

      return Number(numbers[token]);
    });

    if (
      whole !== null &&
      decimals.length > 0 &&
      decimals.every(number =>
        Number.isInteger(number) &&
        number >= 0 &&
        number <= 9
      )
    ) {
      return Number(`${whole}.${decimals.join("")}`);
    }

    return null;
  }

  /* COMPOUND NUMBERS */

  let total = 0;
  let current = 0;
  let found = false;

  for (const token of tokens) {
    if (token === "and") continue;

    const number = Number(numbers[token]);

    if (!Number.isFinite(number)) {
      return null;
    }

    found = true;

    if (number === 100) {
      current = (current || 1) * 100;
    } else if (number >= 1000) {
      total += (current || 1) * number;
      current = 0;
    } else {
      current += number;
    }
  }

  return found ? total + current : null;
}

/* COMPILE VARIABLE PHRASES */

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

      const definition =
        pattern.parameters?.[name] ||
        configuration.parameters?.[name] ||
        {};

      names.push(name);

      if (definition.type === "string") {
        expression += "(.+?)";
      } else {
        expression += "([a-z0-9.\\s-]+?)";
      }
    } else {
      const normalized = normalize(part);

      if (!normalized) {
        continue;
      }

      const beginsWithSpace = /^\s/.test(part);
      const endsWithSpace = /\s$/.test(part);

      if (beginsWithSpace) {
        expression += "\\s+";
      }

      expression += escapeRegex(normalized)
        .replace(/\s+/g, "\\s+");

      if (endsWithSpace) {
        expression += "\\s+";
      }
    }
  }

  expression += "$";

  return {
    regex: new RegExp(expression, "i"),
    names
  };
}

/* PARAMETER VALIDATION */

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

/* LOAD JSON PATTERNS */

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

/* GET LOADED CONFIGURATION */

export function getVoicePatterns() {
  return configuration;
}

/* PARSE SPOKEN COMMAND */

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

    /* PRESERVE STATIC JSON PARAMETERS */

    const excluded = new Set([
      "id",
      "action",
      "phrases",
      "parameters",
      "enabled"
    ]);

    for (const [name, value] of Object.entries(pattern)) {
      if (excluded.has(name)) continue;
      result[name] = value;
    }

    /* PARSE SPOKEN PARAMETERS */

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

    /* APPLY PARAMETER DEFAULTS */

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

      if (
        !Number.isFinite(Number(result.count)) ||
        !Number.isFinite(Number(result.interval)) ||
        result.count < 1 ||
        result.interval < 0
      ) {
        continue;
      }

      result.intervalMs = Math.round(
        Number(result.interval) * 1000
      );
    }

    /* TIMED RECORDING */

    if (result.action === "timedRecording") {
      let duration = Number(result.duration);

      if (!Number.isFinite(duration)) {
        continue;
      }

      const phrase = normalize(entry.phrase);

      if (phrase.includes("minute")) {
        duration *= 60;
      }

      const max =
        configuration.defaults?.maximumRecordingSeconds ?? 3600;

      if (duration < 1 || duration > max) {
        continue;
      }

      result.duration = duration;
    }

    /* VIDEO SEEK */

    if (result.action === "seekVideo") {
      const rawSeconds =
        result.seek ?? result.seconds;

      const seconds = Number(rawSeconds);

      if (!Number.isFinite(seconds)) {
        continue;
      }

      const phrase = normalize(entry.phrase);

      const backwards =
        phrase.startsWith("rewind") ||
        phrase.startsWith("go back") ||
        phrase.startsWith("skip back") ||
        phrase.startsWith("jump back") ||
        phrase.startsWith("move back");

      result.seconds = backwards
        ? -Math.abs(seconds)
        : seconds;
    }

    /* ZOOM PERCENTAGES */

    if (
      result.action === "setZoomPercent" ||
      result.action === "adjustZoomPercent"
    ) {
      const percent = Number(result.percent);

      if (
        !Number.isFinite(percent) ||
        percent < 0 ||
        percent > 100
      ) {
        continue;
      }

      result.percent = percent;
    }

    /* ZOOM DURATION */

    if (result.action === "setZoomDuration") {
      const seconds = Number(result.seconds);

      if (
        !Number.isFinite(seconds) ||
        seconds < 2 ||
        seconds > 60
      ) {
        continue;
      }

      result.seconds = seconds;
    }

    /* VIDEO PLAYER LIMIT */

    if (result.action === "openDualVideo") {
      result.count = 2;
      result.mediaType = "video";
      result.layout = "side-by-side";
    }

    return result;
  }

  return null;
}

/* RESET PARSER */

export function resetVoicePatterns() {
  configuration = null;
  compiledPatterns = [];
}
