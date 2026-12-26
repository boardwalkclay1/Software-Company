/*
 * GO TIME WIDGET MAKER
 * Background Remover
 *
 * No API required.
 * No external dependencies.
 *
 * Features:
 * - Edge-connected background removal
 * - Color tolerance
 * - Transparent PNG output
 * - Preserve interior matching colors
 * - Optional edge feathering
 */

export async function removeBackground(
  imageSource,
  options = {}
) {
  const tolerance = clamp(
    Number(options.tolerance ?? 45),
    0,
    255
  );

  const feather = clamp(
    Number(options.feather ?? 0),
    0,
    10
  );

  const image = await loadImage(imageSource);

  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;

  const ctx = canvas.getContext("2d", {
    willReadFrequently: true
  });

  if (!ctx) {
    throw new Error("Canvas is unavailable.");
  }

  ctx.drawImage(image, 0, 0);

  const width = canvas.width;
  const height = canvas.height;

  const imageData = ctx.getImageData(
    0, 0, width, height
  );

  const pixels = imageData.data;
  const total = width * height;

  const backgroundColor = estimateBackground(
    pixels,
    width,
    height
  );

  const visited = new Uint8Array(total);
  const removed = new Uint8Array(total);
  const queue = new Int32Array(total);

  let head = 0;
  let tail = 0;

  function addPixel(x, y) {
    if (
      x < 0 ||
      y < 0 ||
      x >= width ||
      y >= height
    ) return;

    const position = y * width + x;

    if (visited[position]) return;

    visited[position] = 1;

    const i = position * 4;

    if (pixels[i + 3] === 0) {
      removed[position] = 1;
      queue[tail++] = position;
      return;
    }

    const distance = colorDistance(
      pixels[i],
      pixels[i + 1],
      pixels[i + 2],
      backgroundColor
    );

    if (distance <= tolerance) {
      removed[position] = 1;
      queue[tail++] = position;
    }
  }

  // Seed every outer edge.
  for (let x = 0; x < width; x++) {
    addPixel(x, 0);
    addPixel(x, height - 1);
  }

  for (let y = 0; y < height; y++) {
    addPixel(0, y);
    addPixel(width - 1, y);
  }

  while (head < tail) {
    const position = queue[head++];

    const x = position % width;
    const y = Math.floor(position / width);

    addPixel(x - 1, y);
    addPixel(x + 1, y);
    addPixel(x, y - 1);
    addPixel(x, y + 1);
  }

  // Remove selected background pixels.
  for (let p = 0; p < total; p++) {
    if (removed[p]) {
      pixels[p * 4 + 3] = 0;
    }
  }

  if (feather > 0) {
    featherEdges(
      pixels,
      removed,
      width,
      height,
      feather
    );
  }

  ctx.putImageData(imageData, 0, 0);

  return {
    dataURL: canvas.toDataURL("image/png"),
    width,
    height,
    removedPixels: tail,
    backgroundColor
  };
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => resolve(image);
    image.onerror = () => reject(
      new Error("Unable to load image.")
    );

    image.src = source;
  });
}

function estimateBackground(pixels, width, height) {
  const samples = [];

  const positions = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1]
  ];

  for (const [x, y] of positions) {
    const i = (y * width + x) * 4;

    if (pixels[i + 3] < 128) continue;

    samples.push([
      pixels[i],
      pixels[i + 1],
      pixels[i + 2]
    ]);
  }

  if (!samples.length) {
    return [255, 255, 255];
  }

  // Pick the corner color most similar to other corners.
  let best = samples[0];
  let bestScore = Infinity;

  for (const candidate of samples) {
    let score = 0;

    for (const other of samples) {
      score += colorDistance(
        candidate[0],
        candidate[1],
        candidate[2],
        other
      );
    }

    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best;
}

function colorDistance(r, g, b, target) {
  const dr = r - target[0];
  const dg = g - target[1];
  const db = b - target[2];

  return Math.sqrt(
    dr * dr +
    dg * dg +
    db * db
  );
}

function featherEdges(
  pixels,
  removed,
  width,
  height,
  radius
) {
  const originalAlpha = new Uint8Array(width * height);

  for (let p = 0; p < originalAlpha.length; p++) {
    originalAlpha[p] = pixels[p * 4 + 3];
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;

      if (removed[p]) continue;

      let nearest = radius + 1;

      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          const ny = y + dy;

          if (
            nx < 0 ||
            ny < 0 ||
            nx >= width ||
            ny >= height
          ) continue;

          if (removed[ny * width + nx]) {
            nearest = Math.min(
              nearest,
              Math.sqrt(dx * dx + dy * dy)
            );
          }
        }
      }

      if (nearest <= radius) {
        const factor = nearest / (radius + 1);

        pixels[p * 4 + 3] = Math.round(
          originalAlpha[p] * factor
        );
      }
    }
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
