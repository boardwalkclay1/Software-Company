/**
 * GO CAMERA - NAVIGATION ACTIONS
 * Go Time Software
 *
 * Camera/gallery navigation, media browsing,
 * playback, selections, favorites and deletion.
 *
 * Uses existing Gallery and Storage modules.
 * No additional imports.
 */

export function createNavigationActions(context) {
  const {
    showGallery,
    showSettings,
    setControls,
    ensureCamera,
    message,
    gallery,
    goStorage
  } = context;

  const storage = goStorage || context.storage;

  let currentMediaId = null;

  /* TRACK OPENED MEDIA */

  gallery.onSelect = id => {
    currentMediaId = id;
  };

  /* UTILITIES */

  function mediaTypeOf(item) {
    return item?.type || "";
  }

  function byNewest(a, b) {
    return new Date(b.createdAt || 0) -
      new Date(a.createdAt || 0);
  }

  async function getMedia(type = "all") {
    const items = await storage.getAll();

    return items
      .filter(item =>
        type === "all" || mediaTypeOf(item) === type
      )
      .sort(byNewest);
  }

  async function openItem(item) {
    if (!item) {
      message("No matching media found.");
      return;
    }

    // Open Gallery only when no viewer is active.
    // Preserve the current Gallery filter.
    if (!gallery.viewer && !gallery.comparison?.viewer) {
      await showGallery(true, gallery.filter || "all");
    }

    await gallery.openItem(item.id);
    currentMediaId = item.id;
  }

  async function getCurrentItem() {
    if (!currentMediaId) return null;
    return storage.get(currentMediaId);
  }

  async function updateFavorite(item, enabled) {
    if (!item) return;

    await storage.update(item.id, {
      favorite: Boolean(enabled)
    });
  }

  async function refresh() {
    await gallery.load();
  }

  function getSelected() {
    return gallery.getSelectedItems();
  }

  function getViewerMedia() {
    return gallery.viewer?.querySelector("video");
  }

  async function moveMedia(direction, type = "photo") {
    const items = await getMedia(type);

    if (!items.length) {
      message("No matching media found.");
      return;
    }

    const index = items.findIndex(
      item => item.id === currentMediaId
    );

    const nextIndex = index < 0
      ? 0
      : (index + direction + items.length) % items.length;

    await openItem(items[nextIndex]);
  }

  /* ACTION HANDLERS */

  return {
    async openCamera() {
      gallery.closeViewer();
      currentMediaId = null;

      await showGallery(false);
      showSettings(false);
      setControls(false);

      await ensureCamera();

      message("Camera ready");
    },

    async openGallery(command = {}) {
      gallery.closeViewer();
      currentMediaId = null;

      await showGallery(true, command.filter || "all");
    },

    async openSettings() {
      showSettings(true);
    },

    async closeSettings() {
      showSettings(false);
    },

    async showControls() {
      setControls(true);
    },

    async hideControls() {
      setControls(false);
    },

    async openLatestMedia(command = {}) {
      const items = await getMedia(
        command.mediaType || "all"
      );

      await openItem(items[0]);
    },

    async closeMediaViewer() {
      gallery.closeViewer();
      currentMediaId = null;
      message("Preview closed");
    },

    async nextMedia(command = {}) {
      await moveMedia(
        1,
        command.mediaType || "photo"
      );
    },

    async previousMedia(command = {}) {
      await moveMedia(
        -1,
        command.mediaType || "photo"
      );
    },

    async playSelectedVideo() {
      const video = getViewerMedia();

      if (!video) {
        throw new Error("No video is open.");
      }

      await video.play();
    },

    async pauseSelectedVideo() {
      const video = getViewerMedia();

      if (!video) {
        throw new Error("No video is open.");
      }

      video.pause();
    },

    /* MULTI-MEDIA COMPARISON */

    async showMediaComparison(command = {}) {
      const type = command.mediaType || "photo";

      const maxPhotos = 4;
      const maxVideos = 2;

      const requested = Math.max(
        1,
        Math.min(Number(command.count) || 4, 4)
      );

      const items = await getMedia(
        type === "mixed" ? "all" : type
      );

      const selected = [];
      let photos = 0;
      let videos = 0;

      for (const item of items) {
        // Comparison supports photos and videos only.
        if (item.type !== "photo" && item.type !== "video") {
          continue;
        }

        if (item.type === "photo" && photos >= maxPhotos) {
          continue;
        }

        if (item.type === "video" && videos >= maxVideos) {
          continue;
        }

        if (item.type === "photo") photos++;
        if (item.type === "video") videos++;

        selected.push(item);

        if (selected.length >= requested) break;
      }

      if (!selected.length) {
        message("No media available for comparison.");
        return;
      }

      await showGallery(
        true,
        type === "mixed" ? "all" : type
      );

      if (typeof gallery.showComparison !== "function") {
        message("Multi-media comparison viewer is unavailable.");
        return;
      }

      await gallery.showComparison(
        selected.map(item => item.id)
      );
    },

    /* SELECTION */

    async selectVisibleMedia(command = {}) {
      const type = command.mediaType || "all";

      if (!gallery.selectionMode) {
        gallery.toggleSelectionMode();
      }

      const visible = gallery.getFilteredItems()
        .filter(item =>
          type === "all" || item.type === type
        );

      visible.forEach(item => {
        gallery.selected.add(item.id);
      });

      gallery.render();

      message(`${visible.length} visible items selected`);
    },

    async selectMediaPosition(command = {}) {
      const type = command.mediaType || "photo";
      const position = Number(command.position) || 1;

      const visible = gallery.getFilteredItems()
        .filter(item => item.type === type);

      const item = visible[position - 1];

      if (!item) {
        message("That media position is unavailable.");
        return;
      }

      if (!gallery.selectionMode) {
        gallery.toggleSelectionMode();
      }

      gallery.selected.add(item.id);
      gallery.render();

      message("Media selected");
    },

    async clearMediaSelection() {
      gallery.clearSelection();
      message("Selection cleared");
    },

    /* FAVORITES */

    async favoriteSelected() {
      const item = await getCurrentItem();

      if (!item) {
        message("Open a photo or video first.");
        return;
      }

      await updateFavorite(item, true);
      await refresh();

      message("Added to favorites");
    },

    async favoriteRecentMedia(command = {}) {
      const type = command.mediaType || "video";

      const count = Math.max(
        1,
        Number(command.count) || 5
      );

      const items = (await getMedia(type)).slice(0, count);

      for (const item of items) {
        await updateFavorite(
          item,
          command.enabledValue !== false
        );
      }

      await refresh();

      message(`${items.length} items updated`);
    },

    async favoriteSelectedMedia(command = {}) {
      const items = getSelected();

      for (const item of items) {
        await updateFavorite(
          item,
          command.enabledValue !== false
        );
      }

      await refresh();

      message(`${items.length} favorites updated`);
    },

    /* RECENT MEDIA */

    async showRecentMedia(command = {}) {
      const type = command.mediaType || "photo";

      const count = Math.max(
        1,
        Number(command.count) || 10
      );

      const items = (await getMedia(type)).slice(0, count);

      await showGallery(true, type);

      if (typeof gallery.showRecent === "function") {
        await gallery.showRecent(
          items.map(item => item.id)
        );
      } else {
        message(
          `${items.length} recent items available in gallery`
        );
      }
    },

    /* DELETE */

    async deleteSelected() {
      const selected = getSelected();

      if (selected.length) {
        await gallery.deleteSelected();
        return;
      }

      const item = await getCurrentItem();

      if (!item) {
        message("Nothing selected for deletion.");
        return;
      }

      if (!window.confirm(
        "Permanently delete this media?"
      )) {
        return;
      }

      await storage.delete(item.id);

      gallery.closeViewer();
      currentMediaId = null;

      await refresh();

      message("Media deleted");
    },

    async deleteRecentMedia(command = {}) {
      const type = command.mediaType || "photo";

      const count = Math.max(
        1,
        Number(command.count) || 5
      );

      const items = (await getMedia(type)).slice(0, count);

      if (!items.length) {
        message("No matching media to delete.");
        return;
      }

      if (!window.confirm(
        `Permanently delete ${items.length} recent items?`
      )) {
        return;
      }

      let deleted = 0;

      for (const item of items) {
        await storage.delete(item.id);
        gallery.selected.delete(item.id);
        deleted++;
      }

      gallery.closeViewer();
      currentMediaId = null;

      await refresh();

      message(`${deleted} items deleted`);
    }
  };
}
