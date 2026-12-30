/**
 * GO CAMERA - GALLERY ACTIONS
 * Go Time Software
 *
 * JSON-driven Gallery actions.
 *
 * Supports:
 * - Photo and video selection
 * - Numbered media navigation
 * - Grid and date views
 * - Gallery scrolling
 * - Category filtering
 * - Studio editing
 * - Favorites
 * - Downloads and sharing
 * - Confirmed deletion
 *
 * No hardcoded spoken phrases.
 */

import { goStorage } from "../storage.js";
import { GoOrganizer } from "../organizer.js";

export function createGalleryActions(context = {}) {
  const {
    gallery,
    showGallery,
    refreshGallery,
    message
  } = context;

  let activeId = null;

  /* HELPERS */

  function requireGallery() {
    if (!gallery) {
      throw new Error("Gallery unavailable.");
    }

    return gallery;
  }

  function notify(text) {
    if (typeof message === "function") {
      message(text);
    }

    gallery?.setStatus?.(text);
  }

  function getActiveId() {
    return (
      gallery?.viewerItemId ||
      activeId ||
      [...(gallery?.selected || [])][0] ||
      null
    );
  }

  function setActiveId(id) {
    activeId = id;
  }

  function requireActiveId() {
    const id = getActiveId();

    if (!id) {
      throw new Error(
        "Select or open a media file first."
      );
    }

    return id;
  }

  async function ensureItems() {
    requireGallery();

    if (!Array.isArray(gallery.items) ||
        !gallery.items.length) {
      await refreshGallery();
    }

    return gallery.items;
  }

  function getVisibleItems(type = null) {
    return requireGallery().getVisibleItems(type);
  }

  function resolveByNumber(number, type = null) {
    const index = Number(number) - 1;
    const items = getVisibleItems(type);

    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= items.length
    ) {
      throw new Error(
        `${type || "Media"} number is out of range.`
      );
    }

    return items[index];
  }

  function getCommandNumber(command = {}) {
    return (
      command.index ??
      command.number ??
      command.position ??
      null
    );
  }

  function getSelectedIds(type = null) {
    const selected = gallery.getSelectedItems();

    return selected
      .filter(item => !type || item.type === type)
      .map(item => item.id);
  }

  function selectItem(item) {
    requireGallery();

    gallery.selected.add(item.id);
    gallery.selectionMode = true;

    setActiveId(item.id);
    gallery.render();

    notify(`${item.type} selected`);
    return item;
  }

  function deselectItem(item) {
    gallery.selected.delete(item.id);

    if (activeId === item.id) {
      activeId = null;
    }

    gallery.render();
    return item;
  }

  async function openItem(item) {
    await gallery.openItem(item.id);
    setActiveId(item.id);
    return item;
  }

  async function navigate(direction, type = null) {
    await ensureItems();

    const items = getVisibleItems(type);

    if (!items.length) {
      throw new Error(
        "No matching Gallery media found."
      );
    }

    const currentIndex = items.findIndex(
      item => item.id === getActiveId()
    );

    const nextIndex =
      currentIndex < 0
        ? 0
        : (
            currentIndex +
            direction +
            items.length
          ) % items.length;

    return openItem(items[nextIndex]);
  }

  function requestDeletion(ids) {
    if (!ids.length) {
      throw new Error(
        "No media selected for deletion."
      );
    }

    return gallery.requestDelete(ids);
  }

  async function openGalleryView(
    filter = "all",
    viewMode = "grid"
  ) {
    await showGallery(true, filter);
    gallery.setViewMode(viewMode);
    return true;
  }

  /* ACTION HANDLERS */

  return {
    /* GALLERY OPENING */

    async openGallery(command = {}) {
      await showGallery(
        true,
        command.filter || "all"
      );

      return true;
    },

    async showAllMediaGrid() {
      await openGalleryView("all", "grid");
      gallery.setCategoryFilter("all");
      return true;
    },

    async showGalleryByDate() {
      return openGalleryView("all", "date");
    },

    async showPhotosByDate() {
      return openGalleryView("photo", "date");
    },

    async showVideosByDate() {
      return openGalleryView("video", "date");
    },

    async showPhotosGrid() {
      return openGalleryView("photo", "grid");
    },

    async showVideosGrid() {
      return openGalleryView("video", "grid");
    },

    /* SCROLLING */

    async scrollGallery(command = {}) {
      return gallery.scrollGallery(
        command.direction || "down",
        Number(command.amount) || 0.75
      );
    },

    async scrollGalleryUp() {
      return gallery.scrollGallery("up");
    },

    async scrollGalleryDown() {
      return gallery.scrollGallery("down");
    },

    /* MEDIA NAVIGATION */

    async nextMedia() {
      return navigate(1);
    },

    async previousMedia() {
      return navigate(-1);
    },

    async nextPhoto() {
      return navigate(1, "photo");
    },

    async previousPhoto() {
      return navigate(-1, "photo");
    },

    async nextVideo() {
      return navigate(1, "video");
    },

    async previousVideo() {
      return navigate(-1, "video");
    },

    /* OPEN NUMBERED MEDIA */

    async viewPhoto(command = {}) {
      await ensureItems();

      return openItem(
        resolveByNumber(
          getCommandNumber(command),
          "photo"
        )
      );
    },

    async viewVideo(command = {}) {
      await ensureItems();

      return openItem(
        resolveByNumber(
          getCommandNumber(command),
          "video"
        )
      );
    },

    async openMediaByNumber(command = {}) {
      await ensureItems();

      return openItem(
        resolveByNumber(
          getCommandNumber(command),
          command.type || null
        )
      );
    },

    async openSelectedMedia() {
      await ensureItems();

      const id = requireActiveId();
      const item = gallery.items.find(
        entry => entry.id === id
      );

      if (!item) {
        throw new Error(
          "Selected media not found."
        );
      }

      return openItem(item);
    },

    async closeMediaViewer() {
      gallery.closeViewer();
      setActiveId(null);
      return true;
    },

    /* SELECT PHOTO */

    async selectPhoto(command = {}) {
      await ensureItems();

      return selectItem(
        resolveByNumber(
          getCommandNumber(command),
          "photo"
        )
      );
    },

    async deselectPhoto(command = {}) {
      await ensureItems();

      return deselectItem(
        resolveByNumber(
          getCommandNumber(command),
          "photo"
        )
      );
    },

    /* SELECT VIDEO */

    async selectVideo(command = {}) {
      await ensureItems();

      return selectItem(
        resolveByNumber(
          getCommandNumber(command),
          "video"
        )
      );
    },

    async deselectVideo(command = {}) {
      await ensureItems();

      return deselectItem(
        resolveByNumber(
          getCommandNumber(command),
          "video"
        )
      );
    },

    /* SELECT ANY MEDIA */

    async selectMedia(command = {}) {
      await ensureItems();

      return selectItem(
        resolveByNumber(
          getCommandNumber(command),
          command.type || null
        )
      );
    },

    async selectAllPhotos() {
      await ensureItems();

      const items = getVisibleItems("photo");

      gallery.selectionMode = true;

      for (const item of items) {
        gallery.selected.add(item.id);
      }

      gallery.render();

      notify(`${items.length} photos selected`);
      return items;
    },

    async selectAllVideos() {
      await ensureItems();

      const items = getVisibleItems("video");

      gallery.selectionMode = true;

      for (const item of items) {
        gallery.selected.add(item.id);
      }

      gallery.render();

      notify(`${items.length} videos selected`);
      return items;
    },

    async selectAllMedia() {
      await ensureItems();
      return gallery.selectAll();
    },

    async clearPhotoSelection() {
      gallery.clearSelection();
      setActiveId(null);
      notify("Photo selection cleared");
      return true;
    },

    async clearMediaSelection() {
      gallery.clearSelection();
      setActiveId(null);
      notify("Selection cleared");
      return true;
    },

    /* DELETION */

    async deletePhoto(command = {}) {
      await ensureItems();

      const item = resolveByNumber(
        getCommandNumber(command),
        "photo"
      );

      return requestDeletion([item.id]);
    },

    async deleteVideo(command = {}) {
      await ensureItems();

      const item = resolveByNumber(
        getCommandNumber(command),
        "video"
      );

      return requestDeletion([item.id]);
    },

    async deleteSelectedPhotos() {
      return requestDeletion(
        getSelectedIds("photo")
      );
    },

    async deleteSelectedVideos() {
      return requestDeletion(
        getSelectedIds("video")
      );
    },

    async deleteSelected() {
      const ids = getSelectedIds();

      if (ids.length) {
        return requestDeletion(ids);
      }

      return requestDeletion([
        requireActiveId()
      ]);
    },

    async confirmPendingAction() {
      return gallery.confirmPendingDelete();
    },

    async cancelPendingAction() {
      return gallery.cancelPendingDelete();
    },

    /* STUDIO */

    async editSelectedMedia() {
      await ensureItems();

      const id = requireActiveId();
      return gallery.editItem(id);
    },

    async editPhoto(command = {}) {
      await ensureItems();

      const number = getCommandNumber(command);

      if (number !== null) {
        const item = resolveByNumber(
          number,
          "photo"
        );

        return gallery.editItem(item.id);
      }

      return gallery.editItem(
        requireActiveId()
      );
    },

    async editVideo(command = {}) {
      await ensureItems();

      const number = getCommandNumber(command);

      if (number !== null) {
        const item = resolveByNumber(
          number,
          "video"
        );

        return gallery.editItem(item.id);
      }

      return gallery.editItem(
        requireActiveId()
      );
    },

    /* CATEGORY FILTERING */

    async showGalleryCategory(command = {}) {
      const category = String(
        command.category ||
        command.name ||
        ""
      ).trim();

      if (!category) {
        throw new Error(
          "Category name required."
        );
      }

      await showGallery(true);
      gallery.setCategoryFilter(category);

      return true;
    },

    /* FAVORITES */

    async favoriteSelected() {
      await GoOrganizer.setFavorite(
        requireActiveId(),
        true
      );

      await refreshGallery();

      notify("Added to favorites");
      return true;
    },

    async unfavoriteSelected() {
      await GoOrganizer.setFavorite(
        requireActiveId(),
        false
      );

      await refreshGallery();

      notify("Removed from favorites");
      return true;
    },

    async favoriteSelectedMedia(command = {}) {
      const ids = getSelectedIds();

      if (!ids.length) {
        throw new Error(
          "Select media first."
        );
      }

      const enabled =
        command.enabledValue !== false;

      await GoOrganizer.favoriteMany(
        ids,
        enabled
      );

      await refreshGallery();

      notify(
        enabled
          ? `${ids.length} items added to favorites`
          : `${ids.length} items removed from favorites`
      );

      return true;
    },

    /* DOWNLOAD AND SHARING */

    async downloadSelectedMedia() {
      return gallery.downloadSelected();
    },

    async shareSelectedMedia() {
      return gallery.shareSelected();
    },

    /* MEDIA DETAILS */

    async showMediaDetails() {
      const item = await goStorage.get(
        requireActiveId()
      );

      if (!item) {
        throw
