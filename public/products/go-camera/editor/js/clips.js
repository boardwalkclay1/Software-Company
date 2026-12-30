/**
 * GO TIME STUDIO - CLIP ENGINE
 * Go Time Software
 *
 * Non-destructive video clip editing state.
 */

export function createClipEngine({
  onChange = null
} = {}) {
  let clips = [];
  let nextId = 1;
  let activeClipId = null;

  function notify() {
    if (typeof onChange === "function") {
      onChange(getClips());
    }
  }

  function getClips() {
    return clips.map(clip => ({ ...clip }));
  }

  function getActiveClip() {
    return clips.find(clip =>
      clip.id === activeClipId
    ) || null;
  }

  function addClip({
    sourceId,
    name = "Video Clip",
    start = 0,
    end,
    trackId = "video-1"
  } = {}) {
    if (
      !sourceId ||
      !Number.isFinite(end) ||
      end <= start
    ) {
      throw new Error(
        "Invalid video clip."
      );
    }

    const clip = {
      id: `clip-${nextId++}`,
      sourceId,
      name,
      start,
      end,
      trackId,
      speed: 1,
      muted: false
    };

    clips.push(clip);
    activeClipId = clip.id;

    notify();

    return { ...clip };
  }

  function selectClip(id) {
    const exists = clips.some(clip =>
      clip.id === id
    );

    if (!exists) return false;

    activeClipId = id;
    notify();

    return true;
  }

  function split(command = {}) {
    const clip = getActiveClip();

    if (!clip) {
      throw new Error(
        "No video clip selected."
      );
    }

    const time = Number(
      command.time ?? command.playhead
    );

    if (
      !Number.isFinite(time) ||
      time <= clip.start ||
      time >= clip.end
    ) {
      throw new Error(
        "Split point must be inside the clip."
      );
    }

    const second = {
      ...clip,
      id: `clip-${nextId++}`,
      start: time
    };

    clip.end = time;

    const index = clips.findIndex(item =>
      item.id === clip.id
    );

    clips.splice(index + 1, 0, second);
    activeClipId = second.id;

    notify();

    return {
      first: { ...clip },
      second: { ...second }
    };
  }

  function trimStart(command = {}) {
    const clip = getActiveClip();

    if (!clip) {
      throw new Error(
        "No video clip selected."
      );
    }

    const time = Number(
      command.time ?? command.playhead
    );

    if (
      !Number.isFinite(time) ||
      time < 0 ||
      time >= clip.end
    ) {
      throw new Error(
        "Invalid clip start."
      );
    }

    clip.start = time;
    notify();

    return { ...clip };
  }

  function trimEnd(command = {}) {
    const clip = getActiveClip();

    if (!clip) {
      throw new Error(
        "No video clip selected."
      );
    }

    const time = Number(
      command.time ?? command.playhead
    );

    if (
      !Number.isFinite(time) ||
      time <= clip.start
    ) {
      throw new Error(
        "Invalid clip end."
      );
    }

    clip.end = time;
    notify();

    return { ...clip };
  }

  function removeClip(id) {
    const index = clips.findIndex(clip =>
      clip.id === id
    );

    if (index === -1) return false;

    clips.splice(index, 1);

    if (activeClipId === id) {
      activeClipId =
        clips.length
          ? clips[clips.length - 1].id
          : null;
    }

    notify();
    return true;
  }

  function moveClip(id, index) {
    const current = clips.findIndex(clip =>
      clip.id === id
    );

    if (current === -1) return false;

    const target = Math.max(
      0,
      Math.min(clips.length - 1, index)
    );

    const [clip] = clips.splice(current, 1);
    clips.splice(target, 0, clip);

    notify();
    return true;
  }

  function clear() {
    clips = [];
    activeClipId = null;
    nextId = 1;

    notify();
  }

  return {
    getClips,
    getActiveClip,
    addClip,
    selectClip,
    split,
    trimStart,
    trimEnd,
    removeClip,
    moveClip,
    clear
  };
}
