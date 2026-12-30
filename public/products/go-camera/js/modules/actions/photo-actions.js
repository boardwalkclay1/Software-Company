/**
 * GO CAMERA - GALLERY ACTIONS
 * Go Time Software
 *
 * Gallery navigation, numbered selection,
 * confirmed deletion, favorites, sharing,
 * and Go Time Studio handoff.
 *
 * Uses existing GoMediaManager.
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

  const manager = gallery ? new GoMediaManager(gallery) : null;
  let activeId = null;

  function requireGallery() {
    if (!gallery) throw new Error("Gallery unavailable.");
    return gallery;
  }

  function requireManager() {
    if (!manager) throw new Error("Media Manager unavailable.");
    return manager;
  }

  function notify(text) {
    if (typeof message === "function") message(text);
    gallery?.setStatus?.(text);
  }

  async function ensureItems() {
    requireGallery();

    if (!Array.isArray(gallery.items) || !gallery.items.length) {
      if (typeof refreshGallery === "function") {
        await refreshGallery();
      } else {
        await gallery.load();
      }
    }

    return gallery.items;
  }

  function selected(type = null) {
    return requireGallery().getSelectedItems().filter(
      item => !type || item.type === type
    );
  }

  function selectedIds(type = null) {
    return selected(type).map(item => item.id);
  }

  function currentId() {
    if (gallery?.viewerItemId != null) {
      return gallery.viewerItemId;
    }

    if (gallery?.selected?.size) {
      return gallery.selected.values().next().value;
    }

    return activeId;
  }

  function requireCurrentId() {
    const id = currentId();

    if (id == null) {
      throw new Error("Select or open media first.");
    }

    return id;
  }

  function commandNumber(command = {}) {
    return command.index ??
      command.number ??
      command.position ??
      null;
  }

  function commandNumbers(command = {}) {
    return command.numbers ??
      command.indices ??
      command.indexes ??
      command.numberList ??
      commandNumber(command);
  }

  function resolveNumber(value, type = null) {
    const number = requireManager().parseNumber(value);
    const items = gallery.getVisibleItems(type);

    if (
      !Number.isInteger(number) ||
      number < 1 ||
      number > items.length
    ) {
      throw new Error(`${type || "Media"} number unavailable.`);
    }

    return items[number - 1];
  }

  async function openItem(item) {
    await gallery.openItem(item.id);
    activeId = item.id;
    return item;
  }

  async function navigate(direction, type = null) {
    await ensureItems();

    const items = gallery.getVisibleItems(type);

    if (!items.length) {
      throw new Error("No matching media found.");
    }

    const index = items.findIndex(item => item.id === currentId());

    const next = index < 0
      ? 0
      : (index + direction + items.length) % items.length;

    return openItem(items[next]);
  }

  async function openView(filter = "all", mode = "grid") {
    if (typeof showGallery !== "function") {
      throw new Error("Gallery navigation unavailable.");
    }

    await showGallery(true, filter);
    gallery.setViewMode(mode);
    return true;
  }

  async function selectSingle(command, type = null) {
    await ensureItems();

    const ids = await requireManager().selectNumbers(
      [commandNumber(command)],
      type
    );

    if (ids.length) activeId = ids[0];
    notify(`${ids.length} selected`);
    return ids;
  }

  async function selectMultiple(command, type = null) {
    await ensureItems();

    const numbers = commandNumbers(command);

    if (numbers == null) {
      throw new Error("Media numbers required.");
    }

    const ids = await requireManager().selectNumbers(numbers, type);

    if (ids.length) activeId = ids[ids.length - 1];
    notify(`${ids.length} selected`);
    return ids;
  }

  async function selectRange(command, type = null) {
    await ensureItems();

    const start = command.start ?? command.from ?? command.first;
    const end = command.end ?? command.to ?? command.last;

    if (start == null || end == null) {
      throw new Error("Range start and end required.");
    }

    const ids = await requireManager().selectRange(start, end, type);

    if (ids.length) activeId = ids[ids.length - 1];
    notify(`${ids.length} selected`);
    return ids;
  }

  async function deselectSingle(command, type = null) {
    await ensureItems();

    const item = resolveNumber(commandNumber(command), type);
    gallery.selected.delete(item.id);

    if (activeId === item.id) activeId = null;

    gallery.render();
    notify("Media deselected");
    return true;
  }

  async function selectAll(type = null) {
    await ensureItems();

    const ids = await requireManager().selectAll(type);
    notify(`${ids.length} selected`);
    return ids;
  }

  async function clearType(type = null) {
    await ensureItems();

    if (!type) {
      requireManager().clearSelection();
      activeId = null;
    } else {
      const ids = new Set(
        gallery.items
          .filter(item => item.type === type)
          .map(item => item.id)
      );

      for (const id of gallery.selected) {
        if (ids.has(id)) gallery.selected.delete(id);
      }

      if (activeId != null && ids.has(activeId)) {
        activeId = null;
      }

      gallery.render();
    }

    notify("Selection cleared");
    return true;
  }

  async function requestDeletion(ids) {
    await ensureItems();

    const unique = [...new Set(ids.filter(id => id != null))];

    if (!unique.length) {
      throw new Error("No media selected for deletion.");
    }

    const requested = gallery.requestDelete(unique);

    if (requested) {
      notify(`Confirm deletion of ${unique.length} file(s).`);

      if (typeof GoOrganizer.speakDeleteConfirmation === "function") {
        GoOrganizer.speakDeleteConfirmation(unique.length);
      }
    }

    return requested;
  }

  async function deleteSelected(type = null) {
    await ensureItems();
    return requestDeletion(selectedIds(type));
  }

  async function deleteSingle(command, type = null) {
    await ensureItems();

    const item = resolveNumber(commandNumber(command), type);
    return requestDeletion([item.id]);
  }

  async function editSelected(type = null) {
    await ensureItems();
    return requireManager().editSelected(type);
  }

  async function editSingle(command, type = null) {
    await ensureItems();

    const number = commandNumber(command);

    if (number != null) {
      const item = resolveNumber(number, type);
      return gallery.editItem(item.id);
    }

    const id = requireCurrentId();
    const item = gallery.items.find(entry => entry.id === id);

    if (!item || (type && item.type !== type)) {
      throw new Error(`Select or open a ${type || "media file"} first.`);
    }

    return gallery.editItem(id);
  }

  return {
    /* GALLERY VIEWS */

    async openGallery(command = {}) {
      await showGallery(true, command.filter || "all");
      return true;
    },

    async showAllMediaGrid() {
      await openView("all", "grid");
      gallery.setCategoryFilter("all");
      return true;
    },

    showGalleryByDate: () => openView("all", "date"),
    showPhotosByDate: () => openView("photo", "date"),
    showVideosByDate: () => openView("video", "date"),
    showPhotosGrid: () => openView("photo", "grid"),
    showVideosGrid: () => openView("video", "grid"),

    /* SCROLLING */

    scrollGallery: command =>
      gallery.scrollGallery(
        command?.direction || "down",
        Number(command?.amount) || 0.75
      ),

    scrollGalleryUp: () => gallery.scrollGallery("up"),
    scrollGalleryDown: () => gallery.scrollGallery("down"),

    /* NAVIGATION */

    nextMedia: () => navigate(1),
    previousMedia: () => navigate(-1),
    nextPhoto: () => navigate(1, "photo"),
    previousPhoto: () => navigate(-1, "photo"),
    nextVideo: () => navigate(1, "video"),
    previousVideo: () => navigate(-1, "video"),

    async viewPhoto(command = {}) {
      await ensureItems();
      return openItem(resolveNumber(commandNumber(command), "photo"));
    },

    async viewVideo(command = {}) {
      await ensureItems();
      return openItem(resolveNumber(commandNumber(command), "video"));
    },

    async openMediaByNumber(command = {}) {
      await ensureItems();
      return openItem(
        resolveNumber(commandNumber(command), command.type || null)
      );
    },

    async openSelectedMedia() {
      await ensureItems();

      const item = gallery.items.find(
        entry => entry.id === requireCurrentId()
      );

      if (!item) throw new Error("Selected media unavailable.");
      return openItem(item);
    },

    closeMediaViewer() {
      gallery.closeViewer();
      activeId = null;
      return true;
    },

    /* PHOTO SELECTION */

    selectPhoto: command => selectSingle(command, "photo"),
    deselectPhoto: command => deselectSingle(command, "photo"),
    selectPhotoNumbers: command => selectMultiple(command, "photo"),
    selectPhotoRange: command => selectRange(command, "photo"),
    selectAllPhotos: () => selectAll("photo"),
    clearPhotoSelection: () => clearType("photo"),

    /* VIDEO SELECTION */

    selectVideo: command => selectSingle(command, "video"),
    deselectVideo: command => deselectSingle(command, "video"),
    selectVideoNumbers: command => selectMultiple(command, "video"),
    selectVideoRange: command => selectRange(command, "video"),
    selectAllVideos: () => selectAll("video"),
    clearVideoSelection: () => clearType("video"),

    /* GENERAL SELECTION */

    selectMedia: command => selectSingle(command, command?.type || null),
    selectMediaNumbers: command =>
      selectMultiple(command, command?.type || null),
    selectMediaRange: command =>
      selectRange(command, command?.type || null),
    selectAllMedia: () => selectAll(),
    clearMediaSelection: () => clearType(),

    /* CONFIRMED DELETION */

    deletePhoto: command => deleteSingle(command, "photo"),
    deleteVideo: command => deleteSingle(command, "video"),
    deleteSelectedPhotos: () => deleteSelected("photo"),
    deleteSelectedVideos: () => deleteSelected("video"),

    async deleteSelected() {
      await ensureItems();

      const ids = selectedIds();

      return requestDeletion(
        ids.length ? ids : [requireCurrentId()]
      );
    },

    confirmPendingAction: () =>
      requireManager().confirmDelete(),

    cancelPendingAction: () =>
      requireManager().cancelDelete(),

    /* STUDIO HANDOFF */

    editSelectedMedia: () => editSelected(),
    editSelectedPhotos: () => editSelected("photo"),
    editSelectedVideos: () => editSelected("video"),
    editPhoto: command => editSingle(command, "photo"),
    editVideo: command => editSingle(command, "video"),

    async openPhotoEditor() {
      if (selected("photo").length) {
        return editSelected("photo");
      }
      return editSingle({}, "photo");
    },

    async openVideoEditor() {
      if (selected("video").length) {
        return editSelected("video");
      }
      return editSingle({}, "video");
    },

    /* CATEGORIES */

    async showGalleryCategory(command = {}) {
      const category = String(
        command.category || command.name || ""
      ).trim();

      if (!category) throw new Error("Category required.");

      await showGallery(true);
      gallery.setCategoryFilter(category);
      return true;
    },

    /* FAVORITES */

    async favoriteSelected() {
      await GoOrganizer.setFavorite(requireCurrentId(), true);
      await refreshGallery();
      notify("Added to favorites");
      return true;
    },

    async unfavoriteSelected() {
      await GoOrganizer.setFavorite(requireCurrentId(), false);
      await refreshGallery();
      notify("Removed from favorites");
      return true;
    },

    async favoriteSelectedMedia(command = {}) {
      const ids = selectedIds();

      if (!ids.length) {
        throw new Error("Select media first.");
      }

      const enabled = command.enabledValue !== false;

      await GoOrganizer.favoriteMany(ids, enabled);
      await refreshGallery();

      notify(enabled ? "Favorites added" : "Favorites removed");
      return true;
    },

    /* DOWNLOAD AND SHARE */

    downloadSelectedMedia: () => gallery.downloadSelected(),
    shareSelectedMedia: () => gallery.shareSelected(),

    /* DETAILS */

    async showMediaDetails() {
      const item = await goStorage.get(requireCurrentId());

      if (!item) throw new Error("Media not found.");

      notify(
        `${item.name || "Media"}, ` +
        `${item.category || "Uncategorized"}, ` +
        `${item.createdAt || "Unknown date"}`
      );

      return item;
    }
  };
}
