"use strict";

/*
====================================================
GO TIME BACKGROUND REMOVER STUDIO
BULK FOLDER PROCESSOR

File: js/modules/bulk-background.js
====================================================
*/

const $ = id => document.getElementById(id);

const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp"
]);

const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp)$/i;

const BATCH_SIZE = 10;
const MAX_DIMENSION = 1600;

let files = [];
let busy = false;

function report(message) {
  const element = $("bulkStatus");
  if (element) element.textContent = message;
}

function normalizePath(path) {
  return String(path || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+/g, "/");
}

function isImage(file) {
  return IMAGE_TYPES.has(file.type) ||
    IMAGE_EXTENSIONS.test(file.name);
}

function getSettings() {
  return {
    color: $("removeColor")?.value || "#ffffff",
    tolerance: Number($("tolerance")?.value || 50),
    softness: Number($("softness")?.value || 0),
    connectedOnly: Boolean($("connectedOnly")?.checked)
  };
}

function colorRGB(hex) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16)
  ];
}

function removeColor(imageData, settings) {
  const { width, height } = imageData;
  const pixels = width * height;
  const source = imageData.data;

  const output = new ImageData(
    new Uint8ClampedArray(source),
    width,
    height
  );

  const target = colorRGB(settings.color);
  const strength = new Uint8Array(pixels);

  const tolerance = Math.max(0, settings.tolerance);
  const softness = Math.max(0, settings.softness);

  for (let p = 0; p < pixels; p++) {
    const i = p * 4;

    const dr = source[i] - target[0];
    const dg = source[i + 1] - target[1];
    const db = source[i + 2] - target[2];

    const distance = Math.sqrt(
      dr * dr + dg * dg + db * db
    );

    let amount = 0;

    if (softness === 0) {
      amount = distance <= tolerance ? 255 : 0;
    } else {
      const start = Math.max(0, tolerance - softness / 2);
      const end = tolerance + softness / 2;

      amount = Math.round(
        255 * Math.max(
          0,
          Math.min(1, (end - distance) / (end - start))
        )
      );
    }

    strength[p] = amount;
  }

  if (settings.connectedOnly) {
    const visited = new Uint8Array(pixels);
    const queue = new Int32Array(pixels);

    let head = 0;
    let tail = 0;

    function enqueue(p) {
      if (visited[p] || strength[p] === 0) return;
      visited[p] = 1;
      queue[tail++] = p;
    }

    for (let x = 0; x < width; x++) {
      enqueue(x);
      enqueue((height - 1) * width + x);
    }

    for (let y = 0; y < height; y++) {
      enqueue(y * width);
      enqueue(y * width + width - 1);
    }

    while (head < tail) {
      const p = queue[head++];
      const x = p % width;
      const y = Math.floor(p / width);

      if (x > 0) enqueue(p - 1);
      if (x < width - 1) enqueue(p + 1);
      if (y > 0) enqueue(p - width);
      if (y < height - 1) enqueue(p + width);
    }

    for (let p = 0; p < pixels; p++) {
      if (!visited[p]) strength[p] = 0;
    }
  }

  for (let p = 0; p < pixels; p++) {
    const i = p * 4;

    output.data[i + 3] = Math.round(
      source[i + 3] * (1 - strength[p] / 255)
    );
  }

  return output;
}

function splitName(filename) {
  return filename.replace(/\.[^.]+$/, "");
}

function outputName(filename, mode) {
  const base = splitName(filename);

  if (mode === "same") {
    return `${base}.png`;
  }

  if (mode === "suffix") {
    return `${base}-removed.png`;
  }

  // Increment an existing trailing number, or start at 1.
  const match = base.match(/^(.*?)(\d+)$/);

  if (match) {
    const prefix = match[1];
    const oldNumber = match[2];
    const next = String(Number(oldNumber) + 1)
      .padStart(oldNumber.length, "0");

    return `${prefix}${next}.png`;
  }

  return `${base}1.png`;
}

function reserveName(filename, used) {
  const base = splitName(filename);
  let candidate = filename;
  let index = 2;

  while (used.has(candidate.toLowerCase())) {
    candidate = `${base}-${index++}.png`;
  }

  used.add(candidate.toLowerCase());
  return candidate;
}

async function processImage(file, settings) {
  const bitmap = await createImageBitmap(file);

  try {
    const scale = Math.min(
      1,
      MAX_DIMENSION / Math.max(bitmap.width, bitmap.height)
    );

    const canvas = document.createElement("canvas");

    canvas.width = Math.max(
      1,
      Math.round(bitmap.width * scale)
    );

    canvas.height = Math.max(
      1,
      Math.round(bitmap.height * scale)
    );

    const ctx = canvas.getContext("2d", {
      willReadFrequently: true
    });

    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const original = ctx.getImageData(
      0, 0, canvas.width, canvas.height
    );

    ctx.putImageData(removeColor(original, settings), 0, 0);

    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        blob => blob
          ? resolve(blob)
          : reject(new Error("PNG encoding failed")),
        "image/png"
      );
    });
  } finally {
    bitmap.close();
  }
}

async function getFolder(root, path) {
  let folder = root;

  for (const part of path.split("/").filter(Boolean)) {
    folder = await folder.getDirectoryHandle(part, {
      create: true
    });
  }

  return folder;
}

async function saveFile(root, path, filename, blob) {
  const folder = await getFolder(root, path);
  const handle = await folder.getFileHandle(filename, {
    create: true
  });

  const writable = await handle.createWritable();

  try {
    await writable.write(blob);
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => {});
    throw error;
  }
}

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function collectFiles(fileList) {
  const seen = new Set();
  const result = [];

  for (const file of Array.from(fileList)) {
    if (!isImage(file)) continue;

    const relativePath = normalizePath(
      file.webkitRelativePath || file.name
    );

    const key = [
      relativePath.toLowerCase(),
      file.size,
      file.lastModified
    ].join("|");

    if (seen.has(key)) continue;

    seen.add(key);

    const parts = relativePath.split("/");
    const filename = parts.pop();

    // Remove the selected root folder from output paths.
    const folder = parts.slice(1).join("/");

    result.push({
      file,
      filename,
      folder,
      relativePath
    });
  }

  return result.sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath)
  );
}

async function processFolder() {
  if (busy) return;

  if (!files.length) {
    report("Select a folder containing images first.");
    return;
  }

  if (typeof window.showDirectoryPicker !== "function") {
    report(
      "Folder saving is unavailable in this browser. " +
      "Use a compatible browser or export images individually."
    );
    return;
  }

  let outputFolder;

  try {
    outputFolder = await window.showDirectoryPicker({
      mode: "readwrite"
    });
  } catch {
    report("Output folder selection canceled.");
    return;
  }

  busy = true;

  const settings = getSettings();
  const mode = $("bulkNamingMode")?.value || "suffix";

  const usedNames = new Map();
  let completed = 0;
  let failed = 0;

  try {
    for (let start = 0; start < files.length; start += BATCH_SIZE) {
      const batch = files.slice(start, start + BATCH_SIZE);

      for (const item of batch) {
        try {
          const blob = await processImage(item.file, settings);

          const folderKey = item.folder.toLowerCase();

          if (!usedNames.has(folderKey)) {
            usedNames.set(folderKey, new Set());
          }

          const filename = reserveName(
            outputName(item.filename, mode),
            usedNames.get(folderKey)
          );

          await saveFile(
            outputFolder,
            item.folder,
            filename,
            blob
          );

          completed++;
        } catch (error) {
          failed++;
          console.error(
            "Bulk processing failed:",
            item.relativePath,
            error
          );
        }

        report(
          `Processed ${completed + failed}/${files.length} images. ` +
          `${failed} failed.`
        );
      }

      // Allow the interface to update between batches.
      await new Promise(resolve => setTimeout(resolve, 0));
    }

    report(
      `Finished. ${completed} images saved, ${failed} failed.`
    );
  } finally {
    busy = false;
  }
}

export function initBulkBackground() {
  const input = $("bulkFolderUpload");
  const button = $("processBulkFolder");

  if (!input || !button) return;

  input.addEventListener("change", event => {
    files = collectFiles(event.target.files);

    report(
      `${files.length} supported images found across selected folders.`
    );
  });

  button.addEventListener("click", processFolder);
}
