/**
 * Go Camera - Custom Voice Commands
 * Default phrases, command matching and customization.
 */

const STORAGE_KEY = "go-camera-commands";

export const DEFAULT_COMMANDS = [
  {
    id: "start-recording",
    action: "startRecording",
    phrases: ["record now", "start recording", "record video"],
    enabled: true
  },
  {
    id: "stop-recording",
    action: "stopRecording",
    phrases: ["stop recording", "stop video"],
    enabled: true
  },
  {
    id: "record-10",
    action: "timedRecording",
    duration: 10,
    phrases: ["record for ten seconds", "record for 10 seconds"],
    enabled: true
  },
  {
    id: "record-20",
    action: "timedRecording",
    duration: 20,
    phrases: ["record for twenty seconds", "record for 20 seconds"],
    enabled: true
  },
  {
    id: "record-30",
    action: "timedRecording",
    duration: 30,
    phrases: ["record for thirty seconds", "record for 30 seconds"],
    enabled: true
  },
  {
    id: "take-photo",
    action: "takePhoto",
    count: 1,
    phrases: ["take a photo", "take a picture", "snap a photo"],
    enabled: true
  },
  {
    id: "take-5",
    action: "takePhotos",
    count: 5,
    phrases: ["take five photos", "take 5 photos"],
    enabled: true
  },
  {
    id: "take-10",
    action: "takePhotos",
    count: 10,
    phrases: ["take ten photos", "take 10 photos"],
    enabled: true
  },
  {
    id: "torch-on",
    action: "setTorch",
    enabledValue: true,
    phrases: ["turn flash on", "flash on", "turn torch on"],
    enabled: true
  },
  {
    id: "torch-off",
    action: "setTorch",
    enabledValue: false,
    phrases: ["turn flash off", "flash off", "turn torch off"],
    enabled: true
  },
  {
    id: "audio-on",
    action: "setAudio",
    enabledValue: true,
    phrases: ["turn audio on", "record audio"],
    enabled: true
  },
  {
    id: "audio-off",
    action: "setAudio",
    enabledValue: false,
    phrases: ["turn audio off", "mute recording"],
    enabled: true
  },
  {
    id: "switch-camera",
    action: "switchCamera",
    phrases: ["switch camera", "flip camera"],
    enabled: true
  },
  {
    id: "zoom-in",
    action: "zoomIn",
    phrases: ["zoom in"],
    enabled: true
  },
  {
    id: "zoom-out",
    action: "zoomOut",
    phrases: ["zoom out"],
    enabled: true
  }
];

function normalize(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^\w\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function getCommands() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));

    if (Array.isArray(stored)) {
      return stored;
    }
  } catch (error) {
    console.warn("Could not load saved commands:", error);
  }

  return structuredClone(DEFAULT_COMMANDS);
}

export function saveCommands(commands) {
  if (!Array.isArray(commands)) {
    throw new Error("Commands must be an array.");
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(commands));
  return commands;
}

export function resetCommands() {
  localStorage.removeItem(STORAGE_KEY);
  return structuredClone(DEFAULT_COMMANDS);
}

export function matchCommand(transcript, commands = getCommands()) {
  const spoken = normalize(transcript);

  if (!spoken) return null;

  for (const command of commands) {
    if (!command.enabled) continue;

    const matched = command.phrases.some(
      phrase => normalize(phrase) === spoken
    );

    if (matched) return command;
  }

  return null;
}

export function updateCommand(id, changes) {
  const commands = getCommands();
  const index = commands.findIndex(command => command.id === id);

  if (index === -1) {
    throw new Error("Command not found.");
  }

  const allowed = {};

  if (Array.isArray(changes.phrases)) {
    allowed.phrases = changes.phrases
      .map(phrase => String(phrase).trim())
      .filter(Boolean);
  }

  if (typeof changes.enabled === "boolean") {
    allowed.enabled = changes.enabled;
  }

  commands[index] = {
    ...commands[index],
    ...allowed
  };

  saveCommands(commands);
  return commands[index];
}

export function addCommand(command) {
  const commands = getCommands();

  if (!command.id || !command.action) {
    throw new Error("Command ID and action are required.");
  }

  if (commands.some(item => item.id === command.id)) {
    throw new Error("Command ID already exists.");
  }

  const supportedActions = new Set([
    "startRecording",
    "stopRecording",
    "timedRecording",
    "takePhoto",
    "takePhotos",
    "setTorch",
    "setAudio",
    "switchCamera",
    "zoomIn",
    "zoomOut"
  ]);

  if (!supportedActions.has(command.action)) {
    throw new Error("Unsupported camera action.");
  }

  commands.push({
    ...command,
    phrases: Array.isArray(command.phrases) ? command.phrases : [],
    enabled: command.enabled !== false
  });

  saveCommands(commands);
  return commands;
}

export function removeCommand(id) {
  const commands = getCommands().filter(command => command.id !== id);
  saveCommands(commands);
  return commands;
}
