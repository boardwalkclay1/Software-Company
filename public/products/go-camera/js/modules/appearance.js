import { getSettings, updateSettings } from "./settings.js";

const palettes = {
  dark: { backgroundColor: "#08090b", surfaceColor: "#202226", textColor: "#f2f2f2", accentColor: "#ff858b" },
  light: { backgroundColor: "#e5e5e5", surfaceColor: "#ffffff", textColor: "#171717", accentColor: "#9b260f" }
};
const defaults = palettes.dark;
const color = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || "") ? value : fallback;

export function applyAppearance(appearance = getSettings().appearance, root = document.documentElement) {
  const theme = ["dark", "light", "custom"].includes(appearance.theme) ? appearance.theme : "dark";
  const selected = theme === "custom" ? appearance : palettes[theme];
  for (const [name, property] of [
    ["backgroundColor", "--go-bg"], ["surfaceColor", "--go-surface"],
    ["textColor", "--go-text"], ["accentColor", "--go-accent"]
  ]) {
    root.style.setProperty(property, color(selected[name], defaults[name]));
  }
  const font = String(appearance.fontFamily || "").trim();
  root.style.setProperty("--go-font", font && font.length <= 100 && !/[;{}]/.test(font) ? font : "system-ui");
  root.dataset.goTheme = theme;
}

export function initializeAppearance() {
  applyAppearance();
  const controls = {
    theme: document.getElementById("appearanceTheme"),
    backgroundColor: document.getElementById("appearanceBackground"),
    surfaceColor: document.getElementById("appearanceSurface"),
    textColor: document.getElementById("appearanceText"),
    accentColor: document.getElementById("appearanceAccent"),
    fontFamily: document.getElementById("appearanceFont")
  };
  if (!controls.theme) return;
  const sync = appearance => {
    for (const [key, element] of Object.entries(controls)) {
      const palette = palettes[appearance.theme];
      element.value = (key.endsWith("Color") && palette ? palette[key] : appearance[key]) ||
        defaults[key] || "system-ui";
    }
  };
  sync(getSettings().appearance);
  for (const [key, element] of Object.entries(controls)) {
    element.addEventListener("change", () => {
      try {
        const value = element.value.trim();
        if (key === "fontFamily" && (!value || /[;{}]/.test(value))) {
          throw new Error("Enter a valid installed font family.");
        }
        const changes = { [key]: value };
        if (key.endsWith("Color")) changes.theme = "custom";
        const settings = updateSettings("appearance", changes);
        applyAppearance(settings.appearance);
        sync(settings.appearance);
        document.getElementById("appearanceStatus").textContent = "Appearance saved.";
      } catch (error) {
        sync(getSettings().appearance);
        document.getElementById("appearanceStatus").textContent = error.message;
        const hint = document.getElementById("captureHint");
        if (hint) hint.textContent = error.message;
        console.error("[Go Camera] Appearance settings:", error);
      }
    });
  }
}
