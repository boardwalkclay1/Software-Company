/**
 * GO CAMERA - GALLERY ACTIONS
 * Go Time Software
 *
 * JSON-driven Gallery actions.
 * Uses existing Gallery, Storage and Organizer modules.
 *
 * No hardcoded spoken phrases.
 * No additional modules.
 */

import { goStorage } from "../storage.js";
import { GoOrganizer } from "../organizer.js";

export function createGalleryActions(context) {
  const {
    gallery,
    showGallery,
    refreshGallery,
    message
  } = context;

  let activeId = null;

  /* ACTIVE MEDIA */

  function getActiveId() {
    return activeId || [...gallery.selected][0] || null;
  }

  function setActiveId(id) {
    activeId = id;
  }

  function requireActiveId() {
    const id = getActiveId();

    if (!id) {
      throw new Error("Select or open a media file first.");
    }

    return id;
  }

  /* MEDIA HELPERS */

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

  /* SELECTION */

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

    if (activeId === id) {
      activeId = null;
    }

    gallery.render();
  }

  /* VIEWER */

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

  /* SHARED DELETE */

  function requestDeletion(ids) {
    if (!ids.length) {
      throw new Error("No media selected for deletion.");
    }

    return gallery.requestDelete(ids);
  }

  /* ACTION HANDLERS */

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
      const id = requireActiveId();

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
      await GoOrganizer.setFavorite(requireActiveId(), true);
      await refreshGallery();

      message("Added to favorites");
      return true;
    },

    async unfavoriteSelected() {
      await GoOrganizer.setFavorite(requireActiveId(), false);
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

      await GoOrganizer.favoriteMany(ids, enabled);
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

      return requestDeletion([requireActiveId()]);
    },

    async confirmPendingAction() {
      return gallery.confirmPendingDelete();
    },

    async cancelPendingAction() {
      return gallery.cancelPendingDelete();
    },

    async showMediaDetails() {
      const item = await goStorage.get(requireActiveId());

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
