
import { displayText, styleToCSS } from "./font-editor.js";

export async function copyText(text) {
  await navigator.clipboard.writeText(text);
}

export function escapeHTML(text) {
  return String(text).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

export function designHTML(design) {
  const css = styleToCSS(design)
    .replace(/\n/g, " ")
    .trim();

  return `<div style="${escapeHTML(css)}">${escapeHTML(displayText(design))}</div>`;
}

export async function copyHTML(html, plainText) {
  if (!navigator.clipboard?.write || !window.ClipboardItem) {
    throw new Error("Styled copying is unavailable in this browser.");
  }

  const item = new ClipboardItem({
    "text/html": new Blob([html], { type: "text/html" }),
    "text/plain": new Blob([plainText], { type: "text/plain" })
  });

  await navigator.clipboard.write([item]);
}

export function collectionHTML(items) {
  return items.map(designHTML).join("\n");
}

export function collectionText(items) {
  return items.map(displayText).join("\n");
}
