/*
 * Vinyl Layer Studio
 * ZIP Exporter
 * No external dependencies.
 */

const encoder = new TextEncoder();

function crc32(data) {
  let crc = 0xffffffff;

  for (const byte of data) {
    crc ^= byte;

    for (let i = 0; i < 8; i++) {
      crc = (crc >>> 1) ^
        ((crc & 1) ? 0xedb88320 : 0);
    }
  }

  return (crc ^ 0xffffffff) >>> 0;
}

function write16(view, offset, value) {
  view.setUint16(offset, value, true);
}

function write32(view, offset, value) {
  view.setUint32(offset, value >>> 0, true);
}

export function createZIP(files) {
  if (!files.length) {
    throw new Error("No files to add to ZIP.");
  }

  if (files.length > 65535) {
    throw new Error("Too many ZIP entries.");
  }

  const chunks = [];
  const central = [];
  let offset = 0;

  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.content);
    const checksum = crc32(data);

    if (name.length > 65535) {
      throw new Error("ZIP filename is too long.");
    }

    const local = new Uint8Array(30 + name.length);
    const localView = new DataView(local.buffer);

    write32(localView, 0, 0x04034b50);
    write16(localView, 4, 20);
    write16(localView, 6, 0x0800);
    write16(localView, 8, 0);
    write16(localView, 10, 0);
    write16(localView, 12, 0);
    write32(localView, 14, checksum);
    write32(localView, 18, data.length);
    write32(localView, 22, data.length);
    write16(localView, 26, name.length);
    write16(localView, 28, 0);

    local.set(name, 30);

    const directory = new Uint8Array(46 + name.length);
    const dirView = new DataView(directory.buffer);

    write32(dirView, 0, 0x02014b50);
    write16(dirView, 4, 20);
    write16(dirView, 6, 20);
    write16(dirView, 8, 0x0800);
    write16(dirView, 10, 0);
    write16(dirView, 12, 0);
    write16(dirView, 14, 0);
    write32(dirView, 16, checksum);
    write32(dirView, 20, data.length);
    write32(dirView, 24, data.length);
    write16(dirView, 28, name.length);
    write16(dirView, 30, 0);
    write16(dirView, 32, 0);
    write16(dirView, 34, 0);
    write16(dirView, 36, 0);
    write32(dirView, 38, 0);
    write32(dirView, 42, offset);

    directory.set(name, 46);

    chunks.push(local, data);
    central.push(directory);

    offset += local.length + data.length;

    if (offset > 0xffffffff) {
      throw new Error("ZIP exceeds the standard 4 GB limit.");
    }
  }

  const centralOffset = offset;
  const centralSize = central.reduce(
    (sum, item) => sum + item.length, 0
  );

  if (centralOffset + centralSize > 0xffffffff) {
    throw new Error("ZIP exceeds the standard size limit.");
  }

  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);

  write32(endView, 0, 0x06054b50);
  write16(endView, 4, 0);
  write16(endView, 6, 0);
  write16(endView, 8, files.length);
  write16(endView, 10, files.length);
  write32(endView, 12, centralSize);
  write32(endView, 16, centralOffset);
  write16(endView, 20, 0);

  return new Blob(
    [...chunks, ...central, end],
    { type: "application/zip" }
  );
}

export function downloadZIP(files, filename = "vinyl-layers.zip") {
  const blob = createZIP(files);
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
