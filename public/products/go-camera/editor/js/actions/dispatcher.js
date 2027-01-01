/**
 * GO TIME STUDIO - ACTION DISPATCHER
 * Go Time Software
 *
 * Registers JavaScript handlers.
 * Validates JSON action definitions.
 * Executes actions from UI or voice.
 */

import { createEditingActions } from "./editing-actions.js";
import { createPhotoActions } from "./photo-actions.js";
import { createVideoActions } from "./video-actions.js";
import { createLayersActions } from "./layers-actions.js";
import { createTimelineActions } from "./timeline-actions.js";
import { createAudioActions } from "./audio-actions.js";
import { createExportActions } from "./export-actions.js";
import { createNavigationActions } from "./navigation-actions.js";
import { createTextActions } from "./text-actions.js";
import { createGalleryActions } from "./gallery-actions.js";

export function createStudioDispatcher({
  editor,
  tools,
  picker,
  video,
  timeline,
  audio,
  project,
  refreshLayers,
  exportCurrentMedia,
  takeSnapshot,
  openCommandBook,
  confirmLeave,
  toolsPanel,
  layersPanel,
  timelinePanel,
  onError = console.error
} = {}) {
  if (!editor) {
    throw new Error("Studio editor required.");
  }

  const handlers = new Map();
  const running = new Set();

  let registry = null;

  function register(name, handler) {
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof handler !== "function"
    ) {
      throw new Error(
        "Invalid action registration."
      );
    }

    handlers.set(name, handler);
  }

  function registerMany(actions = {}) {
    for (const [name, handler] of Object.entries(actions)) {
      register(name, handler);
    }
  }

  const modules = [
    createEditingActions({
      editor,
      tools,
      refreshLayers
    }),

    createPhotoActions({
      editor,
      tools
    }),

    createTextActions({
      editor,
      tools
    }),

    createGalleryActions({
      picker
    }),

    createVideoActions({
      editor,
      video,
      picker,
      tools
    }),

    createLayersActions({
      editor,
      refreshLayers
    }),

    createTimelineActions({
      editor,
      video,
      timeline
    }),

    createAudioActions({
      editor,
      video,
      audio
    }),

    createExportActions({
      editor,
      project,
      exportCurrentMedia,
      takeSnapshot
    }),

    createNavigationActions({
      toolsPanel,
      layersPanel,
      timelinePanel,
      openCommandBook,
      confirmLeave
    })
  ];

  for (const actions of modules) {
    registerMany(actions);
  }

  function setRegistry(value) {
    if (
      !value ||
      typeof value.getAction !== "function"
    ) {
      throw new Error(
        "Invalid Studio action registry."
      );
    }

    registry = value;
  }

  function resolveAction(command) {
    const actionId =
      typeof command === "string"
        ? command
        : command?.action;

    if (!actionId) {
      throw new Error("Action identifier required.");
    }

    if (registry) {
      const definition = registry.getAction(actionId);

      if (!definition) {
        throw new Error(
          `Action not defined in JSON: ${actionId}`
        );
      }

      return definition.handler;
    }

    return actionId;
  }

  async function dispatch(command, context = {}) {
    const name = resolveAction(command);
    const handler = handlers.get(name);

    if (!handler) {
      throw new Error(
        `Action handler unavailable: ${name}`
      );
    }

    if (running.has(name)) {
      throw new Error(`Action is already running: ${name}`);
    }

    running.add(name);

    try {
      const payload =
        typeof command === "string"
          ? { action: name }
          : { ...command, action: name };

      return await handler(payload, context);
    } catch (error) {
      onError?.(error);
      throw error;
    } finally {
      running.delete(name);
    }
  }

  return {
    register,
    registerMany,
    setRegistry,
    dispatch,
    hasAction: name => handlers.has(name),
    getActions: () => [...handlers.keys()],
    isRunning: name => running.has(name)
  };
}
