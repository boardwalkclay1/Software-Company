/**
 * GO CAMERA - MEDIA ORGANIZER
 * Go Time Software
 *
 * Favorites, categories and media organization.
 *
 * Performs confirmed media deletion when called
 * by the Gallery.
 *
 * Does not create confirmation prompts.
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
