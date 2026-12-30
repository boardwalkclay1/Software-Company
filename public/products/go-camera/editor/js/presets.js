/**
 * GO TIME STUDIO - PRESET MANAGER
 * Go Time Software
 *
 * Shared photo and video adjustment presets.
 */

export const DEFAULT_PRESETS = {
  original: {
    label: "Original",
    brightness: 100,
    contrast: 100,
    saturation: 100
  },

  vivid: {
    label: "Vivid",
    brightness: 105,
    contrast: 115,
    saturation: 140
  },

  cinematic: {
    label: "Cinematic",
    brightness: 95,
    contrast: 125,
    saturation: 85
  },

  vintage: {
    label: "Vintage",
    brightness: 110,
    contrast: 90,
    saturation: 75
  },

  soft: {
    label: "Soft",
    brightness: 110,
    contrast: 85,
    saturation: 95
  },

  dramatic: {
    label: "Dramatic",
    brightness: 90,
    contrast: 145,
    saturation: 70
  }
};

export function createPresetManager({
  onChange = null
} = {}) {
  const presets = new Map(
    Object.entries(DEFAULT_PRESETS)
  );

  let activePreset = "original";

  function getPresets() {
    return [...presets.entries()].map(
      ([id, values]) => ({
        id,
        ...values
      })
    );
  }

  function getPreset(id) {
    const preset = presets.get(id);

    return preset
      ? { id, ...preset }
      : null;
  }

  function addPreset(id, values) {
    if (!id || presets.has(id)) {
      throw new Error(
        "Invalid or duplicate preset ID."
      );
    }

    for (const key of [
      "brightness",
      "contrast",
      "saturation"
    ]) {
      if (
        !Number.isFinite(values?.[key]) ||
        values[key] < 0 ||
        values[key] > 200
      ) {
        throw new Error(
          `Invalid preset value: ${key}`
        );
      }
    }

    presets.set(id, { ...values });

    onChange?.({
      type: "preset-added",
      id
    });

    return getPreset(id);
  }

  function applyPreset(id, adjustments) {
    const preset = getPreset(id);

    if (!preset) {
      throw new Error("Preset not found.");
    }

    if (!adjustments) {
      throw new Error(
        "Adjustment engine required."
      );
    }

    adjustments.setBrightness(
      preset.brightness
    );

    adjustments.setContrast(
      preset.contrast
    );

    adjustments.setSaturation(
      preset.saturation
    );

    activePreset = id;

    onChange?.({
      type: "preset-applied",
      id
    });

    return preset;
  }

  function removePreset(id) {
    if (DEFAULT_PRESETS[id]) {
      throw new Error(
        "Default presets cannot be deleted."
      );
    }

    return presets.delete(id);
  }

  return {
    getPresets,
    getPreset,
    addPreset,
    applyPreset,
    removePreset,
    getActivePreset: () => activePreset
  };
}
