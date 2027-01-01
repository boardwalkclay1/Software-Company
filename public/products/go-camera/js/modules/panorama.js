export function findPanoramaOffset(left, right, width, height) {
  if (left.length !== width * height || right.length !== width * height || width < 40 || height < 20) {
    throw new Error("Panorama frames are too small to align.");
  }
  let sum = 0;
  let sumSquares = 0;
  for (const value of left) { sum += value; sumSquares += value * value; }
  const variance = sumSquares / left.length - (sum / left.length) ** 2;
  if (variance < 100) throw new Error("Not enough detail to align frames. Try a more textured scene.");

  const candidates = [];
  const minDx = Math.ceil(width * 0.15);
  const maxDx = Math.floor(width * 0.7);
  const maxDy = Math.floor(height * 0.1);
  for (let dx = minDx; dx <= maxDx; dx++) {
    for (let dy = -maxDy; dy <= maxDy; dy++) {
      let error = 0;
      let count = 0;
      const top = Math.max(0, -dy);
      const bottom = Math.min(height, height - dy);
      for (let y = top; y < bottom; y += 3) {
        for (let x = 0; x < width - dx; x += 3) {
          error += Math.abs(left[(y + dy) * width + x + dx] - right[y * width + x]);
          count++;
        }
      }
      candidates.push({ dx, dy, error: error / count });
    }
  }
  candidates.sort((a, b) => a.error - b.error);
  const best = candidates[0];
  const other = candidates.find(value =>
    Math.abs(value.dx - best.dx) > 4 || Math.abs(value.dy - best.dy) > 4
  );
  if (best.error > 22 || (other && other.error - best.error < 2)) {
    throw new Error("Could not confidently align frames. Retake with more overlap and keep the camera level.");
  }
  return best;
}

function grayscale(image, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Panorama image processing is unavailable.");
  context.drawImage(image, 0, 0, width, height);
  const data = context.getImageData(0, 0, width, height).data;
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = Math.round(data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114);
  }
  return gray;
}

export async function stitchPanorama(blobs) {
  if (blobs.length < 2 || blobs.length > 5) throw new Error("Capture between two and five panorama frames.");
  const images = [];
  try {
    for (const blob of blobs) images.push(await createImageBitmap(blob));
    const { width, height } = images[0];
    if (images.some(image => image.width !== width || image.height !== height)) {
      throw new Error("Panorama frames have different dimensions.");
    }
    const sampleWidth = 160;
    const sampleHeight = Math.max(20, Math.round(height / width * sampleWidth));
    const samples = images.map(image => grayscale(image, sampleWidth, sampleHeight));
    const positions = [{ x: 0, y: 0 }];
    for (let i = 1; i < images.length; i++) {
      const offset = findPanoramaOffset(samples[i - 1], samples[i], sampleWidth, sampleHeight);
      positions.push({
        x: positions[i - 1].x + Math.round(offset.dx * width / sampleWidth),
        y: positions[i - 1].y + Math.round(offset.dy * height / sampleHeight)
      });
    }
    const top = Math.max(...positions.map(position => position.y));
    const bottom = Math.min(...positions.map(position => position.y + height));
    const outWidth = positions.at(-1).x + width;
    const outHeight = bottom - top;
    if (outHeight <= 0 || outWidth * outHeight > 24000000) {
      throw new Error("Panorama is too large to export on this device.");
    }
    const canvas = document.createElement("canvas");
    canvas.width = outWidth;
    canvas.height = outHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Panorama canvas is unavailable.");
    context.drawImage(images[0], 0, positions[0].y - top);
    for (let i = 1; i < images.length; i++) {
      const overlap = Math.max(1, positions[i - 1].x + width - positions[i].x);
      const layer = document.createElement("canvas");
      layer.width = width;
      layer.height = height;
      const layerContext = layer.getContext("2d");
      if (!layerContext) throw new Error("Panorama canvas is unavailable.");
      layerContext.drawImage(images[i], 0, 0);
      layerContext.globalCompositeOperation = "destination-in";
      const gradient = layerContext.createLinearGradient(0, 0, overlap, 0);
      gradient.addColorStop(0, "transparent");
      gradient.addColorStop(1, "black");
      layerContext.fillStyle = gradient;
      layerContext.fillRect(0, 0, width, height);
      context.drawImage(layer, positions[i].x, positions[i].y - top);
    }
    return await new Promise((resolve, reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error("Panorama export failed.")), "image/jpeg", 0.92
    ));
  } finally {
    images.forEach(image => image.close());
  }
}

export function createPanorama({ camera, ensureCamera, saveCapture, message, report }) {
  let frames = [];
  let busy = false;
  const dialog = document.createElement("dialog");
  dialog.className = "command-book panorama-setup";
  dialog.innerHTML = `<h2>Panorama</h2><p>Capture 2–5 photos, moving right between frames. Keep the camera level and overlap about half of each photo. Avoid moving subjects.</p>
    <video autoplay muted playsinline aria-label="Panorama camera preview"></video>
    <p role="status"></p><div class="photoshoot-buttons">
    <button type="button" data-action="capture">Capture frame</button>
    <button type="button" data-action="finish">Stitch and save</button>
    <button type="button" data-action="cancel">Cancel</button></div>`;
  document.body.append(dialog);
  const status = text => { dialog.querySelector('[role="status"]').textContent = text; message(text); };

  function open() {
    if (dialog.open) throw new Error("Panorama is already open.");
    frames = [];
    dialog.querySelector("video").srcObject = camera.stream;
    dialog.showModal();
    status("Capture the first frame.");
  }
  async function capture() {
    if (!dialog.open) throw new Error("Open panorama mode first.");
    if (busy) throw new Error("Wait for the current panorama operation.");
    if (frames.length >= 5) throw new Error("Maximum of five panorama frames.");
    busy = true;
    try {
      await ensureCamera();
      if (camera.recording) throw new Error("Stop recording before capturing a panorama.");
      dialog.querySelector("video").srcObject = camera.stream;
      frames.push(await camera.takePhoto());
      status(`Frame ${frames.length} captured. Move right with half overlap, or stitch now.`);
    } finally { busy = false; }
  }
  async function finish() {
    if (!dialog.open) throw new Error("Open panorama mode first.");
    if (busy) throw new Error("Wait for the current panorama operation.");
    busy = true;
    try {
      status("Aligning panorama frames...");
      const blob = await stitchPanorama(frames);
      await saveCapture(blob, "photo");
      dialog.close();
      frames = [];
      status("Panorama saved.");
    } finally { busy = false; }
  }
  function cancel() {
    if (busy) throw new Error("Wait for the current panorama operation.");
    if (dialog.open) dialog.close();
    frames = [];
  }
  dialog.addEventListener("cancel", event => {
    if (busy) event.preventDefault();
    else frames = [];
  });
  dialog.addEventListener("click", event => {
    const action = event.target.dataset.action;
    if (!action) return;
    Promise.resolve().then(() => ({ capture, finish, cancel })[action]()).catch(error => {
      status(error.message);
      report(error);
    });
  });
  return { open, capture, finish, cancel };
}
