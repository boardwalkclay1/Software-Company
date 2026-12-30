/**
 * GO CAMERA - PHOTO ACTIONS
 * Go Time Software
 *
 * JSON-driven photo actions.
 *
 * Single photo capture
 * Burst and timed photography
 * Numbered photo selection
 * Multiple selection and ranges
 * Confirmed photo deletion
 * Gallery viewing
 * Go Time Studio handoff
 * Photo editing controls
 *
 * No hardcoded spoken phrases.
 */

const MAX_EDIT_PHOTOS = 4;
const MAX_BURST_COUNT = 10;
const MAX_BURST_INTERVAL = 60;
const MAX_SELECTION_RANGE = 1000;

export function createPhotoActions(context = {}) {
  const {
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
  } = context;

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

  function requirePhotoEditor() {
    if (
      !editor ||
      typeof editor.getMediaType !== "function" ||
      editor.getMediaType() !== "photo"
    ) {
      throw new Error("Open a photo in Studio first.");
    }

    return editor;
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

  function getCommandNumber(command = {}) {
    return (
      command.index ??
      command.number ??
      command.position ??
      null
    );
  }

  function getPhotoByNumber(value) {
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

  function parseNumbers(value) {
    const parts = Array.isArray(value)
      ? value
      : String(value ?? "")
          .toLowerCase()
          .replace(/\band\b/g, ",")
          .split(/[,\s]+/)
          .filter(Boolean);

    const numbers = parts.map(Number);

    if (
      !numbers.length ||
      numbers.some(number =>
        !Number.isInteger(number) ||
        number < 1
      )
    ) {
      throw new Error("Invalid photo numbers.");
    }

    return [...new Set(numbers)];
  }

  function selectNumbers(numbers) {
    const photos = requireGallery().getVisibleItems("photo");

    const ids = numbers.map(number => {
      const photo = photos[number - 1];

      if (!photo) {
        throw new Error(`Photo ${number} unavailable.`);
      }

      return photo.id;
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

    const numbers = Array.from(
      { length: last - first + 1 },
      (_, index) => first + index
    );

    return selectNumbers(numbers);
  }

  function getSelectedPhotos() {
    return requireGallery()
      .getSelectedItems()
      .filter(item => item.type === "photo");
  }

  /* PHOTO CAPTURE */

  async function capturePhoto() {
    if (
      !camera ||
      typeof camera.takePhoto !== "function"
    ) {
      throw new Error("Camera unavailable.");
    }

    if (camera.recording) {
      throw new Error("Stop video recording first.");
    }

    if (typeof saveCapture !== "function") {
      throw new Error("Photo storage connection unavailable.");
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

  /* BURST CAPTURE */

  async function capturePhotos(command = {}) {
    if (
      !burst ||
      typeof burst.capture !== "function"
    ) {
      throw new Error("Photo burst unavailable.");
    }

    if (camera?.recording) {
      throw new Error("Stop video recording first.");
    }

    const count = Number(command.count ?? 5);
    const interval = Number(command.interval ?? 0.5);

    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > MAX_BURST_COUNT
    ) {
      throw new Error("Photo count must be between 1 and 10.");
    }

    if (
      !Number.isFinite(interval) ||
      interval < 0 ||
      interval > MAX_BURST_INTERVAL
    ) {
      throw new Error("Photo interval must be between 0 and 60 seconds.");
    }

    if (typeof ensureCamera === "function") {
      await ensureCamera();
    }

    return burst.capture(
      count,
      Math.round(interval * 1000)
    );
  }

  /* DELETION */

  function requestPhotoDeletion(ids) {
    if (!ids.length) {
      throw new Error("No photos selected.");
    }

    return requireGallery().requestDelete(ids);
  }

  /* STUDIO HANDOFF */

  async function editSelectedPhotos() {
    const photos = getSelectedPhotos();

    if (
      photos.length < 1 ||
      photos.length > MAX_EDIT_PHOTOS
    ) {
      throw new Error("Select 1 to 4 photos to edit.");
    }

    return requireGallery().editItems(
      photos.map(photo => photo.id)
    );
  }

  /* REGISTERED ACTIONS */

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
        Number(getCommandNumber(command))
      ]);
    },

    async deselectPhoto(command = {}) {
      await ensurePhotos();

      const photo = getPhotoByNumber(
        getCommandNumber(command)
      );

      gallery.selected.delete(photo.id);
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

      const start =
        command.start ??
        command.from ??
        command.first;

      const end =
        command.end ??
        command.to ??
        command.last;

      return selectRange(start, end);
    },

    /* SELECT ALL */

    async selectAllPhotos() {
      await ensurePhotos();

      const photos = gallery.getVisibleItems("photo");

      if (!photos.length) {
        notify("No photos available.");
        return [];
      }

      return selectNumbers(
        photos.map((_, index) => index + 1)
      );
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

    /* DELETE PHOTO */

    async deletePhoto(command = {}) {
      await ensurePhotos();

      const photo = getPhotoByNumber(
        getCommandNumber(command)
      );

      return requestPhotoDeletion([photo.id]);
    },

    /* DELETE SELECTED PHOTOS */

    async deleteSelectedPhotos() {
      await ensurePhotos();

      const ids = getSelectedPhotos().map(
        photo => photo.id
      );

      return requestPhotoDeletion(ids);
    },

    /* VIEW PHOTO */

    async viewPhoto(command = {}) {
      await ensurePhotos();

      const photo = getPhotoByNumber(
        getCommandNumber(command)
      );

      return gallery.openItem(photo.id);
    },

    /* GALLERY DATE VIEW */

    async showPhotosByDate() {
      await ensurePhotos();
      return gallery.showPhotosByDate();
    },

    /* GALLERY GRID VIEW */

    async showPhotosGrid() {
      await ensurePhotos();

      gallery.setFilter("photo");
      return gallery.setViewMode("grid");
    },

    /* OPEN STUDIO */

    async openPhotoEditor() {
      await ensurePhotos();

      if (getSelectedPhotos().length) {
        return editSelectedPhotos();
      }

      const id = gallery.viewerItemId;

      if (id != null) {
        const item = gallery.items.find(
          entry => entry.id === id
        );

        if (item?.type === "photo") {
          return gallery.editItem(id);
        }
      }

      throw new Error("Select a photo to edit.");
    },

    async editSelectedPhotos() {
      await ensurePhotos();
      return editSelectedPhotos();
    },

    /* PHOTO EDITING */

    cropPhoto(command = {}) {
      const current = requirePhotoEditor();

      if (typeof crop?.activate !== "function") {
        throw new Error("Crop feature unavailable.");
      }

      return crop.activate(command);
    },

    rotatePhoto(command = {}) {
      requirePhotoEditor();

      if (typeof rotate?.rotate !== "function") {
        throw new Error("Rotation feature unavailable.");
      }

      return rotate.rotate(command.direction || "right");
    },

    setBrightness(command = {}) {
      return requirePhotoEditor().setAdjustment(
        "brightness",
        Number(command.value)
      );
    },

    setContrast(command = {}) {
      return requirePhotoEditor().setAdjustment(
        "contrast",
        Number(command.value)
      );
    },

    setSaturation(command = {}) {
      return requirePhotoEditor().setAdjustment(
        "saturation",
        Number(command.value)
      );
    },

    resetAdjustments() {
      return requirePhotoEditor().resetAdjustments();
    }
  };
}
