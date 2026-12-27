/**
 * Go Camera - Voice Recognition Engine
 * Handles speech recognition and dispatches matched commands.
 */

import { matchCommand } from "./commands.js";

export class GoVoice {
  constructor(options = {}) {
    this.Recognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    this.recognition = null;
    this.enabled = false;
    this.listening = false;
    this.language = options.language || "en-US";
    this.onCommand = options.onCommand || (() => {});
    this.onTranscript = options.onTranscript || (() => {});
    this.onStatus = options.onStatus || (() => {});
    this.onError = options.onError || (() => {});
    this.commands = options.commands || [];

    if (this.Recognition) {
      this.initialize();
    }
  }

  initialize() {
    this.recognition = new this.Recognition();
    this.recognition.lang = this.language;
    this.recognition.continuous = true;
    this.recognition.interimResults = false;
    this.recognition.maxAlternatives = 1;

    this.recognition.onstart = () => {
      this.listening = true;
      this.onStatus("listening");
    };

    this.recognition.onend = () => {
      this.listening = false;

      if (this.enabled) {
        // Restart may be blocked by browser permission or gesture rules.
        try {
          this.recognition.start();
        } catch (error) {
          this.onError(error);
        }
      } else {
        this.onStatus("stopped");
      }
    };

    this.recognition.onerror = event => {
      this.onError(event.error);

      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed" ||
        event.error === "audio-capture"
      ) {
        this.enabled = false;
      }
    };

    this.recognition.onresult = event => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result.isFinal) continue;

        const transcript = result[0].transcript.trim();
        this.onTranscript(transcript);

        const command = matchCommand(transcript, this.commands);

        if (command) {
          this.onCommand(command, transcript);
        }
      }
    };
  }

  isSupported() {
    return Boolean(this.Recognition);
  }

  start() {
    if (!this.recognition) {
      throw new Error("Speech recognition is unavailable in this browser.");
    }

    if (this.enabled) return;

    this.enabled = true;

    try {
      this.recognition.start();
    } catch (error) {
      this.enabled = false;
      throw error;
    }
  }

  stop() {
    this.enabled = false;

    if (this.recognition) {
      this.recognition.stop();
    }

    this.listening = false;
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
    this.commands = Array.isArray(commands) ? commands : [];
  }

  setLanguage(language) {
    this.language = language;

    if (this.recognition) {
      this.recognition.lang = language;
    }
  }

  destroy() {
    this.stop();

    if (this.recognition) {
      this.recognition.onresult = null;
      this.recognition.onend = null;
      this.recognition.onerror = null;
      this.recognition.onstart = null;
    }
  }
}
