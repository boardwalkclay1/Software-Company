/**
 * GO TIME STUDIO - AUDIO ACTIONS
 * Go Time Software
 *
 * Video audio controls and fade routing.
 */

export function createAudioActions({
  editor,
  video,
  audio
} = {}) {
  function requireVideo() {
    if (editor?.getMediaType() !== "video") {
      throw new Error("Import a video first.");
    }

    if (!video) {
      throw new Error("Video preview unavailable.");
    }
  }

  function requireAudioMethod(name) {
    if (typeof audio?.[name] !== "function") {
      throw new Error(
        `Audio editing feature unavailable: ${name}`
      );
    }

    return audio[name].bind(audio);
  }

  return {
    muteAudio: () => {
      requireVideo();
      video.muted = true;
      return true;
    },

    unmuteAudio: () => {
      requireVideo();
      video.muted = false;
      return true;
    },

    setVolume: command => {
      requireVideo();

      const value = Number(command.value);

      if (
        !Number.isFinite(value) ||
        value < 0 ||
        value > 100
      ) {
        throw new Error(
          "Volume must be between 0 and 100."
        );
      }

      video.volume = value / 100;
      return value;
    },

    audioFadeIn: command => {
      requireVideo();

      return requireAudioMethod(
        "fadeIn"
      )(command);
    },

    audioFadeOut: command => {
      requireVideo();

      return requireAudioMethod(
        "fadeOut"
      )(command);
    }
  };
}
