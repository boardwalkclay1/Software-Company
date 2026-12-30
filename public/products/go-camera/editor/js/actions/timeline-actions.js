/**
 * GO TIME STUDIO - TIMELINE ACTIONS
 * Go Time Software
 *
 * Controls video playhead and timeline zoom.
 */

export function createTimelineActions({
  editor,
  video,
  timeline
} = {}) {
  function requireVideo() {
    if (editor?.getMediaType() !== "video") {
      throw new Error("Import a video first.");
    }

    if (!video) {
      throw new Error("Video preview unavailable.");
    }
  }

  function seek(time) {
    requireVideo();

    const duration = Number.isFinite(video.duration)
      ? video.duration
      : 0;

    video.currentTime = Math.max(
      0,
      Math.min(duration, time)
    );

    return video.currentTime;
  }

  return {
    goToTimelineStart: () => seek(0),

    goToTimelineEnd: () => {
      requireVideo();

      return seek(
        Number.isFinite(video.duration)
          ? video.duration
          : 0
      );
    },

    seekForward: command => {
      requireVideo();

      const seconds = Number(command.seconds);

      if (!Number.isFinite(seconds) || seconds < 0) {
        throw new Error("Invalid seek duration.");
      }

      return seek(video.currentTime + seconds);
    },

    seekBackward: command => {
      requireVideo();

      const seconds = Number(command.seconds);

      if (!Number.isFinite(seconds) || seconds < 0) {
        throw new Error("Invalid seek duration.");
      }

      return seek(video.currentTime - seconds);
    },

    zoomTimeline: command => {
      requireVideo();

      if (typeof timeline?.zoom !== "function") {
        throw new Error(
          "Timeline zoom is not implemented yet."
        );
      }

      return timeline.zoom(command);
    }
  };
}
