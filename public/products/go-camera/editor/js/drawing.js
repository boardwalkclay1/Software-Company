/**
 * GO TIME STUDIO - DRAWING ENGINE
 * Go Time Software
 *
 * Pointer-based drawing for:
 * - Mouse
 * - Touch
 * - Stylus / pen
 *
 * Uses pointer events.
 */

export function createDrawingEngine({
  canvas,
  color = "#ffba25",
  size = 5,
  onChange = null
} = {}) {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Drawing engine requires a canvas.");
  }

  const context = canvas.getContext("2d");

  let enabled = false;
  let drawing = false;
  let brushColor = color;
  let brushSize = size;

  function position(event) {
    const rect = canvas.getBoundingClientRect();

    return {
      x:
        (event.clientX - rect.left) *
        (canvas.width / rect.width),

      y:
        (event.clientY - rect.top) *
        (canvas.height / rect.height)
    };
  }

  function pointerDown(event) {
    if (!enabled) return;

    event.preventDefault();

    drawing = true;

    canvas.setPointerCapture?.(
      event.pointerId
    );

    const point = position(event);

    context.beginPath();
    context.moveTo(point.x, point.y);
  }

  function pointerMove(event) {
    if (!enabled || !drawing) return;

    event.preventDefault();

    const point = position(event);

    context.strokeStyle = brushColor;
    context.lineWidth = brushSize;
    context.lineCap = "round";
    context.lineJoin = "round";

    context.lineTo(point.x, point.y);
    context.stroke();
  }

  function pointerUp(event) {
    if (!drawing) return;

    drawing = false;
    context.closePath();

    onChange?.({
      type: "drawing-complete"
    });
  }

  function enable() {
    enabled = true;
    canvas.style.touchAction = "none";
  }

  function disable() {
    enabled = false;
    drawing = false;
    canvas.style.touchAction = "";
  }

  function setColor(value) {
    brushColor = String(value);
  }

  function setSize(value) {
    const number = Number(value);

    if (!Number.isFinite(number) || number <= 0) {
      throw new Error("Invalid brush size.");
    }

    brushSize = number;
  }

  canvas.addEventListener(
    "pointerdown",
    pointerDown
  );

  canvas.addEventListener(
    "pointermove",
    pointerMove
  );

  canvas.addEventListener(
    "pointerup",
    pointerUp
  );

  canvas.addEventListener(
    "pointercancel",
    pointerUp
  );

  function destroy() {
    disable();

    canvas.removeEventListener(
      "pointerdown",
      pointerDown
    );

    canvas.removeEventListener(
      "pointermove",
      pointerMove
    );

    canvas.removeEventListener(
      "pointerup",
      pointerUp
    );

    canvas.removeEventListener(
      "pointercancel",
      pointerUp
    );
  }

  return {
    enable,
    disable,
    setColor,
    setSize,
    destroy,
    isEnabled: () => enabled
  };
}
