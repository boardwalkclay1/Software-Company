/**
 * GO TIME STUDIO - ACTION DISPATCHER
 * Go Time Software
 *
 * Routes action identifiers to editor handlers.
 * Ready for future JSON command/action loading.
 *
 * No hardcoded spoken phrases.
 */

export function createStudioDispatcher({
  editor,
  onError = console.error
} = {}) {
  if (!editor) {
    throw new Error(
      "Studio dispatcher requires an editor."
    );
  }

  const handlers = new Map();
  const running = new Set();

  function register(name, handler) {
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof handler !== "function"
    ) {
      throw new Error(
        "Invalid studio action registration."
      );
    }

    handlers.set(name, handler);
  }

  function registerMany(actions = {}) {
    for (const [name, handler] of Object.entries(actions)) {
      register(name, handler);
    }
  }

  async function dispatch(command, context = {}) {
    const action =
      typeof command === "string"
        ? command
        : command?.action;

    if (!action || !handlers.has(action)) {
      throw new Error(
        `Studio action not registered: ${action}`
      );
    }

    if (running.has(action)) {
      return null;
    }

    running.add(action);

    try {
      return await handlers.get(action)(
        command,
        context
      );
    } catch (error) {
      if (typeof onError === "function") {
        onError(error);
      }

      throw error;
    } finally {
      running.delete(action);
    }
  }

  registerMany({
    undo: () => editor.undo(),
    redo: () => editor.redo(),
    exportPhoto: () => editor.exportPhoto(),
    renderLayers: () => editor.renderLayers()
  });

  return {
    register,
    registerMany,
    dispatch,
    hasAction: name => handlers.has(name),
    getActions: () => [...handlers.keys()],
    isRunning: name => running.has(name)
  };
}
