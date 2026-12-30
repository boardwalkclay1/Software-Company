/**
 * GO TIME STUDIO - TIMELINE ENGINE
 * Go Time Software
 *
 * Timeline state and playhead controls.
 */

export function createTimelineEngine({
  onChange = null
} = {}) {
  let duration = 0;
  let playhead = 0;
  let zoomLevel = 1;

  function notify() {
    if (typeof onChange === "function") {
      onChange(getState());
    }
  }

  function getState() {
    return {
      duration,
      playhead,
      zoomLevel
    };
  }

  function setDuration(value) {
    const number = Number(value);

    if (
      !Number.isFinite(number) ||
      number < 0
    ) {
      throw new Error(
        "Invalid timeline duration."
      );
    }

    duration = number;
    playhead = Math.min(playhead, duration);

    notify();
    return duration;
  }

  function seek(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
      throw new Error(
        "Invalid timeline position."
      );
    }

    playhead = Math.max(
      0,
      Math.min(duration, number)
    );

    notify();
    return playhead;
  }

  function zoom(command = {}) {
    const direction =
      command.direction ||
      command.value ||
      "in";

    if (direction === "in") {
      zoomLevel = Math.min(20, zoomLevel * 1.25);
    } else if (direction === "out") {
      zoomLevel = Math.max(0.25, zoomLevel / 1.25);
    } else {
      const value = Number(direction);

      if (
        !Number.isFinite(value) ||
        value < 0.25 ||
        value > 20
      ) {
        throw new Error(
          "Invalid timeline zoom."
        );
      }

      zoomLevel = value;
    }

    notify();
    return zoomLevel;
  }

  function reset() {
    duration = 0;
    playhead = 0;
    zoomLevel = 1;

    notify();
  }

  return {
    getState,
    setDuration,
    seek,
    zoom,
    reset
  };
}
