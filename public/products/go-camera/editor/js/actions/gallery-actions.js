/**
 * GO TIME STUDIO - GALLERY ACTIONS
 * Go Time Software
 *
 * Opens saved media by its gallery number.
 */

export function createGalleryActions({ picker } = {}) {
  return {
    openStudioGallery: command => picker.open(command.type || "all"),
    closeStudioGallery: () => picker.close(),
    viewMedia: command => picker.openNumber(command.number, command.type || null)
  };
}
