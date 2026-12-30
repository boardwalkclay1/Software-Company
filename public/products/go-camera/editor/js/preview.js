/**
 * GO TIME STUDIO - VIDEO PREVIEW
 * Go Time Software
 *
 * Video playback and frame preview.
 */

export function createVideoPreview({
  video,
  onTimeChange = null,
  onStatus = null
} = {}) {
  if (!(video instanceof HTMLVideoElement)) {
    throw new Error("Video preview element required.");
  }

  function notifyStatus(text) {
    if (typeof onStatus === "function") {
      onStatus(text);
    }
  }

  function notifyTime() {
    if (typeof onTimeChange === "function") {
      onTimeChange({
        currentTime: video.currentTime,
        duration: Number.isFinite(video.duration)
          ? video.duration
          : 0
      });
    }
  }

  async function play() {
    if (!video.src) {
      throw new Error("Import a video first.");
    }

    await video.play();
    notifyStatus("Playing video");
  }

  function pause() {
    video.pause();
    notifyStatus("Video paused");
  }

  function stop() {
    video.pause();
    video.currentTime = 0;
    notifyTime();
    notifyStatus("Video stopped");
  }

  function seek(seconds) {
    const value = Number(seconds);

    if (!Number.isFinite(value)) {
      throw new Error("Invalid seek time.");
    }

    const duration = Number.isFinite(video.duration)
      ? video.duration
      : 0;

    video.currentTime = Math.max(
      0,
      Math.min(duration, value)
    );

    notifyTime();

    return video.currentTime;
  }

  function seekRelative(seconds) {
    return seek(
      video.currentTime + Number(seconds)
    );
  }

  function setSpeed(value) {
    const speed = Number(value);

    if (
      !Number.isFinite(speed) ||
      speed <= 0 ||
      speed > 16
    ) {
      throw new Error(
        "Playback speed must be between 0 and 16."
      );
    }

    video.playbackRate = speed;
    return speed;
  }

  function captureFrame() {
    if (
      !video.videoWidth ||
      !video.videoHeight
    ) {
      throw new Error(
        "Video frame is not ready."
      );
    }

    const canvas = document.createElement(
      "canvas"
    );

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");

    context.drawImage(video, 0, 0);

    return canvas;
  }

  video.addEventListener(
    "timeupdate",
    notifyTime
  );

  video.addEventListener(
    "loadedmetadata",
    notifyTime
  );

  function destroy() {
    video.removeEventListener(
      "timeupdate",
      notifyTime
    );

    video.removeEventListener(
      "loadedmetadata",
      notifyTime
    );
  }

  return {
    play,
    pause,
    stop,
    seek,
    seekRelative,
    setSpeed,
    captureFrame,
    destroy
  };
}
