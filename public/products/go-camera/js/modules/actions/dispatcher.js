/**
 * GO CAMERA - ACTION DISPATCHER
 * Go Time Software
 */

const handlers = new Map();

export function registerActions(actions = {}) {
  for (const [name, handler] of Object.entries(actions)) {
    if (typeof handler !== "function") {
      throw new Error(`Invalid action handler: ${name}`);
    }

    handlers.set(name, handler);
  }
}

export async function dispatchAction(command, context = {}) {
  if (!command?.action) {
    throw new Error("Voice command has no action.");
  }

  const handler = handlers.get(command.action);

  if (!handler) {
    throw new Error(
      `Action not registered: ${command.action}`
    );
  }

  return handler(command, context);
}

export function hasAction(name) {
  return handlers.has(name);
}

export function getRegisteredActions() {
  return [...handlers.keys()];
}
