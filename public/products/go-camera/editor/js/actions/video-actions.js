export function createVideoActions({ editor, video } = {}) {
  function requireVideo() {
    if (editor.getMediaType() !== "video") {
      throw new Error("Open a video first.");
    }
  }

  function unavailable() {
    requireVideo();
    throw new Error("Video clip editing is not connected to playback or export yet.");
  }

  return {
    playVideo: () => { requireVideo(); return video.play(); },
    pauseVideo: () => { requireVideo(); video.pause(); },
    stopVideo: () => { requireVideo(); video.pause(); video.currentTime = 0; },
    splitClip: unavailable,
    trimClipStart: unavailable,
    trimClipEnd: unavailable,
    setVideoSpeed: command => {
      requireVideo();
      const speed = Number(command.value);
      if (!Number.isFinite(speed) || speed < 0.25 || speed > 4) {
        throw new Error("Video speed must be between 0.25 and 4.");
      }
      video.playbackRate = speed;
      return speed;
    }
  };
}
