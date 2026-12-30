/**
 * GO TIME STUDIO - TRACK ENGINE
 * Go Time Software
 *
 * Multitrack project organization.
 */

export function createTrackEngine({
  onChange = null
} = {}) {
  let tracks = [];
  let nextId = 1;

  const VALID_TYPES = new Set([
    "video",
    "audio",
    "overlay",
    "text"
  ]);

  function getTracks() {
    return tracks.map(track => ({
      ...track,
      clipIds: [...track.clipIds]
    }));
  }

  function notify() {
    if (typeof onChange === "function") {
      onChange(getTracks());
    }
  }

  function addTrack({
    name = "New Track",
    type = "video",
    muted = false,
    visible = true
  } = {}) {
    if (!VALID_TYPES.has(type)) {
      throw new Error(
        `Invalid track type: ${type}`
      );
    }

    const track = {
      id: `track-${nextId++}`,
      name,
      type,
      muted,
      visible,
      locked: false,
      clipIds: []
    };

    tracks.push(track);
    notify();

    return {
      ...track,
      clipIds: []
    };
  }

  function getTrack(id) {
    const track = tracks.find(item =>
      item.id === id
    );

    return track
      ? { ...track, clipIds: [...track.clipIds] }
      : null;
  }

  function updateTrack(id, changes = {}) {
    const track = tracks.find(item =>
      item.id === id
    );

    if (!track) return null;

    const allowed = [
      "name",
      "muted",
      "visible",
      "locked"
    ];

    for (const key of allowed) {
      if (Object.prototype.hasOwnProperty.call(
        changes,
        key
      )) {
        track[key] = changes[key];
      }
    }

    notify();
    return getTrack(id);
  }

  function addClipToTrack(trackId, clipId) {
    const track = tracks.find(item =>
      item.id === trackId
    );

    if (!track) {
      throw new Error(
        "Track not found."
      );
    }

    if (track.locked) {
      throw new Error(
        "Track is locked."
      );
    }

    if (!track.clipIds.includes(clipId)) {
      track.clipIds.push(clipId);
    }

    notify();
    return getTrack(trackId);
  }

  function removeClipFromTrack(trackId, clipId) {
    const track = tracks.find(item =>
      item.id === trackId
    );

    if (!track) return false;

    const index = track.clipIds.indexOf(clipId);

    if (index === -1) return false;

    track.clipIds.splice(index, 1);

    notify();
    return true;
  }

  function removeTrack(id) {
    const index = tracks.findIndex(track =>
      track.id === id
    );

    if (index === -1) return false;

    tracks.splice(index, 1);
    notify();

    return true;
  }

  function clear() {
    tracks = [];
    nextId = 1;
    notify();
  }

  return {
    getTracks,
    getTrack,
    addTrack,
    updateTrack,
    addClipToTrack,
    removeClipFromTrack,
    removeTrack,
    clear
  };
}
