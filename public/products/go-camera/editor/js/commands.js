/**
 * GO TIME STUDIO - COMMAND LOADER
 * Go Time Software
 *
 * Loads voice commands from JSON modules.
 * Matches exact phrases and typed parameters.
 * No hardcoded spoken commands.
 */

import { GoMediaManager } from "../../js/modules/media-manager.js";

const BASE_PATH = "/products/go-camera/editor/data/commands/";

function normalize(text) {
  return String(text || "")
    .replace(/[!?;:,]/g, "")
    .replace(/(?<!\d)\.|\.(?!\d)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/* How speech engines often mishear a number spoken after "view". */
const VIEW_HOMOPHONES = { won: 1, to: 2, too: 2, for: 4, ate: 8 };

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compilePhrase(phrase) {
  const parameters = [];
  const parts = normalize(phrase).split(/(\{[a-zA-Z]\w*\})/g);

  const pattern = parts.map(part => {
    const match = /^\{([a-zA-Z]\w*)\}$/.exec(part);

    if (match) {
      parameters.push(match[1]);
      return "(.+?)";
    }

    return escapeRegex(part);
  }).join("");

  return {
    regex: new RegExp(`^${pattern}$`, "i"),
    parameters
  };
}

function convertParameter(value, type) {
  if (type === "number") {
    const text = value.trim().toLowerCase().replace(/\s*(?:percent|%)$/, "").trim();
    const signed = /^(?:negative|minus)\s+(.+)$/.exec(text);
    if (signed) {
      const number = convertParameter(signed[1], type);
      return number === null ? null : -number;
    }
    const number = /^-?\d+(?:\.\d+)?$/.test(text)
      ? Number(text)
      : text === "zero" ? 0 : GoMediaManager.prototype.parseNumber(text);

    if (!Number.isFinite(number)) {
      return null;
    }

    return number;
  }

  return value;
}

async function loadJSON(path) {
  const response = await fetch(path, {
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(
      `Could not load Studio commands: ${path}`
    );
  }

  return response.json();
}

export async function loadStudioCommands() {
  const manifest = await loadJSON(
    `${BASE_PATH}manifest.json`
  );

  if (!Array.isArray(manifest.modules)) {
    throw new Error(
      "Invalid Studio command manifest."
    );
  }

  const commands = [];

  for (const entry of manifest.modules) {
    if (!entry.enabled) continue;

    const module = await loadJSON(
      `${BASE_PATH}${entry.file}`
    );

    if (!Array.isArray(module.commands)) {
      throw new Error(
        `Invalid command module: ${entry.id}`
      );
    }

    for (const command of module.commands) {
      for (const phrase of command.phrases || []) {
        const compiled = compilePhrase(phrase);

        commands.push({
          id: command.id,
          action: command.action,
          phrase,
          regex: compiled.regex,
          parameters: compiled.parameters,
          parameterTypes: command.parameters || {},
          module: entry.id
        });
      }
    }
  }

  return commands;
}

export function matchStudioCommand(
  transcript,
  commands = []
) {
  const spoken = normalize(transcript);

  for (const command of commands) {
    const match = command.regex.exec(spoken);

    if (!match) continue;

    const values = Object.fromEntries(
      Object.entries(command.parameterTypes).filter(([name]) =>
        !command.parameters.includes(name)
      )
    );
    let valid = true;

    command.parameters.forEach((name, index) => {
      const type = command.parameterTypes[name];
      let value = convertParameter(match[index + 1], type);

      if (value === null && type === "number" && /^view\b/.test(command.phrase)) {
        value = VIEW_HOMOPHONES[match[index + 1].toLowerCase()] ?? null;
      }

      if (value === null) {
        valid = false;
      }

      values[name] = value;
    });

    if (!valid) continue;

    return {
      id: command.id,
      action: command.action,
      ...values,
      module: command.module,
      transcript
    };
  }

  return null;
}
