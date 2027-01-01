/**
 * GO TIME STUDIO - VOICE CONTROLLER
 * Go Time Software
 *
 * Browser speech recognition.
 * Spoken phrases are loaded from JSON.
 *
 * Voice commands do not record media.
 */

import {
  loadStudioCommands,
  matchStudioCommand
} from "./commands.js";
import { matchLocalizedCommand } from "../../js/modules/languages.js";
import { expandWords } from "../../js/modules/two-word.js";

export function createStudioVoice({
  onCommand,
  onStatus = null,
  onTranscript = null,
  onStateChange = null,
  onError = console.error,
  language = "en-US"
} = {}) {
  const Recognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  let recognition = null;
  let commands = [];
  let enabled = false;
  let restartTimer = null;
  let restartDelay = 750;

  function status(text) {
    if (typeof onStatus === "function") {
      onStatus(text);
    }
  }

  async function initialize() {
    commands = await loadStudioCommands();

    status(
      `${commands.length} voice phrases loaded`
    );

    return commands;
  }

  function isSupported() {
    return Boolean(Recognition);
  }

  function start() {
    if (!Recognition) {
      throw new Error(
        "Speech recognition is unavailable."
      );
    }

    if (enabled) return;

    recognition = new Recognition();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = false;

    recognition.onresult = event => {
      for (
        let i = event.resultIndex;
        i < event.results.length;
        i++
      ) {
        if (!event.results[i].isFinal) continue;

        const transcript =
          event.results[i][0].transcript.trim();

        if (typeof onTranscript === "function") {
          onTranscript(transcript);
        }

        const expanded = expandWords("studio", transcript);
        const command = matchLocalizedCommand(expanded, language, "studio") || matchStudioCommand(
          expanded,
          commands
        );

        if (!command) status(`Command not recognized: ${transcript}`);

        if (command && typeof onCommand === "function") {
          Promise.resolve().then(() => onCommand(command)).catch(onError);
        }
      }
    };

    recognition.onerror = event => {
      if (event.error === "no-speech" || event.error === "aborted") return;

      if (typeof onError === "function") {
        const messages = {
          "not-allowed": "Microphone or speech recognition permission denied. Check your browser settings.",
          "service-not-allowed": "Speech recognition is blocked or unavailable in this browser.",
          "audio-capture": "Microphone unavailable. Check your device and browser settings.",
          "network": "Speech recognition needs a network connection."
        };
        onError(
          new Error(
            messages[event.error] || `Speech recognition: ${event.error}`
          )
        );
      }

      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed" ||
        event.error === "audio-capture"
      ) {
        enabled = false;
        onStateChange?.(false);
      }
    };

    recognition.onend = () => {
      if (!enabled) return;

      restartTimer = setTimeout(() => {
        restartTimer = null;
        if (!enabled) return;
        try {
          recognition.start();
        } catch (error) {
          enabled = false;
          onStateChange?.(false);
          onError(error);
        }
      }, restartDelay);
      restartDelay = Math.min(restartDelay * 2, 10000);
    };

    recognition.onstart = () => { restartDelay = 750; };
    recognition.start();
    enabled = true;
    onStateChange?.(true);

    status("Voice commands listening");
  }

  function stop() {
    enabled = false;
    clearTimeout(restartTimer);
    restartTimer = null;
    onStateChange?.(false);

    if (recognition) {
      recognition.onend = null;
      recognition.abort();
      recognition = null;
    }

    status("Voice commands stopped");
  }

  return {
    initialize,
    start,
    stop,
    isSupported,
    isEnabled: () => enabled,
    getCommands: () => [...commands],
    setLanguage(value) {
      language = value;
      if (recognition) {
        recognition.lang = value;
        if (enabled) recognition.abort();
      }
    }
  };
}
