/**
 * GO CAMERA - GALLERY ACTIONS
 * Go Time Software
 *
 * JSON-driven Gallery actions.
 *
 * Supports:
 * - Gallery navigation
 * - Photo selection
 * - Multiple selections
 * - Favorites
 * - Photo viewing
 * - Photo deletion
 * - Media details
 *
 * No hardcoded spoken phrases.
 * No new modules.
 */

import { goStorage } from "../storage.js";
import { GoOrganizer } from "../organizer.js";

export function createGalleryActions(context) {
  const {
    gallery,
    showGallery,
    getSelectedMediaId,
    setSelectedMediaId,
    refreshGallery,
    message
  } = context;

  const selectedIds = new Set();

  let activeId = null;

  /* SELECTION HELPERS */

  function getActiveId() {
    if (typeof getSelectedMediaId === "function") {
      return getSelectedMediaId() || activeId;
    }

    return activeId;
  }

  function setActiveId(id) {
    activeId = id;

    if (typeof setSelectedMediaId === "function") {
      setSelectedMediaId(id);
    }
  }

  function selectedId() {
    const id = getActiveId();

    if (!id) {
      throw new Error("Select a photo or video first.");
    }

    return id;
  }

  function getItems() {
    return Array.isArray(gallery.items)
      ? gallery.items
      : [];
  }

  async function ensureItems() {
    if (!getItems().length) {
      await refreshGallery();
    }

    return getItems();
  }

  function photoItems(items) {
    return items.filter(item => item.type === "photo");
  }

  function resolvePhoto(items, index) {
    const photos = photoItems(items);
    const number = Number(index);

    if (
      !Number.isInteger(number) ||
      number < 1 ||
      number > photos.length
    ) {
      throw new Error("Photo number is out of range.");
    }

    return photos[number - 1];
  }

  function selectedPhotoIds(items) {
    const photos = new Set(
      photoItems(items).map(item => item.id)
    );

    return [...selectedIds].filter(id => photos.has(id));
  }

  /* GALLERY SELECTION VISUALS */

  function updateSelectionVisuals() {
    document.querySelectorAll("[data-media-id]").forEach(element => {
      const id = element.dataset.mediaId;

      element.classList.toggle(
        "selected",
        selectedIds.has(id)
      );

      element.classList.toggle(
        "pending-delete",
        false
      );
    });
  }

  function clearSelection() {
    selectedIds.clear();
    setActiveId(null);
    updateSelectionVisuals();
  }

  /* MEDIA VIEWER */

  async function openItem(item) {
    document.querySelector(".go-media-viewer")
      ?.querySelector("button")?.click();

    setActiveId(item.id);

    await gallery.openItem(item.id);

    return item;
  }

  /* MEDIA NAVIGATION */

  async function navigate(direction, photosOnly = false) {
    const items = await ensureItems();

    const list = photosOnly
      ? photoItems(items)
      : items;

    if (!list.length) {
      throw new Error(
        photosOnly ? "No photos found." : "Gallery is empty."
      );
    }

    const current = list.findIndex(
      item => item.id === getActiveId()
    );

    const next = current < 0
      ? 0
      : (current + direction + list.length) % list.length;

    return openItem(list[next]);
  }

  /* DELETE HELPERS */

  async function confirmAndDelete(ids, label) {
    if (!ids.length) {
      throw new Error("No media selected for deletion.");
    }

    /*
     * Mark pending deletion red before confirmation.
     */

    document.querySelectorAll("[data-media-id]").forEach(element => {
      if (ids.includes(element.dataset.mediaId)) {
        element.classList.add("pending-delete");
      }
    });

    const confirmed = window.confirm(
      `Permanently delete ${ids.length} ${label}?`
    );

    if (!confirmed) {
      updateSelectionVisuals();
      return false;
    }

    for (const id of ids) {
      await goStorage.delete(id);
      selectedIds.delete(id);
    }

    document.querySelector(".go-media-viewer")
      ?.querySelector("button")?.click();

    if (ids.includes(getActiveId())) {
      setActiveId(null);
    }

    await refreshGallery();
    updateSelectionVisuals();

    message(
      ids.length === 1
        ? "Media deleted"
        : `${ids.length} files deleted`
    );

    return true;
  }

  /* REGISTER ACTIONS */

  return {
    async openGallery(command = {}) {
      await showGallery(true, command.filter || "all");
    },

    async nextMedia() {
      return navigate(1);
    },

    async previousMedia() {
      return navigate(-1);
    },

    async nextPhoto() {
      return navigate(1, true);
    },

    async previousPhoto() {
      return navigate(-1, true);
    },

    async viewPhoto(command = {}) {
      const items = await ensureItems();
      const item = resolvePhoto(items, command.index);

      return openItem(item);
    },

    async selectPhoto(command = {}) {
      const items = await ensureItems();
      const item = resolvePhoto(items, command.index);

      selectedIds.add(item.id);
      setActiveId(item.id);

      updateSelectionVisuals();

      message(`Photo ${command.index} selected`);
      return item;
    },

    async deselectPhoto(command = {}) {
      const items = await ensureItems();
      const item = resolvePhoto(items, command.index);

      selectedIds.delete(item.id);

      if (getActiveId() === item.id) {
        setActiveId(null);
      }

      updateSelectionVisuals();

      message(`Photo ${command.index} deselected`);
      return item;
    },

    async selectAllPhotos() {
      const items = await ensureItems();
      const photos = photoItems(items);

      for (const item of photos) {
        selectedIds.add(item.id);
      }

      updateSelectionVisuals();

      message(`${photos.length} photos selected`);
      return photos;
    },

    async clearPhotoSelection() {
      clearSelection();
      message("Photo selection cleared");
      return true;
    },

    async deletePhoto(command = {}) {
      const items = await ensureItems();
      const item = resolvePhoto(items, command.index);

      return confirmAndDelete([item.id], "photo");
    },

    async deleteSelectedPhotos() {
      const items = await ensureItems();
      const ids = selectedPhotoIds(items);

      return confirmAndDelete(ids, "photos");
    },

    async favoriteSelected() {
      await GoOrganizer.setFavorite(selectedId(), true);
      await refreshGallery();
      message("Added to favorites");
    },

    async unfavoriteSelected() {
      await GoOrganizer.setFavorite(selectedId(), false);
      await refreshGallery();
      message("Removed from favorites");
    },

    async deleteSelected() {
      return confirmAndDelete(
        [selectedId()],
        "media file"
      );
    },

    async showMediaDetails() {
      const item = await goStorage.get(selectedId());

      if (!item) {
        throw new Error("Media not found.");
      }

      message(
        `${item.name}, ${item.category}, ${item.createdAt}`
      );

      return item;
    }
  };
}
