/**
 * GO TIME STUDIO - EXPORT ACTIONS
 * Go Time Software
 *
 * Exports photos, videos, and editable projects.
 */

export function createExportActions({
  editor,
  videoExporter,
  project,
  exportCurrentMedia
} = {}) {
  return {
    exportPhoto: async () => {
      if (editor?.getMediaType() !== "photo") {
        throw new Error("Open a photo first.");
      }

      if (typeof exportCurrentMedia !== "function") {
        throw new Error("Photo export is unavailable.");
      }
      return exportCurrentMedia();
    },

    exportVideo: async command => {
      if (editor?.getMediaType() !== "video") {
        throw new Error("Import a video first.");
      }

      if (
        typeof videoExporter?.export !== "function"
      ) {
        throw new Error(
          "Video export engine is not implemented yet."
        );
      }

      return videoExporter.export(command);
    },

    exportProject: async command => {
      if (
        typeof project?.export !== "function"
      ) {
        throw new Error(
          "Project export is not implemented yet."
        );
      }

      return project.export(command);
    }
  };
}
