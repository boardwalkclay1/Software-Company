/**
 * GO CAMERA - MEDIA GALLERY
 * Go Time Software
 *
 * Gallery UI, selection, date views, media viewer,
 * downloads, sharing, confirmed deletion,
 * and Go Time Studio multi-media handoff.
 *
 * Category definitions live in categories.js.
 * Voice commands live in JSON/action modules.
 */

import { goStorage } from "./storage.js";
import { GoOrganizer } from "./organizer.js";
import { GoGalleryComparison } from "./gallery-comparison.js";
import { getCategories } from "./categories.js";
import { getSettings, updateSettings } from "./settings.js";

const STUDIO_PATH = "/products/go-camera/editor/";
const STUDIO_MEDIA_KEY = "go-time-studio-media";

const MAX_EDIT_PHOTOS = 4;
const MAX_EDIT_VIDEOS = 2;

export class GoGallery {
  constructor(container) {
    this.container = container;
    this.items = [];
    this.urls = new Map();

    this.filter = "all";
    this.viewMode = "grid";
    this.smartExpanded = new Set();
    this.categoryFilter = "all";
    this.sortBy = getSettings().gallery.sortBy;
    if (!["newest", "oldest", "name"].includes(this.sortBy)) this.sortBy = "newest";
    this.recentIds = null;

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

    this.navigation = null;
    this.viewToolbar = null;
    this.toolbar = null;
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
    const valid = new Set(this.items.map(item => item.id));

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
    for (const raw of [
      item.timestamp, item.metadata?.timestamp, item.createdAt,
      item.metadata?.createdAt, item.date, item.metadata?.date
    ]) {
      if (raw == null || raw === "") continue;
      const date = new Date(raw);
      if (!Number.isNaN(date.getTime())) return date;
    }
    return null;
  }

  getDateKey(item) {
    const date = this.getItemDate(item);

    if (!date) return "Unknown date";

    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");
  }

  getFilteredItems() {
    let items = this.items.filter(item => {
      if (this.filter === "favorites") {
        return Boolean(item.favorite);
      }

      return this.filter === "all" ||
        item.type === this.filter;
    });

    if (this.categoryFilter !== "all") {
      items = items.filter(item =>
        this.getItemCategory(item) === this.categoryFilter
      );
    }

    if (this.recentIds) {
      items = items.filter(item =>
        this.recentIds.includes(item.id)
      );

      items.sort((a, b) =>
        this.recentIds.indexOf(a.id) -
        this.recentIds.indexOf(b.id)
      );
    } else if (this.sortBy === "name") {
      items.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    } else {
      const direction = this.sortBy === "oldest" ? 1 : -1;
      items.sort((a, b) =>
        direction * ((this.getItemDate(a)?.getTime() || 0) -
        (this.getItemDate(b)?.getTime() || 0))
      );
    }

    return items;
  }

  getVisibleItems(type = null) {
    const items = this.getFilteredItems().filter(
      item => item.blob instanceof Blob &&
        (this.viewMode !== "places" || this.getItemLocation(item))
    );

    return !type || type === "all"
      ? items
      : items.filter(item => item.type === type);
  }

  getSelectedItems() {
    return this.items.filter(item =>
      this.selected.has(item.id)
    );
  }

  getItemLocation(item) {
    const location = item.location || item.metadata?.location;
    const { latitude, longitude } = location || {};
    return typeof latitude === "number" && Number.isFinite(latitude) &&
      typeof longitude === "number" && Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
      ? location : null;
  }

  /* NAVIGATION */

  createNavigation() {
    const parent = this.container?.parentElement;
    if (!parent) return;

    const nav =
      parent.querySelector(".go-gallery-navigation") ||
      document.createElement("nav");

    nav.className = "go-gallery-navigation";
    nav.setAttribute("aria-label", "Gallery categories");
    nav.replaceChildren();

    for (const [filter, label] of [
      ["all", "🖼️ All Media"],
      ["photo", "📸 Photos"],
      ["video", "🎬 Videos"],
      ["audio", "🎙️ Voice Notes"],
      ["favorites", "⭐ Golden Moments"]
    ]) {
      const button = this.createButton(
        label,
        "go-gallery-tab",
        () => this.setFilter(filter)
      );

      button.dataset.filter = filter;
      nav.append(button);
    }

    for (const [mode, label] of [["rewind", "📅 Time Rewind"], ["places", "📍 Places in Time"]]) {
      const button = this.createButton(label, "go-gallery-tab", () => {
        this.setFilter("all");
        this.setViewMode(mode);
      });
      button.dataset.smartView = mode;
      nav.append(button);
    }

    if (!nav.isConnected) {
      parent.insertBefore(nav, this.container);
    }

    this.navigation = nav;
  }

  createViewToolbar() {
    const parent = this.container?.parentElement;
    if (!parent) return;

    const bar =
      parent.querySelector(".go-gallery-view-toolbar") ||
      document.createElement("div");

    bar.className = "go-gallery-view-toolbar";
    bar.replaceChildren();

    for (const [mode, label] of [
      ["grid", "Grid"],
      ["date", "By Date"]
    ]) {
      const button = this.createButton(
        label,
        "go-gallery-action",
        () => this.setViewMode(mode)
      );

      button.dataset.view = mode;
      bar.append(button);
    }

    const select = document.createElement("select");
    select.className = "go-gallery-category-filter";
    select.setAttribute("aria-label", "Filter by category");

    select.addEventListener("change", () => {
      this.setCategoryFilter(select.value);
    });

    bar.append(select);

    const sort = document.createElement("select");
    sort.className = "go-gallery-category-filter";
    sort.setAttribute("aria-label", "Sort gallery");
    for (const [value, label] of [["newest", "Newest first"], ["oldest", "Oldest first"], ["name", "Name"]]) {
      sort.append(new Option(label, value));
    }
    sort.value = this.sortBy;
    sort.addEventListener("change", () => {
      try {
        this.setSortBy(sort.value);
      } catch (error) {
        sort.value = this.sortBy;
        this.report(error);
      }
    });
    bar.append(sort);

    if (!bar.isConnected) {
      parent.insertBefore(bar, this.container);
    }

    this.viewToolbar = bar;
    this.categorySelect = select;
    this.sortSelect = sort;
  }

  updateNavigation() {
    this.navigation
      ?.querySelectorAll("[data-filter]")
      .forEach(button => {
        const active =
          button.dataset.filter === this.filter && !["rewind", "places"].includes(this.viewMode);

        button.classList.toggle("active", active);
        button.setAttribute(
          "aria-pressed",
          String(active)
        );
      });
    this.navigation?.querySelectorAll("[data-smart-view]").forEach(button => {
      const active = button.dataset.smartView === this.viewMode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  updateViewToolbar() {
    this.viewToolbar
      ?.querySelectorAll("[data-view]")
      .forEach(button => {
        const active =
          button.dataset.view === this.viewMode;

        button.classList.toggle("active", active);
        button.setAttribute(
          "aria-pressed",
          String(active)
        );
      });

    if (!this.categorySelect) return;

    const categories = new Set(getCategories());

    for (const item of this.items) {
      categories.add(this.getItemCategory(item));
    }

    this.categorySelect.replaceChildren();

    for (const category of ["all", ...categories]) {
      const option = document.createElement("option");

      option.value = category;
      option.textContent =
        category === "all"
          ? "All Categories"
          : category;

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

    this.categorySelect.value = this.categoryFilter;
  }

  setFilter(filter) {
    this.filter = filter;
    this.recentIds = null;
    if (["rewind", "places"].includes(this.viewMode)) this.viewMode = "grid";
    this.render();
  }

  setSortBy(value) {
    if (!["newest", "oldest", "name"].includes(value)) throw new Error("Invalid gallery sort order.");
    updateSettings("gallery", { sortBy: value });
    this.sortBy = value;
    if (this.sortSelect) this.sortSelect.value = value;
    const setting = document.getElementById("gallerySortSetting");
    if (setting) setting.value = value;
    this.render();
    return value;
  }

  setViewMode(mode) {
    if (!["grid", "date", "rewind", "places"].includes(mode)) {
      throw new Error("Invalid Gallery view.");
    }

    this.viewMode = mode;
    this.render();

    return mode;
  }

  setCategoryFilter(category) {
    this.categoryFilter = category || "all";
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
    this.categoryFilter = "all";

    return this.setViewMode("grid");
  }

  /* TOOLBAR */

  createToolbar() {
    const parent = this.container?.parentElement;
    if (!parent) return;

    const bar =
      parent.querySelector(".go-gallery-bulk-toolbar") ||
      document.createElement("div");

    bar.className = "go-gallery-bulk-toolbar";
    bar.replaceChildren();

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

    this.editButton = this.createButton(
      "Edit in Studio",
      "go-gallery-action go-edit-btn",
      () => this.editSelected()
        .catch(error => this.report(error))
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
    this.status.className = "go-gallery-selection-status";
    this.status.setAttribute("role", "status");
    this.status.setAttribute("aria-live", "polite");

    bar.append(
      this.selectButton,
      this.selectAllButton,
      this.clearButton,
      this.editButton,
      this.shareButton,
      this.downloadButton,
      this.deleteButton,
      this.status
    );

    if (!bar.isConnected) {
      parent.insertBefore(bar, this.container);
    }

    this.toolbar = bar;
    this.updateToolbar();
  }

  updateToolbar() {
    if (!this.toolbar) return;

    const count = this.selected.size;

    this.selectButton.textContent =
      this.selectionMode ? "Done" : "Select";

    this.selectButton.classList.toggle(
      "active",
      this.selectionMode
    );

    this.selectButton.disabled = this.busy;

    for (const button of [
      this.selectAllButton,
      this.clearButton,
      this.editButton,
      this.shareButton,
      this.downloadButton,
      this.deleteButton
    ]) {
      button.hidden = !this.selectionMode;
      button.disabled = this.busy;
    }

    for (const button of [
      this.editButton,
      this.shareButton,
      this.downloadButton,
      this.deleteButton
    ]) {
      button.disabled ||= count === 0;
    }

    this.status.textContent = this.selectionMode
      ? `${count} selected`
      : `${this.getFilteredItems().length} items`;
  }

  /* SELECTION */

  toggleSelectionMode() {
    if (this.busy) return false;

    this.selectionMode = !this.selectionMode;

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
    const index = Number(number) - 1;
    const item = this.getVisibleItems(type)[index];

    if (
      !Number.isInteger(index) ||
      !item ||
      this.busy
    ) {
      return false;
    }

    this.selected.add(item.id);
    this.selectionMode = true;
    this.render();

    this.setStatus(`${item.type} ${number} selected`);
    return item.id;
  }

  selectByNumbers(numbers, type = null) {
    if (!Array.isArray(numbers) || this.busy) {
      return false;
    }

    const visible = this.getVisibleItems(type);
    const indexes = [...new Set(numbers.map(Number))];

    if (
      !indexes.length ||
      indexes.some(number =>
        !Number.isInteger(number) ||
        number < 1 ||
        number > visible.length
      )
    ) {
      throw new Error(
        "One or more media numbers are unavailable."
      );
    }

    const ids = indexes.map(number =>
      visible[number - 1].id
    );

    for (const id of ids) {
      this.selected.add(id);
    }

    this.selectionMode = true;
    this.render();

    this.setStatus(
      `${ids.length} media item(s) selected`
    );

    return ids;
  }

  selectRange(start, end, type = null) {
    const first = Number(start);
    const last = Number(end);

    if (
      !Number.isInteger(first) ||
      !Number.isInteger(last) ||
      first < 1 ||
      last < first ||
      last - first + 1 > 1000
    ) {
      throw new Error(
        "Invalid media selection range."
      );
    }

    const numbers = [];

    for (
      let number = first;
      number <= last;
      number++
    ) {
      numbers.push(number);
    }

    return this.selectByNumbers(numbers, type);
  }

  async openByNumber(number, type = null) {
    const index = Number(number) - 1;
    const item = this.getVisibleItems(type)[index];

    if (!Number.isInteger(index) || !item) {
      return false;
    }

    await this.openItem(item.id);
    return true;
  }

  async openSelected() {
    const items = this.getSelectedItems();

    if (items.length !== 1) {
      return false;
    }

    await this.openItem(items[0].id);
    return true;
  }

  /* SCROLLING */

  scrollGallery(direction = "down", amount = 0.75) {
    const panel =
      this.container?.closest(".gallery-panel") ||
      document.getElementById("galleryPanel") ||
      this.container;

    if (!panel) return false;

    const multiplier =
      direction === "up" ? -1 : 1;

    const distance = Math.max(
      100,
      panel.clientHeight * Number(amount || 0.75)
    );

    panel.scrollBy({
      top: multiplier * distance,
      behavior: "smooth"
    });

    return true;
  }

  /* LOAD AND RENDER */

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

  createPreview(item) {
    if (item.type === "audio") {
      const div = document.createElement("div");
      div.className = "gallery-audio-preview";
      div.textContent = `♫ ${item.name || "Voice Note"}`;
      return div;
    }

    const preview = document.createElement(
      item.type === "video" ? "video" : "img"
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
      () => this.selectionMode
        ? this.toggleSelected(item.id)
        : this.openItem(item.id)
          .catch(error => this.report(error))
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
    if (this.selectionMode) {
      card.setAttribute("aria-pressed", String(this.selected.has(item.id)));
    }

    const numberLabel = document.createElement("span");
    numberLabel.className = "gallery-media-number";
    numberLabel.textContent = String(number);

    const label = document.createElement("span");
    label.className = "gallery-label";

    label.textContent =
      item.type === "video"
        ? "▶ Video"
        : item.type === "audio"
          ? "♫ Voice Note"
          : "Photo";

    card.append(
      this.createPreview(item),
      numberLabel,
      label
    );

    if (this.selected.has(item.id)) {
      const check = document.createElement("span");
      check.className = "gallery-selected-check";
      check.setAttribute("aria-hidden", "true");
      check.textContent = "✓";
      card.append(check);
    }

    if (item.favorite) {
      const star = document.createElement("span");
      star.className = "gallery-favorite-indicator";
      star.textContent = "★";
      card.append(star);
    }

    return card;
  }

  renderSmartView(items) {
    const groups = new Map();
    items.forEach((item, index) => {
      let labels;
      if (this.viewMode === "rewind") {
        const date = this.getItemDate(item);
        if (!date) labels = ["Unknown date"];
        else {
          const hour = date.getHours();
          const period = hour < 5 ? "Late Night (00:00–04:59)" :
            hour < 12 ? "Morning (05:00–11:59)" :
            hour < 17 ? "Afternoon (12:00–16:59)" :
            hour < 21 ? "Evening (17:00–20:59)" : "Late Night (21:00–23:59)";
          labels = [
            String(date.getFullYear()),
            date.toLocaleString(undefined, { month: "long" }),
            date.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }),
            period
          ];
        }
      } else {
        const location = this.getItemLocation(item);
        if (!location) return;
        labels = [`Approximate area ${location.latitude.toFixed(1)}°, ${location.longitude.toFixed(1)}°`];
      }
      let node = groups;
      for (const label of labels) {
        if (!node.has(label)) node.set(label, { children: new Map(), items: [] });
        const group = node.get(label);
        group.items.push({ item, number: index + 1 });
        node = group.children;
      }
    });
    if (!groups.size) {
      const empty = document.createElement("p");
      empty.className = "gallery-empty";
      empty.textContent = this.viewMode === "places"
        ? "No location-tagged memories yet. Location is saved only when enabled in settings; disabling it does not remove existing locations."
        : "No memories saved yet.";
      this.container.append(empty);
      return;
    }
    const renderGroups = (parent, entries, path = [this.viewMode]) => {
      for (const [label, group] of entries) {
        const key = JSON.stringify([...path, label]);
        const details = document.createElement("details");
        details.className = "memory-group";
        details.open = this.smartExpanded.has(key);
        details.addEventListener("toggle", () => {
          if (details.open) this.smartExpanded.add(key);
          else this.smartExpanded.delete(key);
        });
        const summary = document.createElement("summary");
        summary.textContent = `${label} · ${group.items.length}`;
        details.append(summary);
        if (group.children.size) renderGroups(details, group.children, [...path, label]);
        else {
          const grid = document.createElement("div");
          grid.className = "gallery-date-grid";
          for (const entry of group.items) grid.append(this.createMediaCard(entry.item, entry.number));
          details.append(grid);
        }
        parent.append(details);
      }
    };
    renderGroups(this.container, groups);
  }

  render() {
    if (!this.container) return;

    this.container.replaceChildren();
    this.updateNavigation();
    this.updateViewToolbar();
    this.updateToolbar();

    const items = this.getVisibleItems();

    if (this.viewMode === "rewind" || this.viewMode === "places") {
      this.renderSmartView(items);
      return;
    }

    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "gallery-empty";
      empty.textContent = "Nothing here yet";
      this.container.append(empty);
      return;
    }

    if (this.viewMode === "grid") {
      items.forEach((item, index) => {
        this.container.append(
          this.createMediaCard(item, index + 1)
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
      const section = document.createElement("section");
      section.className = "gallery-date-section";

      const heading = document.createElement("h3");
      heading.className = "gallery-date-heading";
      heading.textContent = date;

      const grid = document.createElement("div");
      grid.className = "gallery-date-grid";

      for (const entry of group) {
        grid.append(
          this.createMediaCard(
            entry.item,
            entry.number
          )
        );
      }

      section.append(heading, grid);
      this.container.append(section);
    }
  }

  /* CONFIRMED DELETION */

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

    const valid = [...new Set(ids)].filter(id =>
      this.items.some(item => item.id === id)
    );

    if (!valid.length) return false;

    this.clearDeletePrompt();
    this.pendingDelete = valid;
    this.notifyPending();

    const overlay = document.createElement("div");
    overlay.className = "go-delete-confirmation";

    const panel = document.createElement("div");
    panel.className = "go-delete-panel";

    const question = document.createElement("p");
    question.textContent = valid.length === 1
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

    panel.append(question, yes, no);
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
    if (!this.pendingDelete || this.busy) {
      return false;
    }

    const ids = [...this.pendingDelete];

    this.clearDeletePrompt();
    this.busy = true;

    try {
      await GoOrganizer.deleteMany(ids);

      ids.forEach(id => {
        this.selected.delete(id);
      });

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
      this.getSelectedItems().map(item => item.id)
    );
  }

  /* DOWNLOAD AND SHARE */

  downloadItem(item) {
    const url = URL.createObjectURL(item.blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = item.name || "go-camera-media";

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

  async shareSelected() {
    const items = this.getSelectedItems();
    if (!items.length) return;

    if (!navigator.share || !navigator.canShare) {
      this.setStatus("Sharing unavailable. Use Download.");
      return;
    }

    const files = items.map(item =>
      new File(
        [item.blob],
        item.name || "go-camera-media",
        { type: item.blob.type }
      )
    );

    if (!navigator.canShare({ files })) {
      this.setStatus("Device cannot share these files.");
      return;
    }

    await navigator.share({
      files,
      title: "Go Camera Media"
    });
  }

  /* GO TIME STUDIO HANDOFF */

  async editItems(ids = []) {
    if (!Array.isArray(ids) || !ids.length) {
      throw new Error(
        "Select photos or videos to edit."
      );
    }

    const uniqueIds = [...new Set(ids)];
    const items = [];

    for (const id of uniqueIds) {
      const item = await goStorage.get(id);

      if (!item || !(item.blob instanceof Blob)) {
        throw new Error(
          "One or more selected media files are unavailable."
        );
      }

      items.push(item);
    }

    const types = new Set(
      items.map(item => item.type)
    );

    if (types.size !== 1) {
      throw new Error(
        "Select photos or videos, not both, for one editing session."
      );
    }

    const type = items[0].type;

    if (!["photo", "video"].includes(type)) {
      throw new Error(
        "Only photos and videos can be edited."
      );
    }

    const maximum =
      type === "photo"
        ? MAX_EDIT_PHOTOS
        : MAX_EDIT_VIDEOS;

    if (items.length > maximum) {
      throw new Error(
        type === "photo"
          ? "Go Time Studio supports up to 4 photos per session."
          : "Go Time Studio supports up to 2 videos per session."
      );
    }

    /*
     * Store media identifiers only.
     * Original media remains in Go Camera storage.
     */

    const handoff = {
      version: 2,
      type,
      ids: items.map(item => item.id),
      names: items.map(item => item.name || "")
    };

    sessionStorage.setItem(
      STUDIO_MEDIA_KEY,
      JSON.stringify(handoff)
    );

    window.location.href = STUDIO_PATH;

    return true;
  }

  async editItem(id) {
    return this.editItems([id]);
  }

  async editSelected() {
    const items = this.getSelectedItems();

    if (!items.length) {
      this.setStatus(
        "Select photos or videos to edit."
      );
      return false;
    }

    return this.editItems(
      items.map(item => item.id)
    );
  }

  async renamePhoto(id, name) {
    const value = String(name ?? "").trim();
    if (!value || value.length > 200 || /[\/\\\x00-\x1f]/.test(value)) {
      throw new Error("Enter a photo name of 1–200 characters without slashes or control characters.");
    }
    const item = await goStorage.get(id);
    if (!item || item.type !== "photo") throw new Error("Photo not found.");
    const extension = /\.[a-z0-9]{1,10}$/i.exec(item.name || "")?.[0] || "";
    const filename = /\.[a-z0-9]{1,10}$/i.test(value) ? value : value + extension;
    if (filename.length > 200) throw new Error("Photo name is too long.");
    const updated = await goStorage.update(id, { name: filename });
    await this.load();
    if (this.viewerItemId === id) {
      const title = this.viewer?.querySelector(".go-media-name");
      const image = this.viewer?.querySelector("img.go-media-full");
      if (title) title.textContent = updated.name;
      if (image) image.alt = updated.name;
    }
    this.setStatus(`Renamed photo: ${updated.name}`);
    return updated;
  }

  showRenamePhoto(item) {
    const dialog = document.createElement("dialog");
    dialog.className = "command-book rename-photo";
    const form = document.createElement("form");
    const title = document.createElement("h2");
    title.textContent = "Rename photo";
    const label = document.createElement("label");
    label.textContent = "Photo name";
    const input = document.createElement("input");
    input.type = "text";
    input.required = true;
    input.maxLength = 200;
    input.value = item.name || "";
    label.append(input);
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    const buttons = document.createElement("div");
    buttons.className = "photoshoot-buttons";
    const save = document.createElement("button");
    save.type = "submit";
    save.textContent = "Save name";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", () => dialog.close());
    buttons.append(save, cancel);
    form.append(title, label, status, buttons);
    dialog.append(form);
    document.body.append(dialog);
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      save.disabled = true;
      cancel.disabled = true;
      try {
        const updated = await this.renamePhoto(item.id, input.value);
        item.name = updated.name;
        dialog.close();
      } catch (error) {
        status.textContent = error.message;
      } finally {
        save.disabled = false;
        cancel.disabled = false;
      }
    });
    dialog.showModal();
    input.focus();
    input.select();
  }

  /* FULL-SCREEN VIEWER */

  async openItem(id) {
    const item = await goStorage.get(id);
    if (!item) return;

    this.closeViewer();

    this.viewerURL = URL.createObjectURL(item.blob);
    this.viewerItemId = item.id;

    const viewer = document.createElement("div");
    viewer.className = "go-media-viewer";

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

    media.src = this.viewerURL;
    media.className = "go-media-full";
    if (item.type === "photo") media.alt = item.name || "Photo";
    const name = document.createElement("p");
    name.className = "go-media-name";
    name.textContent = item.name || "Untitled";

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

    const actions = document.createElement("div");
    actions.className = "go-media-actions";

    const favorite = this.createButton(
      item.favorite
        ? "★ Unfavorite"
        : "☆ Favorite",
      "go-gallery-action",
      async () => {
        const updated =
          await GoOrganizer.toggleFavorite(item.id);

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
      () => goStorage.get(item.id)
        .then(current => {
          if (!current) throw new Error("Media not found.");
          return this.downloadItem(current);
        })
        .catch(error => this.report(error))
    );

    const remove = this.createButton(
      "Delete",
      "go-delete-btn",
      () => this.requestDelete([item.id])
    );

    actions.append(favorite, download);

    if (item.type === "photo") {
      actions.append(this.createButton(
        "Rename",
        "go-gallery-action",
        () => this.showRenamePhoto(item)
      ));
      actions.append(this.createButton(
        "Quick Edit",
        "go-gallery-action",
        () => {
          if (!this.onQuickEdit) return this.report(new Error("Quick Edit unavailable."));
          return this.onQuickEdit().catch(error => this.report(error));
        }
      ));
    }

    if (["photo", "video"].includes(item.type)) {
      actions.append(
        this.createButton(
          "✎ Edit in Studio",
          "go-gallery-action go-edit-btn",
          () => this.editItem(item.id)
            .catch(error => this.report(error))
        )
      );
    }

    actions.append(remove);

    viewer.append(close, name, media, actions);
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
      URL.revokeObjectURL(this.viewerURL);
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
