/**
 * GO TIME STUDIO - EDITING ACTIONS
 * Go Time Software
 *
 * Shared photo/video editing actions.
 */

export function createEditingActions({
  editor,
  tools,
  refreshLayers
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

    /* Deletes the selected text, otherwise the clip under the playhead. */
    deleteSelection: () => {
      if (editor.getSelectedText()) return editor.removeText();
      if (editor.getMediaType() === "video") return editor.deleteSegment();
      throw new Error("Nothing to delete. Add text or open a video clip first.");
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
    }
  };
}
