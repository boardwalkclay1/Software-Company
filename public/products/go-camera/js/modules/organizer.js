/**
 * GO CAMERA - MEDIA ORGANIZER
 * Go Time Software
 *
 * Favorites, categories and media organization.
 */

import { goStorage } from "./storage.js";

export class GoOrganizer {
  static async setFavorite(id, enabled = true) {
    return goStorage.update(id, {
      favorite: Boolean(enabled)
    });
  }

  static async toggleFavorite(id) {
    const item = await goStorage.get(id);

    if (!item) {
      throw new Error("Media not found.");
    }

    return this.setFavorite(id, !item.favorite);
  }

  static async setCategory(id, category) {
    const name = String(category || "").trim();

    if (!name) {
      throw new Error("Category cannot be empty.");
    }

    return goStorage.update(id, {
      category: name
    });
  }

  static async getFavorites() {
    const items = await goStorage.getAll();
    return items.filter(item => item.favorite);
  }

  static async getByCategory(category) {
    const items = await goStorage.getAll();

    return items.filter(item =>
      item.category === category
    );
  }

  static async getRecent(type = "all", count = 10) {
    const items = await goStorage.getAll();

    return items
      .filter(item =>
        type === "all" || item.type === type
      )
      .slice(0, Math.max(0, Number(count) || 0));
  }

  static async favoriteMany(ids, enabled = true) {
    const results = [];

    for (const id of ids) {
      results.push(
        await this.setFavorite(id, enabled)
      );
    }

    return results;
  }

  static async deleteMany(ids) {
    let deleted = 0;

    for (const id of ids) {
      await goStorage.delete(id);
      deleted++;
    }

    return deleted;
  }
}
