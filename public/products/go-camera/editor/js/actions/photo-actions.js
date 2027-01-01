/**
 * GO TIME STUDIO - PICTURE ACTIONS
 * Go Time Software
 *
 * Crop, rotate, adjustments and filters for photos and videos.
 */

import { FILTER_PRESETS, findFilter } from "../filters.js";
import { CROP_SHAPES } from "../panels.js";

export function createPhotoActions({ editor, tools } = {}) {
  function stepFilter(step) {
    const ids = Object.keys(FILTER_PRESETS);
    const index = ids.indexOf(editor.getState().filter);
    return editor.setFilter(ids[(index + step + ids.length) % ids.length]);
  }

  const adjust = name => command => editor.setAdjustment(name, command.value);

  return {
    cropPhoto: () => {
      editor.startCrop();
      tools?.selectTool("crop");
      return true;
    },

    cropShape: command => {
      const shape = CROP_SHAPES[command.shape];
      if (!shape) throw new Error("Unknown crop shape.");

      editor.setCropRatio(shape.ratio);
      tools?.selectTool("crop");
      return true;
    },

    adjustCropPercent: command => {
      tools?.selectTool("crop");
      return editor.adjustCropPercent(command.value);
    },

    applyCrop: () => editor.applyCrop(),
    cancelCrop: () => editor.cancelCrop(),
    resetCrop: () => editor.resetCrop(),

    rotatePhoto: command => editor.rotatePhoto(command.direction),

    setBrightness: adjust("brightness"),
    setContrast: adjust("contrast"),
    setSaturation: adjust("saturation"),
    setHue: adjust("hue"),
    setBlur: adjust("blur"),
    resetAdjustments: () => editor.resetAdjustments(),

    applyFilter: command => {
      const id = findFilter(command.filter);
      if (!id) throw new Error(`Unknown filter: ${command.filter}`);
      return editor.setFilter(id);
    },
    nextFilter: () => stepFilter(1),
    previousFilter: () => stepFilter(-1),
    removeFilter: () => editor.setFilter("original"),

    flipPhoto: command => editor.flip(command.direction),
    straightenPhoto: command => editor.setStraighten(command.value),
    autoEnhance: () => editor.autoEnhance(),
    setSepia: adjust("sepia"),
    setVignette: adjust("vignette"),
    setFilterStrength: command => editor.setFilterStrength(command.value),
    showOriginal: () => editor.setCompare(true),
    showEdited: () => {
      editor.setCompare(false);
      return true;
    },
    resetAll: () => editor.resetAll()
  };
}
