/**
 * GO CAMERA - MEDIA GALLERY
 * Go Time Software
 *
 * Photos, videos, voice notes and favorites.
 * Bulk selection, deletion, sharing and downloads.
 * Comparison and recent-media browsing.
 *
 * CSS: css/modules/gallery.css
 */

import { goStorage } from "./storage.js";
import { GoGalleryComparison } from "./gallery-comparison.js";

export class GoGallery {
  constructor(container) {
    this.container = container;
    this.items = [];
    this.urls = [];
    this.filter = "all";

    this.onSelect = null;
    this.viewer = null;
    this.viewerURL = null;

    this.selected = new Set();
    this.selectionMode = false;
    this.busy = false;

    this.comparison = new GoGalleryComparison(goStorage);
    this.recentIds = null;

    this.navigation = null;
    this.toolbar = null;
    this.status = null;

    this.createNavigation();
    this.createToolbar();
  }

  /* UTILITIES */

  clearURLs() {
    this.urls.forEach(url => URL.revokeObjectURL(url));
    this.urls = [];
  }

  report(error) {
    console.error("[Go Camera Gallery]", error);
    this.setStatus(error?.message || String(error));
  }

  setStatus(text) {
    if (this.status) {
      this.status.textContent = text;
    }
  }

  createButton(text, className, callback) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    button.addEventListener("click", callback);
    return button;
  }

  getFilteredItems() {
    let items = this.items.filter(item => {
      if (this.filter === "all") return true;
      if (this.filter === "favorites") return Boolean(item.favorite);
      return item.type === this.filter;
    });

    if (this.recentIds) {
      const allowed = new Set(this.recentIds);

      items = items.filter(item => allowed.has(item.id));

      items.sort(
        (a, b) =>
          this.recentIds.indexOf(a.id) -
          this.recentIds.indexOf(b.id)
      );
    }

    return items;
  }

  getSelectedItems() {
    return this.items.filter(item => this.selected.has(item.id));
  }

  /* NAVIGATION */

  createNavigation() {
    if (!this.container?.parentElement) return;

    const parent = this.container.parentElement;
    let navigation = parent.querySelector(".go-gallery-navigation");

    if (!navigation) {
      navigation = document.createElement("nav");
      navigation.className = "go-gallery-navigation";
      navigation.setAttribute("aria-label", "Gallery categories");
      parent.insertBefore(navigation, this.container);
    }

    navigation.replaceChildren();

    const filters = [
      ["all", "All"],
      ["photo", "Photos"],
      ["video", "Videos"],
      ["audio", "Voice Notes"],
      ["favorites", "Favorites"]
    ];

    filters.forEach(([value, label]) => {
      const button = this.createButton(
        label,
        "go-gallery-tab",
        () => this.setFilter(value)
      );

      button.dataset.filter = value;
      navigation.append(button);
    });

    this.navigation = navigation;
  }

  updateNavigation() {
    this.navigation?.querySelectorAll(".go-gallery-tab")
      .forEach(button => {
        const active = button.dataset.filter === this.filter;

        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      });
  }

  /* BULK TOOLBAR */

  createToolbar() {
    if (!this.container?.parentElement) return;

    const parent = this.container.parentElement;
    let toolbar = parent.querySelector(".go-gallery-bulk-toolbar");

    if (!toolbar) {
      toolbar = document.createElement("div");
      toolbar.className = "go-gallery-bulk-toolbar";
      parent.insertBefore(toolbar, this.container);
    }

    toolbar.replaceChildren();

    this.selectButton = this.createButton(
      "Select",
      "go-gallery-action",
      () => this.toggleSelectionMode()
    );

    this.selectAllButton = this.createButton(
      "Select All",
      "go-gallery-action",
      () => this.selectAll()
    );

    this.clearButton = this.createButton(
      "Clear",
      "go-gallery-action",
      () => this.clearSelection()
    );

    this.shareButton = this.createButton(
      "Share",
      "go-gallery-action",
      () => this.shareSelected().catch(error => this.report(error))
    );

    this.downloadButton = this.createButton(
      "Download",
      "go-gallery-action",
      () => this.downloadSelected().catch(error => this.report(error))
    );

    this.deleteButton = this.createButton(
      "Delete",
      "go-gallery-action go-delete-btn",
      () => this.deleteSelected().catch(error => this.report(error))
    );

    this.status = document.createElement("span");
    this.status.className = "go-gallery-selection-status";
    this.status.setAttribute("role", "status");
    this.status.setAttribute("aria-live", "polite");

    toolbar.append(
      this.selectButton,
      this.selectAllButton,
      this.clearButton,
      this.shareButton,
      this.downloadButton,
      this.deleteButton,
      this.status
    );

    this.toolbar = toolbar;
    this.updateToolbar();
  }

  updateToolbar() {
    if (!this.toolbar) return;

    const count = this.selected.size;

    this.selectButton.textContent = this.selectionMode ? "Done" : "Select";
    this.selectButton.classList.toggle("active", this.selectionMode);

    this.selectAllButton.hidden = !this.selectionMode;
    this.clearButton.hidden = !this.selectionMode;
    this.shareButton.hidden = !this.selectionMode;
    this.downloadButton.hidden = !this.selectionMode;
    this.deleteButton.hidden = !this.selectionMode;

    this.shareButton.disabled = count === 0 || this.busy;
    this.downloadButton.disabled = count === 0 || this.busy;
    this.deleteButton.disabled = count === 0 || this.busy;
    this.selectAllButton.disabled = this.busy;
    this.clearButton.disabled = this.busy;
    this.selectButton.disabled = this.busy;

    this.status.textContent = this.selectionMode
      ? `${count} selected`
      : `${this.getFilteredItems().length} items`;
  }

  toggleSelectionMode() {
    if (this.busy) return;

    this.selectionMode = !this.selectionMode;

    if (!this.selectionMode) {
      this.selected.clear();
    }

    this.render();
  }

  toggleSelected(id) {
    if (this.busy) return;

    if (this.selected.has(id)) {
      this.selected.delete(id);
    } else {
      this.selected.add(id);
    }

    this.render();
  }

  selectAll() {
    if (this.busy) return;

    this.getFilteredItems().forEach(item => {
      this.selected.add(item.id);
    });

    this.render();
  }

  clearSelection() {
    if (this.busy) return;

    this.selected.clear();
    this.render();
  }

  /* LOAD AND FILTER */

  async load() {
    this.items = await goStorage.getAll();

    const validIds = new Set(this.items.map(item => item.id));

    for (const id of this.selected) {
      if (!validIds.has(id)) {
        this.selected.delete(id);
      }
    }

    this.render();
    return this.items;
  }

  setFilter(filter) {
    this.filter = filter;
    this.recentIds = null;
    this.render();
  }

  /* COMPARISON AND RECENT MEDIA */

  async showComparison(ids) {
    this.closeViewer();
    return this.comparison.open(ids);
  }

  async showRecent(ids) {
    this.recentIds = [...new Set(ids)];
    this.render();
  }

  clearRecent() {
    this.recentIds = null;
    this.render();
  }

  /* MEDIA PREVIEWS */

  createPreview(item, url) {
    if (item.type === "audio") {
      const preview = document.createElement("div");
      preview.className = "gallery-audio-preview";

      const icon = document.createElement("span");
      icon.className = "gallery-audio-icon";
      icon.textContent = "♫";

      const name = document.createElement("span");
      name.className = "gallery-audio-name";
      name.textContent = item.name || "Voice Note";

      preview.append(icon, name);
      return preview;
    }

    const preview = document.createElement(
      item.type === "video" ? "video" : "img"
    );

    preview.src = url;
    preview.className = "gallery-preview";

    if (item.type === "video") {
      preview.muted = true;
      preview.preload = "metadata";
      preview.playsInline = true;
    } else {
      preview.alt = item.name || "Photo";
      preview.loading = "lazy";
    }

    return preview;
  }

  render() {
    if (!this.container) return;

    this.clearURLs();
    this.container.replaceChildren();

    this.updateNavigation();
    this.updateToolbar();

    const items = this.getFilteredItems();

    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "gallery-empty";

      const title = document.createElement("strong");
      title.textContent = "Nothing here yet";

      const description = document.createElement("p");
      description.textContent = this.filter === "audio"
        ? "Your saved voice notes will appear here."
        : "Captured media will appear here.";

      empty.append(title, description);
      this.container.append(empty);
      return;
    }

    for (const item of items) {
      if (!(item.blob instanceof Blob)) continue;

      const card = document.createElement("button");
      card.type = "button";
      card.className = "gallery-item";
      card.dataset.type = item.type;

      const isSelected = this.selected.has(item.id);

      card.classList.toggle("selected", isSelected);
      card.classList.toggle("selection-mode", this.selectionMode);

      if (this.selectionMode) {
        card.setAttribute("aria-pressed", String(isSelected));
        card.setAttribute(
          "aria-label",
          `${isSelected ? "Deselect" : "Select"} ${item.name || "media"}`
        );
      }

      const url = URL.createObjectURL(item.blob);
      this.urls.push(url);

      const preview = this.createPreview(item, url);

      const label = document.createElement("span");
      label.className = "gallery-label";

      label.textContent =
        item.type === "video" ? "▶ Video" :
        item.type === "audio" ? "♫ Voice Note" :
        "Photo";

      const name = document.createElement("span");
      name.className = "gallery-item-name";
      name.textContent = item.name || "Untitled";

      card.append(preview, label, name);

      if (this.selectionMode) {
        const indicator = document.createElement("span");
        indicator.className = "gallery-select-indicator";
        indicator.textContent = isSelected ? "✓" : "○";
        card.append(indicator);
      }

      if (item.favorite) {
        const star = document.createElement("span");
        star.className = "gallery-favorite-indicator";
        star.textContent = "★";
        card.append(star);
      }

      card.addEventListener("click", () => {
        if (this.selectionMode) {
          this.toggleSelected(item.id);
        } else {
          this.openItem(item.id).catch(error => this.report(error));
        }
      });

      this.container.append(card);
    }
  }

  /* BULK DELETE */

  async deleteSelected() {
    if (this.busy) return;

    const items = this.getSelectedItems();
    if (!items.length) return;

    if (!window.confirm(
      `Permanently delete ${items.length} selected item(s)? This cannot be undone.`
    )) {
      return;
    }

    this.busy = true;
    this.updateToolbar();

    let deleted = 0;
    const failures = [];

    try {
      for (const item of items) {
        try {
          await goStorage.delete(item.id);
          this.selected.delete(item.id);
          deleted++;
        } catch (error) {
          failures.push(item.name || item.id);
          console.error("[Go Camera] Delete failed:", error);
        }
      }

      await this.load();

      this.setStatus(
        failures.length
          ? `${deleted} deleted; ${failures.length} failed`
          : `${deleted} item(s) deleted`
      );
    } finally {
      this.busy = false;
      this.updateToolbar();
    }
  }

  /* DOWNLOAD */

  downloadItem(item) {
    if (!(item.blob instanceof Blob)) {
      throw new Error("Invalid media file.");
    }

    const url = URL.createObjectURL(item.blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = item.name || "go-camera-media";

    document.body.append(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async downloadSelected() {
    if (this.busy) return;

    const items = this.getSelectedItems();
    if (!items.length) return;

    for (const item of items) {
      this.downloadItem(item);
    }

    this.setStatus(`Requested ${items.length} download(s)`);
  }

  /* NATIVE SHARING */

  async shareSelected() {
    if (this.busy) return;

    const items = this.getSelectedItems();
    if (!items.length) return;

    if (
      !navigator.share ||
      !navigator.canShare ||
      typeof File === "undefined"
    ) {
      this.setStatus(
        "Sharing is unavailable. Use Download instead."
      );
      return;
    }

    const files = items.map(item => {
      const name = item.name || `go-camera-${item.id}`;

      return new File([item.blob], name, {
        type: item.blob.type || "application/octet-stream"
      });
    });

    if (!navigator.canShare({ files })) {
      this.setStatus(
        "This device cannot share these files together. Try fewer items or use Download."
      );
      return;
    }

    this.busy = true;
    this.updateToolbar();

    try {
      await navigator.share({
        files,
        title: "Go Camera Media"
      });

      this.setStatus("Share sheet completed");
    } catch (error) {
      if (error.name !== "AbortError") {
        this.report(error);
      }
    } finally {
      this.busy = false;
      this.updateToolbar();
    }
  }

  /* SINGLE MEDIA VIEWER */

  async openItem(id) {
    this.comparison.close();

    const item = await goStorage.get(id);
    if (!item || !(item.blob instanceof Blob)) return;

    this.closeViewer();

    const url = URL.createObjectURL(item.blob);
    this.viewerURL = url;

    const viewer = document.createElement("div");
    viewer.className = "go-media-viewer";
    viewer.setAttribute("role", "dialog");
    viewer.setAttribute("aria-modal", "true");
    viewer.setAttribute("aria-label", "Media viewer");

    const close = this.createButton(
      "✕ Close",
      "go-viewer-close",
      () => this.closeViewer()
    );

    const media = document.createElement(
      item.type === "video" ? "video" :
      item.type === "audio" ? "audio" : "img"
    );

    media.src = url;
    media.className = "go-media-full";

    if (item.type === "video" || item.type === "audio") {
      media.controls = true;
      media.preload = "metadata";
    }

    if (item.type === "video") {
      media.playsInline = true;
    }

    if (item.type === "photo") {
      media.alt = item.name || "Photo";
    }

    const details = document.createElement("div");
    details.className = "go-media-details";

    const title = document.createElement("h3");
    title.textContent = item.name || "Untitled";

    const category = document.createElement("p");
    category.textContent =
      `Category: ${item.category || "Uncategorized"}`;

    const date = document.createElement("p");
    date.textContent = item.createdAt
      ? new Date(item.createdAt).toLocaleString()
      : "";

    const actions = document.createElement("div");
    actions.className = "go-media-actions";

    const favorite = this.createButton(
      item.favorite ? "★ Remove Favorite" : "☆ Add Favorite",
      "go-gallery-action",
      async () => {
        try {
          const updated = await goStorage.update(item.id, {
            favorite: !item.favorite
          });

          item.favorite = updated.favorite;
          favorite.textContent = item.favorite
            ? "★ Remove Favorite"
            : "☆ Add Favorite";

          await this.load();
        } catch (error) {
          this.report(error);
        }
      }
    );

    const download = this.createButton(
      "Download",
      "go-gallery-action",
      () => this.downloadItem(item)
    );

    const share = this.createButton(
      "Share",
      "go-gallery-action",
      async () => {
        const previous = new Set(this.selected);

        this.selected.clear();
        this.selected.add(item.id);

        try {
          await this.shareSelected();
        } finally {
          this.selected = previous;
          this.updateToolbar();
        }
      }
    );

    const remove = this.createButton(
      "Delete",
      "go-delete-btn",
      async () => {
        if (!window.confirm("Permanently delete this media?")) {
          return;
        }

        try {
          await goStorage.delete(item.id);
          this.selected.delete(item.id);
          this.closeViewer();
          await this.load();
        } catch (error) {
          this.report(error);
        }
      }
    );

    viewer.addEventListener("click", event => {
      if (event.target === viewer) {
        this.closeViewer();
      }
    });

    actions.append(favorite, download, share, remove);
    details.append(title, category, date, actions);
    viewer.append(close, media, details);

    document.body.append(viewer);
    this.viewer = viewer;

    if (typeof this.onSelect === "function") {
      this.onSelect(item.id);
    }

    close.focus();
  }

  closeViewer() {
    if (this.viewer) {
      this.viewer.querySelectorAll("audio, video")
        .forEach(media => media.pause());

      this.viewer.remove();
      this.viewer = null;
    }

    if (this.viewerURL) {
      URL.revokeObjectURL(this.viewerURL);
      this.viewerURL = null;
    }

    this.comparison.close();
  }

  destroy() {
    this.closeViewer();
    this.clearURLs();
    this.selected.clear();

    this.comparison.close();
    this.navigation?.remove();
    this.toolbar?.remove();
    this.container?.replaceChildren();
  }
}
