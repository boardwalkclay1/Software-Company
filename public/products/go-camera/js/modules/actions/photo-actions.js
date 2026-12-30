/**
 * GO CAMERA - PHOTO ACTIONS
 * Go Time Software
 *
 * JSON-driven photo capture, selection,
 * deletion, Gallery views and Studio handoff.
 *
 * Optional Studio editing:
 * crop, rotation and adjustments.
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

  function requirePhoto() {
    if (
      !editor ||
      typeof editor.getMediaType !== "function" ||
      editor.getMediaType() !== "photo"
    ) {
      throw new Error("Open a photo first.");
    }
  }

  function requireGallery() {
    if (!gallery) {
      throw new Error("Gallery unavailable.");
    }

    return gallery;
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

  /* PHOTO CAPTURE */

  async function capturePhoto() {
    if (!camera) {
      throw new Error("Camera unavailable.");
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
        "Photo capture is unavailable."
      );
    }

    if (typeof saveCapture !== "function") {
      throw new Error(
        "Photo storage connection is unavailable."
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
      throw new Error("Photo number is out of range.");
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
    if (Array.isArray(value)) {
      const numbers = value.map(Number);

      if (
        !numbers.length ||
        numbers.some(number =>
          !Number.isInteger(number) ||
          number < 1
        )
      ) {
        throw new Error("Invalid photo number list.");
      }

      return [...new Set(numbers)];
    }

    const text = String(value ?? "")
      .toLowerCase()
      .replace(/\band\b/g, ",")
      .replace(/\s+/g, " ")
      .trim();

    const numbers = text
      .split(/[,\s]+/)
      .filter(Boolean)
      .map(Number);

    if (
      !numbers.length ||
      numbers.some(number =>
        !Number.isInteger(number) ||
        number < 1
      )
    ) {
      throw new Error("Invalid photo number list.");
    }

    return [...new Set(numbers)];
  }

  /* PHOTO SELECTION */

  function selectNumbers(numbers) {
    requireGallery();

    const photos = getVisiblePhotos();
    const selected = [];

    for (const number of numbers) {
      const photo = photos[number - 1];

      if (!photo) {
        throw new Error(
          `Photo ${number} is unavailable.`
        );
      }

      selected.push(photo.id);
    }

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

    const numbers = [];

    for (
      let number = first;
      number <= last;
      number++
    ) {
      numbers.push(number);
    }

    return selectNumbers(numbers);
  }

  function getSelectedPhotos() {
    return requireGallery()
      .getSelectedItems()
      .filter(item => item.type === "photo");
  }

  function requestPhotoDeletion(ids) {
    if (!ids.length) {
      throw new Error("No photos selected.");
    }

    return requireGallery().requestDelete(ids);
  }

  /* STUDIO HANDOFF */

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

    if (typeof gallery.editItems !== "function") {
      throw new Error(
        "Multi-photo Studio handoff is unavailable."
      );
    }

    return gallery.editItems(
      photos.map(photo => photo.id)
    );
  }

  /* ACTION HANDLERS */

  return {

    /* PHOTO CAPTURE */

    async takePhoto() {
      return capturePhoto();
    },

    /* SINGLE PHOTO SELECTION */

    async selectPhoto(command = {}) {
      await ensurePhotos();

      const number = getCommandNumber(command);

      return selectNumbers([Number(number)]);
    },

    async deselectPhoto(command = {}) {
      await ensurePhotos();

      const number = getCommandNumber(command);
      const photo = getPhotoByNumber(number);

      gallery.selected.delete(photo.id);
      gallery.render();

      status(`Photo ${number} deselected`);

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

    /* SELECT ALL PHOTOS */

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

    /* CLEAR PHOTO SELECTION */

    async clearPhotoSelection() {
      await ensurePhotos();

      const photos = getVisiblePhotos();
      const ids = new Set(
        photos.map(photo => photo.id)
      );

      for (const id of gallery.selected) {
        if (ids.has(id)) {
          gallery.selected.delete(id);
        }
      }

      gallery.render();

      status("Photo selection cleared");

      return true;
    },

    /* DELETE SINGLE PHOTO */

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

      return requestPhotoDeletion(
        getSelectedPhotos().map(photo => photo.id)
      );
    },

    /* VIEW PHOTO */

    async viewPhoto(command = {}) {
      await ensurePhotos();

      const photo = getPhotoByNumber(
        getCommandNumber(command)
      );

      return gallery.openItem(photo.id);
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

      const photos = getSelectedPhotos();

      if (photos.length) {
        return editSelectedPhotos();
      }

      const currentId = gallery.viewerItemId;

      if (currentId != null) {
        const item = gallery.items.find(
          entry => entry.id === currentId
        );

        if (item?.type === "photo") {
          return gallery.editItem(currentId);
        }
      }

      throw new Error("Select a photo to edit.");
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

    setSaturation(command =
