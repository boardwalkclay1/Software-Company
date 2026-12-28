/**
 * GO CAMERA - VIDEO ACTIONS
 * Go Time Software
 */

export function createVideoActions(context) {
  const { message } = context;

  function getVideo() {
    const video = document.querySelector(
      ".go-media-viewer video"
    );

    if (!video) {
      throw new Error("Open a video in Go Gallery first.");
    }

    return video;
  }

  return {
    async playSelectedVideo() {
      const video = getVideo();
      await video.play();
      message("Video playing");
    },

    async pauseSelectedVideo() {
      getVideo().pause();
      message("Video paused");
    },

    async restartSelectedVideo() {
      const video = getVideo();

      video.currentTime = 0;
      await video.play();

      message("Video restarted");
    },

    async seekVideo(command) {
      const video = getVideo();
      const seconds = Number(command.seconds);

      if (!Number.isFinite(seconds)) {
        throw new Error("Invalid video seek time.");
      }

      const duration = Number.isFinite(video.duration)
        ? video.duration
        : video.currentTime + Math.max(seconds, 0);

      video.currentTime = Math.max(
        0,
        Math.min(duration, video.currentTime + seconds)
      );

      message("Video position updated");
    },

    async openVideoEditor() {
      throw new Error(
        "Video editor is not connected yet."
      );
    }
  };
}
