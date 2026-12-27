"use strict";

export const SPRITE_PRESETS = {
  chainsaw: {
    columns: 10,
    rows: 5,
    fps: 8,
    anchorX: 0.5,
    anchorY: 0.5
  },

  tree: {
    columns: 1,
    rows: 1,
    fps: 8,
    anchorX: 0.5,
    anchorY: 1
  },

  background: {
    columns: 1,
    rows: 1,
    fps: 1,
    anchorX: 0.5,
    anchorY: 0.5
  },

  obstacle: {
    columns: 1,
    rows: 1,
    fps: 1,
    anchorX: 0.5,
    anchorY: 1
  },

  effect: {
    columns: 1,
    rows: 1,
    fps: 12,
    anchorX: 0.5,
    anchorY: 0.5
  },

  inventory: {
    columns: 1,
    rows: 1,
    fps: 1,
    anchorX: 0.5,
    anchorY: 0.5
  }
};

export function getSpritePreset(category) {
  return {
    ...(SPRITE_PRESETS[category] || {
      columns: 1,
      rows: 1,
      fps: 8,
      anchorX: 0.5,
      anchorY: 0.5
    })
  };
}
