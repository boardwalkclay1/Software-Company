/**
 * GO TIME STUDIO - VIDEO ACTIONS
 * Go Time Software
 *
 * Playback, splitting and trimming.
 */

export function createVideoActions({ editor, video, picker, tools } = {}) {
  function edit(operation) {
    const result = operation();
    tools?.selectTool("split");
    return result;
  }

  return {
    playVideo: async () => {
      /* With no video open, play the newest saved one. */
      if (editor.getMediaType() !== "video") {
        if (!picker || !await picker.openLatest("video")) return false;
      }
      picker?.close();
      return editor.play();
    },

    pauseVideo: () => editor.pause(),
    stopVideo: () => editor.stop(),
    playClip: command => editor.playSegment(command.number),

    splitClip: command => edit(() => editor.splitAt(command.seconds)),
    trimClipStart: () => edit(() => editor.trimStartHere()),
    trimClipEnd: () => edit(() => editor.trimEndHere()),
    deleteClip: command => edit(() => editor.deleteSegment(command.number ?? null)),
    resetClips: () => edit(() => editor.resetSegments()),

    setVideoSpeed: command => {
      if (editor.getMediaType() !== "video") {
        throw new Error("Open a video first.");
      }

      const speed = Number(command.value);
      if (!Number.isFinite(speed) || speed < 0.25 || speed > 4) {
        throw new Error("Video speed must be between 0.25 and 4.");
      }
      video.playbackRate = speed;
      return speed;
    }
  };
}
