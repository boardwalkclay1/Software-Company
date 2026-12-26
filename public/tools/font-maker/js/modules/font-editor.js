
import { getFont } from "./font-library.js";

export function createDefaultDesign() {
  return {
    fontId: "arial",
    text: "Boardwalk Clay",
    size: 48,
    spacing: 0,
    color: "#facc15",
    background: "#111827",
    bold: false,
    italic: false,
    uppercase: false
  };
}

export function displayText(design) {
  return design.uppercase
    ? design.text.toUpperCase()
    : design.text;
}

export function getStyle(design) {
  const font = getFont(design.fontId);

  return {
    fontFamily: font.family,
    fontSize: `${design.size}px`,
    letterSpacing: `${design.spacing}px`,
    color: design.color,
    backgroundColor: design.background,
    fontWeight: design.bold ? "700" : "400",
    fontStyle: design.italic ? "italic" : "normal",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere"
  };
}

export function applyStyle(element, design) {
  const style = getStyle(design);
  Object.assign(element.style, style);
  element.textContent = displayText(design);
}

export function styleToCSS(design) {
  const style = getStyle(design);

  return Object.entries(style)
    .map(([key, value]) => {
      const property = key.replace(/[A-Z]/g, letter =>
        "-" + letter.toLowerCase()
      );
      return `  ${property}: ${value};`;
    })
    .join("\n");
}
