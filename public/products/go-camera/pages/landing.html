/**
 * GO CAMERA - ACTION DISPATCHER
 * Go Time Software
 *
 * Registers feature action modules.
 * Routes JSON command actions to handlers.
 *
 * Settings, zoom and shared Gallery confirmation.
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

const handlers = new Map();
const actionGroups = new Map();
const runningActions = new Set();

const SHARED_CONFIRM_ACTIONS = new Set([
  "confirmPendingAction",
  "cancelPendingAction"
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

/* SHARED CONFIRMATION */

function hasGalleryPendingDeletion() {
  return Boolean(
    actionContext?.gallery?.pendingDelete?.length
  );
}

function syncVoiceConfirmation() {
  const pending = hasGalleryPendingDeletion();
  const voice = actionContext?.voice;

  if (
    voice &&
    typeof voice.setConfirmationPending === "function"
  ) {
    voice.setConfirmationPending(pending);
  }
}

/* REGISTER ACTIONS */

export function registerActions(actions = {}, moduleName = "custom") {
  for (const [name, handler] of Object.entries(actions)) {
    if (typeof handler !== "function") {
      throw new Error(
        `Invalid action handler: ${name}`
      );
    }

    if (
      SHARED_CONFIRM_ACTIONS.has(name) &&
      handlers.has(name) &&
      actionGroups.get(name) === "gallery"
    ) {
      continue;
    }

    if (
      SETTINGS_ACTIONS.has(name) &&
      handlers.has(name) &&
      actionGroups.get(name) === "settings"
    ) {
      continue;
    }

    if (handlers.has(name)) {
      console.info(
        `[Go Camera] Action ${name} reassigned from ${actionGroups.get(name)} to ${moduleName}`
      );
    }

    handlers.set(name, handler);
    actionGroups.set(name, moduleName);
  }
}

/* INITIALIZE FEATURE MODULES */

export function initializeActions(context = {}) {
  handlers.clear();
  actionGroups.clear();
  runningActions.clear();

  initialized = false;
  actionContext = context;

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
    if (!actions || typeof actions !== "object") {
      throw new Error(
        `Invalid action module: ${moduleName}`
      );
    }

    registerActions(actions, moduleName);
  }

  if (context.gallery) {
    context.gallery.onPendingDeleteChange = pending => {
      if (
        context.voice &&
        typeof context.voice.setConfirmationPending === "function"
      ) {
        context.voice.setConfirmationPending(Boolean(pending));
      }
    };
  }

  initialized = true;

  console.info(
    `[Go Camera] ${handlers.size} actions registered`
  );

  return getRegisteredActions();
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

export async function dispatchAction(command, context = {}) {
  const action = validateAction(command);
  const handler = handlers.get(action);

  syncVoiceConfirmation();

  if (
    SHARED_CONFIRM_ACTIONS.has(action) &&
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
  handlers.clear();
  actionGroups.clear();
  runningActions.clear();

  if (actionContext?.gallery) {
    actionContext.gallery.onPendingDeleteChange = null;
  }

  if (
    actionContext?.voice &&
    typeof actionContext.voice.setConfirmationPending === "function"
  ) {
    actionContext.voice.setConfirmationPending(false);
  }

  actionContext = null;
  initialized = false;

  console.info(
    "[Go Camera] Action registry reset"
  );
}
