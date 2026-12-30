/**
 * GO TIME STUDIO - PHOTO ACTIONS
 * Go Time Software
 *
 * Photo editing action handlers.
 *
 * Connects:
 * - Crop tool
 * - Photo rotation
 * - Brightness
 * - Contrast
 * - Saturation
 * - Reset adjustments
 *
 * Works with the unified Studio editor.
 * No hardcoded spoken phrases.
 */

export function createPhotoActions({
  editor,
  crop,
  rotate,
  adjustments
} = {}) {
  /* VALIDATION */

  function requirePhoto() {
    if (!editor) {
      throw new Error(
        "Go Time Studio editor is unavailable."
      );
    }

    if (editor.getMediaType() !== "photo") {
      throw new Error(
        "Open a photo first."
      );
    }
  }

  function requireMethod(module, method) {
    if (
      !module ||
      typeof module[method] !== "function"
    ) {
      throw new Error(
        `Photo editing feature unavailable: ${method}`
      );
    }

    return module[method].bind(module);
  }

  function getNumber(command, field = "value") {
    const value = Number(command?.[field]);

    if (!Number.isFinite(value)) {
      throw new Error(
        `Invalid photo adjustment: ${field}`
      );
    }

    return value;
  }

  /* PHOTO ACTION HANDLERS */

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

      const direction =
        command?.direction || "right";

      return requireMethod(
        rotate,
        "rotate"
      )(direction);
    },

    setBrightness: command => {
      requirePhoto();

      const value = getNumber(command);

      return editor.setAdjustment(
        "brightness",
        value
      );
    },

    setContrast: command => {
      requirePhoto();

      const value = getNumber(command);

      return editor.setAdjustment(
        "contrast",
        value
      );
    },

    setSaturation: command => {
      requirePhoto();

      const value = getNumber(command);

      return editor.setAdjustment(
        "saturation",
        value
      );
    },

    resetAdjustments: () => {
      requirePhoto();

      return editor.resetAdjustments();
    }
  };
}
