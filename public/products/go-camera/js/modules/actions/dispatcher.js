/**
 * GO CAMERA - ACTION DISPATCHER
 * Go Time Software
 *
 * Registers existing feature action modules.
 * Routes JSON command actions to handlers.
 *
 * Shared Gallery deletion confirmation.
 * No hardcoded spoken phrases.
 * No additional modules.
 */

import { createCameraActions } from "./camera-actions.js";
import { createRecordingActions } from "./recording-actions.js";
import { createPhotoActions } from "./photo-actions.js";
import { createVideoActions } from "./video-actions.js";
import { createGalleryActions } from "./gallery-actions.js";
import { createNavigationActions } from "./navigation-actions.js";
import { createSharingActions } from "./sharing-actions.js";
import { createMetadataActions } from "./metadata-actions.js";

const handlers = new Map();
const actionGroups = new Map();
const runningActions = new Set();

let initialized = false;
let actionContext = null;

/* SHARED CONFIRMATION ACTIONS */

const SHARED_CONFIRM_ACTIONS = new Set([
  "confirmPendingAction",
  "cancelPendingAction"
]);

function hasGalleryPendingDeletion() {
  return Boolean(actionContext?.gallery?.pendingDelete?.length);
}

function syncVoiceConfirmation() {
  const pending = hasGalleryPendingDeletion();

  if (
    actionContext?.voice &&
    typeof actionContext.voice.setConfirmationPending === "function"
  ) {
    actionContext.voice.setConfirmationPending(pending);
  }
}

/* REGISTER ACTIONS */

export function registerActions(actions = {}, moduleName = "custom") {
  for (const [name, handler] of Object.entries(actions)) {
    if (typeof handler !== "function") {
      throw new Error(`Invalid action handler: ${name}`);
    }

    /*
     * Gallery owns shared Yes/No confirmation.
     * Navigation must not replace those handlers.
     */

    if (
      SHARED_CONFIRM_ACTIONS.has(name) &&
      handlers.has(name) &&
      actionGroups.get(name) === "gallery"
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
    ["metadata", createMetadataActions(context)]
  ];

  for (const [moduleName, actions] of modules) {
    if (!actions || typeof actions !== "object") {
      throw new Error(`Invalid action module: ${moduleName}`);
    }

    registerActions(actions, moduleName);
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
    throw new Error("Go Camera actions are not initialized.");
  }

  if (
    !command ||
    typeof command.action !== "string" ||
    !command.action.trim()
  ) {
    throw new Error("Voice command has no valid action.");
  }

  const action = command.action.trim();

  if (!handlers.has(action)) {
    throw new Error(`Action not registered: ${action}`);
  }

  return action;
}

/* EXECUTE JSON ACTION */

export async function dispatchAction(command, context = {}) {
  const action = validateAction(command);
  const handler = handlers.get(action);

  /*
   * Check the real Gallery pending-deletion state.
   */

  syncVoiceConfirmation();

  if (SHARED_CONFIRM_ACTIONS.has(action)) {
    if (!hasGalleryPendingDeletion()) {
      console.info(
        `[Go Camera] No pending Gallery deletion for ${action}`
      );

      return false;
    }
  }

  /*
   * Prevent duplicate execution of the same action.
   */

  if (runningActions.has(action)) {
    console.warn(
      `[Go Camera] Action already running: ${action}`
    );

    return null;
  }

  runningActions.add(action);

  try {
    const result = await handler(command, context);
    return result;
  } catch (error) {
    console.error(
      `[Go Camera] Action failed: ${action}`,
      error
    );

    throw error;
  } finally {
    runningActions.delete(action);
    syncVoiceConfirmation
