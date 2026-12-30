/**
 * GO TIME STUDIO - PHOTO ACTIONS
 * Go Time Software
 *
 * JSON-driven photo editing and Gallery actions.
 *
 * Supports:
 * - Photo selection by number
 * - Multiple photo selection
 * - Photo number ranges
 * - Photo deletion confirmation
 * - Up to 4 photos per editing session
 * - Crop and rotation
 * - Brightness, contrast, saturation
 * - Reset adjustments
 *
 * No hardcoded spoken phrases.
 */

const MAX_EDIT_PHOTOS = 4;
const MAX_SELECTION_RANGE = 1000;

export function createPhotoActions({
  editor,
  gallery,
  crop,
  rotate,
  adjustments,
  onStatus = null
} = {}) {
  /* STATUS */

  function status(text) {
    if (typeof onStatus === "function") {
      onStatus(text);
    }

    gallery?.setStatus?.(text);
  }

  /* VALIDATION */

  function requirePhoto() {
    if (!editor || editor.getMediaType() !== "photo") {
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

  /* PHOTO NUMBERING */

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

  function parseNumberList(value) {
    if (Array.isArray(value)) {
      return value.map(Number);
    }

    const text = String(value || "")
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

  function selectNumbers(numbers) {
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

    for (let number = first; number <= last; number++) {
      numbers.push(number);
    }

    return selectNumbers(numbers);
  }

  /* GALLERY PHOTO ACTIONS */

  function selectPhoto(command = {}) {
    return selectNumbers([Number(command.index)]);
  }

  function deselectPhoto(command = {}) {
    const photo = getPhotoByNumber(command.index);

    gallery.selected.delete(photo.id);
    gallery.render();

    status(`Photo ${command.index} deselected`);

    return true;
  }

  function selectAllPhotos() {
    const photos = getVisiblePhotos();

    gallery.selectionMode = true;

    for (const photo of photos) {
      gallery.selected.add(photo.id);
    }

    gallery.render();
    status(`${photos.length} photos selected`);

    return photos;
  }

  function clearPhotoSelection() {
    const photos = getVisiblePhotos();
    const ids = new Set(photos.map(photo => photo.id));

    for (const id of gallery.selected) {
      if (ids.has(id)) {
        gallery.selected.delete(id);
      }
    }

    gallery.render();
    status("Photo selection cleared");

    return true;
  }

  function getSelectedPhotos() {
    return gallery.getSelectedItems().filter(
      item => item.type === "photo"
    );
  }

  function requestPhotoDeletion(ids) {
    if (!ids.length) {
      throw new Error("No photos selected.");
    }

    return gallery.requestDelete(ids);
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
        "Multi-photo Studio handoff is not connected yet."
      );
    }

    return gallery.editItems(
      photos.map(photo => photo.id)
    );
  }

  /* ACTION HANDLERS */

  return {
    /* GALLERY SELECTION */

    selectPhoto,

    deselectPhoto,

    selectPhotoNumbers: command =>
      selectNumbers(
        parseNumberList(command.numbers)
      ),

    selectPhotoRange: command =>
      selectRange(
        command.start,
        command.end
      ),

    selectAllPhotos,

    clearPhotoSelection,

    /* GALLERY DELETION */

    deletePhoto: command => {
      const photo = getPhotoByNumber(command.index);

      return requestPhotoDeletion([
        photo.id
      ]);
    },

    deleteSelectedPhotos: () =>
      requestPhotoDeletion(
        getSelectedPhotos().map(photo => photo.id)
      ),

    /* GALLERY VIEWING */

    viewPhoto: command => {
      const photo = getPhotoByNumber(command.index);

      return gallery.openItem(photo.id);
    },

    showPhotosByDate: () =>
      requireGallery().showPhotosByDate(),

    showPhotosGrid: () => {
      gallery.setFilter("photo");
      return gallery.setViewMode("grid");
    },

    /* STUDIO */

    openPhotoEditor: () => {
      const photos = getSelectedPhotos();

      if (photos.length) {
        return editSelectedPhotos();
      }

      const currentId = gallery?.viewerItemId;

      if (currentId) {
        return gallery.editItem(currentId);
      }

      throw new Error("Select a photo to edit.");
    },

    editSelectedPhotos,

    /* PHOTO EDITING */

    cropPhoto: command => {
      requirePhoto();

      return requireMethod(
        crop,
        "activate"
      )(command);
    },

    rotatePhoto: command => {
      requirePhoto();

      return requireMethod(
        rotate,
        "rotate"
      )(command?.direction || "right");
    },

    setBrightness: command => {
      requirePhoto();

      return editor.setAdjustment(
        "brightness",
        Number(command.value)
      );
    },

    setContrast: command => {
      requirePhoto();

      return editor.setAdjustment(
        "contrast",
        Number(command.value)
      );
    },

    setSaturation: command => {
      requirePhoto();

      return editor.setAdjustment(
        "saturation",
        Number(command.value)
      );
    },

    resetAdjustments: () => {
      requirePhoto();

      return editor.resetAdjustments();
    }
  };
}
