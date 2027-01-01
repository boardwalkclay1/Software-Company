/**
 * GO CAMERA - VOICE ENGINE
 * Go Time Software
 *
 * Speech recognition only.
 * Commands provided by commands.js and voiceparcer.js.
 *
 * Continuous listening and automatic restart.
 * Voice Yes/No confirmation support.
 *
 * Supports parsed numbered and range commands.
 * No automatic video or voice-note recording.
 */

import { matchCommand } from "./commands.js";
import { parseVoiceCommand } from "./voiceparcer.js";
import { updateSettings } from "./settings.js";
import { matchLocalizedCommand } from "./languages.js";
import { expandWords } from "./two-word.js";

export class GoVoice {
  constructor(options = {}) {
    this.Recognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    this.recognition = null;
    this.enabled = false;
    this.listening = false;
    this.starting = false;
    this.destroyed = false;
    this.processing = false;

    this.language = options.language || "en-US";

    this.commands = Array.isArray(options.commands)
      ? options.commands
      : [];

    this.onCommand = options.onCommand || (() => {});
    this.onTranscript = options.onTranscript || (() => {});
    this.onStatus = options.onStatus || (() => {});
    this.onSound = options.onSound || (() => {});
    this.onError = options.onError || (() => {});

    this.restartTimer = null;
    this.restartDelay = 350;
    this.maxRestartDelay = 10000;

    this.lastCommand = "";
    this.lastCommandTime = 0;
    this.cooldown = 700;

    this.confirmationPending = false;

    if (this.Recognition) {
      this.initialize();
    }
  }

  /* INITIALIZE RECOGNITION */

  initialize() {
    this.recognition = new this.Recognition();

    this.recognition.lang = this.language;
    this.recognition.continuous = true;
    this.recognition.interimResults = false;
    this.recognition.maxAlternatives = 1;

    this.recognition.onstart = () => {
      this.starting = false;
      this.listening = true;
      this.restartDelay = 350;
      this.onStatus("listening");
    };

    this.recognition.onsoundstart = () => {
      if (!this.enabled || this.destroyed) return;

      this.onSound(true);
      this.onStatus("hearing");
    };

    this.recognition.onsoundend = () => {
      this.onSound(false);

      if (this.enabled && !this.processing) {
        this.onStatus("listening");
      }
    };

    this.recognition.onresult = event => {
      if (!this.enabled || this.destroyed) return;

      for (
        let i = event.resultIndex;
        i < event.results.length;
        i++
      ) {
        const result = event.results[i];

        if (!result.isFinal) continue;

        const transcript = result[0]?.transcript?.trim();
        if (!transcript) continue;

        this.onTranscript(transcript);

        this.processTranscript(transcript).catch(error => {
          this.onError(error);
        });
      }
    };

    this.recognition.onerror = event => {
      const error = event.error;

      if (error === "no-speech" || error === "aborted") {
        return;
      }

      this.onError(
        new Error(`Speech recognition error: ${error}`)
      );

      if (
        error === "not-allowed" ||
        error === "service-not-allowed" ||
        error === "audio-capture"
      ) {
        this.enabled = false;
        this.clearRestart();
        this.onStatus("error");
        return;
      }

      if (error === "network") {
        this.restartDelay = Math.min(
          this.restartDelay * 2,
          this.maxRestartDelay
        );
      }

      this.onStatus("error");
    };

    this.recognition.onend = () => {
      this.listening = false;
      this.starting = false;
      this.onSound(false);

      if (this.enabled && !this.destroyed) {
        this.scheduleRestart();
      } else {
        this.onStatus("stopped");
      }
    };
  }

  /* NORMALIZE SPEECH */

  normalizeTranscript(transcript) {
    return String(transcript || "")
      .toLowerCase()
      .replace(/[.,!?]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  /* CONFIRMATION STATE */

  setConfirmationPending(pending) {
    this.confirmationPending = Boolean(pending);
  }

  isConfirmationPending() {
    return this.confirmationPending;
  }

  /*
   * Direct Yes/No recognition is used only
   * while Gallery deletion confirmation is pending.
   */

  getConfirmationCommand(spoken) {
    if (!this.confirmationPending) {
      return null;
    }

    const yes = new Set([
      "yes",
      "yes delete",
      "confirm",
      "confirm delete",
      "delete it",
      "delete them"
    ]);

    const no = new Set([
      "no",
      "no keep",
      "cancel",
      "cancel delete",
      "keep",
      "keep it",
      "keep this file"
    ]);

    if (yes.has(spoken)) {
      return {
        action: "confirmPendingAction"
      };
    }

    if (no.has(spoken)) {
      return {
        action: "cancelPendingAction"
      };
    }

    return null;
  }

  /* PROCESS SPEECH */

  async processTranscript(transcript) {
    if (!this.enabled || this.processing || this.destroyed) {
      return false;
    }

    const spoken = this.normalizeTranscript(transcript);

    if (!spoken) return false;

    const now = Date.now();

    if (
      spoken === this.lastCommand &&
      now - this.lastCommandTime < this.cooldown
    ) {
      return false;
    }

    let command = null;

    /*
     * During deletion confirmation, only
     * confirmation commands may execute.
     */

    if (this.confirmationPending) {
      command = this.getConfirmationCommand(spoken);

      if (!command) {
        command = matchCommand(
          transcript,
          this.commands
        );
      }

      if (
        !command ||
        ![
          "confirmPendingAction",
          "cancelPendingAction"
        ].includes(command.action)
      ) {
        return false;
      }

    } else {
      /*
       * Use the existing JSON command registry first.
       * Fall back to the existing voice parser.
       */

      const expanded = expandWords("camera", transcript);

      command = matchLocalizedCommand(expanded, this.language, "camera") || matchCommand(
        expanded,
        this.commands
      );

      if (!command) {
        command = parseVoiceCommand(expanded);
      }

      if (!command) return false;

      if (
        command.action === "confirmPendingAction" ||
        command.action === "cancelPendingAction"
      ) {
        return false;
      }
    }

    this.lastCommand = spoken;
    this.lastCommandTime = now;

    if (command.action === "stopListening") {
      this.stop();

      try {
        updateSettings("voice", {
          enabled: false
        });
      } catch (error) {
        this.onError(error);
      }

      return true;
    }

    this.processing = true;
    this.onStatus("processing");

    try {
      await this.onCommand(command, transcript);
      return true;

    } catch (error) {
      this.onError(error);
      return false;

    } finally {
      this.processing = false;

      if (!this.destroyed) {
        this.onStatus(
          this.enabled ? "listening" : "stopped"
        );
      }
    }
  }

  /* AUTOMATIC RESTART */

  scheduleRestart() {
    this.clearRestart();

    if (!this.enabled || this.destroyed) return;

    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;

      if (
        !this.enabled ||
        this.destroyed ||
        this.listening ||
        this.starting
      ) {
        return;
      }

      try {
        this.startRecognition();

      } catch (error) {
        this.onError(error);

        this.restartDelay = Math.min(
          this.restartDelay * 2,
          this.maxRestartDelay
        );

        this.scheduleRestart();
      }
    }, this.restartDelay);
  }

  clearRestart() {
    if (this.restartTimer !== null) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  startRecognition() {
    if (
      !this.recognition ||
      !this.enabled ||
      this.destroyed ||
      this.listening ||
      this.starting
    ) {
      return;
    }

    this.starting = true;

    try {
      this.recognition.start();

    } catch (error) {
      this.starting = false;
      throw error;
    }
  }

  /* PUBLIC CONTROLS */

  isSupported() {
    return Boolean(this.Recognition);
  }

  start() {
    if (!this.isSupported()) {
      throw new Error(
        "Speech recognition is unavailable in this browser."
      );
    }

    if (this.destroyed) {
      throw new Error("Voice engine is unavailable.");
    }

    if (this.enabled) return;

    this.enabled = true;
    this.clearRestart();

    try {
      this.startRecognition();

    } catch (error) {
      this.enabled = false;
      throw error;
    }
  }

  stop() {
    this.enabled = false;
    this.clearRestart();

    /*
     * Confirmation state is owned by Gallery.
     * Explicit voice stop does not delete media.
     */

    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch (error) {
        console.warn(
          "[Go Camera] Voice stop:",
          error
        );
      }
    }

    this.listening = false;
    this.starting = false;

    this.onSound(false);
    this.onStatus("stopped");
  }

  toggle() {
    if (this.enabled) {
      this.stop();
      return false;
    }

    this.start();
    return true;
  }

  setCommands(commands) {
    this.commands = Array.isArray(commands)
      ? commands
      : [];
  }

  setLanguage(language) {
    this.language = String(language || "en-US");

    if (this.recognition) {
      this.recognition.lang = this.language;
      if (this.enabled) {
        this.recognition.abort();
      }
    }
  }

  destroy() {
    this.destroyed = true;
    this.stop();

    this.confirmationPending = false;

    if (this.recognition) {
      this.recognition.onstart = null;
      this.recognition.onend = null;
      this.recognition.onerror = null;
      this.recognition.onresult = null;
      this.recognition.onsoundstart = null;
      this.recognition.onsoundend = null;
    }

    this.recognition = null;
  }
}
