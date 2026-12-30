/**
 * GO CAMERA - MEDIA GALLERY
 * Go Time Software
 *
 * Full-screen media Gallery.
 *
 * Supports:
 * - Photos, videos and voice notes
 * - Grid and date-grouped views
 * - Saved media categories
 * - Favorites
 * - Touch and voice selection
 * - Numbered media navigation
 * - Gallery scrolling
 * - Full-screen playback
 * - Downloads and sharing
 * - Confirmed deletion
 * - Go Time Studio handoff
 */

import { goStorage } from "./storage.js";
import { GoOrganizer } from "./organizer.js";
import { GoGalleryComparison } from "./gallery-comparison.js";

const STUDIO_PATH = "/products/go-camera/editor/";
const STUDIO_MEDIA_KEY = "go-time-studio-media";

export class GoGallery {
  constructor(container) {
    this.container = container;

    this.items = [];
    this.urls = new Map();

    this.filter = "all";
    this.viewMode = "grid";
    this.categoryFilter = "all";

    this.selected = new Set();
    this.selectionMode = false;
    this.busy = false;

    this.viewer = null;
    this.viewerURL = null;
    this.viewerItemId = null;

    this.onSelect = null;
    this.onPendingDeleteChange = null;

    this.pendingDelete = null;
    this.confirmationElement = null;
    this.confirmationTimer = null;
    this.confirmationTimeout = 20000;

    this.comparison = new GoGalleryComparison(goStorage);

    this.recentIds = null;

    this.navigation = null;
    this.toolbar = null;
    this.viewToolbar = null;
    this.status = null;

    this.createNavigation();
    this.createViewToolbar();
    this.createToolbar();
  }

  /* UTILITIES */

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

  getURL(item) {
    if (!this.urls.has(item.id)) {
      this.urls.set(
        item.id,
        URL.createObjectURL(item.blob)
      );
    }

    return this.urls.get(item.id);
  }

  cleanupURLs() {
    const valid = new Set(
      this.items.map(item => item.id)
    );

    for (const [id, url] of this.urls) {
      if (!valid.has(id)) {
        URL.revokeObjectURL(url);
        this.urls.delete(id);
      }
    }
  }

  clearURLs() {
    for (const url of this.urls.values()) {
      URL.revokeObjectURL(url);
    }

    this.urls.clear();
  }

  getItemCategory(item) {
    return String(
      item.category ||
      item.metadata?.category ||
      "Uncategorized"
    );
  }

  getItemDate(item) {
    const raw =
      item.createdAt ||
      item.date ||
      item.metadata?.createdAt ||
      item.metadata?.date ||
      null;

    if (!raw) return null;

    const date = new Date(raw);

    return Number.isNaN(date.getTime())
      ? null
      : date;
  }

  getDateKey(item) {
    const date = this.getItemDate(item);

    if (!date) return "Unknown date";

    const year = date.getFullYear();
    const month = String(
      date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
      date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  getFilteredItems() {
    let items = this.items.filter(item => {
      if (this.filter === "favorites") {
        return Boolean(item.favorite);
      }

      if (this.filter !== "all") {
        return item.type === this.filter;
      }

      return true;
    });

    if (this.categoryFilter !== "all") {
      items = items.filter(item =>
        this.getItemCategory(item) ===
        this.categoryFilter
      );
    }

    if (this.recentIds) {
      const allowed = new Set(this.recentIds);

      items = items.filter(item =>
        allowed.has(item.id)
      );

      items.sort((a, b) =>
        this.recentIds.indexOf(a.id) -
        this.recentIds.indexOf(b.id)
      );
    } else {
      items.sort((a, b) => {
        const aTime =
          this.getItemDate(a)?.getTime() || 0;

        const bTime =
          this.getItemDate(b)?.getTime() || 0;

        return bTime - aTime;
      });
    }

    return items;
  }

  getSelectedItems() {
    return this.items.filter(item =>
      this.selected.has(item.id)
    );
  }

  getVisibleItems(type = null) {
    const items = this.getFilteredItems().filter(
      item => item.blob instanceof Blob
    );

    if (!type || type === "all") {
      return items;
    }

    return items.filter(item =>
      item.type === type
    );
  }

  getCategories() {
    const categories = new Set();

    for (const item of this.items) {
      categories.add(
        this.getItemCategory(item)
      );
    }

    return [...categories].sort();
  }

  /* NAVIGATION */

  createNavigation() {
    if (!this.container?.parentElement) return;

    const parent = this.container.parentElement;

    let nav = parent.querySelector(
      ".go-gallery-navigation"
    );

    if (!nav) {
      nav = document.createElement("nav");
      nav.className = "go-gallery-navigation";

      nav.setAttribute(
        "aria-label",
        "Gallery categories"
      );

      parent.insertBefore(nav, this.container);
    }

    nav.replaceChildren();

    for (const [filter, label] of [
      ["all", "All"],
      ["photo", "Photos"],
      ["video", "Videos"],
      ["audio", "Voice Notes"],
      ["favorites", "Favorites"]
    ]) {
      const button = this.createButton(
        label,
        "go-gallery-tab",
        () => this.setFilter(filter)
      );

      button.dataset.filter = filter;
      nav.append(button);
    }

    this.navigation = nav;
    this.updateNavigation();
  }

  updateNavigation() {
    this.navigation
      ?.querySelectorAll(".go-gallery-tab")
      .forEach(button => {
        const active =
          button.dataset.filter === this.filter;

        button.classList.toggle(
          "active",
          active
        );

        button.setAttribute(
          "aria-pressed",
          String(active)
        );
      });
  }

  /* VIEW CONTROLS */

  createViewToolbar() {
    if (!this.container?.parentElement) return;

    const parent = this.container.parentElement;

    let toolbar = parent.querySelector(
      ".go-gallery-view-toolbar"
    );

    if (!toolbar) {
      toolbar = document.createElement("div");
      toolbar.className =
        "go-gallery-view-toolbar";

      parent.insertBefore(
        toolbar,
        this.container
      );
    }

    toolbar.replaceChildren();

    const gridButton = this.createButton(
      "Grid",
      "go-gallery-action",
      () => this.setViewMode("grid")
    );

    const dateButton = this.createButton(
      "By Date",
      "go-gallery-action",
      () => this.setViewMode("date")
    );

    gridButton.dataset.view = "grid";
    dateButton.dataset.view = "date";

    const categorySelect =
      document.createElement("select");

    categorySelect.className =
      "go-gallery-category-filter";

    categorySelect.setAttribute(
      "aria-label",
      "Filter Gallery by category"
    );

    categorySelect.addEventListener(
      "change",
      () => this.setCategoryFilter(
        categorySelect.value
      )
    );

    toolbar.append(
      gridButton,
      dateButton,
      categorySelect
    );

    this.viewToolbar = toolbar;
    this.categorySelect = categorySelect;

    this.updateViewToolbar();
  }

  updateViewToolbar() {
    if (!this.viewToolbar) return;

    this.viewToolbar
      .querySelectorAll("[data-view]")
      .forEach(button => {
        const active =
          button.dataset.view === this.viewMode;

        button.classList.toggle(
          "active",
          active
        );

        button.setAttribute(
          "aria-pressed",
          String(active)
        );
      });

    if (this.categorySelect) {
      this.categorySelect.replaceChildren();

      const all = document.createElement("option");
      all.value = "all";
      all.textContent = "All Categories";

      this.categorySelect.append(all);

      for (const category of this.getCategories()) {
        const option = document.createElement(
          "option"
        );

        option.value = category;
        option.textContent = category;

        this.categorySelect.append(option);
      }

      const exists = [
        ...this.categorySelect.options
      ].some(option =>
        option.value === this.categoryFilter
      );

      if (!exists) {
        this.categoryFilter = "all";
      }

      this.categorySelect.value =
        this.categoryFilter;
    }
  }

  setViewMode(mode) {
    if (!["grid", "date"].includes(mode)) {
      throw new Error(
        "Unknown Gallery view mode."
      );
    }

    this.viewMode = mode;
    this.render();

    return mode;
  }

  setCategoryFilter(category) {
    this.categoryFilter =
      category || "all";

    this.render();

    return this.categoryFilter;
  }

  showPhotosByDate() {
    this.setFilter("photo");
    return this.setViewMode("date");
  }

  showVideosByDate() {
    this.setFilter("video");
    return this.setViewMode("date");
  }

  showAllGrid() {
    this.setFilter("all");
    this.setCategoryFilter("all");
    return this.setViewMode("grid");
  }

  /* TOOLBAR */

  createToolbar() {
    if (!this.container?.parentElement) return;

    const parent = this.container.parentElement;

    let toolbar = parent.querySelector(
      ".go-gallery-bulk-toolbar"
    );

    if (!toolbar) {
      toolbar = document.createElement("div");
      toolbar.className =
        "go-gallery-bulk-toolbar";

      parent.insertBefore(
        toolbar,
        this.container
      );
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
      () => this.shareSelected()
        .catch(error => this.report(error))
    );

    this.downloadButton = this.createButton(
      "Download",
      "go-gallery-action",
      () => this.downloadSelected()
        .catch(error => this.report(error))
    );

    this.deleteButton = this.createButton(
      "Delete",
      "go-gallery-action go-delete-btn",
      () => this.deleteSelected()
        .catch(error => this.report(error))
    );

    this.status = document.createElement("span");
    this.status.className =
      "go-gallery-selection-status";

    this.status.setAttribute(
      "role",
      "status"
    );

    this.status.setAttribute(
      "aria-live",
      "polite"
    );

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

    this.selectButton.textContent =
      this.selectionMode
        ? "Done"
        : "Select";

    this.selectButton.classList.toggle(
      "active",
      this.selectionMode
    );

    for (const button of [
      this.selectAllButton,
      this.clearButton,
      this.shareButton,
      this.downloadButton,
      this.deleteButton
    ]) {
      button.hidden = !this.selectionMode;
      button.disabled = this.busy;
    }

    this.shareButton.disabled ||= count === 0;
    this.downloadButton.disabled ||= count === 0;
    this.deleteButton.disabled ||= count === 0;

    this.selectButton.disabled = this.busy;

    this.status.textContent =
      this.selectionMode
        ? `${count} selected`
        : `${this.getFilteredItems().length} items`;
  }

  /* SELECTION */

  toggleSelectionMode() {
    if (this.busy) return false;

    this.selectionMode =
      !this.selectionMode;

    if (!this.selectionMode) {
      this.selected.clear();
    }

    this.render();
    return this.selectionMode;
  }

  toggleSelected(id) {
    if (this.busy) return false;

    if (this.selected.has(id)) {
      this.selected.delete(id);
    } else {
      this.selected.add(id);
    }

    this.render();
    return true;
  }

  selectAll() {
    if (this.busy) return false;

    this.getVisibleItems().forEach(item => {
      this.selected.add(item.id);
    });

    this.selectionMode = true;
    this.render();

    return true;
  }

  clearSelection() {
    if (this.busy) return false;

    this.selected.clear();
    this.render();

    return true;
  }

  selectByNumber(number, type = null) {
    if (this.busy) return false;

    const index = Number(number) - 1;
    const items = this.getVisibleItems(type);

    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= items.length
    ) {
      this.setStatus(
        "That media number is not available."
      );
      return false;
    }

    const item = items[index];

    this.selected.add(item.id);
    this.selectionMode = true;

    this.render();

    this.setStatus(
      `${item.type} ${number} selected`
    );

    return item.id;
  }

  async openByNumber(number, type = null) {
    const index = Number(number) - 1;
    const items = this.getVisibleItems(type);

    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= items.length
    ) {
      return false;
    }

    await this.openItem(items[index].id);
    return true;
  }

  async openSelected() {
    const selected = this.getSelectedItems();

    if (selected.length !== 1) {
      this.setStatus(
        "Select one media item to open."
      );
      return false;
    }

    await this.openItem(selected[0].id);
    return true;
  }

  /* GALLERY SCROLLING */

  scrollGallery(direction = "down", amount = 0.75) {
    const panel =
      this.container?.closest(
        ".gallery-panel"
      ) ||
      document.getElementById(
        "galleryPanel"
      ) ||
      this.container;

    if (!panel) return false;

    const distance =
      Math.max(
        100,
        panel.clientHeight * Number(amount || 0.75)
      );

    const delta =
      direction === "up"
        ? -distance
        : distance;

    panel.scrollBy({
      top: delta,
      behavior: "smooth"
    });

    return true;
  }

  /* LOAD */

  async load() {
    this.items = await goStorage.getAll();

    const valid = new Set(
      this.items.map(item => item.id)
    );

    for (const id of this.selected) {
      if (!valid.has(id)) {
        this.selected.delete(id);
      }
    }

    this.cleanupURLs();
    this.render();

    return this.items;
  }

  setFilter(filter) {
    this.filter = filter;
    this.recentIds = null;
    this.render();
  }

  async showComparison(ids) {
    this.closeViewer();
    return this.comparison.open(ids);
  }

  async showRecent(ids) {
    this.recentIds = [
      ...new Set(ids)
    ];

    this.render();
  }

  clearRecent() {
    this.recentIds = null;
    this.render();
  }

  /* MEDIA PREVIEWS */

  createPreview(item) {
    if (item.type === "audio") {
      const preview =
        document.createElement("div");

      preview.className =
        "gallery-audio-preview";

      preview.textContent =
        `♫ ${item.name || "Voice Note"}`;

      return preview;
    }

    const preview = document.createElement(
      item.type === "video"
        ? "video"
        : "img"
    );

    preview.src = this.getURL(item);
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

  createMediaCard(item, number) {
    const card = this.createButton(
      "",
      "gallery-item",
      () => {
        if (this.selectionMode) {
          this.toggleSelected(item.id);
        } else {
          this.openItem(item.id)
            .catch(error => this.report(error));
        }
      }
    );

    card.dataset.mediaId = String(item.id);
    card.dataset.type = item.type;

    card.classList.toggle(
      "selected",
      this.selected.has(item.id)
    );

    card.setAttribute(
      "aria-label",
      `${item.type} ${number}: ${item.name || "Untitled"}`
    );

    const preview = this.createPreview(item);

    const numberLabel =
      document.createElement("span");

    numberLabel.className =
      "gallery-media-number";

    numberLabel.textContent =
      String(number);

    const label = document.createElement("span");

    label.className = "gallery-label";

    label.textContent =
      item.type === "video"
        ? "▶ Video"
        : item.type === "audio"
          ? "♫ Voice Note"
          : "Photo";

    card.append(
      preview,
      numberLabel,
      label
    );

    if (item.favorite) {
      const star = document.createElement(
        "span"
      );

      star.className =
        "gallery-favorite-indicator";

      star.textContent = "★";

      card.append(star);
    }

    return card;
  }

  /* GRID AND DATE RENDERING */

  render() {
    if (!this.container) return;

    this.container.replaceChildren();

    this.updateNavigation();
    this.updateViewToolbar();
    this.updateToolbar();

    const items = this.getVisibleItems();

    if (!items.length) {
      const empty = document.createElement(
        "div"
      );

      empty.className = "gallery-empty";
      empty.textContent =
        "Nothing here yet";

      this.container.append(empty);
      return;
    }

    if (this.viewMode === "grid") {
      items.forEach((item, index) => {
        this.container.append(
          this.createMediaCard(
            item,
            index + 1
          )
        );
      });

      return;
    }

    const groups = new Map();

    items.forEach((item, index) => {
      const date = this.getDateKey(item);

      if (!groups.has(date)) {
        groups.set(date, []);
      }

      groups.get(date).push({
        item,
        number: index + 1
      });
    });

    for (const [date, group] of groups) {
      const section = document.createElement(
        "section"
      );

      section.className =
        "gallery-date-section";

      const heading = document.createElement(
        "h3"
      );

      heading.className =
        "gallery-date-heading";

      heading.textContent = date;

      const grid = document.createElement(
        "div"
      );

      grid.className =
        "gallery-date-grid";

      for (const entry of group) {
        grid.append(
          this.createMediaCard(
            entry.item,
            entry.number
          )
        );
      }

      section.append(
        heading,
        grid
      );

      this.container.append(section);
    }
  }

  /* DELETE CONFIRMATION */

  notifyPending() {
    this.onPendingDeleteChange?.(
      Boolean(this.pendingDelete?.length)
    );
  }

  clearDeletePrompt() {
    clearTimeout(this.confirmationTimer);
    this.confirmationTimer = null;

    this.confirmationElement?.remove();
    this.confirmationElement = null;

    this.pendingDelete = null;
    this.notifyPending();
  }

  requestDelete(ids) {
    if (this.busy) return false;

    const valid = [
      ...new Set(ids)
    ].filter(id =>
      this.items.some(item =>
        item.id === id
      )
    );

    if (!valid.length) return false;

    this.clearDeletePrompt();

    this.pendingDelete = valid;
    this.notifyPending();

    const overlay = document.createElement(
      "div"
    );

    overlay.className =
      "go-delete-confirmation";

    const panel = document.createElement(
      "div"
    );

    panel.className =
      "go-delete-panel";

    const question = document.createElement(
      "p"
    );

    question.textContent =
      valid.length === 1
        ? "Permanently delete this file?"
        : `Permanently delete ${valid.length} files?`;

    const yes = this.createButton(
      "Yes, Delete",
      "go-delete-btn",
      () => this.confirmPendingDelete()
        .catch(error => this.report(error))
    );

    const no = this.createButton(
      "No, Keep",
      "go-gallery-action",
      () => this.cancelPendingDelete()
    );

    panel.append(
      question,
      yes,
      no
    );

    overlay.append(panel);
    document.body.append(overlay);

    this.confirmationElement = overlay;

    this.confirmationTimer = setTimeout(
      () => this.cancelPendingDelete(),
      this.confirmationTimeout
    );

    no.focus();

    return true;
  }

  async confirmPendingDelete() {
    if (
      !this.pendingDelete ||
      this.busy
    ) {
      return false;
    }

    const ids = [
      ...this.pendingDelete
    ];

    this.clearDeletePrompt();
    this.busy = true;

    try {
      await GoOrganizer.deleteMany(ids);

      ids.forEach(id =>
        this.selected.delete(id)
      );

      this.closeViewer();
      await this.load();

      this.setStatus(
        `${ids.length} file(s) deleted`
      );

      return true;

    } finally {
      this.busy = false;
      this.updateToolbar();
    }
  }

  cancelPendingDelete() {
    if (!this.pendingDelete) return false;

    this.clearDeletePrompt();
    this.setStatus("Deletion canceled");

    return true;
  }

  async deleteSelected() {
    return this.requestDelete(
      this.getSelectedItems().map(
        item => item.id
      )
    );
  }

  /* DOWNLOAD */

  downloadItem(item) {
    const url = URL.createObjectURL(
      item.blob
    );

    const link = document.createElement(
      "a"
    );

    link.href = url;
    link.download =
      item.name || "go-camera-media";

    document.body.append(link);
    link.click();
    link.remove();

    setTimeout(
      () => URL.revokeObjectURL(url),
      60000
    );
  }

  async downloadSelected() {
    for (const item of this.getSelectedItems()) {
      this.downloadItem(item);
    }
  }

  /* SHARE */

  async shareSelected() {
    const items = this.getSelectedItems();

    if (!items.length) return;

    if (
      !navigator.share ||
      !navigator.canShare
    ) {
      this.setStatus(
        "Sharing unavailable. Use Download."
      );

      return;
    }

    const files = items.map(item =>
      new File(
        [item.blob],
        item.name || "go-camera-media",
        {
          type: item.blob.type
        }
      )
    );

    if (!navigator.canShare({ files })) {
      this.setStatus(
        "Device cannot share these files."
      );

      return;
    }

    await navigator.share({
      files,
      title: "Go Camera Media"
    });
  }

  /* GO TIME STUDIO */

  async editItem(id) {
    const item = await goStorage.get(id);

    if (
      !item ||
      !(item.blob instanceof Blob)
    ) {
      throw new Error(
        "Media file unavailable for editing."
      );
    }

    if (
      item.type !== "photo" &&
      item.type !== "video"
    ) {
      throw new Error(
        "Only photos and videos can be edited."
      );
    }

    sessionStorage.setItem(
      STUDIO_MEDIA_KEY,
      JSON.stringify({
        id: item.id,
        type: item.type,
        name: item.name || ""
      })
    );

    window.location.href = STUDIO_PATH;

    return true;
  }

  async editSelected() {
    const items = this.getSelectedItems().filter(
      item =>
        item.type === "photo" ||
        item.type === "video"
    );

    if (items.length !== 1) {
      this.setStatus(
        "Select one photo or video to edit."
      );

      return false;
    }

    return this.editItem(
      items[0].id
    );
  }

  /* FULL-SCREEN VIEWER */

  async openItem(id) {
    const item = await goStorage.get(id);

    if (!item) return;

    this.closeViewer();

    const url = URL.createObjectURL(
      item.blob
    );

    this.viewerURL = url;
    this.viewerItemId = item.id;

    const viewer = document.createElement(
      "div"
    );

    viewer.className =
      "go-media-viewer";

    const close = this.createButton(
      "✕ Close",
      "go-viewer-close",
      () => this.closeViewer()
    );

    const media = document.createElement(
      item.type === "video"
        ? "video"
        : item.type === "audio"
          ? "audio"
          : "img"
    );

    media.src = url;
    media.className = "go-media-full";

    if (
      item.type === "video" ||
      item.type === "audio"
    ) {
      media.controls = true;
      media.muted = false;
      media.preload = "metadata";
    }

    if (item.type === "video") {
      media.playsInline = true;
      media.volume = 1;
    }

    const actions = document.createElement(
      "div"
    );

    actions.className =
      "go-media-actions";

    const favorite = this.createButton(
      item.favorite
        ? "★ Unfavorite"
        : "☆ Favorite",
      "go-gallery-action",
      async () => {
        const updated =
          await GoOrganizer.toggleFavorite(
            item.id
          );

        item.favorite = updated.favorite;

        favorite.textContent =
          item.favorite
            ? "★ Unfavorite"
            : "☆ Favorite";

        await this.load();
      }
    );

    const download = this.createButton(
      "Download",
      "go-gallery-action",
      () => this.downloadItem(item)
    );

    const remove = this.createButton(
      "Delete",
      "go-delete-btn",
      () => this.requestDelete([
        item.id
      ])
    );

    actions.append(
      favorite,
      download
    );

    if (
      item.type === "photo" ||
      item.type === "video"
    ) {
      const edit = this.createButton(
        "✎ Edit in Studio",
        "go-gallery-action go-edit-btn",
        () => this.editItem(item.id)
          .catch(error => this.report(error))
      );

      actions.append(edit);
    }

    actions.append(remove);

    viewer.append(
      close,
      media,
      actions
    );

    document.body.append(viewer);

    this.viewer = viewer;
    this.onSelect?.(item.id);

    if (item.type === "video") {
      media.play().catch(() => {});
    }

    close.focus();
  }

  closeViewer() {
    this.viewer
      ?.querySelectorAll("audio, video")
      .forEach(media => media.pause());

    this.viewer?.remove();

    this.viewer = null;
    this.viewerItemId = null;

    if (this.viewerURL) {
      URL.revokeObjectURL(
        this.viewerURL
      );

      this.viewerURL = null;
    }
  }

  destroy() {
    this.clearDeletePrompt();
    this.closeViewer();
    this.clearURLs();

    this.selected.clear();
    this.comparison.close();

    this.navigation?.remove();
    this.viewToolbar?.remove();
    this.toolbar?.remove();

    this.container?.replaceChildren();
  }
}
