/**
 * GO TIME STUDIO - HISTORY MANAGER
 * Go Time Software
 *
 * Stores editor state snapshots.
 * Supports undo, redo, and history limits.
 */

export function createHistoryManager({
  limit = 50,
  onChange = null
} = {}) {
  const past = [];
  const future = [];

  let present = null;

  function clone(value) {
    return structuredClone(value);
  }

  function notify() {
    if (typeof onChange === "function") {
      onChange({
        canUndo: past.length > 0,
        canRedo: future.length > 0,
        undoCount: past.length,
        redoCount: future.length
      });
    }
  }

  function initialize(state) {
    past.length = 0;
    future.length = 0;

    present = clone(state);
    notify();
  }

  function commit(state) {
    if (present !== null) {
      past.push(clone(present));

      if (past.length > limit) {
        past.shift();
      }
    }

    present = clone(state);
    future.length = 0;

    notify();
  }

  function undo() {
    if (!past.length) return null;

    future.push(clone(present));
    present = past.pop();

    notify();

    return clone(present);
  }

  function redo() {
    if (!future.length) return null;

    past.push(clone(present));
    present = future.pop();

    notify();

    return clone(present);
  }

  function canUndo() {
    return past.length > 0;
  }

  function canRedo() {
    return future.length > 0;
  }

  function getCurrent() {
    return present === null
      ? null
      : clone(present);
  }

  function clear() {
    past.length = 0;
    future.length = 0;
    present = null;

    notify();
  }

  return {
    initialize,
    commit,
    undo,
    redo,
    canUndo,
    canRedo,
    getCurrent,
    clear
  };
}
