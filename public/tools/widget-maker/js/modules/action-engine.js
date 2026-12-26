/*
 * GO TIME WIDGET MAKER
 * Action Engine
 *
 * Standalone browser actions.
 * No external APIs required.
 *
 * Used by:
 * - Live Test
 * - Exported HTML widget
 */

export const FEATURES = [
  {
    id: "message",
    name: "Popup Message",
    description: "Display a message when clicked.",
    help: "Enter the message you want visitors to see.",
    placeholder: "Welcome to my widget!"
  },
  {
    id: "toggle",
    name: "Information Panel",
    description: "Show or hide information.",
    help: "Enter the information to display.",
    placeholder: "Information about this feature"
  },
  {
    id: "counter",
    name: "Click Counter",
    description: "Increase a number with each click.",
    help: "Enter an optional counter label.",
    placeholder: "Clicks"
  },
  {
    id: "decrease",
    name: "Decrease Counter",
    description: "Decrease a shared counter.",
    help: "Enter the same counter label used by the increase button.",
    placeholder: "Score"
  },
  {
    id: "reset-counter",
    name: "Reset Counter",
    description: "Reset a shared counter to zero.",
    help: "Enter the counter label you want to reset.",
    placeholder: "Score"
  },
  {
    id: "color",
    name: "Change Background",
    description: "Change the widget background color.",
    help: "Enter a CSS color or hex color.",
    placeholder: "#ffbf32"
  },
  {
    id: "random-color",
    name: "Random Background",
    description: "Generate a random background color.",
    help: "No value required.",
    placeholder: ""
  },
  {
    id: "link",
    name: "Open Website",
    description: "Open a website in a new tab.",
    help: "Enter a complete HTTPS website address. Internet access is required.",
    placeholder: "https://example.com"
  },
  {
    id: "copy",
    name: "Copy Text",
    description: "Copy text to the clipboard.",
    help: "Enter the text to copy. Clipboard permission may be required.",
    placeholder: "Text to copy"
  },
  {
    id: "fullscreen",
    name: "Fullscreen Widget",
    description: "Enter or exit fullscreen.",
    help: "No value required. Browser support and permissions apply.",
    placeholder: ""
  },
  {
    id: "hide",
    name: "Hide Image",
    description: "Temporarily hide the widget image.",
    help: "No value required.",
    placeholder: ""
  },
  {
    id: "show",
    name: "Show Image",
    description: "Restore the widget image.",
    help: "No value required.",
    placeholder: ""
  },
  {
    id: "rotate",
    name: "Rotate Image",
    description: "Rotate the image by 90 degrees.",
    help: "Each click rotates the image another 90 degrees.",
    placeholder: ""
  },
  {
    id: "reset-visual",
    name: "Reset Appearance",
    description: "Restore the original image appearance.",
    help: "Resets image rotation, visibility and background color.",
    placeholder: ""
  }
];

export function getFeature(id) {
  return FEATURES.find(feature => feature.id === id) || FEATURES[0];
}

/*
 * This runtime is embedded into exported HTML.
 * It also runs in the editor through createActionRuntime().
 */

export function createActionRuntime(root) {
  const counters = new Map();
  let rotation = 0;

  function getImage() {
    return root.querySelector(".widget-image, #widgetImage");
  }

  function showPanel(text, key = "", toggle = false) {
    let panel = root.querySelector(".widget-info-panel");

    if (
      toggle &&
      panel &&
      panel.dataset.activeId === String(key)
    ) {
      panel.remove();
      return;
    }

    if (!panel) {
      panel = document.createElement("div");
      panel.className = "widget-info-panel";

      Object.assign(panel.style, {
        position: "absolute",
        left: "5%",
        right: "5%",
        bottom: "5%",
        padding: "12px",
        borderRadius: "8px",
        background: "rgba(0,0,0,.88)",
        color: "#fff",
        textAlign: "center",
        zIndex: "100",
        pointerEvents: "none",
        overflowWrap: "anywhere"
      });

      root.append(panel);
    }

    panel.textContent = text;
    panel.dataset.activeId = toggle ? String(key) : "";
  }

  async function execute(hotspot) {
    const value = String(hotspot.value || "");
    const image = getImage();

    switch (hotspot.action) {
      case "message":
        window.alert(value || hotspot.name || "Button clicked!");
        break;

      case "toggle":
        showPanel(
          value || hotspot.name,
          hotspot.id,
          true
        );
        break;

      case "counter":
      case "decrease":
      case "reset-counter": {
        const key = value.trim() || "Counter";
        const previous = counters.get(key) || 0;

        let count = previous;

        if (hotspot.action === "counter") count++;
        if (hotspot.action === "decrease") count--;
        if (hotspot.action === "reset-counter") count = 0;

        counters.set(key, count);
        showPanel(`${key}: ${count}`);
        break;
      }

      case "color":
        if (window.CSS && CSS.supports("background-color", value)) {
          root.style.backgroundColor = value;
        } else {
          showPanel("Enter a valid background color.");
        }
        break;

      case "random-color": {
        const color = "#" + Math.floor(
          Math.random() * 0xffffff
        ).toString(16).padStart(6, "0");

        root.style.backgroundColor = color;
        break;
      }

      case "link":
        try {
          const url = new URL(value);

          if (!["https:", "http:"].includes(url.protocol)) {
            throw new Error("Unsupported URL");
          }

          window.open(
            url.href,
            "_blank",
            "noopener,noreferrer"
          );
        } catch {
          showPanel("Enter a valid website URL.");
        }
        break;

      case "copy":
        try {
          await navigator.clipboard.writeText(value);
          showPanel("Text copied.");
        } catch {
          showPanel("Clipboard unavailable. Check browser permissions.");
        }
        break;

      case "fullscreen":
        try {
          if (document.fullscreenElement) {
            await document.exitFullscreen();
          } else {
            await root.requestFullscreen();
          }
        } catch {
          showPanel("Fullscreen is unavailable.");
        }
        break;

      case "hide":
        if (image) image.style.opacity = "0";
        break;

      case "show":
        if (image) image.style.opacity = "1";
        break;

      case "rotate":
        rotation = (rotation + 90) % 360;

        if (image) {
          image.style.transform = `rotate(${rotation}deg)`;
        }
        break;

      case "reset-visual":
        rotation = 0;
        root.style.backgroundColor = "";

        if (image) {
          image.style.opacity = "1";
          image.style.transform = "";
        }

        root.querySelector(".widget-info-panel")?.remove();
        break;

      default:
        showPanel("This action is not configured.");
    }
  }

  function reset() {
    counters.clear();
    rotation = 0;

    root.style.backgroundColor = "";

    const image = getImage();

    if (image) {
      image.style.opacity = "1";
      image.style.transform = "";
    }

    root.querySelector(".widget-info-panel")?.remove();
  }

  return { execute, reset };
}

/*
 * The exported widget receives the exact runtime
 * implementation as source code.
 */

export function getActionRuntimeSource() {
  return createActionRuntime.toString();
}
