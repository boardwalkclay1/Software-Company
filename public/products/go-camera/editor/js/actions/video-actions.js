/**
 * GO TIME STUDIO - VIDEO ACTIONS
 * Go Time Software
 *
 * Video playback and editing action routing.
 */

export function createVideoActions({
  editor,
  video,
  clips
} = {}) {
  function requireVideo() {
    if (editor?.getMediaType() !== "video") {
      throw new Error("Import a video first.");
    }
  }

  function requireMethod(module, method) {
    if (typeof module?.[method] !== "function") {
      throw new Error(
        `Video feature unavailable: ${method}`
      );
    }

    return module[method].bind(module);
  }

  return {
    playVideo: async () => {
      requireVideo();

      if (!video) {
        throw new Error("Video preview unavailable.");
      }

      await video.play();
      return true;
    },

    pauseVideo: () => {
      requireVideo();
      video.pause();
      return true;
    },

    stopVideo: () => {
      requireVideo();
      video.pause();
      video.currentTime = 0;
      return true;
    },

    splitClip: command => {
      requireVideo();

      return requireMethod(
        clips,
        "split"
      )(command);
    },

    trimClipStart: command => {
      requireVideo();

      return requireMethod(
        clips,
        "trimStart"
      )(command);
    },

    trimClipEnd: command => {
      requireVideo();

      return requireMethod(
        clips,
        "trimEnd"
      )(command);
    },

    setVideoSpeed: command => {
      requireVideo();

      const speed = Number(command.value);

      if (
        !Number.isFinite(speed) ||
        speed <= 0
      ) {
        throw new Error("Invalid video speed.");
      }

      video.playbackRate = speed;
      return speed;
    }
  };
}
