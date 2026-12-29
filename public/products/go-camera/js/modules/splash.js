/**
 * GO CAMERA - SPLASH SCREEN
 * Go Time Software
 *
 * Automatic branded startup.
 * Animated Go Camera sprite.
 *
 * No Tap to Open button.
 * No second tap.
 * No duplicate permission requests.
 *
 * index.js handles camera and microphone access.
 */

const SPLASH_KEY = "goCameraSplashEnabled";

const SPRITE_URL = "/products/go-camera/img/go-camera-sprite.png";

const SPRITE_COLUMNS = 4;
const SPRITE_ROWS = 3;
const SPRITE_FRAMES = 12;
const FRAME_DURATION = 110;

/* SETTINGS */

export function isSplashEnabled() {
  try {
    return localStorage.getItem(SPLASH_KEY) !== "false";
  } catch (error) {
    console.warn("[Go Camera Splash] Storage unavailable:", error);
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
    console.warn("[Go Camera Splash] Unable to save setting:", error);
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

  /* SPRITE DISPLAY */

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
        "Go Camera animated logo"
      );

      this.element.prepend(sprite);
    }

    Object.assign(sprite.style, {
      width: "min(64vw, 220px)",
      height: "min(64vw, 220px)",
      flexShrink: "0",
      margin: "0 auto 18px",
      backgroundImage: `url("${SPRITE_URL}")`,
      backgroundRepeat: "no-repeat",
      backgroundSize: `${SPRITE_COLUMNS * 100}% ${SPRITE_ROWS * 100}%`,
      backgroundPosition: "0% 0%",
      imageRendering: "auto"
    });

    this.sprite = sprite;
  }

  /* SPRITE ANIMATION */

  setSpriteFrame(frame) {
    if (!this.sprite) return;

    const index = frame % SPRITE_FRAMES;
    const column = index % SPRITE_COLUMNS;
    const row = Math.floor(index / SPRITE_COLUMNS);

    const x = SPRITE_COLUMNS > 1
      ? (column / (SPRITE_COLUMNS - 1)) * 100
      : 0;

    const y = SPRITE_ROWS > 1
      ? (row / (SPRITE_ROWS - 1)) * 100
      : 0;

    this.sprite.style.backgroundPosition =
      `${x}% ${y}%`;
  }

  startSprite() {
    if (!this.sprite || this.spriteTimer !== null) {
      return;
    }

    this.spriteFrame = 0;
    this.setSpriteFrame(0);

    this.spriteTimer = setInterval(() => {
      this.spriteFrame =
        (this.spriteFrame + 1) % SPRITE_FRAMES;

      this.setSpriteFrame(this.spriteFrame);
    }, FRAME_DURATION);
  }

  stopSprite() {
    if (this.spriteTimer !== null) {
      clearInterval(this.spriteTimer);
      this.spriteTimer = null;
    }

    this.spriteFrame = 0;
    this.setSpriteFrame(0);
  }

  /* VISIBILITY */

  show() {
    if (!this.element) return;

    this.element.classList.remove("hidden");
    this.element.setAttribute("aria-hidden", "false");

    this.startSprite();
  }

  hide() {
    this.stopSprite();

    if (!this.element) return;

    this.element.classList.add("hidden");
    this.element.setAttribute("aria-hidden", "true");
  }

  /* STATUS */

  setMessage(text) {
    if (this.message) {
      this.message.textContent = String(text || "");
    }
  }

  setLoading(loading) {
    if (this.loader) {
      this.loader.classList.toggle("hidden", !loading);
      this.loader.setAttribute(
        "aria-hidden",
        String(!loading)
      );
    }
  }

  /* ENTER CAMERA */

  async enter() {
    if (this.entering || this.started) return;

    this.entering = true;
    this.setLoading(true);
    this.setMessage("Opening Go Camera...");

    try {
      await this.onEnter();

      this.started = true;
      this.hide();
    } catch (error) {
      console.error("[Go Camera Splash]", error);

      this.setMessage(
        error?.name === "NotAllowedError"
          ? "Camera or microphone permission denied. Enable access in your browser settings."
          : error?.message || "Unable to start Go Camera."
      );

      this.setLoading(false);
      throw error;
    } finally {
      this.entering = false;
    }
  }

  /* AUTOMATIC STARTUP */

  async start() {
    if (this.started || this.entering) return;

    if (isSplashEnabled()) {
      this.show();
      this.setMessage("Starting Go Camera...");
      this.setLoading(true);
    } else {
      this.hide();
    }

    // No tap required.
    await this.enter();
  }

  /* RESET */

  reset() {
    this.started = false;
    this.entering = false;

    this.stopSprite();
    this.setLoading(false);
    this.setMessage("");
    this.hide();
  }
}
