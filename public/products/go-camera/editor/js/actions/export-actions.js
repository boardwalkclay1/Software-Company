/**
 * GO TIME STUDIO - EXPORT ACTIONS
 * Go Time Software
 *
 * Exports photos, videos, and editable projects.
 */

export function createExportActions({
  editor,
  project,
  exportCurrentMedia,
  takeSnapshot
} = {}) {
  function exportType(type) {
    if (editor?.getMediaType() !== type) {
      throw new Error(`Open a ${type} first.`);
    }

    if (typeof exportCurrentMedia !== "function") {
      throw new Error("Export is unavailable.");
    }

    return exportCurrentMedia();
  }

  return {
    exportPhoto: () => exportType("photo"),
    exportVideo: () => exportType("video"),
    saveWork: () => exportType(editor?.getMediaType() === "video" ? "video" : "photo"),
    takeSnapshot: () => takeSnapshot(),

    exportProject: async command => {
      if (typeof project?.export !== "function") {
        throw new Error("Project export is not implemented yet.");
      }

      return project.export(command);
    }
  };
}
