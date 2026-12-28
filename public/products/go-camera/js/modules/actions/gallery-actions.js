/**
 * GO CAMERA - GALLERY ACTIONS
 * Go Time Software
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

  function selectedId() {
    const id = getSelectedMediaId();

    if (!id) {
      throw new Error("Select a photo or video first.");
    }

    return id;
  }

  async function navigate(direction) {
    const items = gallery.items;

    if (!items.length) {
      await refreshGallery();
    }

    const list = gallery.items;

    if (!list.length) {
      throw new Error("Gallery is empty.");
    }

    const current = list.findIndex(
      item => item.id === getSelectedMediaId()
    );

    const next = current < 0
      ? 0
      : (current + direction + list.length) % list.length;

    const item = list[next];

    document.querySelector(".go-media-viewer")
      ?.querySelector("button")?.click();

    setSelectedMediaId(item.id);
    await gallery.openItem(item.id);

    return item;
  }

  return {
    async nextMedia() {
      return navigate(1);
    },

    async previousMedia() {
      return navigate(-1);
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
      const id = selectedId();

      if (!window.confirm("Permanently delete this media?")) {
        return false;
      }

      await goStorage.delete(id);

      document.querySelector(".go-media-viewer")
        ?.querySelector("button")?.click();

      setSelectedMediaId(null);
      await refreshGallery();

      message("Media deleted");
      return true;
    },

    async showMediaDetails() {
      const item = await goStorage.get(selectedId());

      if (!item) throw new Error("Media not found.");

      message(
        `${item.name}, ${item.category}, ${item.createdAt}`
      );

      return item;
    },

    async openGallery(command) {
      await showGallery(true, command.filter || "all");
    }
  };
}
