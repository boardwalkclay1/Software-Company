/**
 * GO CAMERA - METADATA ACTIONS
 * Go Time Software
 *
 * Updates categories, tags, notes and location
 * for selected photos, videos and voice notes.
 *
 * Located directly in js/modules/.
 */

export function createMetadataActions(context) {
  const { goStorage, message } = context;

  function getSelectedId() {
    const id = context.selectedMediaId;

    if (!id) {
      throw new Error(
        "Select a photo, video, or voice note first."
      );
    }

    return id;
  }

  async function getSelectedItem() {
    const item = await goStorage.get(getSelectedId());

    if (!item) {
      throw new Error("Selected media was not found.");
    }

    return item;
  }

  async function updateSelected(changes) {
    const item = await getSelectedItem();
    return goStorage.update(item.id, changes);
  }

  async function refresh() {
    if (typeof context.refreshGallery === "function") {
      await context.refreshGallery();
    }
  }

  return {
    async setCategory(command) {
      const category = String(
        command.category || ""
      ).trim();

      if (!category) {
        throw new Error("Category is required.");
      }

      const updated = await updateSelected({ category });

      await refresh();
      message(`Category changed to ${category}`);

      return updated;
    },

    async addMediaTag(command) {
      const tag = String(command.tag || "").trim();

      if (!tag) {
        throw new Error("Tag is required.");
      }

      const item = await getSelectedItem();
      const tags = Array.isArray(item.tags)
        ? [...item.tags]
        : [];

      if (!tags.some(existing =>
        existing.toLowerCase() === tag.toLowerCase()
      )) {
        tags.push(tag);
      }

      const updated = await goStorage.update(
        item.id,
        { tags }
      );

      await refresh();
      message(`Tag added: ${tag}`);

      return updated;
    },

    async removeMediaTag(command) {
      const tag = String(command.tag || "").trim();

      if (!tag) {
        throw new Error("Tag is required.");
      }

      const item = await getSelectedItem();

      const tags = (item.tags || []).filter(
        existing =>
          existing.toLowerCase() !== tag.toLowerCase()
      );

      const updated = await goStorage.update(
        item.id,
        { tags }
      );

      await refresh();
      message(`Tag removed: ${tag}`);

      return updated;
    },

    async addMediaNote(command) {
      const note = String(command.note || "").trim();

      if (!note) {
        throw new Error("Note text is required.");
      }

      const item = await getSelectedItem();
      const existing = String(item.notes || "").trim();

      const notes = existing
        ? `${existing}\n${note}`
        : note;

      const updated = await goStorage.update(
        item.id,
        { notes }
      );

      await refresh();
      message("Note added to media");

      return updated;
    },

    async removeMediaLocation() {
      const updated = await updateSelected({
        location: null
      });

      await refresh();
      message("Location removed");

      return updated;
    }
  };
}
