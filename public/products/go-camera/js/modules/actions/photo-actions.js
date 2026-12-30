/**
 * GO CAMERA - PHOTO ACTIONS
 * Go Time Software
 *
 * Photo capture, bursts, Gallery selection,
 * confirmed deletion and Studio editing.
 *
 * No hardcoded spoken phrases.
 */

const MAX_EDIT_PHOTOS = 4;
const MAX_SELECTION_RANGE = 1000;

export function createPhotoActions({
  camera,
  burst,
  ensureCamera,
  saveCapture,
  editor,
  gallery,
  crop,
  rotate,
  message,
  refreshGallery
} = {}) {

  function requireGallery() {
    if (!gallery) throw new Error("Gallery unavailable.");
    return gallery;
  }

  function requirePhoto() {
    if (!editor || editor.getMediaType?.() !== "photo") {
      throw new Error("Open a photo first.");
    }
  }

  function notify(text) {
    message?.(text);
    gallery?.setStatus?.(text);
  }

  async function ensurePhotos() {
    requireGallery();

    if (!gallery.items?.length) {
      if (refreshGallery) await refreshGallery();
      else await gallery.load();
    }

    return gallery.getVisibleItems("photo");
  }

  function number(command) {
    return Number(
      command.index ??
      command.number ??
      command.position
    );
  }

  function photoAt(value) {
    const index = Number(value) - 1;
    const photos = gallery.getVisibleItems("photo");

    if (!Number.isInteger(index) || !photos[index]) {
      throw new Error("Photo number is out of range.");
    }

    return photos[index];
  }

  function numbers(value) {
    const parts = Array.isArray(value)
      ? value
      : String(value ?? "")
          .replace(/\band\b/gi, ",")
          .split(/[,\s]+/)
          .filter(Boolean);

    const result = [...new Set(parts.map(Number))];

    if (!result.length || result.some(n => !Number.isInteger(n) || n < 1)) {
      throw new Error("Invalid photo numbers.");
    }

    return result;
  }

  function select(values) {
    const photos = gallery.getVisibleItems("photo");

    const ids = values.map(n => {
      const item = photos[n - 1];
      if (!item) throw new Error(`Photo ${n} unavailable.`);
      return item.id;
    });

    gallery.selectionMode = true;
    ids.forEach(id => gallery.selected.add(id));
    gallery.render();

    notify(`${ids.length} photos selected`);
    return ids;
  }

  function selectedPhotos() {
    return gallery.getSelectedItems().filter(
      item => item.type === "photo"
    );
  }

  function deletePhotos(ids) {
    if (!ids.length) throw new Error("No photos selected.");
    return gallery.requestDelete(ids);
  }

  async function editPhotos() {
    const items = selectedPhotos();

    if (!items.length || items.length > MAX_EDIT_PHOTOS) {
      throw new Error("Select 1 to 4 photos to edit.");
    }

    return gallery.editItems(items.map(item => item.id));
  }

  async function singleCapture() {
    if (!camera?.takePhoto) throw new Error("Camera unavailable.");
    if (camera.recording) throw new Error("Stop video recording first.");
    if (!saveCapture) throw new Error("Photo storage unavailable.");

    await ensureCamera?.();

    const blob = await camera.takePhoto();
    if (!(blob instanceof Blob)) throw new Error("Photo capture failed.");

    await saveCapture(blob, "photo");
    return blob;
  }

  async function burstCapture(command = {}) {
    if (!burst?.capture) throw new Error("Burst unavailable.");
    if (camera?.recording) throw new Error("Stop video recording first.");

    const count = Number(command.count ?? 5);
    const seconds = Number(command.interval ?? 0.5);

    if (!Number.isInteger(count) || count < 1 || count > 10) {
      throw new Error("Photo count must be 1 to 10.");
    }

    if (!Number.isFinite(seconds) || seconds < 0 || seconds > 60) {
      throw new Error("Interval must be 0 to 60 seconds.");
    }

    await ensureCamera?.();
    return burst.capture(count, Math.round(seconds * 1000));
  }

  return {
    /* CAPTURE */

    takePhoto: () => singleCapture(),
    takePhotos: command => burstCapture(command),

    /* SELECTION */

    async selectPhoto(command = {}) {
      await ensurePhotos();
      return select([number(command)]);
    },

    async deselectPhoto(command = {}) {
      await ensurePhotos();
      gallery.selected.delete(photoAt(number(command)).id);
      gallery.render();
      return true;
    },

    async selectPhotoNumbers(command = {}) {
      await ensurePhotos();
      return select(numbers(
        command.numbers ??
        command.indices ??
        command.indexes ??
        command.numberList ??
        command.number ??
        command.index
      ));
    },

    async selectPhotoRange(command = {}) {
      await ensurePhotos();

      const start = Number(command.start ?? command.from ?? command.first);
      const end = Number(command.end ?? command.to ?? command.last);

      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 1 ||
        end < start ||
        end - start + 1 > MAX_SELECTION_RANGE
      ) {
        throw new Error("Invalid photo range.");
      }

      return select(
        Array.from({ length: end - start + 1 }, (_, i) => start + i)
      );
    },

    async selectAllPhotos() {
      await ensurePhotos();
      return select(
        gallery.getVisibleItems("photo").map((_, i) => i + 1)
      );
    },

    async clearPhotoSelection() {
      await ensurePhotos();
      const ids = new Set(
        gallery.getVisibleItems("photo").map(item => item.id)
      );

      for (const id of gallery.selected) {
        if (ids.has(id)) gallery.selected.delete(id);
      }

      gallery.render();
      return true;
    },

    /* DELETION */

    async deletePhoto(command = {}) {
      await ensurePhotos();
      return deletePhotos([photoAt(number(command)).id]);
    },

    async deleteSelectedPhotos() {
      await ensurePhotos();
      return deletePhotos(selectedPhotos().map(item => item.id));
    },

    /* GALLERY */

    async viewPhoto(command = {}) {
      await ensurePhotos();
      return gallery.openItem(photoAt(number(command)).id);
    }

    ,
    async showPhotosByDate() {
      await ensurePhotos();
      return gallery.showPhotosByDate();
    },

    async showPhotosGrid() {
      await ensurePhotos();
      gallery.setFilter("photo");
      return gallery.setViewMode("grid");
    },

    /* STUDIO */

    async openPhotoEditor() {
      await ensurePhotos();

      if (selectedPhotos().length) return editPhotos();

      const id = gallery.viewerItemId;
      if (id != null) {
        const item = gallery.items.find(media => media.id === id);
        if (item?.type === "photo") return gallery.editItem(id);
      }

      throw new Error("Select a photo to edit.");
    },

    async editSelectedPhotos() {
      await ensurePhotos();
      return editPhotos();
    },

    /* PHOTO EDITING */

    cropPhoto(command = {}) {
      requirePhoto();
      if (!crop?.activate) throw new Error("Crop unavailable.");
      return crop.activate(command);
    },

    rotatePhoto(command = {}) {
      requirePhoto();
      if (!rotate?.rotate) throw new Error("Rotate unavailable.");
      return rotate.rotate(command.direction || "right");
    },

    setBrightness(command = {}) {
      requirePhoto();
      return editor.setAdjustment("brightness", Number(command.value));
    },

    setContrast(command = {}) {
      requirePhoto();
      return editor.setAdjustment("contrast", Number(command.value));
    },

    setSaturation(command = {}) {
      requirePhoto();
      return editor.setAdjustment("saturation", Number(command.value));
    },

    resetAdjustments() {
      requirePhoto();
      return editor.resetAdjustments();
    }
  };
}
