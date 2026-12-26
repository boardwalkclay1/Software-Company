export function normalizeProjectName(value) {
  const cleaned = String(value || "website-project")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

  return cleaned || "website-project";
}

function getType(file) {
  const path = String(file.path || file.name || "").toLowerCase();

  if (/\.html?$/.test(path)) return "html";
  if (/\.css$/.test(path)) return "css";
  if (/\.(js|mjs)$/.test(path)) return "js";
  if (/\.(png|jpg|jpeg|gif|webp|svg|avif|ico)$/.test(path)) {
    return "image";
  }
  if (/\.(woff2?|ttf|otf|eot)$/.test(path)) return "font";

  return "other";
}

export function categorizeFiles(files) {
  const counts = {
    html: 0,
    css: 0,
    js: 0,
    image: 0,
    font: 0,
    other: 0
  };

  files.forEach(file => {
    counts[getType(file)]++;
  });

  return counts;
}

export function renderFileList(container, files, search = "", filter = "all") {
  container.replaceChildren();

  const query = search.toLowerCase().trim();

  const matching = files.filter(file => {
    const path = String(file.path || file.name || "");
    const type = getType(file);

    return (
      path.toLowerCase().includes(query) &&
      (filter === "all" || type === filter)
    );
  });

  if (!matching.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No matching files found.";
    container.append(empty);
    return;
  }

  matching.forEach(file => {
    const item = document.createElement("div");
    item.className = "file-item";

    const info = document.createElement("div");
    info.className = "file-info";

    const name = document.createElement("strong");
    name.className = "file-name";
    name.textContent = file.name || file.path.split("/").pop();

    const path = document.createElement("div");
    path.className = "file-path";
    path.textContent = file.path;

    const type = document.createElement("span");
    type.className = "file-type";
    type.textContent = getType(file).toUpperCase();

    info.append(name, path);
    item.append(info, type);
    container.append(item);
  });
}

export function renderFolderTree(container, files) {
  container.replaceChildren();

  const folders = new Set();

  files.forEach(file => {
    const parts = String(file.path || "").split("/");

    for (let i = 1; i < parts.length; i++) {
      folders.add(parts.slice(0, i).join("/"));
    }
  });

  const sortedFolders = [...folders].sort();

  sortedFolders.forEach(folder => {
    const row = document.createElement("div");
    row.className = "folder-row folder";

    const depth = folder.split("/").length - 1;
    row.textContent = `${"  ".repeat(depth)}📁 ${folder.split("/").pop()}`;

    row.style.paddingLeft = `${depth * 12}px`;
    container.append(row);
  });

  files.forEach(file => {
    const row = document.createElement("div");
    row.className = "folder-row";

    const parts = String(file.path || "").split("/");
    const depth = parts.length - 1;

    row.style.paddingLeft = `${depth * 12}px`;
    row.textContent = `📄 ${parts[parts.length - 1]}`;

    container.append(row);
  });
}

export function generateFileReport(project, files) {
  const counts = categorizeFiles(files);

  const lines = [
    "GO TIME WEBSITE EXTRACTOR",
    "PROJECT FILE REPORT",
    "==============================",
    "",
    `Project: ${project?.name || "Unknown"}`,
    `Source: ${project?.url || "Unknown"}`,
    `Total files: ${files.length}`,
    "",
    "FILE CATEGORIES",
    `HTML: ${counts.html}`,
    `CSS: ${counts.css}`,
    `JavaScript: ${counts.js}`,
    `Images: ${counts.image}`,
    `Fonts: ${counts.font}`,
    `Other: ${counts.other}`,
    "",
    "EXTRACTED FILES",
    "==============================",
    ...files.map(file =>
      `${file.path} (${file.size || 0} bytes)`
    ),
    "",
    "Note: This is a public-resource snapshot, not a recovery",
    "of the website's private backend or original source project."
  ];

  return lines.join("\n");
}
