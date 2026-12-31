/**
 * GO CAMERA - ACTION DISPATCHER
 * Go Time Software
 *
 * Registers feature JavaScript action modules.
 * Loads existing JSON action configurations.
 * Routes voice commands to registered handlers.
 *
 * Gallery owns shared deletion confirmation.
 * Photos own photo capture and numbered selection.
 * Videos own numbered video selection.
 * Settings owns menu, settings and zoom.
 *
 * No hardcoded spoken phrases.
 * No additional controller modules.
 */

import { createCameraActions } from "./camera-actions.js";
import { createRecordingActions } from "./recording-actions.js";
import { createPhotoActions } from "./photo-actions.js";
import { createVideoActions } from "./video-actions.js";
import { createGalleryActions } from "./gallery-actions.js";
import { createNavigationActions } from "./navigation-actions.js";
import { createSharingActions } from "./sharing-actions.js";
import { createMetadataActions } from "./metadata-actions.js";
import { createSettingsActions } from "./settings-actions.js";

/* PATHS */

const ACTIONS_PATH = "/products/go-camera/data/actions/";

/*
 * Existing JSON configuration files.
 * Missing optional files do not prevent startup.
 */

const ACTION_FILES = [
  "camera.json",
  "recording.json",
  "photos.json",
  "videos.json",
  "gallery.json",
  "navigation.json",
  "sharing.json",
  "metadata.json",
  "settings.json"
];

/* REGISTRIES */

const handlers = new Map();
const actionGroups = new Map();
const actionDefinitions = new Map();
const runningActions = new Set();

/* PROTECTED OWNERS */

const GALLERY_DELETE_ACTIONS = new Set([
  "deleteSelected",
  "confirmPendingAction",
  "cancelPendingAction"
]);

const PHOTO_ACTIONS = new Set([
  "takePhoto",
  "takePhotos",
  "selectPhotoNumbers",
  "selectPhotoRange"
]);

const VIDEO_SELECTION_ACTIONS = new Set([
  "selectVideoNumbers",
  "selectVideoRange"
]);

const SETTINGS_ACTIONS = new Set([
  "openControlsMenu",
  "closeControlsMenu",
  "toggleControlsMenu",
  "openSettings",
  "closeSettings",
  "scrollSettings",
  "navigateSettingsSection",
  "setPhotoTimer",
  "setLocationSaving",
  "setSplashScreen",
  "adjustZoom",
  "setZoomLevel",
  "resetZoom",
  "showZoomControl"
]);

const CONFIRM_ACTIONS = new Set([
  "confirmPendingAction",
  "cancelPendingAction"
]);

/* STATE */

let initialized = false;
let actionContext = null;
let pendingDeleteListener = null;
let configurationReady = null;
let configurationGeneration = 0;

/* UTILITIES */

function getProtectedOwner(name) {
  if (GALLERY_DELETE_ACTIONS.has(name)) {
    return "gallery";
  }

  if (PHOTO_ACTIONS.has(name)) {
    return "photos";
  }

  if (VIDEO_SELECTION_ACTIONS.has(name)) {
    return "videos";
  }

  if (SETTINGS_ACTIONS.has(name)) {
    return "settings";
  }

  return null;
}

function getGallery() {
  return actionContext?.gallery || null;
}

function hasGalleryPendingDeletion() {
  const pending = getGallery()?.pendingDelete;

  if (Array.isArray(pending)) {
    return pending.length > 0;
  }

  return Boolean(pending);
}

function setVoiceConfirmationPending(pending) {
  const voice = actionContext?.voice;

  if (
    voice &&
    typeof voice.setConfirmationPending === "function"
  ) {
    voice.setConfirmationPending(Boolean(pending));
  }
}

function syncVoiceConfirmation() {
  const pending = hasGalleryPendingDeletion();

  setVoiceConfirmationPending(pending);

  return pending;
}

/* REGISTER JAVASCRIPT HANDLERS */

export function registerActions(
  actions = {},
  moduleName = "custom"
) {
  if (
    !actions ||
    typeof actions !== "object" ||
    Array.isArray(actions)
  ) {
    throw new Error(
      `Invalid action module: ${moduleName}`
    );
  }

  for (const [name, handler] of Object.entries(actions)) {
    if (typeof handler !== "function") {
      throw new Error(
        `Invalid action handler: ${name}`
      );
    }

    const owner = getProtectedOwner(name);

    /*
     * Protected handlers must come from
     * their designated feature modules.
     */

    if (owner && moduleName !== owner) {
      console.info(
        `[Go Camera] Skipped ${name} from ${moduleName}; ` +
        `owned by ${owner}`
      );

      continue;
    }

    const previousOwner = actionGroups.get(name);

    if (handlers.has(name)) {
      console.info(
        `[Go Camera] Action ${name} reassigned ` +
        `from ${previousOwner} to ${moduleName}`
      );
    }

    handlers.set(name, handler);
    actionGroups.set(name, moduleName);
  }
}

/* JSON CONFIGURATION LOADING */

async function fetchActionFile(filename) {
  const url = `${ACTIONS_PATH}${filename}`;

  const response = await fetch(url, {
    cache: "no-cache"
  });

  if (!response.ok) {
    throw new Error(
      `${filename}: HTTP ${response.status}`
    );
  }

  const data = await response.json();

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data) ||
    !data.actions ||
    typeof data.actions !== "object" ||
    Array.isArray(data.actions)
  ) {
    throw new Error(
      `Invalid action configuration: ${filename}`
    );
  }

  return data;
}

async function loadActionConfigurations(generation) {
  const results = await Promise.allSettled(
    ACTION_FILES.map(fetchActionFile)
  );

  /*
   * Prevent an older initialization request
   * from replacing newer configuration.
   */

  if (generation !== configurationGeneration) {
    return false;
  }

  const loadedDefinitions = new Map();
  let loadedFiles = 0;

  results.forEach((result, index) => {
    const filename = ACTION_FILES[index];

    if (result.status !== "fulfilled") {
      console.warn(
        `[Go Camera] Action JSON unavailable: ${filename}`,
        result.reason
      );

      return;
    }

    loadedFiles++;

    const data = result.value;

    for (const [name, definition] of Object.entries(data.actions)) {
      if (
        !definition ||
        typeof definition !== "object" ||
        Array.isArray(definition)
      ) {
        console.warn(
          `[Go Camera] Invalid JSON action: ${name}`
        );

        continue;
      }

      if (loadedDefinitions.has(name)) {
        console.info(
          `[Go Camera] Duplicate JSON action definition: ${name}`
        );
      }

      /*
       * Keep the action configuration.
       * JavaScript handler ownership remains
       * controlled by the dispatcher registry.
       */

      loadedDefinitions.set(name, {
        ...definition,
        actionName: name,
        sourceFile: filename
      });
    }
  });

  actionDefinitions.clear();

  for (const [name, definition] of loadedDefinitions) {
    actionDefinitions.set(name, definition);
  }

  console.info(
    `[Go Camera] Loaded ${actionDefinitions.size} ` +
    `JSON action definitions from ${loadedFiles} files`
  );

  /*
   * Identify JSON actions without a matching
   * registered JavaScript handler.
   */

  for (const [name, definition] of actionDefinitions) {
    if (definition.enabled === false) {
      continue;
    }

    const handlerName = definition.handler ||
      definition.method ||
      name;

    if (
      !handlers.has(name) &&
      !handlers.has(handlerName)
    ) {
      console.warn(
        `[Go Camera] JSON action has no JavaScript handler: ` +
        `${name} (${handlerName})`
      );
    }
  }

  return true;
}

/* ACTION CONFIGURATION */

export function getActionDefinition(name) {
  return actionDefinitions.get(name) || null;
}

export function getActionDefinitions() {
  return Object.fromEntries(actionDefinitions);
}

export function isActionConfigurationLoaded() {
  return configurationReady !== null;
}

/* CLEANUP */

function cleanupActionContext() {
  if (
    actionContext?.gallery &&
    actionContext.gallery.onPendingDeleteChange ===
      pendingDeleteListener
  ) {
    actionContext.gallery.onPendingDeleteChange = null;
  }

  setVoiceConfirmationPending(false);

  pendingDeleteListener = null;
  actionContext = null;
}

/* INITIALIZE */

export function initializeActions(context = {}) {
  cleanupActionContext();

  handlers.clear();
  actionGroups.clear();
  actionDefinitions.clear();
  runningActions.clear();

  initialized = false;
  actionContext = context;

  configurationGeneration++;
  const generation = configurationGeneration;

  try {
    const modules = [
      ["camera", createCameraActions(context)],
      ["recording", createRecordingActions(context)],
      ["photos", createPhotoActions(context)],
      ["videos", createVideoActions(context)],
      ["gallery", createGalleryActions(context)],
      ["navigation", createNavigationActions(context)],
      ["sharing", createSharingActions(context)],
      ["metadata", createMetadataActions(context)],
      ["settings", createSettingsActions(context)]
    ];

    for (const [moduleName, actions] of modules) {
      if (
        !actions ||
        typeof actions !== "object" ||
        Array.isArray(actions)
      ) {
        throw new Error(
          `Invalid action module: ${moduleName}`
        );
      }

      registerActions(actions, moduleName);
    }

    /*
     * Connect Gallery deletion confirmation
     * to the existing voice engine.
     */

    if (context.gallery) {
      pendingDeleteListener = pending => {
        setVoiceConfirmationPending(Boolean(pending));
      };

      context.gallery.onPendingDeleteChange =
        pendingDeleteListener;
    }

    initialized = true;

    syncVoiceConfirmation();

    /*
     * Load JSON asynchronously without changing
     * the existing synchronous index.js startup.
     */

    configurationReady = loadActionConfigurations(
      generation
    ).catch(error => {
      console.error(
        "[Go Camera] Action JSON loading failed:",
        error
      );

      return false;
    });

    /*
     * Check important JavaScript registrations.
     */

    for (const name of [
      "takePhoto",
      "takePhotos",
      "selectPhotoNumbers",
      "selectPhotoRange",
      "selectVideoNumbers",
      "selectVideoRange",
      "deleteSelectedPhotos",
      "deleteSelectedVideos",
      "deleteSelected",
      "confirmPendingAction",
      "cancelPendingAction"
    ]) {
      if (!handlers.has(name)) {
        console.warn(
          `[Go Camera] Required action not registered: ${name}`
        );
      }
    }

    console.info(
      `[Go Camera] ${handlers.size} JavaScript actions registered`
    );

    return getRegisteredActions();

  } catch (error) {
    handlers.clear();
    actionGroups.clear();
    actionDefinitions.clear();
    runningActions.clear();

    initialized = false;
    configurationGeneration++;
    configurationReady = null;

    cleanupActionContext();

    console.error(
      "[Go Camera] Action initialization failed:",
      error
    );

    throw error;
  }
}

/* COMMAND VALIDATION */

function validateAction(command) {
  if (!initialized) {
    throw new Error(
      "Go Camera actions are not initialized."
    );
  }

  if (
    !command ||
    typeof command !== "object" ||
    typeof command.action !== "string" ||
    !command.action.trim()
  ) {
    throw new Error(
      "Voice command has no valid action."
    );
  }

  return command.action.trim();
}

/* RESOLVE JSON HANDLER */

function resolveHandler(action) {
  const definition = actionDefinitions.get(action);

  if (definition?.enabled === false) {
    throw new Error(
      `Action disabled: ${action}`
    );
  }

  /*
   * Prefer the registered action name.
   * Otherwise use the JSON handler or method.
   */

  if (handlers.has(action)) {
    return {
      name: action,
      handler: handlers.get(action),
      definition
    };
  }

  const method = definition?.handler ||
    definition?.method;

  if (
    typeof method === "string" &&
    handlers.has(method)
  ) {
    return {
      name: method,
      handler: handlers.get(method),
      definition
    };
  }

  throw new Error(
    `Action not registered: ${action}`
  );
}

/* VALIDATE JSON REQUIREMENTS */

function validateRequirements(action, definition) {
  if (!definition) {
    return;
  }

  const gallery = getGallery();

  /*
   * Do not enforce Gallery selection for
   * camera capture or ordinary navigation.
   */

  if (definition.requiresSelection === true) {
    if (!gallery) {
      throw new Error(
        "Gallery unavailable for selection."
      );
    }

    let selected = gallery.getSelectedItems();

    if (!selected.length && gallery.viewerItemId != null) {
      selected = (gallery.items || []).filter(
        item => item.id === gallery.viewerItemId
      );
    }

    if (!selected.length) {
      throw new Error(
        "Select media before using this command."
      );
    }

    const requiredType = definition.mediaType;

    if (
      typeof requiredType === "string" &&
      requiredType !== "all" &&
      !selected.some(item =>
        item.type === requiredType
      )
    ) {
      throw new Error(
        `Select ${requiredType} media first.`
      );
    }
  }

  /*
   * Confirmation actions are only permitted
   * when Gallery has a pending deletion.
   */

  if (
    CONFIRM_ACTIONS.has(action) &&
    !hasGalleryPendingDeletion()
  ) {
    return false;
  }

  return true;
}

/* EXECUTE ACTION */

export async function dispatchAction(
  command,
  context = {}
) {
  const action = validateAction(command);

  /*
   * Wait for JSON configuration before
   * resolving action requirements.
   */

  if (configurationReady) {
    await configurationReady;
  }

  if (!initialized) {
    throw new Error(
      "Go Camera actions are not initialized."
    );
  }

  const resolved = resolveHandler(action);

  syncVoiceConfirmation();

  const allowed = validateRequirements(
    action,
    resolved.definition
  );

  if (allowed === false) {
    console.info(
      `[Go Camera] No pending deletion for ${action}`
    );

    return false;
  }

  /*
   * The Gallery creates the pending deletion
   * request. No action can bypass its confirmation.
   */

  if (
    CONFIRM_ACTIONS.has(action) &&
    !hasGalleryPendingDeletion()
  ) {
    return false;
  }

  const runningKey = resolved.name;

  if (runningActions.has(runningKey)) {
    console.warn(
      `[Go Camera] Action already running: ${runningKey}`
    );

    return null;
  }

  runningActions.add(runningKey);

  try {
    /*
     * Command parameters remain intact.
     * The feature handler receives both
     * command and existing application context.
     */

    const result = await resolved.handler(
      command,
      context
    );

    return result;

  } catch (error) {
    console.error(
      `[Go Camera] Action failed: ${action}`,
      error
    );

    throw error;

  } finally {
    runningActions.delete(runningKey);
    syncVoiceConfirmation();
  }
}

/* REGISTRY INFORMATION */

export function hasAction(name) {
  if (handlers.has(name)) {
    return true;
  }

  const definition = actionDefinitions.get(name);

  if (!definition || definition.enabled === false) {
    return false;
  }

  const method = definition.handler ||
    definition.method;

  return typeof method === "string" &&
    handlers.has(method);
}

export function getRegisteredActions() {
  return [...handlers.keys()];
}

export function getActionModule(name) {
  return actionGroups.get(name) || null;
}

export function isActionRunning() {
  return runningActions.size > 0;
}

export function getRunningActions() {
  return [...runningActions];
}

/* RESET */

export function resetActions() {
  cleanupActionContext();

  handlers.clear();
  actionGroups.clear();
  actionDefinitions.clear();
  runningActions.clear();

  initialized = false;
  configurationGeneration++;
  configurationReady = null;

  console.info(
    "[Go Camera] Action registry reset"
  );
}
