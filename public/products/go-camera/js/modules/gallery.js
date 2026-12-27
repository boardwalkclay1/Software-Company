/**
 * Go Camera - Gallery
 * Builds an in-app media gallery using stored media.
 */

import { goStorage } from "./storage.js";

export class GoGallery {
  constructor(container) {
    this.container = container;
    this.items = [];
    this.urls = [];
    this.filter = "all";
  }

  clearURLs() {
    this.urls.forEach(url => URL.revokeObjectURL(url));
    this.urls = [];
  }

  async load() {
    this.items = await goStorage.getAll();
    this.render();
  }

  setFilter(filter) {
    this.filter = filter;
    this.render();
  }

  render() {
    if (!this.container) return;

    this.clearURLs();
    this.container.replaceChildren();

    const items = this.items.filter(item => {
      if (this.filter === "all") return true;
      if (this.filter === "favorites") return item.favorite;
      return item.type === this.filter;
    });

    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "gallery-empty";
      empty.textContent = "No media in this category yet.";
      this.container.appendChild(empty);
      return;
    }

    for (const item of items) {
      const card = document.createElement("button");
      card.className = "gallery-item";
      card.type = "button";

      const url = URL.createObjectURL(item.blob);
      this.urls.push(url);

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
        preview.alt = item.name;
        preview.loading = "lazy";
      }

      const label = document.createElement("span");
      label.className = "gallery-label";
      label.textContent = item.type === "video" ? "▶ Video" : "Photo";

      card.append(preview, label);
      card.addEventListener("click", () => this.openItem(item.id));

      this.container.appendChild(card);
    }
  }

  async openItem(id) {
    const item = await goStorage.get(id);
    if (!item) return;

    const url = URL.createObjectURL(item.blob);

    const viewer = document.createElement("div");
    viewer.className = "go-media-viewer";

    const close = document.createElement("button");
    close.textContent = "✕ Close";

    const media = document.createElement(
      item.type === "video" ? "video" : "img"
    );

    media.src = url;
    media.className = "go-media-full";

    if (item.type === "video") {
      media.controls = true;
      media.playsInline = true;
    } else {
      media.alt = item.name;
    }

    const details = document.createElement("div");
    details.className = "go-media-details";

    const title = document.createElement("h3");
    title.textContent = item.name;

    const category = document.createElement("p");
    category.textContent = `Category: ${item.category}`;

    const date = document.createElement("p");
    date.textContent = new Date(item.createdAt).toLocaleString();

    const favorite = document.createElement("button");
    favorite.textContent = item.favorite
      ? "★ Remove Favorite"
      : "☆ Add Favorite";

    favorite.addEventListener("click", async () => {
      const updated = await goStorage.update(item.id, {
        favorite: !item.favorite
      });

      item.favorite = updated.favorite;
      favorite.textContent = item.favorite
        ? "★ Remove Favorite"
        : "☆ Add Favorite";

      await this.load();
    });

    const download = document.createElement("button");
    download.textContent = "Download";

    download.addEventListener("click", () => {
      const a = document.createElement("a");
      a.href = url;
      a.download = item.name;
      a.click();
    });

    const remove = document.createElement("button");
    remove.textContent = "Delete";

    const closeViewer = () => {
      URL.revokeObjectURL(url);
      viewer.remove();
    };

    remove.addEventListener("click", async () => {
      if (!confirm("Delete this media permanently?")) return;
      await goStorage.delete(item.id);
      closeViewer();
      await this.load();
    });

    close.addEventListener("click", closeViewer);

    details.append(title, category, date, favorite, download, remove);
    viewer.append(close, media, details);

    document.body.appendChild(viewer);
  }

  destroy() {
    this.clearURLs();
    this.container?.replaceChildren();
  }
}
