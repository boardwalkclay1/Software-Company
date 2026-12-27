"use strict";

/*
====================================================
GO TIME SPRITE REGISTRY STUDIO
ASSET VALIDATOR

File:
js/modules/validator.js

Pure validation module.
No DOM dependencies.

Can be reused by:
- Sprite Registry Studio
- Chainsaw Clay asset loader
- Future Go Time games
====================================================
*/

export function validateAsset(asset) {
  const errors = [];
  const warnings = [];

  if (!asset || typeof asset !== "object") {
    return {
      valid: false,
      errors: ["Asset must be an object."],
      warnings
    };
  }

  if (!asset.id || typeof asset.id !== "string") {
    errors.push("Asset ID is missing.");
  }

  if (!asset.name || typeof asset.name !== "string") {
    errors.push("Asset display name is missing.");
  }

  if (!asset.image || typeof asset.image !== "string") {
    warnings.push(
      "Game image path is missing."
    );
  }

  const columns = Number(asset.columns);
  const rows = Number(asset.rows);

  const frameWidth = Number(asset.frameWidth);
  const frameHeight = Number(asset.frameHeight);

  const imageWidth = Number(asset.imageWidth);
  const imageHeight = Number(asset.imageHeight);

  if (!Number.isInteger(columns) || columns < 1) {
    errors.push("Columns must be a positive integer.");
  }

  if (!Number.isInteger(rows) || rows < 1) {
    errors.push("Rows must be a positive integer.");
  }

  if (!Number.isInteger(frameWidth) || frameWidth < 1) {
    errors.push("Frame width must be a positive integer.");
  }

  if (!Number.isInteger(frameHeight) || frameHeight < 1) {
    errors.push("Frame height must be a positive integer.");
  }

  if (Number.isInteger(columns) &&
      Number.isInteger(frameWidth) &&
      Number.isFinite(imageWidth) &&
      imageWidth > 0) {

    const expectedWidth = columns * frameWidth;

    if (expectedWidth !== imageWidth) {
      errors.push(
        `Grid width mismatch: ${expectedWidth}px expected, ` +
        `${imageWidth}px actual.`
      );
    }
  }

  if (Number.isInteger(rows) &&
      Number.isInteger(frameHeight) &&
      Number.isFinite(imageHeight) &&
      imageHeight > 0) {

    const expectedHeight = rows * frameHeight;

    if (expectedHeight !== imageHeight) {
      errors.push(
        `Grid height mismatch: ${expectedHeight}px expected, ` +
        `${imageHeight}px actual.`
      );
    }
  }

  if (
    !Number.isFinite(Number(asset.anchorX)) ||
    Number(asset.anchorX) < 0 ||
    Number(asset.anchorX) > 1
  ) {
    errors.push("Anchor X must be between 0 and 1.");
  }

  if (
    !Number.isFinite(Number(asset.anchorY)) ||
    Number(asset.anchorY) < 0 ||
    Number(asset.anchorY) > 1
  ) {
    errors.push("Anchor Y must be between 0 and 1.");
  }

  if (!Array.isArray(asset.animations)) {
    errors.push("Animations must be an array.");
  } else {
    const animationIds = new Set();

    asset.animations.forEach((animation, index) => {
      const label = `Animation ${index + 1}`;

      if (!animation.id) {
        errors.push(`${label}: missing ID.`);
      } else if (animationIds.has(animation.id)) {
        errors.push(`${label}: duplicate animation ID.`);
      } else {
        animationIds.add(animation.id);
      }

      if (
        !Number.isInteger(Number(animation.row)) ||
        Number(animation.row) < 0 ||
        Number(animation.row) >= rows
      ) {
        errors.push(`${label}: invalid row.`);
      }

      if (
        !Number.isInteger(Number(animation.start)) ||
        !Number.isInteger(Number(animation.end)) ||
        Number(animation.start) < 0 ||
        Number(animation.end) >= columns ||
        Number(animation.start) > Number(animation.end)
      ) {
        errors.push(`${label}: invalid frame range.`);
      }

      if (
        !Number.isFinite(Number(animation.fps)) ||
        Number(animation.fps) <= 0
      ) {
        errors.push(`${label}: invalid FPS.`);
      }

      if (typeof animation.loop !== "boolean") {
        warnings.push(
          `${label}: looping should be true or false.`
        );
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

export function validateRegistry(assets) {
  const errors = [];
  const warnings = [];

  if (!Array.isArray(assets)) {
    return {
      valid: false,
      errors: ["Registry assets must be an array."],
      warnings
    };
  }

  const ids = new Set();

  assets.forEach((asset, index) => {
    const result = validateAsset(asset);
    const label = asset?.id || `Asset ${index + 1}`;

    if (ids.has(asset?.id)) {
      errors.push(`${label}: duplicate asset ID.`);
    }

    ids.add(asset?.id);

    result.errors.forEach(error => {
      errors.push(`${label}: ${error}`);
    });

    result.warnings.forEach(warning => {
      warnings.push(`${label}: ${warning}`);
    });
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    assetCount: assets.length
  };
}
