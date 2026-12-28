/**
 * GO CAMERA - ACTION DISPATCHER
 * Go Time Software
 *
 * Registers feature action modules.
 * Routes JSON command actions to handlers.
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

const handlers = new Map();

let initialized = false;
let executing = false;

/* REGISTER ACTIONS */

export function registerActions(actions = {}) {
  for (const [name, handler] of Object.entries(actions)) {
    if (typeof handler !== "function") {
      throw new Error(`Invalid action handler: ${name}`);
    }

    handlers.set(name, handler);
  }
}

/* INITIALIZE FEATURE MODULES */

export function initializeActions(context = {}) {
  handlers.clear();

  const modules = [
    createCameraActions(context),
    createRecordingActions(context),
    createPhotoActions(context),
    createVideoActions(context),
    createGalleryActions(context),
    createNavigationActions(context),
    createSharingActions(context),
    createMetadataActions(context)
  ];

  for (const actions of modules) {
    registerActions(actions);
  }

  initialized = true;

  console.info(
    `[Go Camera] ${handlers.size} actions registered`
  );

  return getRegisteredActions();
}

/* EXECUTE A JSON ACTION */

export async function dispatchAction(command, context = {}) {
  if (!initialized) {
    throw new Error("Go Camera actions are not initialized.");
  }

  if (!command || typeof command.action !== "string") {
    throw new Error("Voice command has no valid action.");
  }

  const handler = handlers.get(command.action);

  if (!handler) {
    throw new Error(
      `Action not registered: ${command.action}`
    );
  }

  if (executing) {
    throw new Error("Another camera action is still running.");
  }

  executing = true;

  try {
    return await handler(command, context);
  } finally {
    executing = false;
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
  return executing;
}

export function resetActions() {
  handlers.clear();
  initialized = false;
  executing = false;
}
