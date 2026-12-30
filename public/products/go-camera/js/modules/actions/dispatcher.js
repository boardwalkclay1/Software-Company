/**
 * GO CAMERA - ACTION DISPATCHER
 * Go Time Software
 *
 * Registers feature action modules.
 * Routes JSON command actions to handlers.
 *
 * Gallery owns shared deletion actions.
 * Photos own photo capture and numbered selection.
 * Videos own numbered video selection.
 * Settings owns menu, settings and zoom actions.
 *
 * No hardcoded spoken phrases.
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

/* ACTION REGISTRY */

const handlers = new Map();
const actionGroups = new Map();
const runningActions = new Set();

/* PROTECTED ACTION OWNERS */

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

let initialized = false;
let actionContext = null;
let pendingDeleteListener = null;

/* GALLERY CONFIRMATION */

function hasGalleryPendingDeletion() {
  const pending = actionContext?.gallery?.pendingDelete;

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

/* ACTION OWNERSHIP */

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

/* REGISTER ACTIONS */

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

    const existingGroup = actionGroups.get(name);
    const protectedOwner = getProtectedOwner(name);

    if (
      protectedOwner &&
      moduleName !== protectedOwner
    ) {
      console.info(
        `[Go Camera] Skipped ${name} from ${moduleName}; ` +
        `owned by ${protectedOwner}`
      );

      continue;
    }

    if (handlers.has(name)) {
      console.info(
        `[Go Camera] Action ${name} reassigned ` +
        `from ${existingGroup} to ${moduleName}`
      );
    }

    handlers.set(name, handler);
    actionGroups.set(name, moduleName);
  }
}

/* CLEAN UP PREVIOUS CONTEXT */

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

/* INITIALIZE FEATURE MODULES */

export function initializeActions(context = {}) {
  cleanupActionContext();

  handlers.clear();
  actionGroups.clear();
  runningActions.clear();

  initialized = false;
  actionContext = context;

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
     * Gallery deletion confirmation is shared
     * with the voice engine.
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
     * Report required action registration.
     */

    for (const name of [
      "takePhoto",
      "takePhotos",
      "selectPhotoNumbers",
      "selectPhotoRange",
      "selectVideoNumbers",
      "selectVideoRange",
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
      `[Go Camera] ${handlers.size} actions registered`
    );

    return getRegisteredActions();

  } catch (error) {
    handlers.clear();
    actionGroups.clear();
    runningActions.clear();

    initialized = false;

    cleanupActionContext();

    console.error(
      "[Go Camera] Action initialization failed:",
      error
    );

    throw error;
  }
}

/* VALIDATE ACTION */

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

  const action = command.action.trim();

  if (!handlers.has(action)) {
    throw new Error(
      `Action not registered: ${action}`
    );
  }

  return action;
}

/* EXECUTE JSON ACTION */

export async function dispatchAction(
  command,
  context = {}
) {
  const action = validateAction(command);
  const handler = handlers.get(action);

  syncVoiceConfirmation();

  if (
    (
      action === "confirmPendingAction" ||
      action === "cancelPendingAction"
    ) &&
    !hasGalleryPendingDeletion()
  ) {
    console.info(
      `[Go Camera] No pending Gallery deletion for ${action}`
    );

    return false;
  }

  if (runningActions.has(action)) {
    console.warn(
      `[Go Camera] Action already running: ${action}`
    );

    return null;
  }

  runningActions.add(action);

  try {
    return await handler(command, context);

  } catch (error) {
    console.error(
      `[Go Camera] Action failed: ${action}`,
      error
    );

    throw error;

  } finally {
    runningActions.delete(action);
    syncVoiceConfirmation();
  }
}

/* REGISTRY INFORMATION */

export function hasAction(name) {
  return handlers.has(name);
}

export function getRegisteredActions() {
  return [...handlers.keys()];
}

export function isActionRunning() {
  return runningActions.size > 0;
}

export function getActionModule(name) {
  return actionGroups.get(name) || null;
}

export function getRunningActions() {
  return [...runningActions];
}

/* RESET ACTION REGISTRY */

export function resetActions() {
  cleanupActionContext();

  handlers.clear();
  actionGroups.clear();
  runningActions.clear();

  initialized = false;

  console.info(
    "[Go Camera] Action registry reset"
  );
}
