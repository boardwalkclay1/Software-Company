import { createStudioEditor } from "../../editor/js/editor.js";
import { FILTER_PRESETS, findFilter } from "../../editor/js/filters.js";
import { goStorage } from "./storage.js";

export function createQuickEditor({ gallery, message }) {
  let active = null;

  function requireActive() {
    if (!active) throw new Error("Open a photo in Quick Edit first.");
    return active;
  }

  async function open() {
    if (active) throw new Error("Quick Edit is already open.");
    const item = await goStorage.get(gallery.viewerItemId);
    if (!item || item.type !== "photo") throw new Error("Open a photo in the gallery first.");
    if (active) throw new Error("Quick Edit is already open.");

    const dialog = document.createElement("dialog");
    dialog.className = "quick-editor";
    const title = document.createElement("h2");
    title.textContent = "Quick Edit";
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-label", "Photo preview");
    const video = document.createElement("video");
    const controls = document.createElement("div");
    controls.className = "quick-editor-controls";
    const filters = document.createElement("select");
    filters.setAttribute("aria-label", "Photo filter");
    for (const [id, preset] of Object.entries(FILTER_PRESETS)) {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = preset.label;
      filters.append(option);
    }
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    const editor = createStudioEditor({
      canvas, video,
      onStatus: text => { status.textContent = text; }
    });
    active = { dialog, editor, filters, item };

    function button(label, fn) {
      const element = document.createElement("button");
      element.type = "button";
      element.textContent = label;
      element.addEventListener("click", () => {
        Promise.resolve().then(fn).catch(error => { status.textContent = error.message; });
      });
      return element;
    }

    filters.addEventListener("change", () => {
      try { editor.setFilter(filters.value); }
      catch (error) { status.textContent = error.message; }
    });
    controls.append(
      button("Rotate left", () => editor.rotatePhoto("left")),
      button("Rotate right", () => editor.rotatePhoto("right")),
      button("Crop square", () => { editor.setCropRatio(1); editor.applyCrop(); }),
      filters,
      button("Undo", () => editor.undo()),
      button("Save copy", save),
      button("Close", close)
    );
    dialog.append(title, canvas, controls, status);
    document.body.append(dialog);
    dialog.addEventListener("close", close, { once: true });

    try {
      await editor.loadPhoto(new File([item.blob], item.name || "photo", {
        type: item.blob.type || "image/jpeg"
      }));
      dialog.showModal();
    } catch (error) {
      close();
      throw error;
    }
  }

  function close() {
    if (!active) return;
    const { editor, dialog } = active;
    active = null;
    editor.destroy();
    if (dialog.open) dialog.close();
    dialog.remove();
  }

  async function save() {
    const { editor, item, dialog } = requireActive();
    const blob = await editor.exportPhoto();
    await goStorage.save(blob, {
      type: "photo",
      name: `${(item.name || "photo").replace(/\.[^.]+$/, "")}-edited.png`,
      category: item.category || "Uncategorized"
    });
    if (active?.dialog === dialog) close();
    await gallery.load();
    gallery.setStatus("Edited copy saved. Original unchanged.");
    message("Edited copy saved. Original unchanged.");
  }

  return {
    open, close, save,
    rotate(direction) { requireActive().editor.rotatePhoto(direction); },
    cropSquare() {
      const { editor } = requireActive();
      editor.setCropRatio(1);
      editor.applyCrop();
    },
    filter(value) {
      const { editor, filters } = requireActive();
      const id = findFilter(value);
      if (!id) throw new Error(`Unknown filter: ${value}`);
      editor.setFilter(id);
      filters.value = id;
    },
    undo() { requireActive().editor.undo(); }
  };
}
