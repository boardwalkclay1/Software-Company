/**
 * Go Camera - Sharing
 * Native sharing with download fallback.
 */

import { goStorage } from "./storage.js";

export class GoSharing {
  static createFile(item) {
    const extension = item.type === "video" ? "webm" : "jpg";

    const name = item.name.includes(".")
      ? item.name
      : `${item.name}.${extension}`;

    return new File([item.blob], name, {
      type: item.blob.type
    });
  }

  static async share(id) {
    const item = await goStorage.get(id);
    if (!item) throw new Error("Media not found.");

    const file = this.createFile(item);

    if (
      navigator.share &&
      navigator.canShare &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        files: [file],
        title: "Go Camera",
        text: "Shared from Go Camera"
      });

      return true;
    }

    this.download(item);
    return false;
  }

  static download(item) {
    const file = this.createFile(item);
    const url = URL.createObjectURL(file);

    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = file.name;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  static async shareMultiple(ids) {
    const items = await Promise.all(
      ids.map(id => goStorage.get(id))
    );

    const validItems = items.filter(Boolean);
    if (!validItems.length) throw new Error("No media selected.");

    const files = validItems.map(item => this.createFile(item));

    if (
      navigator.share &&
      navigator.canShare &&
      navigator.canShare({ files })
    ) {
      await navigator.share({
        files,
        title: "Go Camera Media"
      });

      return true;
    }

    validItems.forEach(item => this.download(item));
    return false;
  }
}
