"use strict";

function normalizePath(path) {
  return String(path || "")
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\/+/, "")
    .toLowerCase();
}

export function buildRegistry(entries) {
  const seenPaths = new Set();
  const seenIds = new Set();
  const assets = [];
  const duplicates = [];

  for (const entry of entries) {
    const pathKey = normalizePath(
      entry.sourcePath || entry.image
    );

    if (seenPaths.has(pathKey)) {
      duplicates.push({
        id: entry.id,
        path: entry.sourcePath,
        reason: "Duplicate image path"
      });
      continue;
    }

    if (seenIds.has(entry.id)) {
      duplicates.push({
        id: entry.id,
        path: entry.sourcePath,
        reason: "Duplicate asset ID"
      });
      continue;
    }

    seenPaths.add(pathKey);
    seenIds.add(entry.id);
    assets.push(entry);
  }

  return {
    version: 1,
    generator: "Go Time Sprite Registry Studio",
    assetCount: assets.length,
    assets,
    duplicates
  };
}
