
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
const MAX_BURST_COUNT = 10;
const MAX_BURST_INTERVAL = 60;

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
  onStatus,
  refreshGallery
} = {}) {

  /* HELPERS */

  function notify(text) {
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

    if (!gallery.items?.length) {
      if (typeof refreshGallery === "function") {
        await refreshGallery();
      } else {
        await gallery.load();
      }
    }

    return gallery.getVisibleItems("photo");
  }

  function commandNumber(command = {}) {
    return command.index ??
      command.number ??
      command.position ??
      null;
  }

  function photoAt(value) {
    const number = Number(value);
    const photos = requireGallery().getVisibleItems("photo");

    if (
      !Number.isInteger(number) ||
      number < 1 ||
      number > photos.length
    ) {
      throw new Error("Photo number is out of range.");
    }

    return photos[number - 1];
  }

  /* NUMBER PARSING */

  function parseNumbers(value) {
    const parts = Array.isArray(value)
      ? value
      : String(value ?? "")
          .toLowerCase()
          .replace(/\band\b/g, ",")
          .split(/[,\s]+/)
          .filter(Boolean);

    const result = [...new Set(parts.map(Number))];

    if (
      !result.length ||
      result.some(number =>
        !Number.isInteger(number) || number < 1
      )
    ) {
      throw new Error("Invalid photo numbers.");
    }

    return result;
  }

  function selectNumbers(values) {
    const photos = requireGallery().getVisibleItems("photo");

    const ids = values.map(number => {
      const item = photos[number - 1];

      if (!item) {
        throw new Error(`Photo ${number} unavailable.`);
      }

      return item.id;
    });

    gallery.selectionMode = true;

    for (const id of ids) {
      gallery.selected.add(id);
    }

    gallery.render();
    notify(`${ids.length} photos selected`);

    return ids;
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

    const values = Array.from(
      { length: last - first + 1 },
      (_, index) => first + index
    );

    return selectNumbers(values);
  }

  function selectedPhotos() {
    return requireGallery()
      .getSelectedItems()
      .filter(item => item.type === "photo");
  }

  /* DELETION */

  function requestPhotoDeletion(ids) {
    if (!ids.length) {
      throw new Error("No photos selected.");
    }

    return requireGallery().requestDelete(ids);
  }

  /* SINGLE PHOTO CAPTURE */

  async function capturePhoto() {
    if (!camera || typeof camera.takePhoto !== "function") {
      throw new Error("Camera unavailable.");
    }

    if (camera.recording) {
      throw new Error("Stop video recording first.");
    }

    if (typeof saveCapture !== "function") {
      throw new Error("Photo storage unavailable.");
    }

    if (typeof ensureCamera === "function") {
      await ensureCamera();
    }

    const blob = await camera.takePhoto();

    if (!(blob instanceof Blob)) {
      throw new Error("Photo capture failed.");
    }

    await saveCapture(blob, "photo");

    return blob;
  }

  /* BURST AND TIMED CAPTURE */

  async function capturePhotos(command = {}) {
    if (!burst || typeof burst.capture !== "function") {
      throw new Error("Photo burst unavailable.");
    }

    if (camera?.recording) {
      throw new Error("Stop video recording first.");
    }

    const count = Number(command.count ?? 5);
    const seconds = Number(command.interval ?? 0.5);

    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > MAX_BURST_COUNT
    ) {
      throw new Error("Photo count must be 1 to 10.");
    }

    if (
      !Number.isFinite(seconds) ||
      seconds < 0 ||
      seconds > MAX_BURST_INTERVAL
    ) {
      throw new Error("Interval must be 0 to 60 seconds.");
    }

    if (typeof ensureCamera === "function") {
      await ensureCamera();
    }

    const intervalMs = Math.round(seconds * 1000);

    return burst.capture(count, intervalMs);
  }

  /* STUDIO HANDOFF */

  async function editPhotos() {
    const items = selectedPhotos();

    if (
      !items.length ||
      items.length > MAX_EDIT_PHOTOS
    ) {
      throw new Error("Select 1 to 4 photos to edit.");
    }

    return requireGallery().editItems(
      items.map(item => item.id)
    );
  }

  /* ACTION HANDLERS */

  return {

    /* CAPTURE */

    async takePhoto() {
      return capturePhoto();
    },

    async takePhotos(command = {}) {
      return capturePhotos(command);
    },

    /* SINGLE SELECTION */

    async selectPhoto(command = {}) {
      await ensurePhotos();

      return selectNumbers([
        Number(commandNumber(command))
      ]);
    },

    async deselectPhoto(command = {}) {
      await ensurePhotos();

      const item = photoAt(commandNumber(command));

      gallery.selected.delete(item.id);
      gallery.render();

      notify("Photo deselected");
      return true;
    },

    /* MULTIPLE SELECTION */

    async selectPhotoNumbers(command = {}) {
      await ensurePhotos();

      const value =
        command.numbers ??
        command.indices ??
        command.indexes ??
        command.numberList ??
        command.number ??
        command.index;

      return selectNumbers(parseNumbers(value));
    },

    /* RANGE SELECTION */

    async selectPhotoRange(command = {}) {
      await ensurePhotos();

      return selectRange(
        command.start ?? command.from ?? command.first,
        command.end ?? command.to ?? command.last
      );
    },

    /* SELECT ALL */

    async selectAllPhotos() {
      await ensurePhotos();

      const photos = gallery.getVisibleItems("photo");

      const numbers = photos.map(
        (_, index) => index + 1
      );

      if (!numbers.length) {
        notify("No photos available.");
        return [];
      }

      return selectNumbers(numbers);
    },

    /* CLEAR SELECTION */

    async clearPhotoSelection() {
      await ensurePhotos();

      const ids = new Set(
        gallery.items
          .filter(item => item.type === "photo")
          .map(item => item.id)
      );

      for (const id of gallery.selected) {
        if (ids.has(id)) {
          gallery.selected.delete(id);
        }
      }

      gallery.render();
      notify("Photo selection cleared");

      return true;
    },

    /* DELETE SINGLE PHOTO */

    async deletePhoto(command = {}) {
      await ensurePhotos();

      const item = photoAt(commandNumber(command));

      return requestPhotoDeletion([item.id]);
    },

    /* DELETE SELECTED PHOTOS */

    async deleteSelectedPhotos() {
      await ensurePhotos();

      const ids = selectedPhotos().map(item => item.id);

      return requestPhotoDeletion(ids);
    },

    /* VIEW PHOTO */

    async viewPhoto(command = {}) {
      await ensurePhotos();

      const item = photoAt(commandNumber(command));

      return gallery.openItem(item.id);
    },

    /* DATE VIEW */

    async showPhotosByDate() {
      await ensurePhotos();

      return gallery.showPhotosByDate();
    },

    /* GRID VIEW */

    async showPhotosGrid() {
      await ensurePhotos();

      gallery.setFilter("photo");

      return gallery.setViewMode("grid");
    },

    /* OPEN PHOTO EDITOR */

    async openPhotoEditor() {
      await ensurePhotos();

      if (selectedPhotos().length) {
        return editPhotos();
      }

      const id = gallery.viewerItemId;

      if (id != null) {
        const item = gallery.items.find(
          media => media.id === id
        );

        if (item?.type === "photo") {
          return gallery.editItem(id);
        }
      }

      throw new Error("Select a photo to edit.");
    },

    /* EDIT SELECTED PHOTOS */

    async editSelectedPhotos() {
      await ensurePhotos();

      return editPhotos();
    },

    /* PHOTO EDITING */

    cropPhoto(command = {}) {
      requirePhoto();

      return requireMethod(
        crop,
        "activate"
      )(command);
    },

    rotatePhoto(command = {}) {
      requirePhoto();

      return requireMethod(
        rotate,
        "rotate"
      )(command.direction || "right");
    },

    setBrightness(command = {}) {
      requirePhoto();

      return editor.setAdjustment(
        "brightness",
        Number(command.value)
      );
    },

    setContrast(command = {}) {
      requirePhoto();

      return editor.setAdjustment(
        "contrast",
        Number(command.value)
      );
    },

    setSaturation(command = {}) {
      requirePhoto();

      return editor.setAdjustment(
        "saturation",
        Number(command.value)
      );
    },

    resetAdjustments() {
      requirePhoto();

      return editor.resetAdjustments();
    }
  };
}
