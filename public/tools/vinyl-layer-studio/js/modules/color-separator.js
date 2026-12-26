import { rgbToHex } from "./image-processor.js";

export async function separateColors(source, options = {}) {
  const { width, height, imageData } = source;
  const pixels = imageData.data;
  const count = Math.max(2, Math.min(12, options.colorCount || 5));
  const total = width * height;

  const samples = [];
  const stride = Math.max(1, Math.floor(total / 15000));

  for (let p = 0; p < total; p += stride) {
    const i = p * 4;

    if (pixels[i + 3] < 128) continue;

    samples.push([
      pixels[i],
      pixels[i + 1],
      pixels[i + 2]
    ]);
  }

  if (!samples.length) {
    throw new Error("No visible pixels found.");
  }

  const centroids = initializeCenters(samples, count);

  for (let iteration = 0; iteration < 12; iteration++) {
    const sums = centroids.map(() => [0, 0, 0, 0]);

    for (const sample of samples) {
      const index = nearestColor(sample, centroids);
      const sum = sums[index];

      sum[0] += sample[0];
      sum[1] += sample[1];
      sum[2] += sample[2];
      sum[3]++;
    }

    for (let c = 0; c < centroids.length; c++) {
      if (!sums[c][3]) continue;

      centroids[c] = [
        sums[c][0] / sums[c][3],
        sums[c][1] / sums[c][3],
        sums[c][2] / sums[c][3]
      ];
    }
  }

  const masks = centroids.map(() => new Uint8Array(total));
  const populations = new Array(count).fill(0);
  const assignments = new Int16Array(total).fill(-1);

  for (let p = 0; p < total; p++) {
    const i = p * 4;

    if (pixels[i + 3] < 128) continue;

    const index = nearestColor(
      [pixels[i], pixels[i + 1], pixels[i + 2]],
      centroids
    );

    assignments[p] = index;
  }

  if (options.backgroundMode === "corners" &&
      !options.includeBackground) {
    removeCornerBackground(assignments, width, height);
  }

  for (let p = 0; p < total; p++) {
    const index = assignments[p];

    if (index < 0) continue;

    masks[index][p] = 1;
    populations[index]++;
  }

  return centroids
    .map((rgb, index) => ({
      id: `color-${index + 1}`,
      color: rgbToHex(...rgb),
      mask: masks[index],
      width,
      height,
      pixelCount: populations[index]
    }))
    .filter(layer => layer.pixelCount > 0)
    .sort((a, b) => b.pixelCount - a.pixelCount);
}

function initializeCenters(samples, count) {
  const centers = [];

  centers.push(samples[0].slice());

  while (centers.length < count) {
    let bestSample = samples[0];
    let bestDistance = -1;

    for (const sample of samples) {
      let nearest = Infinity;

      for (const center of centers) {
        nearest = Math.min(nearest, colorDistance(sample, center));
      }

      if (nearest > bestDistance) {
        bestDistance = nearest;
        bestSample = sample;
      }
    }

    centers.push(bestSample.slice());
  }

  return centers;
}

function nearestColor(color, centers) {
  let best = 0;
  let distance = Infinity;

  for (let i = 0; i < centers.length; i++) {
    const d = colorDistance(color, centers[i]);

    if (d < distance) {
      distance = d;
      best = i;
    }
  }

  return best;
}

function colorDistance(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];

  return dr * dr + dg * dg + db * db;
}

function removeCornerBackground(assignments, width, height) {
  const total = width * height;
  const corners = [
    0,
    width - 1,
    (height - 1) * width,
    total - 1
  ];

  const counts = new Map();

  for (const p of corners) {
    const index = assignments[p];
    if (index >= 0) {
      counts.set(index, (counts.get(index) || 0) + 1);
    }
  }

  if (!counts.size) return;

  const background = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])[0][0];

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);

  let head = 0;
  let tail = 0;

  for (const p of corners) {
    if (assignments[p] === background && !visited[p]) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % width;
    const y = Math.floor(p / width);

    assignments[p] = -1;

    const neighbors = [];

    if (x > 0) neighbors.push(p - 1);
    if (x < width - 1) neighbors.push(p + 1);
    if (y > 0) neighbors.push(p - width);
    if (y < height - 1) neighbors.push(p + width);

    for (const n of neighbors) {
      if (!visited[n] && assignments[n] === background) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
  }
}
