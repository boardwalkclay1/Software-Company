/**
 * GO TIME STUDIO - KEYFRAME ENGINE
 * Go Time Software
 *
 * Numeric animation values over time.
 * Linear and hold interpolation.
 */

export function createKeyframeEngine({
  onChange = null
} = {}) {
  const tracks = new Map();

  function key(targetId, property) {
    return `${targetId}:${property}`;
  }

  function notify() {
    onChange?.(serialize());
  }

  function addKeyframe({
    targetId,
    property,
    time,
    value,
    interpolation = "linear"
  } = {}) {
    if (!targetId || !property) {
      throw new Error("Keyframe target and property required.");
    }

    if (
      !Number.isFinite(time) ||
      time < 0 ||
      !Number.isFinite(value)
    ) {
      throw new Error("Invalid keyframe values.");
    }

    if (!["linear", "hold"].includes(interpolation)) {
      throw new Error("Invalid interpolation.");
    }

    const id = key(targetId, property);
    const frames = tracks.get(id) || [];

    const frame = {
      time,
      value,
      interpolation
    };

    const existing = frames.findIndex(item =>
      item.time === time
    );

    if (existing >= 0) {
      frames[existing] = frame;
    } else {
      frames.push(frame);
    }

    frames.sort((a, b) => a.time - b.time);
    tracks.set(id, frames);

    notify();
    return { ...frame };
  }

  function getKeyframes(targetId, property) {
    return (tracks.get(key(targetId, property)) || [])
      .map(frame => ({ ...frame }));
  }

  function evaluate(targetId, property, time) {
    const frames = getKeyframes(targetId, property);

    if (!frames.length) return null;
    if (time <= frames[0].time) return frames[0].value;

    const last = frames[frames.length - 1];

    if (time >= last.time) return last.value;

    for (let i = 0; i < frames.length - 1; i++) {
      const a = frames[i];
      const b = frames[i + 1];

      if (time >= a.time && time <= b.time) {
        if (a.interpolation === "hold") {
          return a.value;
        }

        const progress =
          (time - a.time) / (b.time - a.time);

        return a.value + (b.value - a.value) * progress;
      }
    }

    return null;
  }

  function removeKeyframe(targetId, property, time) {
    const id = key(targetId, property);
    const frames = tracks.get(id);

    if (!frames) return false;

    const index = frames.findIndex(item =>
      item.time === time
    );

    if (index < 0) return false;

    frames.splice(index, 1);

    if (!frames.length) {
      tracks.delete(id);
    }

    notify();
    return true;
  }

  function serialize() {
    return [...tracks.entries()].map(([id, frames]) => ({
      id,
      frames: frames.map(frame => ({ ...frame }))
    }));
  }

  function restore(data = []) {
    tracks.clear();

    for (const entry of data) {
      if (
        typeof entry.id !== "string" ||
        !Array.isArray(entry.frames)
      ) {
        continue;
      }

      tracks.set(
        entry.id,
        entry.frames.map(frame => ({ ...frame }))
      );
    }

    notify();
  }

  function clear() {
    tracks.clear();
    notify();
  }

  return {
    addKeyframe,
    getKeyframes,
    evaluate,
    removeKeyframe,
    serialize,
    restore,
    clear
  };
}
