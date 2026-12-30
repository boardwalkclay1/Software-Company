/**
 * GO TIME STUDIO - PHOTO ACTIONS
 * Go Time Software
 *
 * Routes photo editing actions to their
 * dedicated editing engines.
 */

export function createPhotoActions({
  editor,
  crop,
  rotate,
  adjustments
} = {}) {
  function requirePhoto() {
    if (editor?.getMediaType() !== "photo") {
      throw new Error("Open a photo first.");
    }
  }

  function requireMethod(module, method) {
    if (typeof module?.[method] !== "function") {
      throw new Error(
        `Photo editing feature unavailable: ${method}`
      );
    }

    return module[method].bind(module);
  }

  return {
    cropPhoto: command => {
      requirePhoto();

      return requireMethod(
        crop,
        "activate"
      )(command);
    },

    rotatePhoto: command => {
      requirePhoto();

      return requireMethod(
        rotate,
        "rotate"
      )(command.direction);
    },

    setBrightness: command => {
      requirePhoto();

      return requireMethod(
        adjustments,
        "setBrightness"
      )(Number(command.value));
    },

    setContrast: command => {
      requirePhoto();

      return requireMethod(
        adjustments,
        "setContrast"
      )(Number(command.value));
    },

    setSaturation: command => {
      requirePhoto();

      return requireMethod(
        adjustments,
        "setSaturation"
      )(Number(command.value));
    },

    resetAdjustments: () => {
      requirePhoto();

      return requireMethod(
        adjustments,
        "reset"
      )();
    }
  };
}
