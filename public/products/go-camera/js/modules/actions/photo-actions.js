/**
 * GO CAMERA - PHOTO ACTIONS
 * Go Time Software
 *
 * JSON-driven photo capture, Gallery selection,
 * deletion, Studio handoff and photo editing.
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
  adjustments,
  onStatus = null,
  message = null,
  refreshGallery = null
} = {}) {

  function status(text) {
    if (typeof onStatus === "function") {
      onStatus(text);
    } else if (typeof message === "function") {
      message(text);
    }

    gallery?.setStatus?.(text);
  }

  function requireGallery() {
    if (!gallery) {
      throw new Error("Gallery unavailable.");
    }
    return gallery;
  }

  function requirePhoto() {
    if (!editor || editor.getMediaType?.() !== "photo") {
      throw new Error("Open a photo first.");
    }
  }

  function requireMethod(module, method) {
    if (typeof module?.[method] !== "function") {
      throw new Error(`Photo feature unavailable: ${method}`);
    }
    return module[method].bind(module);
  }

  async function ensurePhotos() {
    requireGallery();

    if (!Array.isArray(gallery.items) || !gallery.items.length) {
      if (typeof refreshGallery === "function") {
        await refreshGallery();
      } else {
        await gallery.load();
      }
    }

    return gallery.getVisibleItems("photo");
  }

  function getVisiblePhotos() {
    return requireGallery().getVisibleItems("photo");
  }

  function getPhotoByNumber(value) {
    const number = Number(value);
    const photos = getVisiblePhotos();

    if (!Number.isInteger(number) || number < 1 || number > photos.length) {
      throw new Error("Photo number is out of range.");
    }

    return photos[number - 1];
  }

  function getCommandNumber(command = {}) {
    return command.index ?? command.number ?? command.position ?? null;
  }

  function parseNumberList(value) {
    const raw = Array.isArray(value)
      ? value
      : String(value ?? "")
          .toLowerCase()
          .replace(/\band\b/g, ",")
          .split(/[,\s]+/)
          .filter(Boolean);

    const numbers = raw.map(Number);

    if (!numbers.length || numbers.some(
      number => !Number.isInteger(number) || number < 1
    )) {
      throw new Error("Invalid photo number list.");
    }

    return [...new Set(numbers)];
  }

  function selectNumbers(numbers) {
    const photos = getVisiblePhotos();
    const selected = numbers.map(number => {
      const photo = photos[number - 1];

      if (!photo) {
        throw new Error(`Photo ${number} is unavailable.`);
      }

      return photo.id;
    });

    gallery.selectionMode = true;

    for (const id of selected) {
      gallery.selected.add(id);
    }

    gallery.render();
    status(`${selected.length} photos selected`);

    return selected;
  }

  function selectRange(start, end) {
    const first = Number(start);
    const last = Number(end);

    if (
      !Number.isInteger(first) ||
      !Number.isInteger(last) ||
      first < 1 ||
      last < first ||
      last - first + 1 > MAX_SELECTION_RANGE
    ) {
      throw new Error("Invalid photo selection range.");
    }

    return selectNumbers(
      Array.from(
        { length: last - first + 1 },
        (_, index) => first + index
      )
    );
  }

  function getSelectedPhotos() {
    return requireGallery().getSelectedItems().filter(
      item => item.type === "photo"
    );
  }

  function requestPhotoDeletion(ids) {
    if (!ids.length) {
      throw new Error("No photos selected.");
    }

    return requireGallery().requestDelete(ids);
  }

  async function capturePhoto() {
    if (!camera) {
      throw new Error("Camera unavailable.");
    }

    if (camera.recording) {
      throw new Error("Stop video recording before taking a photo.");
    }

    if (typeof ensureCamera === "function") {
      await ensureCamera();
    }

    if (typeof camera.takePhoto !== "function") {
      throw new Error("Photo capture unavailable.");
    }

    if (typeof saveCapture !== "function") {
      throw new Error("Photo storage connection unavailable.");
    }

    const blob = await camera.takePhoto();

    if (!(blob instanceof Blob)) {
      throw new Error("Camera did not return a valid photo.");
    }

    await saveCapture(blob, "photo");
    return blob;
  }

  async function editSelectedPhotos() {
    const photos = getSelectedPhotos();

    if (!photos.length) {
      throw new Error("Select photos first.");
    }

    if (photos.length > MAX_EDIT_PHOTOS) {
      throw new Error(
        "Go Time Studio supports up to 4 photos per session."
      );
    }

    return requireGallery().editItems(
      photos.map(photo => photo.id)
    );
  }

  return {
    /* CAPTURE */

    async takePhoto() {
      return capturePhoto();
    },

    /* SELECTION */

    async selectPhoto(command = {}) {
      await ensurePhotos();
      return selectNumbers([Number(getCommandNumber(command))]);
    },

    async deselectPhoto(command = {}) {
      await ensurePhotos();
      const photo = getPhotoByNumber(getCommandNumber(command));
      gallery.selected.delete(photo.id);
      gallery.render();
      status("Photo deselected");
      return true;
    },

    async selectPhotoNumbers(command = {}) {
      await ensurePhotos();

      const value =
        command.numbers ??
        command.indices ??
        command.indexes ??
        command.numberList ??
        command.number ??
        command.index;

      return selectNumbers(parseNumberList(value));
    },

    async selectPhotoRange(command = {}) {
      await ensurePhotos();

      return selectRange(
        command.start ?? command.from ?? command.first,
        command.end ?? command.to ?? command.last
      );
    },

    async selectAllPhotos() {
      await ensurePhotos();

      const photos = getVisiblePhotos();
      gallery.selectionMode = true;

      for (const photo of photos) {
        gallery.selected.add(photo.id);
      }

      gallery.render();
      status(`${photos.length} photos selected`);
      return photos;
    },

    async clearPhotoSelection() {
      await ensurePhotos();

      const ids = new Set(getVisiblePhotos().map(photo => photo.id));

      for (const id of gallery.selected) {
        if (ids.has(id)) gallery.selected.delete(id);
      }

      gallery.render();
      status("Photo selection cleared");
      return true;
    },

    /* DELETION */

    async deletePhoto(command = {}) {
      await ensurePhotos();
      const photo = getPhotoByNumber(getCommandNumber(command));
      return requestPhotoDeletion([photo.id]);
    },

    async deleteSelectedPhotos() {
      await ensurePhotos();
      return requestPhotoDeletion(
        getSelectedPhotos().map(photo => photo.id)
      );
    },

    /* GALLERY */

    async viewPhoto(command = {}) {
      await ensurePhotos();
      const photo = getPhotoByNumber(getCommandNumber(command));
      return gallery.openItem(photo.id);
    },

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

      if (getSelectedPhotos().length) {
        return editSelectedPhotos();
      }

      const id = gallery.viewerItemId;

      if (id != null) {
        const item = gallery.items.find(entry => entry.id === id);
        if (item?.type === "photo") return gallery.editItem(id);
      }

      throw new Error("Select a photo to edit.");
    },

    async editSelectedPhotos() {
      await ensurePhotos();
      return editSelectedPhotos();
    },

    /* PHOTO EDITING */

    cropPhoto(command = {}) {
      requirePhoto();
      return requireMethod(crop, "activate")(command);
    },

    rotatePhoto(command = {}) {
      requirePhoto();
      return requireMethod(rotate, "rotate")(
        command.direction || "right"
      );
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
