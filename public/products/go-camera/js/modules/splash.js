/**
 * GO CAMERA - SPLASH SCREEN
 * Go Time Software
 *
 * First launch, permissions, loading, and entry.
 */

const SPLASH_KEY = "goCameraSplashEnabled";

export function isSplashEnabled() {
  return localStorage.getItem(SPLASH_KEY) !== "false";
}

export function setSplashEnabled(enabled) {
  localStorage.setItem(SPLASH_KEY, String(Boolean(enabled)));
}

export class GoSplash {
  constructor(options = {}) {
    this.element = document.getElementById("goSplash");
    this.button = document.getElementById("splashOpenBtn");
    this.message = document.getElementById("splashMessage");
    this.loader = document.getElementById("splashLoader");

    this.onEnter = options.onEnter || (async () => {});
    this.entering = false;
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
      this.message.textContent = text;
    }
  }

  setLoading(loading) {
    this.loader?.classList.toggle("hidden", !loading);

    if (this.button) {
      this.button.disabled = loading;
      this.button.classList.toggle("hidden", loading);
    }
  }

  async enter() {
    if (this.entering) return;

    this.entering = true;
    this.setLoading(true);
    this.setMessage("Opening Go Camera...");

    try {
      await this.onEnter();
      this.hide();
    } catch (error) {
      console.error("[Go Camera Splash]", error);

      this.setMessage(
        error?.name === "NotAllowedError"
          ? "Camera permission was denied. Allow access in your browser settings, then try again."
          : error?.message || "Unable to open camera."
      );

      if (this.button) {
        this.button.textContent = "Try Again";
      }

      this.setLoading(false);
    } finally {
      this.entering = false;
    }
  }

  async start() {
    if (!this.element) {
      await this.onEnter();
      return;
    }

    this.button?.addEventListener("click", () => this.enter());

    if (!isSplashEnabled()) {
      this.hide();
      await this.onEnter();
      return;
    }

    this.show();

    // Do not automatically request camera permissions.
    // User taps to enter.
    this.setMessage("Tap to open your camera");
    this.setLoading(false);
  }
}
