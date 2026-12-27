"use strict";

/*
====================================================
GO TIME SPRITE REGISTRY
CANVAS & PLAYBACK MODULE
====================================================
*/

import {
  $,
  state,
  selectedAsset,
  selectedAnimation,
  setPlaying,
  setView
} from "./core.js";

const canvas = $("spriteCanvas");
const ctx = canvas.getContext("2d");

let anchorEditor = null;
let initialized = false;

export function initCanvas(editor = null) {
  if (editor) anchorEditor = editor;
  if (initialized) return;

  initialized = true;

  $("viewSheet").addEventListener("click", () => {
    setView("sheet");
    renderCanvas();
  });

  $("viewFrame").addEventListener("click", () => {
    setView("frame");
    renderCanvas();
  });

  $("toggleGrid").addEventListener("click", () => {
    state.grid = !state.grid;
    $("toggleGrid").classList.toggle("active", state.grid);
    renderCanvas();
  });

  $("playPause").addEventListener("click", () => {
    if (!selectedAnimation()) return;

    setView("frame");
    setPlaying(!state.playing);
    renderCanvas();
  });
}

export function renderCanvas() {
  const asset = selectedAsset();
  const image = asset && state.images.get(asset.id);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  anchorEditor?.setFrameRect(null);

  if (!asset || !image) {
    ctx.fillStyle = "#64748b";
    ctx.font = "20px Arial";
    ctx.textAlign = "center";
    ctx.fillText(
      asset
        ? "Re-upload this image to preview"
        : "Upload a sprite sheet to begin",
      canvas.width / 2,
      canvas.height / 2
    );

    $("framePosition").textContent = "No frame selected";
    $("frameCoordinates").textContent = "X: 0 · Y: 0";
    return;
  }

  const padding = 20;
  const availableWidth = canvas.width - padding * 2;
  const availableHeight = canvas.height - padding * 2;

  if (state.view === "sheet") {
    const scale = Math.min(
      availableWidth / image.naturalWidth,
      availableHeight / image.naturalHeight
    );

    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const x = (canvas.width - width) / 2;
    const y = (canvas.height - height) / 2;

    ctx.drawImage(image, x, y, width, height);

    if (state.grid) {
      ctx.save();
      ctx.strokeStyle = "rgba(255,150,0,.85)";
      ctx.lineWidth = 1;

      for (let col = 0; col <= asset.columns; col++) {
        const lineX = x + col * asset.frameWidth * scale;
        ctx.beginPath();
        ctx.moveTo(lineX, y);
        ctx.lineTo(lineX, y + height);
        ctx.stroke();
      }

      for (let row = 0; row <= asset.rows; row++) {
        const lineY = y + row * asset.frameHeight * scale;
        ctx.beginPath();
        ctx.moveTo(x, lineY);
        ctx.lineTo(x + width, lineY);
        ctx.stroke();
      }

      ctx.restore();
    }
  } else {
    const animation = selectedAnimation();
    const row = animation?.row || 0;

    const sourceX = state.frame * asset.frameWidth;
    const sourceY = row * asset.frameHeight;

    const scale = Math.min(
      availableWidth / asset.frameWidth,
      availableHeight / asset.frameHeight
    );

    const width = asset.frameWidth * scale;
    const height = asset.frameHeight * scale;
    const destX = (canvas.width - width) / 2;
    const destY = (canvas.height - height) / 2;

    const frameRect = {
      x: destX,
      y: destY,
      width,
      height
    };

    anchorEditor?.setFrameRect(frameRect);

    ctx.drawImage(
      image,
      sourceX, sourceY,
      asset.frameWidth, asset.frameHeight,
      destX, destY,
      width, height
    );

    anchorEditor?.draw(ctx);
  }

  const animation = selectedAnimation();
  const row = animation?.row || 0;

  $("framePosition").textContent =
    `Row ${row + 1} · Frame ${state.frame + 1}`;

  $("frameCoordinates").textContent =
    `X: ${state.frame * asset.frameWidth} · ` +
    `Y: ${row * asset.frameHeight}`;
}

export function animationLoop(time) {
  if (!state.lastTime) state.lastTime = time;

  const delta = Math.min(time - state.lastTime, 250);
  state.lastTime = time;

  const animation = selectedAnimation();

  if (state.playing && animation && animation.start <= animation.end) {
    state.accumulator += delta;
    const interval = 1000 / animation.fps;

    while (state.accumulator >= interval && state.playing) {
      state.accumulator -= interval;

      if (state.frame < animation.end) {
        state.frame++;
      } else if (animation.loop) {
        state.frame = animation.start;
      } else {
        setPlaying(false);
      }
    }

    $("frameSlider").value = String(state.frame);
    $("frameNumber").textContent = String(state.frame + 1);
  }

  renderCanvas();
  requestAnimationFrame(animationLoop);
}
