
export const FONTS = [
  // Sans Serif
  { id: "arial", name: "Arial", category: "Sans Serif", family: "Arial, sans-serif" },
  { id: "verdana", name: "Verdana", category: "Sans Serif", family: "Verdana, sans-serif" },
  { id: "trebuchet", name: "Trebuchet MS", category: "Sans Serif", family: "'Trebuchet MS', sans-serif" },
  { id: "tahoma", name: "Tahoma", category: "Sans Serif", family: "Tahoma, sans-serif" },
  { id: "helvetica", name: "Helvetica", category: "Sans Serif", family: "Helvetica, Arial, sans-serif" },

  // Serif
  { id: "georgia", name: "Georgia", category: "Serif", family: "Georgia, serif" },
  { id: "times", name: "Times New Roman", category: "Serif", family: "'Times New Roman', serif" },
  { id: "palatino", name: "Palatino", category: "Serif", family: "'Palatino Linotype', Palatino, serif" },
  { id: "baskerville", name: "Baskerville", category: "Serif", family: "Baskerville, Georgia, serif" },
  { id: "garamond", name: "Garamond", category: "Serif", family: "Garamond, serif" },

  // Monospace
  { id: "courier", name: "Courier New", category: "Monospace", family: "'Courier New', monospace" },
  { id: "consolas", name: "Consolas", category: "Monospace", family: "Consolas, monospace" },
  { id: "lucida-console", name: "Lucida Console", category: "Monospace", family: "'Lucida Console', monospace" },
  { id: "monaco", name: "Monaco", category: "Monospace", family: "Monaco, monospace" },

  // Handwriting
  { id: "comic", name: "Comic Sans MS", category: "Handwriting", family: "'Comic Sans MS', cursive" },
  { id: "bradley", name: "Bradley Hand", category: "Handwriting", family: "'Bradley Hand', cursive" },
  { id: "segoe-script", name: "Segoe Script", category: "Handwriting", family: "'Segoe Script', cursive" },

  // Display
  { id: "impact", name: "Impact", category: "Display", family: "Impact, sans-serif" },
  { id: "copperplate", name: "Copperplate", category: "Display", family: "Copperplate, fantasy" },
  { id: "papyrus", name: "Papyrus", category: "Display", family: "Papyrus, fantasy" },

  // Elegant
  { id: "didot", name: "Didot", category: "Elegant", family: "Didot, Georgia, serif" },
  { id: "bodoni", name: "Bodoni MT", category: "Elegant", family: "'Bodoni MT', Didot, serif" },
  { id: "optima", name: "Optima", category: "Elegant", family: "Optima, sans-serif" },

  // Decorative
  { id: "marker", name: "Marker Felt", category: "Decorative", family: "'Marker Felt', fantasy" },
  { id: "chalk", name: "Chalkduster", category: "Decorative", family: "Chalkduster, fantasy" }
];

export function getCategories() {
  return ["All", ...new Set(FONTS.map(font => font.category))];
}

export function getFont(id) {
  return FONTS.find(font => font.id === id) || FONTS[0];
}
