/**
 * GO TIME STUDIO - TIMELINE ACTIONS
 * Go Time Software
 *
 * Controls video playhead and timeline zoom.
 */

export function createTimelineActions({ editor, video, timeline } = {}) {
  function skip(seconds, direction) {
    const amount = Number(seconds);

    if (!Number.isFinite(amount) || amount < 0) {
      throw new Error("Invalid seek duration.");
    }

    return editor.seek(video.currentTime + amount * direction);
  }

  return {
    goToTimelineStart: () => editor.seek(editor.getSegments()[0]?.start ?? 0),
    goToTimelineEnd: () => editor.seek(editor.getSegments().at(-1)?.end ?? 0),
    seekForward: command => skip(command.seconds, 1),
    seekBackward: command => skip(command.seconds, -1),
    seekTo: command => editor.seek(command.seconds),
    zoomTimeline: command => timeline.zoom(String(command.direction).toLowerCase()),
    splitIntoParts: command => editor.splitIntoParts(command.number)
  };
}
