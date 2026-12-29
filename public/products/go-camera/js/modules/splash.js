/**
 * GO CAMERA - SPLASH SCREEN
 * Go Time Software
 *
 * Automatic branded startup screen.
 *
 * No Tap to Open button.
 * No second tap.
 * No duplicate permission requests.
 *
 * The main index.js handles camera and
 * microphone permissions automatically.
 */

const SPLASH_KEY = "goCameraSplashEnabled";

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
  }

  show() {
    if (!this.element) return;

    this.element.classList.remove("hidden");
    this.element.setAttribute("aria-hidden", "false");
  }

  hide() {
    if (!this.element) return;

    this.element.classList.add("hidden");
    this.element.setAttribute("aria-hidden", "true");
  }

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

  async start() {
    if (this.started || this.entering) return;

    if (isSplashEnabled()) {
      this.show();
      this.setMessage("Starting Go Camera...");
      this.setLoading(true);
    } else {
      this.hide();
    }

    // Immediately begin startup.
    // No user interaction or second tap required.
    await this.enter();
  }

  reset() {
    this.started = false;
    this.entering = false;
    this.setLoading(false);
    this.setMessage("");
    this.hide();
  }
}
