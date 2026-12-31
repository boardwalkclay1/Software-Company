/**
 * GO TIME STUDIO - TEXT FONTS
 * Go Time Software
 *
 * Bundled fonts are declared with @font-face in editor.css.
 * Their open licences are in ../fonts/.
 */

export const FONTS = {
  arial: { label: "Arial", family: "Arial, sans-serif" },
  georgia: { label: "Georgia", family: "Georgia, serif" },
  courier: { label: "Courier", family: "'Courier New', monospace" },
  montserrat: { label: "Montserrat", family: "'Montserrat', sans-serif" },
  oswald: { label: "Oswald", family: "'Oswald', sans-serif" },
  bebas: { label: "Bebas Neue", family: "'Bebas Neue', sans-serif" },
  anton: { label: "Anton", family: "'Anton', sans-serif" },
  playfair: { label: "Playfair Display", family: "'Playfair Display', serif" },
  lobster: { label: "Lobster", family: "'Lobster', cursive" },
  pacifico: { label: "Pacifico", family: "'Pacifico', cursive" },
  dancing: { label: "Dancing Script", family: "'Dancing Script', cursive" },
  marker: { label: "Permanent Marker", family: "'Permanent Marker', cursive" },
  pixel: { label: "Press Start 2P", family: "'Press Start 2P', monospace" }
};

const squash = value => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Finds a font by id or spoken name, e.g. "bebas neue" or "marker". */
export function findFont(name) {
  const wanted = squash(name);
  if (!wanted) return null;

  return Object.keys(FONTS).find(id =>
    id === wanted || squash(FONTS[id].label) === wanted
  ) ?? Object.keys(FONTS).find(id =>
    squash(FONTS[id].label).startsWith(wanted)
  ) ?? null;
}

export function loadFont(id) {
  const font = FONTS[id];
  if (!font || !globalThis.document?.fonts) return Promise.resolve();
  return document.fonts.load(`40px ${font.family}`).catch(() => {});
}
