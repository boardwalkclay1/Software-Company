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
const runningActions = new Set();

let initialized = false;

/* ACTION GROUPS */

const actionGroups = new Map();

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
   *
   * Navigation is registered after video and gallery
   * so shared actions such as openCamera use the
   * navigation handler.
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
      throw new Error(
        `Invalid action module: ${moduleName}`
      );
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

/* EXECUTE JSON ACTION
