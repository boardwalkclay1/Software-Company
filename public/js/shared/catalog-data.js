"use strict";

/*
========================================
GO TIME SOFTWARE
SHARED CATALOG DATA

Drives the homepage dropdowns, /landing.html and /demo.html.
  app    - the working page shown inside the demo
  note   - honest limitation shown on the landing and demo pages
========================================
*/

const tool = (id, name, category, description, features, steps, note = "") => ({
  id, name, category, description, features, steps, note,
  type: "tools",
  app: `/tools/${id}/`
});

const product = (id, name, category, description, features, steps, app, note = "") => ({
  id, name, category, description, features, steps, app, note,
  type: "products"
});

export const catalog = {
  tools: [
    tool("background-remover", "Background Remover Studio", "Image & Design",
      "Remove image backgrounds and prepare artwork for creative projects.",
      ["Background removal", "Edge and tolerance controls", "Bulk folder processing"],
      ["Choose an image from your device", "Adjust the removal settings", "Download the transparent result"]),
    tool("font-maker", "Font Maker", "Image & Design",
      "Create and customize lettering for creative projects and branding.",
      ["Glyph drawing", "Font library", "Font export"],
      ["Pick a character", "Draw it on the canvas", "Export your font"]),
    tool("vinyl-layer-studio", "Vinyl Layer Studio", "Image & Design",
      "Separate artwork into layers for vinyl cutting projects.",
      ["Color separation", "Layer management", "SVG and ZIP export"],
      ["Load an image", "Separate its colors into layers", "Export the cut files"]),
    tool("sprite-registry", "Sprite Registry Studio", "Game Development",
      "Organize sprite sheets, animation metadata and JSON registrations.",
      ["Sprite management", "Animation configuration", "JSON registry export"],
      ["Import sprite images", "Set frames and anchors", "Export the registry"]),
    tool("go-time-website-maker", "Website Maker", "Web Development",
      "Choose a layout, edit your content, preview your site and download the HTML.",
      ["Three layouts", "Live preview", "HTML download"],
      ["Choose a layout", "Type your business details", "Download the website"],
      "Drafts stay in this browser. Publishing and domains are not included."),
    tool("real-app-maker", "Real App Maker", "Web Development",
      "Start a simple web app and export its organized source files.",
      ["Live layout preview", "Optional local task list", "Project download"],
      ["Name your app", "Pick a color and options", "Download the app project"],
      "Creates a static web app, not an Android or iOS package."),
    tool("widget-maker", "Widget Maker", "Web Development",
      "Create reusable interactive components for websites and applications.",
      ["Hotspot editor", "Actions", "Widget export"],
      ["Add a widget image", "Place hotspots and actions", "Export the widget"]),
    tool("website-extractor", "Website Extractor", "Web Development",
      "Collect and organize website resources into project files.",
      ["Resource collection", "File organization", "ZIP download"],
      ["Enter a website you own", "Choose the file types", "Download the project"],
      "Extraction needs the server service, which is not connected yet. You can explore the interface.")
  ],

  products: [
    product("go-store", "Go-Store", "Commerce",
      "A portable storefront for displaying products and taking orders nearby.",
      ["Portable storefront", "Product catalog", "Customer ordering"],
      ["Browse the sample products", "Add items to the order", "Try the owner view"],
      "/products/go-store/guides/demo/"),
    product("pocket-page", "Pocket Page", "Commerce",
      "Your pocket-sized store page with a product catalog and QR code.",
      ["Store page", "Product management", "QR code sharing"],
      ["Set up your store", "Add products", "Share the QR code"],
      "/products/go-store/pocket-page/"),
    product("qr-menu", "QR Menu", "Commerce",
      "Digital menus for restaurants, cafes, food trucks and vendors.",
      ["Mobile-friendly menus", "Menu management", "Customer and owner demo"],
      ["Browse the customer menu", "Switch to the owner view", "Edit a menu item"],
      "/products/qr-menu/pages/demo.html"),
    product("go-camera", "Go Camera", "Creative Apps",
      "Capture photos and videos hands-free with voice commands.",
      ["Voice commands", "Photo and video capture", "Gallery and editor"],
      ["Allow camera and microphone access", "Say a command or tap the controls", "Review shots in the gallery"],
      "/products/go-camera/",
      "Voice control depends on browser speech recognition. Chrome works best."),
    product("gohub", "Go-Fi Workspace", "Creative Apps",
      "Build, edit, preview and understand web projects locally.",
      ["Code editor", "Live preview", "Project branches"],
      ["Create a project", "Edit the files", "Watch the preview update"],
      "/products/gohub/"),
    product("jahzara-codes", "Jahzara Codes", "Learning",
      "Learn how websites and apps are structured and how to build with AI.",
      ["Coding lessons", "HTML, CSS and JavaScript", "Practice activities"],
      ["Pick a language", "Read the lesson", "Try it yourself"],
      "/apps/jahzara-codes/"),
    product("go-time-connect", "Go Time Connect", "Communication",
      "Messaging, calls and contacts for connected teams.",
      ["Messaging", "Contacts", "Calls"],
      ["Create an account", "Add a contact", "Send a message"],
      "/products/go-time-connect/",
      "In development. Sign-up needs the live account server.")
  ]
};

export function getCatalogItems(type = "all") {
  if (type === "tools") return [...catalog.tools];
  if (type === "products") return [...catalog.products];

  return [...catalog.tools, ...catalog.products];
}

export function getCatalogItem(id) {
  return getCatalogItems().find(item => item.id === id) || null;
}

export const landingUrl = item => `/landing.html?id=${item.id}`;
export const demoUrl = item => `/demo.html?id=${item.id}`;
