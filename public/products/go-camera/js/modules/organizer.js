/**
 * GO CAMERA - MEDIA ORGANIZER
 * Go Time Software
 *
 * Favorites, categories and media organization.
 *
 * Supports spoken deletion confirmation.
 * Actual deletion remains controlled by Gallery.
 */

import { goStorage } from "./storage.js";

export class GoOrganizer {

  /* FAVORITES */

  static async setFavorite(id, enabled = true) {
    if (id == null) {
      throw new Error("Media ID required.");
    }

    return goStorage.update(id, {
      favorite: Boolean(enabled)
    });
  }

  static async toggleFavorite(id) {
    if (id == null) {
      throw new Error("Media ID required.");
    }

    const item = await goStorage.get(id);

    if (!item) {
      throw new Error("Media not found.");
    }

    return this.setFavorite(id, !item.favorite);
  }

  /* CATEGORIES */

  static async setCategory(id, category) {
    if (id == null) {
      throw new Error("Media ID required.");
    }

    const name = String(category || "").trim();

    if (!name) {
      throw new Error("Category cannot be empty.");
    }

    return goStorage.update(id, {
      category: name
    });
  }

  /* MEDIA LOOKUPS */

  static async getFavorites() {
    const items = await goStorage.getAll();

    return items.filter(item =>
      Boolean(item.favorite)
    );
  }

  static async getByCategory(category) {
    const items = await goStorage.getAll();
    const name = String(category || "").trim();

    return items.filter(item =>
      item.category === name
    );
  }

  static async getRecent(type = "all", count = 10) {
    const items = await goStorage.getAll();

    const limit = Math.max(
      0,
      Number(count) || 0
    );

    return items
      .filter(item =>
        type === "all" || item.type === type
      )
      .slice(0, limit);
  }

  /* BULK FAVORITES */

  static async favoriteMany(ids, enabled = true) {
    if (!Array.isArray(ids)) {
      throw new Error("Media IDs must be an array.");
    }

    const uniqueIds = [
      ...new Set(ids.filter(id => id != null))
    ];

    const results = [];

    for (const id of uniqueIds) {
      results.push(
        await this.setFavorite(id, enabled)
      );
    }

    return results;
  }

  /* SPOKEN DELETION CONFIRMATION */

  static speakDeleteConfirmation(count = 1) {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      typeof SpeechSynthesisUtterance === "undefined"
    ) {
      return false;
    }

    const total = Math.max(
      1,
      Number(count) || 1
    );

    const question = total === 1
      ? "Do you want to permanently delete this file? Say yes to delete or no to keep it."
      : `Do you want to permanently delete these ${total} files? Say yes to delete or no to keep them.`;

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(
      question
    );

    utterance.lang = "en-US";
    utterance.rate = 0.95;
    utterance.pitch = 1;
    utterance.volume = 1;

    window.speechSynthesis.speak(utterance);

    return true;
  }

  /* CONFIRMED BULK DELETION */

  static async deleteMany(ids) {
    if (!Array.isArray(ids)) {
      throw new Error("Media IDs must be an array.");
    }

    const uniqueIds = [
      ...new Set(ids.filter(id => id != null))
    ];

    if (!uniqueIds.length) {
      return 0;
    }

    let deleted = 0;

    for (const id of uniqueIds) {
      const item = await goStorage.get(id);

      if (!item) {
        continue;
      }

      await goStorage.delete(id);
      deleted++;
    }

    return deleted;
  }
}
