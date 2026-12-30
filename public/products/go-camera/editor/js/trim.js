/**
 * GO TIME STUDIO - TRIM ENGINE
 * Go Time Software
 *
 * Non-destructive trim range and preview playback.
 */

export function createTrimEngine({
  video,
  onChange = null
} = {}) {
  if (!(video instanceof HTMLVideoElement)) {
    throw new Error("Trim engine requires a video element.");
  }

  let start = 0;
  let end = null;
  let enabled = false;

  function duration() {
    return Number.isFinite(video.duration)
      ? video.duration
      : 0;
  }

  function getRange() {
    return {
      start,
      end: end === null ? duration() : end,
      enabled
    };
  }

  function notify() {
    if (typeof onChange === "function") {
      onChange(getRange());
    }
  }

  function setRange(nextStart, nextEnd) {
    const a = Number(nextStart);
    const b = Number(nextEnd);
    const total = duration();

    if (
      !Number.isFinite(a) ||
      !Number.isFinite(b) ||
      a < 0 ||
      b <= a ||
      b > total
    ) {
      throw new Error("Invalid trim range.");
    }

    start = a;
    end = b;
    enabled = true;

    if (
      video.currentTime < start ||
      video.currentTime > end
    ) {
      video.currentTime = start;
    }

    notify();
    return getRange();
  }

  function setStart(value) {
    return setRange(
      value,
      end === null ? duration() : end
    );
  }

  function setEnd(value) {
    return setRange(start, value);
  }

  function onTimeUpdate() {
    if (!enabled) return;

    const limit = end === null ? duration() : end;

    if (video.currentTime >= limit) {
      video.pause();
      video.currentTime = start;
    }
  }

  video.addEventListener("timeupdate", onTimeUpdate);

  function reset() {
    start = 0;
    end = null;
    enabled = false;
    notify();
  }

  function destroy() {
    video.removeEventListener("timeupdate", onTimeUpdate);
  }

  return {
    setRange,
    setStart,
    setEnd,
    getRange,
    reset,
    destroy
  };
}
