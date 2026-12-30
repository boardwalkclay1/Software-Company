
/**
 * GO CAMERA - ADVANCED JSON VOICE PARSER
 * Go Time Software
 *
 * JSON-driven variable voice commands.
 *
 * Supports:
 * - Spoken numbers and decimals
 * - Number lists
 * - Number ranges
 * - Photo and video selection
 * - Timed photography
 * - Timed recording
 * - Video seeking
 * - Zoom commands
 *
 * No hardcoded spoken command phrases.
 * No additional imports.
 */

const DEFAULT_URL = "./data/voice-patterns.json";

let configuration = null;
let compiledPatterns = [];

/* NORMALIZATION */

function normalize(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[-–—]/g, " ")
    .replace(/[.,!?;:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getDefinition(pattern, name) {
  const raw =
    pattern.parameters?.[name] ??
    configuration?.parameters?.[name] ??
    {};

  if (typeof raw === "string") {
    return { type: raw };
  }

  return raw && typeof raw === "object"
    ? raw
    : {};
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

  if (
    Object.prototype.hasOwnProperty.call(
      numbers,
      text
    )
  ) {
    const result = Number(numbers[text]);

    return Number.isFinite(result)
      ? result
      : null;
  }

  if (text === "half" || text === "a half") {
    return 0.5;
  }

  if (text === "quarter" || text === "a quarter") {
    return 0.25;
  }

  if (text.endsWith(" and a half")) {
    const whole = parseNumber(
      text.replace(/ and a half$/, "")
    );

    return whole === null
      ? null
      : whole + 0.5;
  }

  const tokens = text.split(" ");

  /* DECIMALS */

  if (tokens.includes("point")) {
    const index = tokens.indexOf("point");

    const wholeText = tokens
      .slice(0, index)
      .join(" ");

    const whole = wholeText
      ? parseNumber(wholeText)
      : 0;

    const decimals = tokens
      .slice(index + 1)
      .map(token => {
        if (/^[0-9]$/.test(token)) {
          return Number(token);
        }

        const value = Number(numbers[token]);

        return Number.isFinite(value)
          ? value
          : NaN;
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
      return Number(
        `${whole}.${decimals.join("")}`
      );
    }

    return null;
  }

  /* COMPOUND NUMBERS */

  let total = 0;
  let current = 0;
  let found = false;

  for (const token of tokens) {
    if (token === "and") {
      continue;
    }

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

  return found
    ? total + current
    : null;
}

/* NUMBER LISTS */

function parseNumberList(value) {
  if (Array.isArray(value)) {
    const result = value.map(item =>
      parseNumber(item)
    );

    if (
      !result.length ||
      result.some(number =>
        number === null ||
        !Number.isInteger(number) ||
        number < 1
      )
    ) {
      return null;
    }

    return [...new Set(result)];
  }

  const text = String(value ?? "")
    .toLowerCase()
    .replace(/[.!?;:]/g, " ")
    .replace(/,/g, " , ")
    .replace(/\s+/g, " ")
    .trim();

  if (!text) return null;

  /*
   * Handle explicit number ranges first.
   *
   * Examples:
   * 1 through 10
   * one to five
   */

  const rangeMatch = text.match(
    /^(.+?)\s+(?:through|to)\s+(.+)$/
  );

  if (rangeMatch) {
    return parseNumberRange(
      rangeMatch[1],
      rangeMatch[2]
    );
  }

  /*
   * Explicit separators:
   * 8, 11 and 17
   * one and three
   *
   * "one hundred and five" remains
   * a single spoken number.
   */

  let parts;

  if (text.includes(",")) {
    parts = text
      .split(/\s*,\s*|\s+and\s+/)
      .filter(Boolean);
  } else {
    const whole = parseNumber(text);

    if (whole !== null) {
      return Number.isInteger(whole) && whole >= 1
        ? [whole]
        : null;
    }

    parts = text
      .split(/\s+and\s+/)
      .filter(Boolean);
  }

  const result = [];

  for (const part of parts) {
    const number = parseNumber(part);

    if (
      number === null ||
      !Number.isInteger(number) ||
      number < 1
    ) {
      return null;
    }

    result.push(number);
  }

  return result.length
    ? [...new Set(result)]
    : null;
}

/* NUMBER RANGES */

function parseNumberRange(start, end) {
  const first = parseNumber(start);
  const last = parseNumber(end);

  if (
    !Number.isInteger(first) ||
    !Number.isInteger(last) ||
    first < 1 ||
    last < first
  ) {
    return null;
  }

  /*
   * Safety limit prevents an accidental
   * enormous selection from spoken input.
   */

  const MAX_RANGE = 1000;

  if (last - first + 1 > MAX_RANGE) {
    return null;
  }

  const numbers = [];

  for (
    let number = first;
    number <= last;
    number++
  ) {
    numbers.push(number);
  }

  return numbers;
}

/* COMPILE VARIABLE PHRASES */

function compilePhrase(phrase, pattern) {
  const names = [];

  const parts = String(phrase)
    .trim()
    .split(/(\{[a-zA-Z]\w*\})/g);

  let expression = "^";

  for (const part of parts) {
    if (!part) continue;

    const placeholder = part.match(
      /^\{([a-zA-Z]\w*)\}$/
    );

    if (placeholder) {
      const name = placeholder[1];
      const definition = getDefinition(
        pattern,
        name
      );

      names.push(name);

      if (
        definition.type === "string" ||
        definition.type === "number-list"
      ) {
        expression += "(.+?)";
      } else {
        expression += "([a-z0-9.\\s-]+?)";
      }

      continue;
    }

    /*
     * Preserve whitespace between literal
     * words and parameter placeholders.
     */

    const normalized = part
      .toLowerCase()
      .replace(/[-–—]/g, " ")
      .replace(/[.,!?;:]/g, " ")
      .replace(/\s+/g, " ");

    expression += escapeRegex(normalized)
      .replace(/\s+/g, "\\s+");
  }

  expression += "$";

  return {
    regex: new RegExp(expression, "i"),
    names
  };
}

/* PARAMETER VALIDATION */

function validateValue(value, definition = {}) {
  const type = definition.type || "number";

  if (type === "string") {
    const text = String(value ?? "").trim();

    if (!text) return null;

    if (
      definition.maxLength !== undefined &&
      text.length > definition.maxLength
    ) {
      return null;
    }

    return text;
  }

  if (type === "number-list") {
    const numbers = parseNumberList(value);

    if (!numbers) return null;

    if (
      numbers.some(number =>
        (
          definition.min !== undefined &&
          number < definition.min
        ) ||
        (
          definition.max !== undefined &&
          number > definition.max
        )
      )
    ) {
      return null;
    }

    return numbers;
  }

  const number = parseNumber(value);

  if (number === null) return null;

  if (
    type === "integer" &&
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

export async function loadVoicePatterns(
  url = DEFAULT_URL
) {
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
    !data.numbers ||
    typeof data.numbers !== "object"
  ) {
    throw new Error(
      "Invalid voice patterns JSON."
    );
  }

  const nextPatterns = [];

  for (const pattern of data.patterns) {
    if (pattern.enabled === false) {
      continue;
    }

    if (
      typeof pattern.action !== "string" ||
      !Array.isArray(pattern.phrases)
    ) {
      throw new Error(
        `Invalid voice pattern: ${pattern.id}`
      );
    }

    for (const phrase of pattern.phrases) {
      nextPatterns.push({
        pattern,
        phrase,
        ...compilePhrase(phrase, pattern)
      });
    }
  }

  configuration = data;
  compiledPatterns = nextPatterns;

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
      const definition = getDefinition(
        pattern,
        name
      );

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

    for (
      const [name, rawDefinition] of Object.entries(
        pattern.parameters || {}
      )
    ) {
      const definition =
        typeof rawDefinition === "string"
          ? { type: rawDefinition }
          : rawDefinition;

      if (
        result[name] === undefined &&
        definition?.default !== undefined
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

      const count = Number(result.count);
      const interval = Number(result.interval);

      if (
        !Number.isInteger(count) ||
        !Number.isFinite(interval) ||
        count < 1 ||
        interval < 0
      ) {
        continue;
      }

      result.count = count;
      result.interval = interval;
      result.intervalMs = Math.round(
        interval * 1000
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
        configuration.defaults?.maximumRecordingSeconds ??
        3600;

      if (duration < 1 || duration > max) {
        continue;
      }

      result.duration = duration;
    }

    /* VIDEO SEEK */

    if (result.action === "seekVideo") {
      const seconds = Number(
        result.seek ?? result.seconds
      );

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

    /* PHOTO AND VIDEO NUMBER LISTS */

    if (
      result.action === "selectPhotoNumbers" ||
      result.action === "selectVideoNumbers" ||
      result.action === "selectMediaNumbers"
    ) {
      const numbers = Array.isArray(result.numbers)
        ? result.numbers
        : parseNumberList(result.numbers);

      if (!numbers || !numbers.length) {
        continue;
      }

      result.numbers = numbers;
    }

    /* PHOTO AND VIDEO NUMBER RANGES */

    if (
      result.action === "selectPhotoRange" ||
      result.action === "selectVideoRange" ||
      result.action === "selectMediaRange"
    ) {
      const numbers = parseNumberRange(
        result.start,
        result.end
      );

      if (!numbers) {
        continue;
      }

      result.start = numbers[0];
      result.end = numbers[numbers.length - 1];
      result.numbers = numbers;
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
