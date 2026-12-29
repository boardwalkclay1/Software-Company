/**
 * GO CAMERA - GALLERY COMPARISON
 * Go Time Software
 *
 * Up to four media items, maximum two videos.
 */

export class GoGalleryComparison {
  constructor(storage) {
    this.storage = storage;
    this.viewer = null;
    this.urls = [];
  }

  clearURLs() {
    this.urls.forEach(url => URL.revokeObjectURL(url));
    this.urls = [];
  }

  close() {
    if (this.viewer) {
      this.viewer.querySelectorAll("video, audio").forEach(media => {
        media.pause();
      });

      this.viewer.remove();
      this.viewer = null;
    }

    this.clearURLs();
  }

  async open(ids) {
    this.close();

    const unique = [...new Set(ids)].slice(0, 4);
    const items = [];

    let videos = 0;

    for (const id of unique) {
      const item = await this.storage.get(id);

      if (!item || !(item.blob instanceof Blob)) continue;
      if (item.type !== "photo" && item.type !== "video") continue;

      if (item.type === "video") {
        if (videos >= 2) continue;
        videos++;
      }

      items.push(item);
    }

    if (!items.length) {
      throw new Error("No media available for comparison.");
    }

    const viewer = document.createElement("div");
    viewer.className = "go-media-viewer go-comparison-viewer";
    viewer.setAttribute("role", "dialog");
    viewer.setAttribute("aria-modal", "true");
    viewer.setAttribute("aria-label", "Media comparison");

    const close = document.createElement("button");
    close.type = "button";
    close.className = "go-viewer-close";
    close.textContent = "✕ Close";
    close.addEventListener("click", () => this.close());

    const grid = document.createElement("div");
    grid.className = "go-comparison-grid";

    for (const item of items) {
      const url = URL.createObjectURL(item.blob);
      this.urls.push(url);

      const cell = document.createElement("div");
      cell.className = "go-comparison-cell";

      const media = document.createElement(
        item.type === "video" ? "video" : "img"
      );

      media.src = url;
      media.className = "go-comparison-media";

      if (item.type === "video") {
        media.controls = true;
        media.playsInline = true;
        media.preload = "metadata";
      } else {
        media.alt = item.name || "Photo";
      }

      const label = document.createElement("span");
      label.className = "go-comparison-label";
      label.textContent = item.name || item.type;

      cell.append(media, label);
      grid.append(cell);
    }

    viewer.append(close, grid);
    document.body.append(viewer);

    this.viewer = viewer;
    close.focus();

    return items;
  }
}
