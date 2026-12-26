"use strict";

const $ = id => document.getElementById(id);

const canvas = $("editorCanvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

const state = {
  original: null,
  result: null,
  view: "after",
  picking: false,
  preview: "checker"
};

function status(message) {
  $("status").textContent = message;
}

function setView(view) {
  state.view = view;
  $("viewLabel").textContent = view === "before" ? "Before" : "After";
  $("beforeView").classList.toggle("active", view === "before");
  $("afterView").classList.toggle("active", view === "after");
  render();
}

function render() {
  if (!state.original) return;

  const image = state.view === "before"
    ? state.original
    : (state.result || state.original);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.putImageData(image, 0, 0);
}

function hexToRGB(hex) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16)
  ];
}

function rgbToHex(r, g, b) {
  return "#" + [r, g, b]
    .map(n => n.toString(16).padStart(2, "0"))
    .join("");
}

function colorDistance(data, index, color) {
  const r = data[index] - color[0];
  const g = data[index + 1] - color[1];
  const b = data[index + 2] - color[2];
  return Math.sqrt(r * r + g * g + b * b);
}

function removeBackground() {
  if (!state.original) {
    status("Upload an image first.");
    return;
  }

  const source = state.original;
  const width = source.width;
  const height = source.height;
  const pixels = width * height;

  const tolerance = Number($("tolerance").value);
  const softness = Number($("softness").value);
  const target = hexToRGB($("removeColor").value);

  const output = new ImageData(
    new Uint8ClampedArray(source.data),
    width,
    height
  );

  const data = source.data;
  const result = output.data;

  // Calculate a removal strength for every pixel.
  const strength = new Uint8Array(pixels);

  for (let p = 0; p < pixels; p++) {
    const i = p * 4;
    const distance = colorDistance(data, i, target);

    let amount;

    if (softness === 0) {
      amount = distance <= tolerance ? 255 : 0;
    } else {
      const start = Math.max(0, tolerance - softness / 2);
      const end = tolerance + softness / 2;
      amount = Math.round(
        255 * Math.max(0, Math.min(1,
          (end - distance) / (end - start)
        ))
      );
    }

    strength[p] = amount;
  }

  if ($("connectedOnly").checked) {
    // Flood-fill only matching areas connected to the image edge.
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
    result[i + 3] = Math.round(
      data[i + 3] * (1 - strength[p] / 255)
    );
  }

  state.result = output;
  setView("after");
  status("Background removal applied. Download your transparent PNG.");
}

$("imageUpload").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;

  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    status("Please select a PNG, JPG or WebP image.");
    return;
  }

  try {
    const bitmap = await createImageBitmap(file);

    // Limit processing size to keep the editor responsive.
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    state.original = ctx.getImageData(
      0, 0, canvas.width, canvas.height
    );
    state.result = null;

    $("emptyMessage").hidden = true;
    $("imageInfo").textContent =
      `${canvas.width} × ${canvas.height}`;

    setView("after");
    status("Image loaded. Choose a background color or click Remove.");
  } catch (error) {
    console.error(error);
    status("Unable to open this image.");
  }

  event.target.value = "";
});

$("removeBackground").addEventListener("click", removeBackground);

$("resetImage").addEventListener("click", () => {
  if (!state.original) return;
  state.result = null;
  setView("after");
  status("Image restored.");
});

$("pickColor").addEventListener("click", () => {
  if (!state.original) {
    status("Upload an image first.");
    return;
  }

  state.picking = true;
  setView("before");
  status("Click the background color in your image.");
});

canvas.addEventListener("click", event => {
  if (!state.picking || !state.original) return;

  const rect = canvas.getBoundingClientRect();
  const x = Math.max(0, Math.min(canvas.width - 1,
    Math.floor((event.clientX - rect.left) * canvas.width / rect.width)
  ));
  const y = Math.max(0, Math.min(canvas.height - 1,
    Math.floor((event.clientY - rect.top) * canvas.height / rect.height)
  ));

  const i = (y * canvas.width + x) * 4;
  const data = state.original.data;

  $("removeColor").value = rgbToHex(
    data[i], data[i + 1], data[i + 2]
  );

  state.picking = false;
  status("Background color selected. Click Remove Background.");
});

$("beforeView").addEventListener("click", () => setView("before"));
$("afterView").addEventListener("click", () => setView("after"));

$("tolerance").addEventListener("input", event => {
  $("toleranceValue").textContent = event.target.value;
});

$("softness").addEventListener("input", event => {
  $("softnessValue").textContent = event.target.value;
});

document.querySelectorAll("[data-preview]").forEach(button => {
  button.addEventListener("click", () => {
    const mode = button.dataset.preview;
    const container = document.querySelector(".canvas-container");

    state.preview = mode;

    if (mode === "white") {
      container.style.background = "#ffffff";
    } else if (mode === "black") {
      container.style.background = "#000000";
    } else {
      container.style.background = "";
    }

    status(`Preview background: ${mode}`);
  });
});

$("downloadPNG").addEventListener("click", () => {
  if (!state.original) {
    status("Upload an image first.");
    return;
  }

  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = canvas.width;
  exportCanvas.height = canvas.height;

  const exportCtx = exportCanvas.getContext("2d");
  exportCtx.putImageData(state.result || state.original, 0, 0);

  exportCanvas.toBlob(blob => {
    if (!blob) {
      status("PNG export failed.");
      return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "go-time-background-removed.png";
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status("PNG exported successfully.");
  }, "image/png");
});
