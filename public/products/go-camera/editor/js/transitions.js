/**
 * GO TIME STUDIO - TRANSITION ENGINE
 * Go Time Software
 *
 * Stores and calculates transitions between clips.
 * Rendering will be handled by the video compositor.
 */

export const TRANSITION_TYPES = [
  "cut",
  "fade",
  "dissolve",
  "wipe-left",
  "wipe-right",
  "slide-left",
  "slide-right"
];

export function createTransitionEngine({
  onChange = null
} = {}) {
  let transitions = [];
  let nextId = 1;

  function notify() {
    onChange?.(getTransitions());
  }

  function getTransitions() {
    return transitions.map(item => ({ ...item }));
  }

  function addTransition({
    fromClipId,
    toClipId,
    type = "fade",
    duration = 0.5
  } = {}) {
    if (!fromClipId || !toClipId) {
      throw new Error("Two clips are required.");
    }

    if (!TRANSITION_TYPES.includes(type)) {
      throw new Error("Invalid transition type.");
    }

    const seconds = Number(duration);

    if (
      !Number.isFinite(seconds) ||
      seconds < 0 ||
      seconds > 10
    ) {
      throw new Error("Invalid transition duration.");
    }

    const transition = {
      id: `transition-${nextId++}`,
      fromClipId,
      toClipId,
      type,
      duration: seconds
    };

    transitions.push(transition);
    notify();

    return { ...transition };
  }

  function removeTransition(id) {
    const index = transitions.findIndex(item =>
      item.id === id
    );

    if (index === -1) return false;

    transitions.splice(index, 1);
    notify();

    return true;
  }

  function getProgress(time, start, duration) {
    if (duration <= 0) return 1;

    return Math.max(
      0,
      Math.min(1, (time - start) / duration)
    );
  }

  function clear() {
    transitions = [];
    nextId = 1;
    notify();
  }

  return {
    getTransitions,
    addTransition,
    removeTransition,
    getProgress,
    clear
  };
}
