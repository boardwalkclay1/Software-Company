/**
 * GO TIME STUDIO - AUDIO ENGINE
 * Go Time Software
 *
 * Video preview audio volume and fades.
 */

export function createAudioEngine({
  video,
  onChange = null
} = {}) {
  if (!(video instanceof HTMLVideoElement)) {
    throw new Error("Audio engine requires a video element.");
  }

  let fadeFrame = null;

  function notify(type, value) {
    onChange?.({ type, value });
  }

  function cancelFade() {
    if (fadeFrame !== null) {
      cancelAnimationFrame(fadeFrame);
      fadeFrame = null;
    }
  }

  function setVolume(value) {
    const number = Number(value);

    if (
      !Number.isFinite(number) ||
      number < 0 ||
      number > 100
    ) {
      throw new Error("Volume must be between 0 and 100.");
    }

    cancelFade();

    video.volume = number / 100;
    notify("volume", number);

    return number;
  }

  function mute() {
    video.muted = true;
    notify("mute", true);
  }

  function unmute() {
    video.muted = false;
    notify("mute", false);
  }

  function fadeTo(target, seconds = 1) {
    const destination = Number(target);
    const duration = Number(seconds);

    if (
      !Number.isFinite(destination) ||
      destination < 0 ||
      destination > 1 ||
      !Number.isFinite(duration) ||
      duration <= 0
    ) {
      throw new Error("Invalid audio fade.");
    }

    cancelFade();

    const initial = video.volume;
    const startTime = performance.now();

    return new Promise(resolve => {
      function frame(now) {
        const progress = Math.min(
          1,
          (now - startTime) / (duration * 1000)
        );

        video.volume =
          initial + (destination - initial) * progress;

        if (progress < 1) {
          fadeFrame = requestAnimationFrame(frame);
        } else {
          fadeFrame = null;
          notify("fade", destination);
          resolve(true);
        }
      }

      fadeFrame = requestAnimationFrame(frame);
    });
  }

  function fadeIn(command = {}) {
    video.volume = 0;
    return fadeTo(
      1,
      Number(command.seconds) || 1
    );
  }

  function fadeOut(command = {}) {
    return fadeTo(
      0,
      Number(command.seconds) || 1
    );
  }

  function destroy() {
    cancelFade();
  }

  return {
    setVolume,
    mute,
    unmute,
    fadeIn,
    fadeOut,
    cancelFade,
    destroy
  };
}
