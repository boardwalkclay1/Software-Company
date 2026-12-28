/**
 * GO CAMERA - GHOST ICON CONTROLLER
 * Go Time Software
 */

export class GoGhostIcon {
  constructor(element) {
    this.element = element;
    this.state = "idle";
    this.resetTimer = null;

    this.states = [
      "idle",
      "listening",
      "hearing",
      "processing",
      "recording",
      "stopped-recording",
      "photo-capture",
      "saving",
      "error"
    ];
  }

  setState(state) {
    if (!this.states.includes(state)) {
      return false;
    }

    this.clearReset();

    this.element.classList.remove(...this.states);
    this.element.classList.add(state);

    this.element.dataset.ghostState = state;
    this.state = state;

    return true;
  }

  flash(state, duration = 650, returnState = "idle") {
    this.setState(state);

    this.resetTimer = setTimeout(() => {
      this.setState(returnState);
    }, duration);
  }

  recordingStarted() {
    this.setState("recording");
  }

  recordingStopped() {
    this.flash("stopped-recording", 850);
  }

  photoTaken() {
    this.flash("photo-capture", 500);
  }

  listening() {
    this.setState("listening");
  }

  hearing() {
    this.setState("hearing");
  }

  processing() {
    this.setState("processing");
  }

  saving() {
    this.setState("saving");
  }

  error() {
    this.flash("error", 1200);
  }

  idle() {
    this.setState("idle");
  }

  clearReset() {
    if (this.resetTimer !== null) {
      clearTimeout(this.resetTimer);
      this.resetTimer = null;
    }
  }

  destroy() {
    this.clearReset();
    this.element.classList.remove(...this.states);
  }
}
