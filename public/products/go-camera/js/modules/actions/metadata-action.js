/**
 * GO CAMERA - METADATA ACTIONS
 * Go Time Software
 */

import { goStorage } from "../storage.js";
import { GoOrganizer } from "../organizer.js";
import { addCategory, getCategories } from "../categories.js";

export function createMetadataActions(context) {
  const {
    getSelectedMediaId,
    savePreference,
    refreshGallery,
    message
  } = context;

  async function selectedItem() {
    const id = getSelectedMediaId();

    if (!id) throw new Error("Select media first.");

    const item = await goStorage.get(id);

    if (!item) throw new Error("Media not found.");

    return item;
  }

  return {
    async setLocationRecording(command) {
      const enabled = Boolean(command.enabledValue);

      savePreference("metadata", {
        saveLocation: enabled
      });

      const toggle = document.getElementById("locationSetting");

      if (toggle) toggle.checked = enabled;

      message(enabled
        ? "Location tagging enabled"
        : "Location tagging disabled"
      );
    },

    async showCaptureTime() {
      const item = await selectedItem();

      const time = new Date(item.createdAt).toLocaleString();

      message(`Captured: ${time}`);
      return time;
    },

    async showCaptureLocation() {
      const item = await selectedItem();

      if (!item.location) {
        message("No location recorded");
        return null;
      }

      const { latitude, longitude } = item.location;

      message(`Location: ${latitude}, ${longitude}`);
      return item.location;
    },

    async setCategory(command) {
      const item = await selectedItem();
      const category = String(command.category || "").trim();

      if (!category) {
        throw new Error("No category specified.");
      }

      if (!getCategories().includes(category)) {
        addCategory(category);
      }

      await GoOrganizer.setCategory(item.id, category);
      await refreshGallery();

      message(`Category: ${category}`);
    },

    async addMediaTag(command) {
      const item = await selectedItem();
      const tag = String(command.tag || "").trim();

      if (!tag) throw new Error("No tag specified.");

      await GoOrganizer.addTag(item.id, tag);
      await refreshGallery();

      message(`Tag added: ${tag}`);
    },

    async removeMediaTag(command) {
      const item = await selectedItem();
      const tag = String(command.tag || "").trim();

      if (!tag) throw new Error("No tag specified.");

      await GoOrganizer.removeTag(item.id, tag);
      await refreshGallery();

      message(`Tag removed: ${tag}`);
    },

    async removeMediaLocation() {
      const item = await selectedItem();

      await goStorage.update(item.id, {
        location: null
      });

      message("Saved location removed");
    }
  };
}
