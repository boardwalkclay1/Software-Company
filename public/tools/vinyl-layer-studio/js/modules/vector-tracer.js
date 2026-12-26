export async function traceLayers(layers, options = {}) {
  const minArea = Math.max(1, Number(options.minArea) || 16);
  const smoothing = Math.max(
    0,
    Math.min(100, Number(options.smoothing) || 0)
  );

  return layers.map(layer => {
    const components = findComponents(
      layer.mask,
      layer.width,
      layer.height,
      minArea
    );

    const filtered = new Uint8Array(layer.mask.length);

    for (const component of components) {
      for (const index of component) {
        filtered[index] = 1;
      }
    }

    const contours = traceMask(
      filtered,
      layer.width,
      layer.height
    );

    const tolerance = smoothing / 100 * 1.5;

    const paths = contours.map(contour => {
      const simplified = simplifyClosed(contour, tolerance);

      if (simplified.length < 3) return "";

      return pointsToPath(simplified);
    }).filter(Boolean);

    return {
      id: layer.id,
      color: layer.color,
      path: paths.join(" "),
      shapeCount: components.length,
      pixelCount: layer.pixelCount,
      width: layer.width,
      height: layer.height
    };
  }).filter(layer => layer.path);
}

function findComponents(mask, width, height, minArea) {
  const visited = new Uint8Array(mask.length);
  const components = [];

  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || visited[start]) continue;

    const queue = [start];
    const component = [];
    visited[start] = 1;

    for (let head = 0; head < queue.length; head++) {
      const p = queue[head];
      component.push(p);

      const x = p % width;
      const y = Math.floor(p / width);

      const neighbors = [];

      if (x > 0) neighbors.push(p - 1);
      if (x < width - 1) neighbors.push(p + 1);
      if (y > 0) neighbors.push(p - width);
      if (y < height - 1) neighbors.push(p + width);

      for (const n of neighbors) {
        if (mask[n] && !visited[n]) {
          visited[n] = 1;
          queue.push(n);
        }
      }
    }

    if (component.length >= minArea) {
      components.push(component);
    }
  }

  return components;
}

function traceMask(mask, width, height) {
  const edges = new Map();

  const addEdge = (ax, ay, bx, by) => {
    const key = `${ax},${ay}`;
    if (!edges.has(key)) edges.set(key, []);
    edges.get(key).push([bx, by]);
  };

  const filled = (x, y) =>
    x >= 0 && y >= 0 &&
    x < width && y < height &&
    mask[y * width + x] === 1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!filled(x, y)) continue;

      if (!filled(x, y - 1))
        addEdge(x, y, x + 1, y);

      if (!filled(x + 1, y))
        addEdge(x + 1, y, x + 1, y + 1);

      if (!filled(x, y + 1))
        addEdge(x + 1, y + 1, x, y + 1);

      if (!filled(x - 1, y))
        addEdge(x, y + 1, x, y);
    }
  }

  const contours = [];

  while (edges.size) {
    const firstKey = edges.keys().next().value;
    const [sx, sy] = firstKey.split(",").map(Number);

    const contour = [[sx, sy]];
    let key = firstKey;
    let safety = width * height * 4 + 1;

    while (safety-- > 0) {
      const destinations = edges.get(key);

      if (!destinations || !destinations.length) break;

      const next = destinations.pop();

      if (!destinations.length) edges.delete(key);

      const [nx, ny] = next;
      key = `${nx},${ny}`;

      if (key === firstKey) break;

      contour.push([nx, ny]);
    }

    if (contour.length >= 3) contours.push(contour);
  }

  return contours;
}

function simplifyClosed(points, tolerance) {
  if (points.length <= 4 || tolerance <= 0) return points;

  const result = [];

  for (let i = 0; i < points.length; i++) {
    const prev = points[(i - 1 + points.length) % points.length];
    const current = points[i];
    const next = points[(i + 1) % points.length];

    if (pointLineDistance(current, prev, next) > tolerance) {
      result.push(current);
    }
  }

  return result.length >= 3 ? result : points;
}

function pointLineDistance(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];

  const length = dx * dx + dy * dy;

  if (!length) {
    return Math.hypot(p[0] - a[0], p[1] - a[1]);
  }

  const t = Math.max(0, Math.min(1,
    ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length
  ));

  const x = a[0] + t * dx;
  const y = a[1] + t * dy;

  return Math.hypot(p[0] - x, p[1] - y);
}

function pointsToPath(points) {
  return "M " + points
    .map(point => `${point[0]} ${point[1]}`)
    .join(" L ") + " Z";
}
