/**
 * GO TIME STUDIO - NAVIGATION ACTIONS
 * Go Time Software
 *
 * Opens panels and returns to Go Camera.
 */
import { enterFullscreen, exitFullscreen } from "../../../js/modules/fullscreen.js";

export function createNavigationActions({
  toolsPanel,
  layersPanel,
  timelinePanel,
  openCommandBook,
  confirmLeave
} = {}) {
  let activePanel = null;

  function showPanel(panel, name) {
    if (!panel) return false;

    panel.hidden = false;
    activePanel = name;

    return true;
  }

  return {
    enterFullscreen,
    exitFullscreen,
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

    openCommandBook: () => openCommandBook(),

    returnToCamera: () => {
      if (confirmLeave && !confirmLeave()) return false;
      window.location.href =
        "/products/go-camera/index.html";
      return true;
    }
  };
}
