const MAX_DIMENSION = 1200;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

export async function loadImageFile(file) {
  if (!file) throw new Error("Please select an image.");

  const supported = ["image/jpeg", "image/png", "image/webp"];
  if (!supported.includes(file.type)) {
    throw new Error("Only JPG, PNG and WebP images are supported.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("Image exceeds the 25 MB upload limit.");
  }

  const url = URL.createObjectURL(file);

  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not decode the image."));
      img.src = url;
    });

    const originalWidth = image.naturalWidth;
    const originalHeight = image.naturalHeight;
    if (!originalWidth || !originalHeight) {
      throw new Error("Invalid image dimensions.");
    }

    const scale = Math.min(
      1,
      MAX_DIMENSION / Math.max(originalWidth, originalHeight)
    );

    const width = Math.max(1, Math.round(originalWidth * scale));
    const height = Math.max(1, Math.round(originalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas is unavailable.");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, width, height);

    const imageData = ctx.getImageData(0, 0, width, height);

    return {
      name: file.name,
      width,
      height,
      originalWidth,
      originalHeight,
      canvas,
      imageData,
      hasTransparency: detectTransparency(imageData)
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function detectTransparency(imageData) {
  const data = imageData.data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 250) return true;
  }
  return false;
}

export function fitImageToCanvas(width, height, maxWidth, maxHeight) {
  if (!width || !height) return 1;
  return Math.max(
    0.1,
    Math.min(1, maxWidth / width, maxHeight / height)
  );
}

export function getPixel(imageData, x, y) {
  if (x < 0 || y < 0 || x >= imageData.width || y >= imageData.height) {
    return null;
  }
  const i = (y * imageData.width + x) * 4;
  const data = imageData.data;
  return {
    r: data[i],
    g: data[i + 1],
    b: data[i + 2],
    a: data[i + 3]
  };
}

export function createImageData(width, height, pixels) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const imageData = ctx.createImageData(width, height);
  if (pixels) imageData.data.set(pixels);
  return imageData;
}

export function resizeImageData(source, targetWidth, targetHeight) {
  const input = document.createElement("canvas");
  input.width = source.width;
  input.height = source.height;
  input.getContext("2d").putImageData(source, 0, 0);

  const output = document.createElement("canvas");
  output.width = targetWidth;
  output.height = targetHeight;

  const ctx = output.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(input, 0, 0, targetWidth, targetHeight);

  return ctx.getImageData(0, 0, targetWidth, targetHeight);
}

export function rgbToHex(r, g, b) {
  return "#" + [r, g, b]
    .map(value => Math.max(0, Math.min(255, Math.round(value)))
      .toString(16).padStart(2, "0"))
    .join("");
}

export function hexToRgb(hex) {
  const value = hex.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(value)) {
    throw new Error("Invalid hex color.");
  }
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16)
  };
}
