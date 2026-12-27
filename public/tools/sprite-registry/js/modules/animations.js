"use strict";

/*
====================================================
GO TIME SPRITE REGISTRY
ANIMATION MANAGEMENT MODULE
====================================================
*/

import {
  $,
  state,
  slug,
  clamp,
  selectedAsset,
  selectedAnimation,
  persist,
  notify,
  setPlaying,
  refresh
} from "./core.js";

export function renderAnimations() {
  const container = $("animationList");
  container.replaceChildren();

  const asset = selectedAsset();
  if (!asset) return;

  asset.animations.forEach((animation, index) => {
    const card = document.createElement("div");
    card.className = "animation-row";

    const heading = document.createElement("h4");
    heading.textContent = `Animation ${index + 1}`;
    card.appendChild(heading);

    const fields = [
      ["Name", "name", "text"],
      ["Row (0-based)", "row", "number"],
      ["Start Frame", "start", "number"],
      ["End Frame", "end", "number"],
      ["FPS", "fps", "number"]
    ];

    fields.forEach(([labelText, key, type]) => {
      const label = document.createElement("label");
      label.textContent = labelText;

      const input = document.createElement("input");
      input.type = type;
      input.value = animation[key];

      if (type === "number") {
        input.step = key === "fps" ? "0.1" : "1";
      }

      input.addEventListener("change", () => {
        if (key === "name") {
          animation.name = input.value.trim() || animation.name;
          animation.id = slug(animation.name);
        } else {
          const max = key === "row"
            ? asset.rows - 1
            : key === "fps" ? 60 : asset.columns - 1;

          const min = key === "fps" ? 1 : 0;
          let value = Number(input.value);

          if (!Number.isFinite(value)) value = min;
          if (key !== "fps") value = Math.floor(value);

          animation[key] = clamp(value, min, max);
        }

        persist();
        refresh.run();
      });

      label.appendChild(input);
      card.appendChild(label);
    });

    const loopLabel = document.createElement("label");
    loopLabel.className = "checkline";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = animation.loop;

    checkbox.addEventListener("change", () => {
      animation.loop = checkbox.checked;
      persist();
      refresh.run();
    });

    loopLabel.append(
      checkbox,
      document.createTextNode(" Loop animation")
    );

    card.appendChild(loopLabel);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn danger small remove-animation";
    remove.textContent = "Remove";

    remove.addEventListener("click", () => {
      asset.animations.splice(index, 1);
      state.animationIndex = 0;
      setPlaying(false);
      persist();
      refresh.run();
    });

    card.appendChild(remove);
    container.appendChild(card);
  });
}

export function addAnimation() {
  const asset = selectedAsset();

  if (!asset) {
    notify("Select an asset first.");
    return;
  }

  const index = asset.animations.length + 1;

  asset.animations.push({
    id: `animation-${index}`,
    name: `Animation ${index}`,
    row: 0,
    start: 0,
    end: asset.columns - 1,
    fps: 8,
    loop: true
  });

  state.animationIndex = asset.animations.length - 1;
  setPlaying(false);
  persist();
  refresh.run();
}

export function renderAnimationSelect() {
  const select = $("animationSelect");
  select.replaceChildren();

  const asset = selectedAsset();
  if (!asset) return;

  asset.animations.forEach((animation, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = animation.name;
    select.appendChild(option);
  });

  state.animationIndex = clamp(
    state.animationIndex,
    0,
    Math.max(0, asset.animations.length - 1)
  );

  select.value = String(state.animationIndex);
  $("fpsInput").value = selectedAnimation()?.fps || 8;
}

export function setFrame(frame) {
  const animation = selectedAnimation();
  if (!animation) return;

  const min = Math.min(animation.start, animation.end);
  const max = Math.max(animation.start, animation.end);

  state.frame = clamp(frame, min, max);
  $("frameSlider").value = String(state.frame);
  $("frameNumber").textContent = String(state.frame + 1);
}

export function renderTimeline() {
  const animation = selectedAnimation();
  const slider = $("frameSlider");

  slider.min = String(animation?.start ?? 0);
  slider.max = String(animation?.end ?? 0);

  setFrame(animation?.start ?? 0);
}

export function initAnimations() {
  $("addAnimation").addEventListener("click", addAnimation);

  $("animationSelect").addEventListener("change", event => {
    state.animationIndex = Number(event.target.value);
    setPlaying(false);
    renderTimeline();
    refresh.run();
  });

  $("fpsInput").addEventListener("change", event => {
    const animation = selectedAnimation();
    if (!animation) return;

    animation.fps = clamp(
      Number(event.target.value) || 8,
      1,
      60
    );

    persist();
    refresh.run();
  });

  $("frameSlider").addEventListener("input", event => {
    setPlaying(false);
    setFrame(Number(event.target.value));
  });

  $("previousFrame").addEventListener("click", () => {
    setPlaying(false);
    setFrame(state.frame - 1);
  });

  $("nextFrame").addEventListener("click", () => {
    setPlaying(false);
    setFrame(state.frame + 1);
  });
}
