/**
 * Go Camera - Media Search
 * Searches the existing IndexedDB media library.
 */

import { goStorage } from "./storage.js";

export class GoMediaSearch {
  static async search(query = "", filters = {}) {
    const items = await goStorage.getAll();
    const text = String(query).toLowerCase().trim();

    return items.filter(item => {
      const searchable = [
        item.name,
        item.category,
        item.notes,
        item.type,
        item.createdAt,
        ...(item.tags || [])
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (text && !searchable.includes(text)) return false;

      if (filters.type && item.type !== filters.type) {
        return false;
      }

      if (filters.category && item.category !== filters.category) {
        return false;
      }

      if (filters.favorite === true && !item.favorite) {
        return false;
      }

      if (filters.startDate) {
        if (item.createdAt.slice(0, 10) < filters.startDate) {
          return false;
        }
      }

      if (filters.endDate) {
        if (item.createdAt.slice(0, 10) > filters.endDate) {
          return false;
        }
      }

      return true;
    });
  }

  static async favorites() {
    return this.search("", { favorite: true });
  }

  static async byCategory(category) {
    return this.search("", { category });
  }

  static async byType(type) {
    return this.search("", { type });
  }

  static async recent(limit = 20) {
    const items = await goStorage.getAll();
    return items.slice(0, Math.max(0, limit));
  }

  static async categoriesWithCounts() {
    const items = await goStorage.getAll();
    const counts = {};

    for (const item of items) {
      const category = item.category || "Uncategorized";
      counts[category] = (counts[category] || 0) + 1;
    }

    return counts;
  }
}
