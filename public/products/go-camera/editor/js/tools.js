/**
 * GO TIME STUDIO - TOOL MANAGER
 * Go Time Software
 *
 * Tool definitions and selection.
 * JSON tools can replace defaults.
 */

export const STUDIO_TOOLS = [
  {
    id: "select",
    label: "Select",
    modes: ["photo", "video"],
    enabled: true
  },
  {
    id: "split",
    label: "Split / Trim",
    modes: ["video"],
    enabled: true
  },
  {
    id: "crop",
    label: "Crop",
    modes: ["photo", "video"],
    enabled: true
  },
  {
    id: "rotate",
    label: "Rotate",
    modes: ["photo", "video"],
    enabled: true
  },
  {
    id: "text",
    label: "Text",
    modes: ["photo", "video"],
    enabled: true
  },
  {
    id: "adjust",
    label: "Adjust",
    modes: ["photo", "video"],
    enabled: true
  },
  {
    id: "filters",
    label: "Filters",
    modes: ["photo", "video"],
    enabled: true
  },
  {
    id: "audio",
    label: "Audio",
    modes: ["video"],
    enabled: true
  }
];

export function createStudioTools({
  container,
  propertiesPanel,
  getMediaType,
  onSelect = null
} = {}) {
  if (!container) {
    throw new Error("Tool container required.");
  }

  let definitions = STUDIO_TOOLS.map(tool => ({
    ...tool,
    modes: [...tool.modes]
  }));

  let activeTool = "select";

  function getAvailableTools() {
    const mode = getMediaType?.();

    return definitions.filter(tool =>
      !mode || tool.modes.includes(mode)
    );
  }

  function selectTool(id) {
    const tool = definitions.find(item =>
      item.id === id
    );

    if (!tool || !tool.enabled) {
      return false;
    }

    const mode = getMediaType?.();

    if (mode && !tool.modes.includes(mode)) {
      return false;
    }

    activeTool = id;

    if (propertiesPanel) {
      propertiesPanel.replaceChildren();
    }

    onSelect?.(tool);
    refresh();

    return true;
  }

  function refresh() {
    container.replaceChildren();

    const available = getAvailableTools();

    if (!available.some(tool =>
      tool.id === activeTool &&
      tool.enabled
    )) {
      activeTool = "select";
    }

    for (const tool of available) {
      const button = document.createElement("button");

      button.type = "button";
      button.dataset.tool = tool.id;
      button.textContent = tool.label;
      button.disabled = !tool.enabled;

      button.classList.toggle(
        "active",
        tool.id === activeTool
      );

      button.addEventListener("click", () => {
        selectTool(tool.id);
      });

      container.append(button);
    }
  }

  function setDefinitions(tools) {
    if (!Array.isArray(tools)) {
      throw new Error("Invalid tool definitions.");
    }

    definitions = tools
      .filter(tool =>
        typeof tool.id === "string" &&
        typeof tool.label === "string" &&
        Array.isArray(tool.modes)
      )
      .map(tool => ({
        id: tool.id,
        label: tool.label,
        modes: [...tool.modes],
        enabled: Boolean(tool.enabled)
      }));

    refresh();
  }

  refresh();

  return {
    refresh,
    selectTool,
    setDefinitions,
    getAvailableTools,
    getActiveTool: () => activeTool
  };
}
