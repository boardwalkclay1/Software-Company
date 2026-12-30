/**
 * GO CAMERA - GALLERY ACTIONS
 * Go Time Software
 *
 * JSON-driven Gallery actions.
 *
 * Supports:
 * - Photo and video selection
 * - Individual, multiple and range selection
 * - Gallery navigation and date views
 * - Confirmed deletion
 * - Favorites, downloads and sharing
 * - Go Time Studio handoff
 *
 * Uses the existing GoMediaManager for
 * selection, deletion and Studio operations.
 *
 * No hardcoded spoken phrases.
 */

import { goStorage } from "../storage.js";
import { GoOrganizer } from "../organizer.js";
import { GoMediaManager } from "../media-manager.js";

export function createGalleryActions(context = {}) {
  const {
    gallery,
    showGallery,
    refreshGallery,
    message
  } = context;

  const mediaManager = gallery
    ? new GoMediaManager(gallery)
    : null;

  let activeId = null;

  /* UTILITIES */

  function requireGallery() {
    if (!gallery) {
      throw new Error("Gallery unavailable.");
    }

    return gallery;
  }

  function requireManager() {
    if (!mediaManager) {
      throw new Error("Media Manager unavailable.");
    }

    return mediaManager;
  }

  function notify(text) {
    if (typeof message === "function") {
      message(text);
    }

    gallery?.setStatus?.(text);
  }

  function getActiveId() {
    if (gallery?.viewerItemId != null) {
      return gallery.viewerItemId;
    }

    if (gallery?.selected?.size) {
      return gallery.selected.values().next().value;
    }

    return activeId;
  }

  function setActiveId(id) {
    activeId = id;
  }

  function requireActiveId() {
    const id = getActiveId();

    if (id == null) {
      throw new Error(
        "Select or open a media file first."
      );
    }

    return id;
  }

  async function ensureItems() {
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

    return gallery.items;
  }

  function getVisibleItems(type = null) {
    return requireGallery().getVisibleItems(type);
  }

  function getCommandNumber(command = {}) {
    return (
      command.index ??
      command.number ??
      command.position ??
      null
    );
  }

  function getCommandNumbers(command = {}) {
    return (
      command.numbers ??
      command.indices ??
      command.indexes ??
      command.numberList ??
      getCommandNumber(command)
    );
  }

  function getRangeStart(command = {}) {
    return (
      command.start ??
      command.from ??
      command.first ??
      null
    );
  }

  function getRangeEnd(command = {}) {
    return (
      command.end ??
      command.to ??
      command.last ??
      null
    );
  }

  function getSelectedItems(type = null) {
    return requireGallery()
      .getSelectedItems()
      .filter(item =>
        !type || item.type === type
      );
  }

  function getSelectedIds(type = null) {
    return getSelectedItems(type).map(
      item => item.id
    );
  }

  function resolveByNumber(number, type = null) {
    const parsed = requireManager().parseNumber(number);
    const items = getVisibleItems(type);

    if (
      parsed == null ||
      !Number.isInteger(parsed) ||
      parsed < 1 ||
      parsed > items.length
    ) {
      throw new Error(
        `${type || "Media"} number is out of range.`
      );
    }

    return items[parsed - 1];
  }

  async function openItem(item) {
    await requireGallery().openItem(item.id);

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

    const nextIndex = currentIndex < 0
      ? 0
      : (
          currentIndex +
          direction +
          items.length
        ) % items.length;

    return openItem(items[nextIndex]);
  }

  async function openGalleryView(
    filter = "all",
    viewMode = "grid"
  ) {
    if (typeof showGallery !== "function") {
      throw new Error(
        "Gallery navigation unavailable."
      );
    }

    await showGallery(true, filter);

    gallery.setViewMode(viewMode);

    return true;
  }

  /* SELECTION HELPERS */

  async function selectSingle(command, type = null) {
    await ensureItems();

    const number = getCommandNumber(command);

    const ids = await requireManager().selectNumbers(
      [number],
      type
    );

    if (ids.length) {
      setActiveId(ids[0]);
      notify(`${type || "Media"} selected`);
    }

    return ids;
  }

  async function selectMultiple(command, type = null) {
    await ensureItems();

    const numbers = getCommandNumbers(command);

    if (numbers == null) {
      throw new Error(
        "Media numbers are required."
      );
    }

    const ids = await requireManager().selectNumbers(
      numbers,
      type
    );

    if (ids.length) {
      setActiveId(ids[ids.length - 1]);
    }

    notify(
      `${ids.length} ${type || "media"} item(s) selected`
    );

    return ids;
  }

  async function selectRange(command, type = null) {
    await ensureItems();

    const start = getRangeStart(command);
    const end = getRangeEnd(command);

    if (start == null || end == null) {
      throw new Error(
        "Selection range requires start and end."
      );
    }

    const ids = await requireManager().selectRange(
      start,
      end,
      type
    );

    if (ids.length) {
      setActiveId(ids[ids.length - 1]);
    }

    notify(
      `${ids.length} ${type || "media"} item(s) selected`
    );

    return ids;
  }

  async function deselectSingle(command, type = null) {
    await ensureItems();

    const item = resolveByNumber(
      getCommandNumber(command),
      type
    );

    gallery.selected.delete(item.id);

    if (activeId === item.id) {
      activeId = null;
    }

    gallery.render();

    notify(`${type || "Media"} deselected`);

    return true;
  }

  async function selectAll(type = null) {
    await ensureItems();

    const ids = await requireManager().selectAll(type);

    notify(
      `${ids.length} ${type || "media"} item(s) selected`
    );

    return ids;
  }

  function clearSelection() {
    requireManager().clearSelection();

    setActiveId(null);

    notify("Selection cleared");

    return true;
  }

  /* DELETION HELPERS */

  async function requestDeletion(ids) {
    await ensureItems();

    const uniqueIds = [
      ...new Set(
        ids.filter(id => id != null)
      )
    ];

    if (!uniqueIds.length) {
      throw new Error(
        "No media selected for deletion."
      );
    }

    const requested = requireGallery().requestDelete(
      uniqueIds
    );

    if (requested) {
      notify(
        uniqueIds.length === 1
          ? "Confirm deletion of this file."
          : `Confirm deletion of ${uniqueIds.length} files.`
      );
    }

    return requested;
  }

  async function deleteSelected(type = null) {
    await ensureItems();

    const ids = getSelectedIds(type);

    if (!ids.length) {
      throw new Error(
        `No ${type || "media"} selected for deletion.`
      );
    }

    return requireManager().deleteSelected(type);
  }

  async function deleteSingle(command, type = null) {
    await ensureItems();

    const item = resolveByNumber(
      getCommandNumber(command),
      type
    );

    return requestDeletion([item.id]);
  }

  /* STUDIO HELPERS */

  async function editSelected(type = null) {
    await ensureItems();

    return requireManager().editSelected(type);
  }

  async function editSingle(command, type = null) {
    await ensureItems();

    const number = getCommandNumber(command);

    if (number != null) {
      const item = resolveByNumber(number, type);

      return gallery.editItem(item.id);
    }

    const id = requireActiveId();

    const item = gallery.items.find(
      entry => entry.id === id
    );

    if (!item) {
      throw new Error(
        "Selected media not found."
      );
    }

    if (type && item.type !== type) {
      throw new Error(
        `Select or open a ${type} first.`
      );
    }

    return gallery.editItem(id);
  }

  /* ACTION HANDLERS */

  return {

    /* GALLERY OPENING */

    async openGallery(command = {}) {
      if (typeof showGallery !== "function") {
        throw new Error(
          "Gallery navigation unavailable."
        );
      }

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
      return requireGallery().scrollGallery(
        command.direction || "down",
        Number(command.amount) || 0.75
      );
    },

    async scrollGalleryUp() {
      return requireGallery().scrollGallery("up");
    },

    async scrollGalleryDown() {
      return requireGallery().scrollGallery("down");
    },

    /* NAVIGATION */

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
      requireGallery().closeViewer();

      setActiveId(null);

      return true;
    },

    /* PHOTO SELECTION */

    async selectPhoto(command = {}) {
      return selectSingle(command, "photo");
    },

    async deselectPhoto(command = {}) {
      return deselectSingle(command, "photo");
    },

    async selectPhotoNumbers(command = {}) {
      return selectMultiple(command, "photo");
    },

    async selectPhotoRange(command = {}) {
      return selectRange(command, "photo");
    },

    async selectAllPhotos() {
      return selectAll("photo");
    },

    /* VIDEO SELECTION */

    async selectVideo(command = {}) {
      return selectSingle(command, "video");
    },

    async deselectVideo(command = {}) {
      return deselectSingle(command, "video");
    },

    async selectVideoNumbers(command = {}) {
      return selectMultiple(command, "video");
    },

    async selectVideoRange(command = {}) {
      return selectRange(command, "video");
    },

    async selectAllVideos() {
      return selectAll("video");
    },

    /* GENERAL SELECTION */

    async selectMedia(command = {}) {
      return selectSingle(
        command,
        command.type || null
      );
    },

    async selectMediaNumbers(command = {}) {
      return selectMultiple(
        command,
        command.type || null
      );
    },

    async selectMediaRange(command = {}) {
      return selectRange(
        command,
        command.type || null
      );
    },

    async selectAllMedia() {
      return selectAll();
    },

    async clearPhotoSelection() {
      await ensureItems();

      const photos = getVisibleItems("photo");
      const ids = new Set(
        photos.map(item => item.id)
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

    async clearVideoSelection() {
      await ensureItems();

      const videos = getVisibleItems("video");
      const ids = new Set(
        videos.map(item => item.id)
      );

      for (const id of gallery.selected) {
        if (ids.has(id)) {
          gallery.selected.delete(id);
        }
      }

      gallery.render();

      notify("Video selection cleared");

      return true;
    },

    async clearMediaSelection() {
      return clearSelection();
    },

    /* CONFIRMED DELETION */

    async deletePhoto(command = {}) {
      return deleteSingle(command, "photo");
    },

    async deleteVideo(command = {}) {
      return deleteSingle(command, "video");
    },

    async deleteSelectedPhotos() {
      return deleteSelected("photo");
    },

    async deleteSelectedVideos() {
      return deleteSelected("video");
    },

    async deleteSelected() {
      await ensureItems();

      const ids = getSelectedIds();

      if (ids.length) {
        return deleteSelected();
      }

      return requestDeletion([
        requireActiveId()
      ]);
    },

    async confirmPendingAction() {
      return requireManager().confirmDelete();
    },

    async cancelPendingAction() {
      return requireManager().cancelDelete();
    },

    /* GO TIME STUDIO */

    async editSelectedMedia() {
      return editSelected();
    },

    async editSelectedPhotos() {
      return editSelected("photo");
    },

    async editSelectedVideos() {
      return editSelected("video");
    },

    async editPhoto(command = {}) {
      return editSingle(command, "photo");
    },

    async editVideo(command = {}) {
      return editSingle(command, "video");
    },

    async openPhotoEditor() {
      return editSelected("photo");
    },

    async openVideoEditor() {
      return editSelected("video");
    },

    /* CATEGORY FILTERING */

    async showGalleryCategory(command = {}) {
      const category = String(
        command.category ||
