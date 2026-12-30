/**
 * GO CAMERA - PHOTO ACTIONS
 * Go Time Software
 *
 * JSON-driven photo capture, Gallery selection,
 * deletion, Studio handoff and photo editing.
 *
 * Supports single photos, bursts and timed photos.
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
  adjustments,
  onStatus = null,
  message = null,
  refreshGallery = null
} = {}) {

  /* STATUS */

  function status(text) {
    if (typeof onStatus === "function") {
      onStatus(text);
    } else if (typeof message === "function") {
      message(text);
    }

    gallery?.setStatus?.(text);
  }

  /* VALIDATION */

  function requireGallery() {
    if (!gallery) {
      throw new Error("Gallery unavailable.");
    }

    return gallery;
  }

  function requirePhoto() {
    if (
      !editor ||
      editor.getMediaType?.() !== "photo"
    ) {
      throw new Error("Open a photo first.");
    }
  }

  function requireMethod(module, method) {
    if (
      !module ||
      typeof module[method] !== "function"
    ) {
      throw new Error(
        `Photo feature unavailable: ${method}`
      );
    }

    return module[method].bind(module);
  }

  /* GALLERY DATA */

  async function ensurePhotos() {
    requireGallery();

    if (
      !Array.isArray(gallery.items) ||
      !gallery.items.length
    ) {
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

    if (
      !Number.isInteger(number) ||
      number < 1 ||
      number > photos.length
    ) {
      throw new Error(
        "Photo number is out of range."
      );
    }

    return photos[number - 1];
  }

  function getCommandNumber(command = {}) {
    return (
      command.index ??
      command.number ??
      command.position ??
      null
    );
  }

  /* NUMBER PARSING */

  function parseNumberList(value) {
    const raw = Array.isArray(value)
      ? value
      : String(value ?? "")
          .toLowerCase()
          .replace(/\band\b/g, ",")
          .split(/[,\s]+/)
          .filter(Boolean);

    const numbers = raw.map(Number);

    if (
      !numbers.length ||
      numbers.some(number =>
        !Number.isInteger(number) ||
        number < 1
      )
    ) {
      throw new Error(
        "Invalid photo number list."
      );
    }

    return [...new Set(numbers)];
  }

  /* PHOTO SELECTION */

  function selectNumbers(numbers) {
    const photos = getVisiblePhotos();

    const selected = numbers.map(number => {
      const photo = photos[number - 1];

      if (!photo) {
        throw new Error(
          `Photo ${number} is unavailable.`
        );
      }

      return photo.id;
    });

    gallery.selectionMode = true;

    for (const id of selected) {
      gallery.selected.add(id);
    }

    gallery.render();

    status(
      `${selected.length} photos selected`
    );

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
      throw new Error(
        "Invalid photo selection range."
      );
    }

    return selectNumbers(
      Array.from(
        { length: last - first + 1 },
        (_, index) => first + index
      )
    );
  }

  function getSelectedPhotos() {
    return requireGallery()
      .getSelectedItems()
      .filter(item => item.type === "photo");
  }

  function requestPhotoDeletion(ids) {
    if (!ids.length) {
      throw new Error(
        "No photos selected."
      );
    }

    return requireGallery().requestDelete(ids);
  }

  /* SINGLE PHOTO CAPTURE */

  async function capturePhoto() {
    if (!camera) {
      throw new Error(
        "Camera unavailable."
      );
    }

    if (camera.recording) {
      throw new Error(
        "Stop video recording before taking a photo."
      );
    }

    if (typeof ensureCamera === "function") {
      await ensureCamera();
    }

    if (typeof camera.takePhoto !== "function") {
      throw new Error(
        "Photo capture unavailable."
      );
    }

    if (typeof saveCapture !== "function") {
      throw new Error(
        "Photo storage connection unavailable."
      );
    }

    const blob = await camera.takePhoto();

    if (!(blob instanceof Blob)) {
      throw new Error(
        "Camera did not return a valid photo."
      );
    }

    await saveCapture(blob, "photo");

    return blob;
  }

  /* BURST AND TIMED PHOTO CAPTURE */

  async function capturePhotos(command = {}) {
    if (
      !burst ||
      typeof burst.capture !== "function"
    ) {
      throw new Error(
        "Photo burst feature unavailable."
      );
    }

    if (camera?.recording) {
      throw new Error(
        "Stop video recording before taking burst photos."
      );
    }

    const count = Number(
      command.count ?? 5
    );

    const intervalSeconds = Number(
      command.interval ?? 0.5
    );

    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > MAX_BURST_COUNT
    ) {
      throw new Error(
        "Photo count must be between 1 and 10."
      );
    }

    if (
      !Number.isFinite(intervalSeconds) ||
      intervalSeconds < 0 ||
      intervalSeconds > MAX_BURST_INTERVAL
    ) {
      throw new Error(
        "Photo interval must be between 0 and 60 seconds."
      );
    }

    if (typeof ensureCamera === "function") {
      await ensureCamera();
    }

    /*
     * JSON interval is in seconds.
     * GoBurst.capture expects milliseconds.
     */

    const intervalMs = Math.round(
      intervalSeconds * 1000
    );

    return burst.capture(
      count,
      intervalMs
    );
  }

  /* STUDIO HANDOFF */

  async function editSelectedPhotos() {
    const photos = getSelectedPhotos();

    if (!photos.length) {
      throw new Error(
        "Select photos first."
      );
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

  /* ACTION HANDLERS */

  return {

    /* PHOTO CAPTURE */

    async takePhoto() {
      return capturePhoto();
    },

    async takePhotos(command = {}) {
      return capturePhotos(command);
    },

    /* SINGLE PHOTO SELECTION */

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

      status("Photo deselected");

      return true;
    },

    /* MULTIPLE PHOTO SELECTION */

    async selectPhotoNumbers(command = {}) {
      await ensurePhotos();

      const value =
        command.numbers ??
        command.indices ??
        command.indexes ??
        command.numberList ??
        command.number ??
        command.index;

      return selectNumbers(
        parseNumberList(value)
      );
    },

    /* PHOTO RANGE SELECTION */

    async selectPhotoRange(command = {}) {
      await ensurePhotos();

      return selectRange(
        command.start ??
          command.from ??
          command.first,

        command.end ??
          command.to ??
          command.last
      );
    },

    /* SELECT ALL PHOTOS */

    async selectAllPhotos() {
      await ensurePhotos();

      const photos = getVisiblePhotos();

      gallery.selectionMode = true;

      for (const photo of photos) {
        gallery.selected.add(photo.id);
      }

      gallery.render();

      status(
        `${photos.length} photos selected`
      );

      return photos;
    },

    /* CLEAR PHOTO SELECTION */

    async clearPhotoSelection() {
      await ensurePhotos();

      const ids = new Set(
        getVisiblePhotos().map(
          photo => photo.id
        )
      );

      for (const id of gallery.selected) {
        if (ids.has(id)) {
          gallery.selected.delete(id);
        }
      }

      gallery.render();

      status(
        "Photo selection cleared"
      );

      return true;
    },

    /* DELETE SINGLE PHOTO */

    async deletePhoto(command = {}) {
      await ensurePhotos();

      const photo = getPhotoByNumber(
        getCommandNumber(command)
      );

      return requestPhotoDeletion([
        photo.id
      ]);
    },

    /* DELETE SELECTED PHOTOS */

    async deleteSelectedPhotos() {
      await ensurePhotos();

      return requestPhotoDeletion(
        getSelectedPhotos().map(
          photo => photo.id
        )
      );
    },

    /* VIEW PHOTO */

    async viewPhoto(command = {}) {
      await ensurePhotos();

      const photo = getPhotoByNumber(
        getCommandNumber(command)
      );

      return gallery.openItem(
        photo.id
      );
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

      throw new Error(
        "Select a photo to edit."
      );
    },

    /* EDIT SELECTED PHOTOS */

    async editSelectedPhotos() {
      await ensurePhotos();

      return editSelectedPhotos();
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
      )(
        command.direction || "right"
      );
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
        Number
