/**
 * GO TIME STUDIO - EDITING ACTIONS
 * Go Time Software
 *
 * Shared photo/video editing actions.
 */

export function createEditingActions({
  editor,
  tools,
  refreshLayers,
  exportCurrentMedia
} = {}) {
  return {
    undo: () => {
      const result = editor.undo();
      refreshLayers?.();
      return result;
    },

    redo: () => {
      const result = editor.redo();
      refreshLayers?.();
      return result;
    },

    renderLayers: () => {
      editor.renderLayers();
      refreshLayers?.();
      return true;
    },

    selectTool: command => {
      const tool = command?.tool;

      if (!tool) {
        throw new Error(
          "A tool name is required."
        );
      }

      if (!tools.selectTool(tool)) {
        throw new Error(`Tool unavailable: ${tool}`);
      }
      return true;
    },

    exportPhoto: () => {
      if (typeof exportCurrentMedia === "function") {
        return exportCurrentMedia();
      }

      return editor.exportPhoto();
    }
  };
}
