/**
 * GO CAMERA - MEDIA GALLERY
 * Go Time Software
 *
 * Photos, videos, voice notes and favorites.
 * Automatically loads gallery.css.
 */

import { goStorage } from "./storage.js";

const CSS_PATH = "/products/go-camera/css/modules/gallery.css";

function loadGalleryCSS() {
  if (document.querySelector('link[data-go-gallery-css]')) return;

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = CSS_PATH;
  link.dataset.goGalleryCss = "true";
  document.head.appendChild(link);
}

export class GoGallery {
  constructor(container) {
    this.container = container;
    this.items = [];
    this.urls = [];
    this.filter = "all";
    this.onSelect = null;
    this.viewer = null;
    this.viewerURL = null;

    loadGalleryCSS();
    this.createNavigation();
  }

  clearURLs() {
    this.urls.forEach(url => URL.revokeObjectURL(url));
    this.urls = [];
  }

  createNavigation() {
    if (!this.container) return;

    const parent = this.container.parentElement;
    if (!parent) return;

    let navigation = parent.querySelector(".go-gallery-navigation");

    if (navigation) {
      this.navigation = navigation;
      return;
    }

    navigation = document.createElement("nav");
    navigation.className = "go-gallery-navigation";
    navigation.setAttribute("aria-label", "Gallery categories");

    const filters = [
      ["all", "All"],
      ["photo", "Photos"],
      ["video", "Videos"],
      ["audio", "Voice Notes"],
      ["favorites", "Favorites"]
    ];

    filters.forEach(([value, label]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "go-gallery-tab";
      button.dataset.filter = value;
      button.textContent = label;

      button.addEventListener("click", () => {
        this.setFilter(value);
      });

      navigation.appendChild(button);
    });

    parent.insertBefore(navigation, this.container);
    this.navigation = navigation;
  }

  async load() {
    this.items = await goStorage.getAll();
    this.render();
  }

  setFilter(filter) {
    this.filter = filter;
    this.render();
  }

  getFilteredItems() {
    return this.items.filter(item => {
      if (this.filter === "all") return true;

      if (this.filter === "favorites") {
        return Boolean(item.favorite);
      }

      return item.type === this.filter;
    });
  }

  updateNavigation() {
    this.navigation?.querySelectorAll(".go-gallery-tab")
      .forEach(button => {
        const active = button.dataset.filter === this.filter;

        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      });
  }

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

    const items = this.getFilteredItems();

    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "gallery-empty";

      const title = document.createElement("strong");
      title.textContent = "Nothing here yet";

      const description = document.createElement("p");
      description.textContent =
        this.filter === "audio"
          ? "Your saved voice notes will appear here."
          : "Captured media will appear in this section.";

      empty.append(title, description);
      this.container.appendChild(empty);
      return;
    }

    for (const item of items) {
      if (!(item.blob instanceof Blob)) continue;

      const card = document.createElement("button");
      card.type = "button";
      card.className = "gallery-item";
      card.dataset.type = item.type;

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

      card.addEventListener("click", () => {
        this.openItem(item.id).catch(console.error);
      });

      this.container.appendChild(card);
    }
  }

  async openItem(id) {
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

    const close = document.createElement("button");
    close.type = "button";
    close.className = "go-viewer-close";
    close.textContent = "✕ Close";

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

    const favorite = document.createElement("button");
    favorite.type = "button";

    const updateFavoriteLabel = () => {
      favorite.textContent = item.favorite
        ? "★ Remove Favorite"
        : "☆ Add Favorite";
    };

    updateFavoriteLabel();

    favorite.addEventListener("click", async () => {
      try {
        const updated = await goStorage.update(item.id, {
          favorite: !item.favorite
        });

        item.favorite = updated.favorite;
        updateFavoriteLabel();
        await this.load();
      } catch (error) {
        console.error("[Go Camera] Favorite failed:", error);
      }
    });

    const download = document.createElement("button");
    download.type = "button";
    download.textContent = "Download";

    download.addEventListener("click", () => {
      const link = document.createElement("a");
      link.href = url;
      link.download = item.name || "go-camera-media";
      link.click();
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "go-delete-btn";
    remove.textContent = "Delete";

    remove.addEventListener("click", async () => {
      if (!window.confirm("Permanently delete this media?")) return;

      try {
        await goStorage.delete(item.id);
        this.closeViewer();
        await this.load();
      } catch (error) {
        console.error("[Go Camera] Delete failed:", error);
      }
    });

    close.addEventListener("click", () => this.closeViewer());

    viewer.addEventListener("click", event => {
      if (event.target === viewer) {
        this.closeViewer();
      }
    });

    actions.append(favorite, download, remove);
    details.append(title, category, date, actions);
    viewer.append(close, media, details);

    document.body.appendChild(viewer);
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
  }

  destroy() {
    this.closeViewer();
    this.clearURLs();
    this.navigation?.remove();
    this.container?.replaceChildren();
  }
}
