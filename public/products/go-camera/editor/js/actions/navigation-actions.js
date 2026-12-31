/**
 * GO TIME STUDIO - NAVIGATION ACTIONS
 * Go Time Software
 *
 * Opens panels and returns to Go Camera.
 */

export function createNavigationActions({
  toolsPanel,
  layersPanel,
  timelinePanel
} = {}) {
  let activePanel = null;

  function showPanel(panel, name) {
    if (!panel) return false;

    panel.hidden = false;
    activePanel = name;

    return true;
  }

  return {
    openToolsPanel: () =>
      showPanel(toolsPanel, "tools"),

    openLayersPanel: () =>
      showPanel(layersPanel, "layers"),

    openTimelinePanel: () =>
      showPanel(timelinePanel, "timeline"),

    closeActivePanel: () => {
      const panels = {
        tools: toolsPanel,
        layers: layersPanel,
        timeline: timelinePanel
      };

      const panel = panels[activePanel];

      if (!panel) return false;

      panel.hidden = true;
      activePanel = null;

      return true;
    },

    returnToCamera: () => {
      window.location.href =
        "/products/go-camera/index.html";
    }
  };
}
