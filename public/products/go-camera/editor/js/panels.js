/**
 * GO TIME STUDIO - TOOL PANELS
 * Go Time Software
 *
 * Properties panel controls for each tool.
 */

import { ADJUSTMENTS } from "./editor.js";
import { FILTER_PRESETS } from "./filters.js";
import { FONTS } from "./fonts.js";

export const CROP_SHAPES = {
  free: { label: "Free", ratio: null },
  square: { label: "Square 1:1", ratio: 1 },
  portrait: { label: "Portrait 4:5", ratio: 4 / 5 },
  story: { label: "Story 9:16", ratio: 9 / 16 },
  wide: { label: "Wide 16:9", ratio: 16 / 9 },
  classic: { label: "Classic 4:3", ratio: 4 / 3 }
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

  function range(label, { min, max, value, step = 1 }, preview, commit) {
    const output = element("output", { textContent: String(value) });
    const input = element("input", { type: "range", min, max, step, value });
    input.addEventListener("input", () => {
      output.textContent = input.value;
      run(() => preview(Number(input.value)));
    });
    input.addEventListener("change", () => runQuietly(() => commit(Number(input.value))));
    return element("label", { className: "field" },
      element("span", {}, label, " ", output), input);
  }

  const builders = {
    select() {
      return [element("p", { textContent: "Drag text to move it. Say “open gallery”, then “view 1”." })];
    },

    adjust(state) {
      return [
        ...Object.entries(ADJUSTMENTS).map(([name, { min, max }]) => range(
          name,
          { min, max, value: state.adjustments[name] },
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

      return [field("Filter", dropdown), grid];
    },

    rotate() {
      return [row(
        button("⟲ Rotate left", () => editor.rotatePhoto("left")),
        button("⟳ Rotate right", () => editor.rotatePhoto("right"))
      )];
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

      return [
        field("Shape", dropdown),
        element("p", { textContent: "Drag the box or its corners, then apply." }),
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

      if (!item) return [field("Text", input), row(add)];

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

      const toggles = row(...["bold", "italic", "outline", "background"].map(name => {
        const toggle = button(name, () => editor.updateText({ [name]: !item[name] }), "toggle");
        toggle.setAttribute("aria-pressed", String(item[name]));
        return toggle;
      }));

      return [
        field("Text", input),
        field("Font", font),
        field("Colour", color),
        range(
          "Size",
          { min: 2, max: 40, value: item.size },
          size => editor.updateText({ size }, { preview: true }),
          size => editor.updateText({ size })
        ),
        toggles,
        element("p", { textContent: "Drag text on the picture to move it." }),
        row(add, button("Delete text", () => editor.removeText()))
      ];
    },

    split() {
      const speed = select(
        ["0.25", "0.5", "1", "1.5", "2", "4"].map(value => [value, `${value}×`]),
        String(video.playbackRate)
      );
      speed.addEventListener("change", () => { video.playbackRate = Number(speed.value); });

      return [
        element("p", { textContent: "Move the playhead on the timeline, then split. Delete the parts you don't want." }),
        row(
          button("✂ Split here", () => editor.splitAt(), "primary-btn"),
          button("Delete clip", () => editor.deleteSegment())
        ),
        row(
          button("Trim start here", () => editor.trimStartHere()),
          button("Trim end here", () => editor.trimEndHere()),
          button("Restore original", () => editor.resetSegments())
        ),
        field("Speed", speed)
      ];
    },

    audio() {
      const volume = Math.round(video.volume * 100);
      return [
        range("Volume", { min: 0, max: 100, value: volume },
          value => audio.setVolume(value), value => audio.setVolume(value)),
        row(button(video.muted ? "Unmute" : "Mute", () => {
          video.muted = !video.muted;
          render({ id: "audio", label: "Audio" });
        }))
      ];
    }
  };

  function render(tool) {
    panel.replaceChildren(element("h3", { textContent: tool.label }));

    if (!editor.getMediaType()) {
      panel.append(element("p", { textContent: "Open a photo or video to use this tool." }));
      return;
    }

    panel.append(...(builders[tool.id] ?? builders.select)(editor.getState()));
  }

  return { render, isQuiet: () => quiet };
}
