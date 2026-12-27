/**
 * Go Camera - Media Organizer
 * Updates organization information without changing media files.
 */

import { goStorage } from "./storage.js";
import {
  getCategories,
  addCategory
} from "./categories.js";

export class GoOrganizer {
  static async setCategory(id, category) {
    const name = String(category).trim();

    if (!name) {
      throw new Error("Category is required.");
    }

    if (!getCategories().includes(name)) {
      addCategory(name);
    }

    return goStorage.update(id, { category: name });
  }

  static async setTags(id, tags = []) {
    if (!Array.isArray(tags)) {
      throw new Error("Tags must be an array.");
    }

    const clean = [
      ...new Set(
        tags
          .map(tag => String(tag).trim())
          .filter(Boolean)
      )
    ];

    return goStorage.update(id, { tags: clean });
  }

  static async addTag(id, tag) {
    const item = await goStorage.get(id);
    if (!item) throw new Error("Media not found.");

    return this.setTags(id, [...(item.tags || []), tag]);
  }

  static async removeTag(id, tag) {
    const item = await goStorage.get(id);
    if (!item) throw new Error("Media not found.");

    return this.setTags(
      id,
      (item.tags || []).filter(value => value !== tag)
    );
  }

  static async setNotes(id, notes) {
    return goStorage.update(id, {
      notes: String(notes)
    });
  }

  static async rename(id, name) {
    const clean = String(name).trim();

    if (!clean) {
      throw new Error("Media name cannot be empty.");
    }

    return goStorage.update(id, { name: clean });
  }

  static async setFavorite(id, favorite = true) {
    return goStorage.update(id, {
      favorite: Boolean(favorite)
    });
  }

  static async toggleFavorite(id) {
    const item = await goStorage.get(id);
    if (!item) throw new Error("Media not found.");

    return this.setFavorite(id, !item.favorite);
  }

  static async updateMultiple(ids, changes = {}) {
    const results = [];

    for (const id of ids) {
      const item = await goStorage.get(id);
      if (!item) continue;

      const allowed = {};

      if (changes.category !== undefined) {
        allowed.category = String(changes.category);
      }

      if (changes.favorite !== undefined) {
        allowed.favorite = Boolean(changes.favorite);
      }

      if (changes.tags !== undefined) {
        allowed.tags = [...changes.tags];
      }

      results.push(await goStorage.update(id, allowed));
    }

    return results;
  }
}
