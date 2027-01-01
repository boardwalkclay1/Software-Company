/**
 * GO TIME STUDIO - TOOL PANELS
 * Go Time Software
 *
 * Properties panel controls for each tool.
 */

import { ADJUSTMENTS, TEXT_STYLES } from "./editor.js";
import { FILTER_PRESETS } from "./filters.js";
import { FONTS } from "./fonts.js";

export const CROP_SHAPES = {
  free: { label: "Free", ratio: null },
  square: { label: "Square 1:1", ratio: 1 },
  portrait: { label: "Portrait 4:5", ratio: 4 / 5 },
  story: { label: "Story 9:16", ratio: 9 / 16 },
  wide: { label: "Wide 16:9", ratio: 16 / 9 },
  classic: { label: "Classic 4:3", ratio: 4 / 3 },
  photo: { label: "Photo 3:2", ratio: 3 / 2 },
  tall: { label: "Tall 2:3", ratio: 2 / 3 },
  ultrawide: { label: "Ultrawide 21:9", ratio: 21 / 9 }
};

const SWATCHES = ["#ffffff", "#000000", "#ffba25", "#ff3b30", "#34c759", "#0a84ff", "#ff2d92"];

const HINTS = {
  select: "Say “delete selected”, “open filters” or “take snapshot”.",
  split: "Say “split”, “split into 3 parts” or “delete clip”. Key: S.",
  crop: "Drag the box or a corner. Enter applies, Esc cancels.",
  rotate: "Say “rotate left”, “flip photo” or “straighten 5”.",
  text: "Drag text on the picture to move it. Say “add text hello”.",
  adjust: "Double-click a slider to reset it. Say “auto enhance”.",
  filters: "Say “next filter” or “filter strength 60”.",
  audio: "Say “mute audio” or “fade audio out”."
};

function element(tag, properties = {}, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

function field(label, control) {
  return element("label", { className: "field" }, element("span", { textContent: label }), control);
}

function select(options, value) {
  const node = element("select");
  for (const [id, label] of options) {
    node.append(element("option", { value: id, textContent: label }));
  }
  node.value = value;
  return node;
}

export function createStudioPanels({ panel, editor, audio, video, report }) {
  let quiet = false;

  const run = operation => {
    try {
      const result = operation();
      result?.catch?.(report);
    } catch (error) {
      report(error);
    }
  };

  /* Commits from a live control must not rebuild the panel under the user's pointer. */
  const runQuietly = operation => {
    quiet = true;
    run(operation);
    quiet = false;
  };

  const button = (textContent, operation, className = "") => {
    const node = element("button", { type: "button", textContent, className });
    node.addEventListener("click", () => run(operation));
    return node;
  };

  const row = (...children) => element("div", { className: "button-row" }, ...children);
  const heading = textContent => element("h4", { textContent });

  function holdToCompare() {
    const node = element("button", { type: "button", textContent: "Hold to compare" });
    const show = value => () => run(() => editor.setCompare(value));
    node.addEventListener("pointerdown", show(true));
    for (const type of ["pointerup", "pointerleave", "pointercancel", "blur", "keyup"]) {
      node.addEventListener(type, show(false));
    }
    node.addEventListener("keydown", event => {
      if (event.key === " " || event.key === "Enter") show(true)();
    });
    return node;
  }

  function range(label, { min, max, value, step = 1, reset }, preview, commit) {
    const output = element("output", { textContent: String(value) });
    const input = element("input", { type: "range", min, max, step, value });
    input.addEventListener("input", () => {
      output.textContent = input.value;
      run(() => preview(Number(input.value)));
    });
    input.addEventListener("change", () => runQuietly(() => commit(Number(input.value))));
    if (reset !== undefined) {
      input.addEventListener("dblclick", () => {
        input.value = reset;
        output.textContent = input.value;
        runQuietly(() => commit(reset));
      });
    }
    return element("label", { className: "field" },
      element("span", {}, label, " ", output), input);
  }

  const builders = {
    select() {
      return [element("p", { textContent: "Drag text to move it. Say “open gallery”, then “view 1”." })];
    },

    adjust(state) {
      return [
        row(
          button("✨ Auto enhance", () => editor.autoEnhance(), "primary-btn"),
          holdToCompare()
        ),
        ...Object.entries(ADJUSTMENTS).map(([name, { min, max, initial }]) => range(
          name,
          { min, max, value: state.adjustments[name], reset: initial },
          value => editor.setAdjustment(name, value, { preview: true }),
          value => editor.setAdjustment(name, value)
        )),
        row(button("Reset adjustments", () => editor.resetAdjustments()))
      ];
    },

    filters(state) {
      const dropdown = select(
        Object.entries(FILTER_PRESETS).map(([id, preset]) => [id, preset.label]),
        state.filter
      );
      dropdown.addEventListener("change", () => run(() => editor.setFilter(dropdown.value)));

      const grid = element("div", { className: "filter-grid" });
      for (const [id, preset] of Object.entries(FILTER_PRESETS)) {
        const canvas = element("canvas", { width: 96, height: 72 });
        const card = button("", () => editor.setFilter(id), "filter-card");
        card.setAttribute("aria-pressed", String(id === state.filter));
        card.append(canvas, element("span", { textContent: preset.label }));
        grid.append(card);
        editor.drawThumbnail(canvas, id);
      }

      return [
        field("Filter", dropdown),
        range(
          "Strength",
          { min: 0, max: 100, value: state.filterStrength, reset: 100 },
          value => editor.setFilterStrength(value, { preview: true }),
          value => editor.setFilterStrength(value)
        ),
        row(holdToCompare(), button("Remove filter", () => editor.setFilter("original"))),
        grid
      ];
    },

    rotate(state) {
      return [
        row(
          button("⟲ Rotate left", () => editor.rotatePhoto("left")),
          button("⟳ Rotate right", () => editor.rotatePhoto("right")),
          button("Turn 180°", () => {
            editor.rotatePhoto("right");
            editor.rotatePhoto("right");
          })
        ),
        row(
          button("⇋ Flip horizontal", () => editor.flip("horizontal")),
          button("⇵ Flip vertical", () => editor.flip("vertical"))
        ),
        range(
          "Straighten °",
          { min: -45, max: 45, step: 0.5, value: state.straighten, reset: 0 },
          value => editor.setStraighten(value, { preview: true }),
          value => editor.setStraighten(value)
        )
      ];
    },

    crop() {
      const ratio = editor.getCropRatio();
      const current = Object.keys(CROP_SHAPES).find(id => CROP_SHAPES[id].ratio === ratio);
      const dropdown = select(
        Object.entries(CROP_SHAPES).map(([id, shape]) => [id, shape.label]),
        current ?? "free"
      );
      dropdown.addEventListener("change", () =>
        run(() => editor.setCropRatio(CROP_SHAPES[dropdown.value].ratio)));
      const percent = element("input", { type: "number", min: -99, max: 99, step: 0.1, value: 10 });

      return [
        field("Shape", dropdown),
        element("p", { textContent: "Drag the box or its corners, then apply." }),
        field("Resize crop (%)", percent),
        row(button("Adjust crop", () => editor.adjustCropPercent(Number(percent.value)))),
        row(
          button("Apply crop", () => editor.applyCrop(), "primary-btn"),
          button("Cancel", () => editor.cancelCrop()),
          button("Remove crop", () => editor.resetCrop())
        )
      ];
    },

    text() {
      const item = editor.getSelectedText();
      const input = element("textarea", {
        rows: 2,
        value: item?.text ?? "",
        placeholder: "Type your text"
      });
      const add = button("Add text", () =>
        editor.addText(item ? { y: 0.8 } : { text: input.value.trim() || "Your text" }),
      "primary-btn");

      const styles = row(...Object.entries(TEXT_STYLES).map(([name, style]) =>
        button(style.label, () => editor.applyTextStyle(name))));

      if (!item) return [field("Text", input), row(add), heading("Quick styles"), styles];

      input.addEventListener("input", () =>
        run(() => editor.updateText({ text: input.value }, { preview: true })));
      input.addEventListener("change", () =>
        runQuietly(() => editor.updateText({ text: input.value })));

      const font = select(
        Object.entries(FONTS).map(([id, value]) => [id, value.label]),
        item.font
      );
      for (const option of font.options) {
        option.style.fontFamily = FONTS[option.value].family;
      }
      font.style.fontFamily = FONTS[item.font].family;
      font.addEventListener("change", () => run(() => editor.updateText({ font: font.value })));

      const color = element("input", { type: "color", value: item.color });
      color.addEventListener("input", () =>
        run(() => editor.updateText({ color: color.value }, { preview: true })));
      color.addEventListener("change", () =>
        runQuietly(() => editor.updateText({ color: color.value })));

      const toggles = row(...["bold", "italic", "outline", "background", "shadow"].map(name => {
        const toggle = button(name, () => editor.updateText({ [name]: !item[name] }), "toggle");
        toggle.setAttribute("aria-pressed", String(Boolean(item[name])));
        return toggle;
      }));

      const swatches = row(...SWATCHES.map(value => {
        const swatch = button("", () => editor.updateText({ color: value }), "swatch");
        swatch.style.background = value;
        swatch.setAttribute("aria-label", `Text colour ${value}`);
        swatch.setAttribute("aria-pressed", String(item.color.toLowerCase() === value));
        return swatch;
      }));

      const positions = element("div", { className: "position-grid" });
      for (const [vertical, y] of [["Top", 0.1], ["Middle", 0.5], ["Bottom", 0.9]]) {
        for (const [horizontal, x, arrow] of [["left", 0.2, "◧"], ["center", 0.5, "▣"], ["right", 0.8, "◨"]]) {
          const node = button(arrow, () => editor.updateText({ x, y }));
          node.setAttribute("aria-label", `${vertical} ${horizontal}`);
          node.title = `${vertical} ${horizontal}`;
          positions.append(node);
        }
      }

      return [
        field("Text", input),
        heading("Quick styles"),
        styles,
        field("Font", font),
        field("Colour", color),
        swatches,
        range(
          "Size",
          { min: 2, max: 40, value: item.size },
          size => editor.updateText({ size }, { preview: true }),
          size => editor.updateText({ size })
        ),
        range(
          "Opacity",
          { min: 10, max: 100, value: item.opacity ?? 100, reset: 100 },
          opacity => editor.updateText({ opacity }, { preview: true }),
          opacity => editor.updateText({ opacity })
        ),
        toggles,
        heading("Position"),
        positions,
        row(
          add,
          button("Duplicate", () => editor.duplicateText()),
          button("Delete text", () => editor.removeText())
        )
      ];
    },

    split() {
      const speed = select(
        ["0.25", "0.5", "1", "1.5", "2", "4"].map(value => [value, `${value}×`]),
        String(video.playbackRate)
      );
      speed.addEventListener("change", () => { video.playbackRate = Number(speed.value); });

      const parts = select(["2", "3", "4", "5", "10"].map(value => [value, `${value} parts`]), "2");

      const clips = element("ul", { className: "clip-list" });
      editor.getSegments().forEach((segment, index) => {
        const remove = button("Delete", () => editor.deleteSegment(index + 1));
        remove.disabled = editor.getSegments().length === 1;
        clips.append(element("li", {},
          element("span", {
            textContent: `${index + 1}. ${segment.start.toFixed(1)}s – ${segment.end.toFixed(1)}s`
          }),
          button("▶", () => editor.playSegment(index + 1)),
          remove
        ));
      });

      const nudge = (label, seconds) => button(label, () => {
        editor.pause();
        editor.seek(video.currentTime + seconds);
      });

      return [
        row(
          nudge("−1s", -1), nudge("−frame", -1 / 30),
          nudge("+frame", 1 / 30), nudge("+1s", 1)
        ),
        row(
          button("✂ Split here", () => editor.splitAt(), "primary-btn"),
          button("Delete clip", () => editor.deleteSegment())
        ),
        field("Split current clip into", parts),
        row(button("Split equally", () => editor.splitIntoParts(Number(parts.value)))),
        row(
          button("Trim start here", () => editor.trimStartHere()),
          button("Trim end here", () => editor.trimEndHere()),
          button("Restore original", () => editor.resetSegments())
        ),
        heading("Clips"),
        clips,
        field("Speed", speed)
      ];
    },

    audio() {
      const volume = Math.round(video.volume * 100);
      return [
        range("Volume", { min: 0, max: 100, value: volume },
          value => audio.setVolume(value), value => audio.setVolume(value)),
        row(...[25, 50, 100].map(value => button(`${value}%`, () => {
          audio.setVolume(value);
          render({ id: "audio", label: "Audio" });
        }))),
        row(
          button("Fade in", () => audio.fadeIn()),
          button("Fade out", () => audio.fadeOut()),
          button(video.muted ? "Unmute" : "Mute", () => {
            video.muted = !video.muted;
            render({ id: "audio", label: "Audio" });
          })
        )
      ];
    }
  };

  function render(tool) {
    panel.replaceChildren(element("h3", { textContent: tool.label }));

    if (!editor.getMediaType()) {
      panel.append(element("p", { textContent: "Open a photo or video to use this tool." }));
      return;
    }

    panel.append(
      ...(builders[tool.id] ?? builders.select)(editor.getState()),
      element("p", { className: "tool-hint", textContent: HINTS[tool.id] ?? HINTS.select })
    );
  }

  return { render, isQuiet: () => quiet };
}
