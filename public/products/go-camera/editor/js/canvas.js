/**
 * GO TIME STUDIO - CANVAS ENGINE
 * Go Time Software
 *
 * Canvas rendering and image processing.
 */

export function createCanvasEngine(canvas) {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("A valid canvas is required.");
  }

  const ctx = canvas.getContext("2d", {
    willReadFrequently: true
  });

  if (!ctx) {
    throw new Error("Canvas 2D is unavailable.");
  }

  function setSize(width, height) {
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width <= 0 ||
      height <= 0
    ) {
      throw new Error("Invalid canvas dimensions.");
    }

    canvas.width = width;
    canvas.height = height;
  }

  function clear() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function draw(source, options = {}) {
    if (!source) {
      throw new Error("Image source is required.");
    }

    const {
      x = 0,
      y = 0,
      width = canvas.width,
      height = canvas.height,
      opacity = 1,
      filter = "none"
    } = options;

    ctx.save();

    try {
      ctx.globalAlpha = Math.max(
        0,
        Math.min(1, opacity)
      );

      ctx.filter = filter;

      ctx.drawImage(
        source,
        x,
        y,
        width,
        height
      );
    } finally {
      ctx.restore();
    }
  }

  function getPixels() {
    return ctx.getImageData(
      0,
      0,
      canvas.width,
      canvas.height
    );
  }

  function putPixels(imageData, x = 0, y = 0) {
    ctx.putImageData(imageData, x, y);
  }

  function snapshot() {
    return getPixels();
  }

  function restore(imageData) {
    if (!(imageData instanceof ImageData)) {
      throw new Error("Invalid canvas snapshot.");
    }

    setSize(imageData.width, imageData.height);
    putPixels(imageData);
  }

  function exportBlob(type = "image/png", quality = 0.92) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        blob => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error("Canvas export failed."));
          }
        },
        type,
        quality
      );
    });
  }

  return {
    canvas,
    ctx,
    setSize,
    clear,
    draw,
    getPixels,
    putPixels,
    snapshot,
    restore,
    exportBlob
  };
}
