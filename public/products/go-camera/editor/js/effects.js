/**
 * GO TIME STUDIO - VIDEO EFFECTS
 * Go Time Software
 *
 * Video preview filters and effect state.
 */

export const VIDEO_EFFECTS = {
  original: "none",
  grayscale: "grayscale(100%)",
  sepia: "sepia(80%)",
  vivid: "saturate(150%) contrast(110%)",
  cinematic: "contrast(125%) saturate(85%)",
  warm: "sepia(25%) saturate(120%)",
  cool: "hue-rotate(15deg) saturate(115%)",
  blur: "blur(3px)"
};

export function createVideoEffects({
  video,
  onChange = null
} = {}) {
  if (!(video instanceof HTMLVideoElement)) {
    throw new Error("Video effects require a video element.");
  }

  let activeEffect = "original";

  function apply(name) {
    if (!Object.prototype.hasOwnProperty.call(
      VIDEO_EFFECTS,
      name
    )) {
      throw new Error("Unknown video effect.");
    }

    activeEffect = name;
    video.style.filter = VIDEO_EFFECTS[name];

    onChange?.({
      type: "video-effect",
      name
    });

    return name;
  }

  function reset() {
    return apply("original");
  }

  function getEffects() {
    return Object.keys(VIDEO_EFFECTS);
  }

  return {
    apply,
    reset,
    getEffects,
    getActiveEffect: () => activeEffect
  };
}
