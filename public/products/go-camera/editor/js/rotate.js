/**
 * GO TIME STUDIO - ROTATION ENGINE
 * Go Time Software
 *
 * Rotates the current canvas.
 * Supports left, right, and custom angles.
 */

export function createRotateEngine({
  canvas,
  onChange = null
} = {}) {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Rotate engine requires a canvas.");
  }

  function rotate(direction = "right") {
    let degrees;

    if (direction === "left") {
      degrees = -90;
    } else if (direction === "right") {
      degrees = 90;
    } else {
      degrees = Number(direction);
    }

    if (!Number.isFinite(degrees)) {
      throw new Error("Invalid rotation angle.");
    }

    const radians = degrees * Math.PI / 180;

    const source = document.createElement("canvas");
    source.width = canvas.width;
    source.height = canvas.height;

    const sourceContext = source.getContext("2d");

    sourceContext.drawImage(canvas, 0, 0);

    const width = source.width;
    const height = source.height;

    const cosine = Math.abs(Math.cos(radians));
    const sine = Math.abs(Math.sin(radians));

    const newWidth = Math.ceil(
      width * cosine + height * sine
    );

    const newHeight = Math.ceil(
      width * sine + height * cosine
    );

    canvas.width = newWidth;
    canvas.height = newHeight;

    const ctx = canvas.getContext("2d");

    ctx.save();
    ctx.translate(newWidth / 2, newHeight / 2);
    ctx.rotate(radians);

    ctx.drawImage(
      source,
      -width / 2,
      -height / 2
    );

    ctx.restore();

    if (typeof onChange === "function") {
      onChange({
        type: "rotate",
        degrees,
        width: newWidth,
        height: newHeight
      });
    }

    return {
      degrees,
      width: newWidth,
      height: newHeight
    };
  }

  return { rotate };
}
