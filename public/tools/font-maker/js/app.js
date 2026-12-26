
import { FONTS, getCategories, getFont } from "./modules/font-library.js";
import {
  createDefaultDesign,
  applyStyle,
  styleToCSS,
  displayText
} from "./modules/font-editor.js";
import {
  loadCollection,
  saveCollection,
  loadFavorites,
  saveFavorites
} from "./modules/font-collection.js";
import {
  copyText,
  copyHTML,
  designHTML,
  collectionHTML,
  collectionText
} from "./modules/font-export.js";

const $ = id => document.getElementById(id);

let design = createDefaultDesign();
let collection = loadCollection();
let favorites = loadFavorites();

const controls = {
  text: $("textInput"),
  size: $("fontSize"),
  spacing: $("letterSpacing"),
  color: $("textColor"),
  background: $("backgroundColor"),
  bold: $("boldToggle"),
  italic: $("italicToggle"),
  uppercase: $("uppercaseToggle")
};

function notify(message) {
  $("status").textContent = message;
}

function updatePreview() {
  applyStyle($("previewText"), design);
  $("preview").style.backgroundColor = design.background;
  $("selectedFontName").textContent = getFont(design.fontId).name;
  $("sizeValue").textContent = `${design.size}px`;
  $("spacingValue").textContent = `${design.spacing}px`;
}

function syncControls() {
  controls.text.value = design.text;
  controls.size.value = design.size;
  controls.spacing.value = design.spacing;
  controls.color.value = design.color;
  controls.background.value = design.background;
  controls.bold.checked = design.bold;
  controls.italic.checked = design.italic;
  controls.uppercase.checked = design.uppercase;
  updatePreview();
}

function readControls() {
  design.text = controls.text.value;
  design.size = Number(controls.size.value);
  design.spacing = Number(controls.spacing.value);
  design.color = controls.color.value;
  design.background = controls.background.value;
  design.bold = controls.bold.checked;
  design.italic = controls.italic.checked;
  design.uppercase = controls.uppercase.checked;
  updatePreview();
}

function renderCategories() {
  const select = $("categoryFilter");
  select.replaceChildren();

  getCategories().forEach(category => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    select.append(option);
  });
}

function renderFonts() {
  const query = $("fontSearch").value.trim().toLowerCase();
  const category = $("categoryFilter").value;
  const favoritesOnly = $("favoritesOnly").checked;

  const matching = FONTS.filter(font => {
    const matchesSearch =
      font.name.toLowerCase().includes(query) ||
      font.category.toLowerCase().includes(query);

    return matchesSearch &&
      (category === "All" || font.category === category) &&
      (!favoritesOnly || favorites.includes(font.id));
  });

  $("fontCount").textContent = `${matching.length} / ${FONTS.length}`;
  const list = $("fontList");
  list.replaceChildren();

  if (!matching.length) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "No matching fonts.";
    list.append(empty);
  }

  matching.forEach(font => {
    const card = document.createElement("div");
    card.className = "font-card";
    if (font.id === design.fontId) card.classList.add("selected");

    const pick = document.createElement("button");
    pick.className = "font-pick";
    pick.type = "button";

    const name = document.createElement("strong");
    name.textContent = font.name;

    const sample = document.createElement("span");
    sample.className = "font-sample";
    sample.style.fontFamily = font.family;
    sample.textContent = design.text || "Sample Text";

    const categoryLabel = document.createElement("small");
    categoryLabel.textContent = font.category;

    pick.append(name, sample, categoryLabel);
    pick.addEventListener("click", () => {
      design.fontId = font.id;
      updatePreview();
      renderFonts();
    });

    const favorite = document.createElement("button");
    favorite.className = "favorite-button";
    favorite.type = "button";
    const isFavorite = favorites.includes(font.id);
    favorite.textContent = isFavorite ? "★" : "☆";
    favorite.setAttribute(
      "aria-label",
      `${isFavorite ? "Remove" : "Add"} ${font.name} ${isFavorite ? "from" : "to"} favorites`
    );

    favorite.addEventListener("click", () => {
      favorites = favorites.includes(font.id)
        ? favorites.filter(id => id !== font.id)
        : [...favorites, font.id];

      if (!saveFavorites(favorites)) notify("Could not save favorites.");
      renderFonts();
    });

    card.append(pick, favorite);
    list.append(card);
  });
}

function renderCollection() {
  const list = $("collectionList");
  list.replaceChildren();
  $("collectionCount").textContent = `${collection.length} saved`;

  if (!collection.length) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "Your saved designs will appear here.";
    list.append(empty);
    return;
  }

  collection.forEach((item, index) => {
    const card = document.createElement("div");
    card.className = "saved-card";

    const title = document.createElement("strong");
    title.textContent = `${index + 1}. ${getFont(item.fontId).name}`;

    const sample = document.createElement("div");
    sample.className = "saved-sample";
    applyStyle(sample, item);

    const actions = document.createElement("div");
    actions.className = "button-row";

    const makeButton = (label, action) => {
      const button = document.createElement("button");
      button.textContent = label;
      button.addEventListener("click", action);
      actions.append(button);
    };

    makeButton("Edit", () => {
      design = { ...item };
      syncControls();
      renderFonts();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    makeButton("Copy", () => runCopy(() => copyText(displayText(item))));

    makeButton("Duplicate", () => {
      collection.push({ ...item, id: crypto.randomUUID() });
      persistCollection();
    });

    makeButton("Remove", () => {
      collection.splice(index, 1);
      persistCollection();
    });

    card.append(title, sample, actions);
    list.append(card);
  });
}

function persistCollection() {
  if (!saveCollection(collection)) {
    notify("Storage is full or unavailable. Collection may not persist.");
  }
  renderCollection();
}

async function runCopy(action) {
  try {
    await action();
    notify("Copied successfully!");
  } catch (error) {
    notify(`Copy failed: ${error.message}`);
  }
}

function bindEvents() {
  Object.values(controls).forEach(control => {
    control.addEventListener("input", () => {
      readControls();
      if (control === controls.text) renderFonts();
    });
  });

  ["fontSearch", "categoryFilter", "favoritesOnly"].forEach(id => {
    $(id).addEventListener("input", renderFonts);
  });

  $("copyText").addEventListener("click", () =>
    runCopy(() => copyText(displayText(design)))
  );

  $("copyCSS").addEventListener("click", () =>
    runCopy(() => copyText(styleToCSS(design)))
  );

  $("copyStyled").addEventListener("click", () =>
    runCopy(() => copyHTML(designHTML(design), displayText(design)))
  );

  $("saveDesign").addEventListener("click", () => {
    collection.push({ ...design, id: crypto.randomUUID() });
    persistCollection();
    notify("Design added to collection.");
  });

  $("copyAllText").addEventListener("click", () => {
    if (!collection.length) return notify("Collection is empty.");
    runCopy(() => copyText(collectionText(collection)));
  });

  $("copyAllHTML").addEventListener("click", () => {
    if (!collection.length) return notify("Collection is empty.");
    runCopy(() => copyHTML(
      collectionHTML(collection),
      collectionText(collection)
    ));
  });

  $("clearCollection").addEventListener("click", () => {
    if (!collection.length) return;
    if (!confirm("Clear all saved designs?")) return;
    collection = [];
    persistCollection();
    notify("Collection cleared.");
  });
}

renderCategories();
syncControls();
renderFonts();
renderCollection();
bindEvents();
