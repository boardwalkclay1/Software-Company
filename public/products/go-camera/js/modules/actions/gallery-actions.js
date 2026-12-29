/**
 * GO CAMERA - GALLERY ACTIONS
 * Go Time Software
 *
 * JSON-driven Gallery action handlers.
 *
 * Uses existing GoGallery and Storage modules.
 * No hardcoded spoken phrases.
 * No additional modules.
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
    const photoIds = new Set(
      photoItems(items).map(item => item.id)
    );

    return [...gallery.selected].filter(id =>
      photoIds.has(id)
    );
  }

  function getSelectedIds() {
    return [...gallery.selected];
  }

  function selectId(id) {
    if (!gallery.selectionMode) {
      gallery.toggleSelectionMode();
    }

    gallery.selected.add(id);
    setActiveId(id);
    gallery.render();
  }

  function deselectId(id) {
    gallery.selected.delete(id);

    if (getActiveId() === id) {
      setActiveId(null);
    }

    gallery.render();
  }

  /* MEDIA VIEWER */

  async function openItem(item) {
    gallery.closeViewer();

    setActiveId(item.id);

    await gallery.openItem(item.id);

    return item;
  }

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

  function requestDeletion(ids) {
    if (!ids.length) {
      throw new Error("No media selected for deletion.");
    }

    /*
     * GoGallery manages:
     * - Pending deletion
     * - Red highlighting
     * - Yes/No buttons
     * - Confirmation timeout
     * - Actual deletion
     */

    return gallery.requestDelete(ids);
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

    async openSelectedMedia() {
      const items = await ensureItems();

      const id = getActiveId() || getSelectedIds()[0];

      if (!id) {
        throw new Error("Select a media file first.");
      }

      const item = items.find(entry => entry.id === id);

      if (!item) {
        throw new Error("Selected media was not found.");
      }

      return openItem(item);
    },

    async closeMediaViewer() {
      gallery.closeViewer();
      setActiveId(null);
      return true;
    },

    async selectPhoto(command = {}) {
      const items = await ensureItems();
      const item = resolvePhoto(items, command.index);

      selectId(item.id);

      message(`Photo ${command.index} selected`);
      return item;
    },

    async deselectPhoto(command = {}) {
      const items = await ensureItems();
      const item = resolvePhoto(items, command.index);

      deselectId(item.id);

      message(`Photo ${command.index} deselected`);
      return item;
    },

    async selectAllPhotos() {
      const items = await ensureItems();
      const photos = photoItems(items);

      if (!gallery.selectionMode) {
        gallery.toggleSelectionMode();
      }

      for (const item of photos) {
        gallery.selected.add(item.id);
      }

      gallery.render();

      message(`${photos.length} photos selected`);
      return photos;
    },

    async clearPhotoSelection() {
      gallery.clearSelection();
      setActiveId(null);

      message("Photo selection cleared");
      return true;
    },

    async deletePhoto(command = {}) {
      const items = await ensureItems();
      const item = resolvePhoto(items, command.index);

      return requestDeletion([item.id]);
    },

    async deleteSelectedPhotos() {
      const items = await ensureItems();
      const ids = selectedPhotoIds(items);

      return requestDeletion(ids);
    },

    async favoriteSelected() {
      await GoOrganizer.setFavorite(selectedId(), true);
      await refreshGallery();

      message("Added to favorites");
      return true;
    },

    async unfavoriteSelected() {
      await GoOrganizer.setFavorite(selectedId(), false);
      await refreshGallery();

      message("Removed from favorites");
      return true;
    },

    async favoriteSelectedMedia(command = {}) {
      const ids = getSelectedIds();

      if (!ids.length) {
        throw new Error("Select media first.");
      }

      const enabled = command.enabledValue !== false;

      for (const id of ids) {
        await GoOrganizer.setFavorite(id, enabled);
      }

      await refreshGallery();

      message(
        enabled
          ? `${ids.length} items added to favorites`
          : `${ids.length} items removed from favorites`
      );

      return true;
    },

    async downloadSelectedMedia() {
      return gallery.downloadSelected();
    },

    async shareSelectedMedia() {
      return gallery.shareSelected();
    },

    async deleteSelected() {
      const ids = getSelectedIds();

      if (ids.length) {
        return requestDeletion(ids);
      }

      return requestDeletion([selectedId()]);
    },

    async confirmPendingAction() {
      return gallery.confirmPendingDelete();
    },

    async cancelPendingAction() {
      return gallery.cancelPendingDelete();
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
