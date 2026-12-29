/**
 * GO CAMERA - ACTION DISPATCHER
 * Go Time Software
 *
 * Registers existing feature action modules.
 * Routes JSON command actions to handlers.
 *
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

/* REGISTER ACTIONS */

export function registerActions(actions = {}, moduleName = "custom") {
  for (const [name, handler] of Object.entries(actions)) {
    if (typeof handler !== "function") {
      throw new Error(`Invalid action handler: ${name}`);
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

  /*
   * Registration order matters.
   * Navigation follows video and gallery,
   * so shared actions use navigation handlers.
   */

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
   * Prevent duplicate execution of the same action,
   * without blocking unrelated actions.
   */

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

  initialized = false;

  console.info("[Go Camera] Action registry reset");
}
