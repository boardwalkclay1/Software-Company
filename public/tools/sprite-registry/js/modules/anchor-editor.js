"use strict";

/*
====================================================
GO TIME SPRITE REGISTRY STUDIO
VISUAL ANCHOR EDITOR

File:
js/modules/anchor-editor.js

Requires:
- #spriteCanvas
- #anchorX
- #anchorY

The host passes the current frame rectangle
and selected asset to the module.
====================================================
*/

export function initAnchorEditor(options = {}) {
  const canvas = document.getElementById(
    options.canvasId || "spriteCanvas"
  );

  if (!canvas) return null;

  let enabled = false;
  let frameRect = null;

  const clamp = value =>
    Math.max(0, Math.min(1, value));

  function getAsset() {
    return options.getAsset?.() || null;
  }

  function setFrameRect(rect) {
    frameRect = rect;
  }

  function setEnabled(value) {
    enabled = Boolean(value);
  }

  function draw(ctx) {
    if (!enabled || !frameRect) return;

    const asset = getAsset();
    if (!asset) return;

    const x =
      frameRect.x +
      frameRect.width * Number(asset.anchorX);

    const y =
      frameRect.y +
      frameRect.height * Number(asset.anchorY);

    ctx.save();

    ctx.strokeStyle = "#ff9d27";
    ctx.fillStyle = "#ffd447";
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x - 18, y);
    ctx.lineTo(x + 18, y);
    ctx.moveTo(x, y - 18);
    ctx.lineTo(x, y + 18);
    ctx.stroke();

    ctx.restore();
  }

  canvas.addEventListener("click", event => {
    if (!enabled || !frameRect) return;

    const asset = getAsset();
    if (!asset) return;

    const bounds = canvas.getBoundingClientRect();

    const canvasX =
      (event.clientX - bounds.left) *
      (canvas.width / bounds.width);

    const canvasY =
      (event.clientY - bounds.top) *
      (canvas.height / bounds.height);

    if (
      canvasX < frameRect.x ||
      canvasX > frameRect.x + frameRect.width ||
      canvasY < frameRect.y ||
      canvasY > frameRect.y + frameRect.height
    ) {
      return;
    }

    const anchorX = clamp(
      (canvasX - frameRect.x) / frameRect.width
    );

    const anchorY = clamp(
      (canvasY - frameRect.y) / frameRect.height
    );

    options.onChange?.({
      anchorX: Number(anchorX.toFixed(3)),
      anchorY: Number(anchorY.toFixed(3))
    });
  });

  return {
    setFrameRect,
    setEnabled,
    draw,
    isEnabled() {
      return enabled;
    }
  };
}
