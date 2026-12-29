/**
 * GO CAMERA - SPLASH SCREEN
 * Go Time Software
 *
 * Animated 4 x 4 Go Camera sprite sheet.
 * 16 animation frames.
 * Smaller landscape display.
 *
 * Automatic startup, no second tap.
 * index.js handles camera and microphone permissions.
 * No automatic recording.
 */

const SPLASH_KEY = "goCameraSplashEnabled";

const SPRITE_URL =
  "/products/go-camera/img/go-time-background-removed (8).png";

const SPRITE_COLUMNS = 4;
const SPRITE_ROWS = 4;
const SPRITE_FRAMES = 16;
const FRAME_DURATION = 110;

/* SETTINGS */

export function isSplashEnabled() {
  try {
    return localStorage.getItem(SPLASH_KEY) !== "false";
  } catch (error) {
    console.warn(
      "[Go Camera Splash] Storage unavailable:",
      error
    );
    return true;
  }
}

export function setSplashEnabled(enabled) {
  try {
    localStorage.setItem(
      SPLASH_KEY,
      String(Boolean(enabled))
    );
  } catch (error) {
    console.warn(
      "[Go Camera Splash] Unable to save setting:",
      error
    );
  }
}

/* SPLASH CONTROLLER */

export class GoSplash {
  constructor(options = {}) {
    this.element = document.getElementById("goSplash");
    this.message = document.getElementById("splashMessage");
    this.loader = document.getElementById("splashLoader");

    this.onEnter = typeof options.onEnter === "function"
      ? options.onEnter
      : async () => {};

    this.entering = false;
    this.started = false;

    this.sprite = null;
    this.spriteTimer = null;
    this.spriteFrame = 0;

    this.createSprite();
  }

  /* CREATE SPRITE */

  createSprite() {
    if (!this.element) return;

    let sprite = this.element.querySelector(
      ".go-camera-splash-sprite"
    );

    if (!sprite) {
      sprite = document.createElement("div");
      sprite.className = "go-camera-splash-sprite";
      sprite.setAttribute("role", "img");
      sprite.setAttribute(
        "aria-label",
        "Go Camera animated splash logo"
      );

      this.element.prepend(sprite);
    }

    /*
     * Smaller sprite display.
     * CSS controls the final size and proportions.
     */

    Object.assign(sprite.style, {
      width: "min(68vw
