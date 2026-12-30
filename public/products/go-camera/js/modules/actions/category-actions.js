/**
 * GO CAMERA - CATEGORY ACTIONS
 * Go Time Software
 *
 * Category operations driven by JSON commands.
 */

import {
  getCategories,
  addCategory,
  renameCategory,
  deleteCategory
} from "../categories.js";

export function createCategoryActions(context = {}) {
  const gallery = context.gallery;

  function requireGallery() {
    if (!gallery) {
      throw new Error("Gallery unavailable.");
    }

    return gallery;
  }

  function requireName(command, key = "name") {
    const value = String(command?.[key] || "").trim();

    if (!value) {
      throw new Error("Category name required.");
    }

    return value;
  }

  return {
    createCategory: command => {
      const name = requireName(command);
      const categories = addCategory(name);

      gallery?.createViewToolbar?.();
      context.message?.(`Category created: ${name}`);

      return categories;
    },

    renameMediaCategory: command => {
      const oldName = requireName(command, "oldName");
      const newName = requireName(command, "newName");

      const categories = renameCategory(
        oldName,
        newName
      );

      gallery?.createViewToolbar?.();
      context.message?.(`Category renamed: ${newName}`);

      return categories;
    },

    deleteMediaCategory: command => {
      const name = requireName(command);
      const categories = deleteCategory(name);

      gallery?.setCategoryFilter?.("all");
      context.message?.(`Category deleted: ${name}`);

      return categories;
    },

    showMediaCategory: command => {
      const name = requireName(command);
      requireGallery().setCategoryFilter(name);

      return true;
    },

    assignMediaCategory: async command => {
      const name = requireName(command);
      const selected = requireGallery().getSelectedItems();

      if (!selected.length) {
        throw new Error("Select media first.");
      }

      if (!getCategories().includes(name)) {
        throw new Error("Category does not exist.");
      }

      /*
       * Media record updates must be handled
       * by the existing storage API.
       */

      if (typeof context.assignMediaCategory !== "function") {
        throw new Error(
          "Media category storage update is not connected."
        );
      }

      await context.assignMediaCategory(
        selected.map(item => item.id),
        name
      );

      await gallery.load();

      return true;
    },

    listMediaCategories: () => {
      const categories = getCategories();

      context.message?.(
        categories.join(", ")
      );

      return categories;
    }
  };
}
