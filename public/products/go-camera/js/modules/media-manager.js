/**
 * GO CAMERA - MEDIA MANAGER
 * Go Time Software
 *
 * Independent controller for selecting,
 * deleting and editing Gallery media.
 *
 * Uses existing GoGallery methods.
 * No automatic deletion.
 */

export class GoMediaManager {
  constructor(gallery) {
    if (!gallery) {
      throw new Error("Gallery instance required.");
    }

    this.gallery = gallery;
  }

  /* NUMBER WORDS */

  parseNumber(value) {
    if (typeof value === "number") {
      return Number.isInteger(value) ? value : null;
    }

    const words = {
      one: 1, two: 2, three: 3, four: 4,
      five: 5, six: 6, seven: 7, eight: 8,
      nine: 9, ten: 10, eleven: 11,
      twelve: 12, thirteen: 13, fourteen: 14,
      fifteen: 15, sixteen: 16, seventeen: 17,
      eighteen: 18, nineteen: 19, twenty: 20,
      thirty: 30, forty: 40, fifty: 50,
      sixty: 60, seventy: 70, eighty: 80,
      ninety: 90, hundred: 100
    };

    const text = String(value ?? "")
      .toLowerCase()
      .replace(/-/g, " ")
      .trim();

    if (/^\d+$/.test(text)) {
      return Number(text);
    }

    let total = 0;
    let current = 0;

    for (const word of text.split(/\s+/)) {
      if (!(word in words)) return null;

      if (word === "hundred") {
        current = Math.max(1, current) * 100;
      } else {
        current += words[word];
      }
    }

    total += current;
    return total > 0 ? total : null;
  }

  parseNumbers(value) {
    if (Array.isArray(value)) {
      const numbers = value.map(item => this.parseNumber(item));

      if (numbers.some(number => number == null || number < 1)) {
        throw new Error("Invalid media numbers.");
      }

      return [...new Set(numbers)];
    }

    const text = String(value ?? "")
      .toLowerCase()
      .replace(/\band\b/g, ",")
      .replace(/&/g, ",")
      .trim();

    const parts = text.includes(",")
      ? text.split(",")
      : /^\d+(?:\s+\d+)+$/.test(text)
        ? text.split(/\s+/)
        : [text];

    const numbers = parts.map(part =>
      this.parseNumber(part.trim())
    );

    if (
      !numbers.length ||
      numbers.some(number => number == null || number < 1)
    ) {
      throw new Error("Invalid media number list.");
    }

    return [...new Set(numbers)];
  }

  /* SELECTION */

  async selectNumbers(value, type = null) {
    await this.gallery.load();

    const numbers = this.parseNumbers(value);
    const items = this.gallery.getVisibleItems(type);

    const ids = numbers.map(number => {
      const item = items[number - 1];

      if (!item) {
        throw new Error(
          `${type || "Media"} ${number} is unavailable.`
        );
      }

      return item.id;
    });

    this.gallery.selectionMode = true;

    for (const id of ids) {
      this.gallery.selected.add(id);
    }

    this.gallery.render();
    return ids;
  }

  async selectRange(start, end, type = null) {
    const first = this.parseNumber(start);
    const last = this.parseNumber(end);

    if (
      first == null ||
      last == null ||
      first < 1 ||
      last < first ||
      last - first > 999
    ) {
      throw new Error("Invalid media range.");
    }

    const numbers = Array.from(
      { length: last - first + 1 },
      (_, index) => first + index
    );

    return this.selectNumbers(numbers, type);
  }

  async selectAll(type = null) {
    await this.gallery.load();

    const items = this.gallery.getVisibleItems(type);

    this.gallery.selectionMode = true;

    for (const item of items) {
      this.gallery.selected.add(item.id);
    }

    this.gallery.render();
    return items.map(item => item.id);
  }

  clearSelection() {
    this.gallery.clearSelection();
    return true;
  }

  /* DELETION */

  async deleteSelected(type = null) {
    await this.gallery.load();

    const ids = this.gallery.getSelectedItems()
      .filter(item => !type || item.type === type)
      .map(item => item.id);

    if (!ids.length) {
      throw new Error("No media selected for deletion.");
    }

    return this.gallery.requestDelete(ids);
  }

  confirmDelete() {
    return this.gallery.confirmPendingDelete();
  }

  cancelDelete() {
    return this.gallery.cancelPendingDelete();
  }

  /* STUDIO HANDOFF */

  async editSelected(type = null) {
    await this.gallery.load();

    const items = this.gallery.getSelectedItems()
      .filter(item => !type || item.type === type);

    if (!items.length) {
      throw new Error("Select media to edit.");
    }

    const types = new Set(items.map(item => item.type));

    if (types.size !== 1) {
      throw new Error(
        "Select photos or videos, not both."
      );
    }

    const mediaType = items[0].type;

    if (mediaType === "photo" && items.length > 4) {
      throw new Error("Maximum 4 photos per Studio session.");
    }

    if (mediaType === "video" && items.length > 2) {
      throw new Error("Maximum 2 videos per Studio session.");
    }

    return this.gallery.editItems(
      items.map(item => item.id)
    );
  }
}
