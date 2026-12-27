"use strict";

const CATEGORY_RULES = [
  ["chainsaw", /chainsaw|saw|rtg/i],
  ["tree", /tree|oak|pine|willow|stump/i],
  ["obstacle", /house|fence|deck|shed|greenhouse|mansion/i],
  ["effect", /sawdust|smoke|spark|particle|effect/i],
  ["background", /background|landscape|scene|sky/i],
  ["inventory", /inventory|icon|item|perk|wedge|hammer/i]
];

function slug(value) {
  return String(value)
    .toLowerCase()
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function categoryFromPath(path) {
  for (const [category, pattern] of CATEGORY_RULES) {
    if (pattern.test(path)) return category;
  }

  return "other";
}

function getImageSize(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      const size = {
        width: image.naturalWidth,
        height: image.naturalHeight
      };

      URL.revokeObjectURL(url);
      resolve(size);
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Cannot read image: ${file.name}`));
    };

    image.src = url;
  });
}

function detectGrid(path, width, height) {
  const lower = path.toLowerCase();

  if (/background|landscape|scene/.test(lower)) {
    return { columns: 1, rows: 1 };
  }

  if (/icon|inventory|item/.test(lower)) {
    return { columns: 1, rows: 1 };
  }

  if (/chainsaw|rtg/.test(lower)) {
    return { columns: 10, rows: 5 };
  }

  const match = lower.match(/(\d+)\d+/);

  if (match) {
    const columns = Number(match[1]);
    const rows = Number(match[2]);

    if (
      columns > 0 && rows > 0 &&
      width % columns === 0 &&
      height % rows === 0
    ) {
      return { columns, rows };
    }
  }

  return { columns: 1, rows: 1 };
}

function buildAnimations(columns, rows) {
  if (columns === 1 && rows === 1) {
    return [];
  }

  return Array.from({ length: rows }, (_, row) => ({
    id: `row-${row + 1}`,
    name: `Animation ${row + 1}`,
    row,
    start: 0,
    end: columns - 1,
    fps: 8,
    loop: true
  }));
}

async function processOne(item) {
  const { width, height } = await getImageSize(item.file);
  const category = categoryFromPath(item.path);
  const grid = detectGrid(item.path, width, height);

  return {
    id: slug(item.path.replace(/\.[^.]+$/, "")),
    name: item.file.name.replace(/\.[^.]+$/, ""),
    category,
    image: "/" + item.path,
    sourcePath: item.path,
    folder: item.path.includes("/")
      ? item.path.substring(0, item.path.lastIndexOf("/"))
      : "",
    imageWidth: width,
    imageHeight: height,
    columns: grid.columns,
    rows: grid.rows,
    frameWidth: Math.floor(width / grid.columns),
    frameHeight: Math.floor(height / grid.rows),
    anchorX: 0.5,
    anchorY: category === "tree" ? 1 : 0.5,
    animations: buildAnimations(grid.columns, grid.rows)
  };
}

export async function processSpriteBatch(items) {
  const entries = [];
  const errors = [];

  for (const item of items) {
    try {
      entries.push(await processOne(item));
    } catch (error) {
      errors.push({
        path: item.path,
        message: error.message
      });
    }
  }

  return { entries, errors };
}
