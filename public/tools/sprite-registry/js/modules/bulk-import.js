"use strict";

import { processSpriteBatch } from "./batch-processor.js";
import { buildRegistry } from "./registry-builder.js";

const IMAGE_TYPES = new Set([
  "image/png",
  "image/webp",
  "image/jpeg",
  "image/gif"
]);

const IMAGE_EXTENSIONS = /\.(png|webp|jpe?g|gif)$/i;

const SKIP_NAMES = new Set([
  ".ds_store",
  "thumbs.db",
  "desktop.ini"
]);

const state = {
  files: [],
  entries: [],
  duplicates: [],
  errors: [],
  running: false
};

function normalizePath(path) {
  return String(path || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+/g, "/");
}

function isImage(file) {
  if (!file || SKIP_NAMES.has(file.name.toLowerCase())) {
    return false;
  }

  return IMAGE_TYPES.has(file.type) ||
    IMAGE_EXTENSIONS.test(file.name);
}

function uniqueFiles(files) {
  const seen = new Set();
  const unique = [];
  const duplicates = [];

  for (const file of files) {
    if (!isImage(file)) continue;

    const path = normalizePath(
      file.webkitRelativePath || file.name
    );

    const key = [
      path.toLowerCase(),
      file.size,
      file.lastModified
    ].join("|");

    if (seen.has(key)) {
      duplicates.push(path);
      continue;
    }

    seen.add(key);

    unique.push({
      file,
      path,
      folder: path.includes("/")
        ? path.substring(0, path.lastIndexOf("/"))
        : "",
      name: file.name
    });
  }

  return { unique, duplicates };
}

async function readDirectoryEntry(entry, parent = "") {
  if (entry.isFile) {
    return new Promise((resolve, reject) => {
      entry.file(file => {
        resolve([{
          file,
          path: normalizePath(parent + file.name)
        }]);
      }, reject);
    });
  }

  if (!entry.isDirectory) return [];

  const reader = entry.createReader();
  const children = [];

  while (true) {
    const batch = await new Promise((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });

    if (!batch.length) break;
    children.push(...batch);
  }

  const results = [];

  for (const child of children) {
    results.push(
      ...await readDirectoryEntry(
        child,
        `${parent}${entry.name}/`
      )
    );
  }

  return results;
}

async function collectDroppedItems(dataTransfer) {
  const items = Array.from(dataTransfer.items || []);
  const entries = items
    .map(item => item.webkitGetAsEntry?.())
    .filter(Boolean);

  if (!entries.length) {
    return Array.from(dataTransfer.files || []).map(file => ({
      file,
      path: normalizePath(
        file.webkitRelativePath || file.name
      )
    }));
  }

  const collected = [];

  for (const entry of entries) {
    collected.push(...await readDirectoryEntry(entry));
  }

  return collected;
}

function normalizeCollected(items) {
  const files = items.map(item => {
    const file = item.file;

    return {
      file,
      path: normalizePath(
        item.path || file.webkitRelativePath || file.name
      )
    };
  });

  const seen = new Set();
  const unique = [];
  const duplicates = [];

  for (const item of files) {
    if (!isImage(item.file)) continue;

    const key = [
      item.path.toLowerCase(),
      item.file.size,
      item.file.lastModified
    ].join("|");

    if (seen.has(key)) {
      duplicates.push(item.path);
      continue;
    }

    seen.add(key);
    unique.push(item);
  }

  return { unique, duplicates };
}

async function importFiles(items, batchSize = 10) {
  if (state.running) return;

  state.running = true;
  state.errors = [];

  try {
    const { unique, duplicates } = normalizeCollected(items);

    state.files = unique;
    state.duplicates = duplicates;

    const results = [];

    for (let i = 0; i < unique.length; i += batchSize) {
      const batch = unique.slice(i, i + batchSize);

      const processed = await processSpriteBatch(batch);
      results.push(...processed.entries);
      state.errors.push(...processed.errors);

      document.dispatchEvent(
        new CustomEvent("sprite:batch-progress", {
          detail: {
            processed: Math.min(i + batch.length, unique.length),
            total: unique.length,
            batch: Math.floor(i / batchSize) + 1
          }
        })
      );
    }

    state.entries = results;

    const registry = buildRegistry(results);

    document.dispatchEvent(
      new CustomEvent("sprite:bulk-complete", {
        detail: {
          registry,
          duplicates: state.duplicates,
          errors: state.errors
        }
      })
    );

    return registry;
  } finally {
    state.running = false;
  }
}

export function initBulkImport(options = {}) {
  const input = document.getElementById(
    options.inputId || "bulkSpriteFolder"
  );

  const dropZone = document.getElementById(
    options.dropZoneId || "bulkSpriteDropZone"
  );

  const batchSelect = document.getElementById(
    options.batchSelectId || "bulkBatchSize"
  );

  const getBatchSize = () => {
    const value = batchSelect?.value || "10";
    return value === "all" ? Number.MAX_SAFE_INTEGER : 10;
  };

  if (input) {
    input.setAttribute("type", "file");
    input.setAttribute("multiple", "");
    input.setAttribute("webkitdirectory", "");

    input.addEventListener("change", async event => {
      const items = Array.from(event.target.files || []).map(file => ({
        file,
        path: file.webkitRelativePath || file.name
      }));

      try {
        await importFiles(items, getBatchSize());
      } catch (error) {
        console.error("Bulk import failed:", error);
      }

      event.target.value = "";
    });
  }

  if (dropZone) {
    dropZone.addEventListener("dragover", event => {
      event.preventDefault();
    });

    dropZone.addEventListener("drop", async event => {
      event.preventDefault();

      try {
        const items = await collectDroppedItems(event.dataTransfer);
        await importFiles(items, getBatchSize());
      } catch (error) {
        console.error("Folder drop failed:", error);
      }
    });
  }
}
