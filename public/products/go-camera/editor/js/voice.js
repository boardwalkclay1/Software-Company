/**
 * GO TIME STUDIO - VOICE CONTROLLER
 * Go Time Software
 *
 * Browser speech recognition.
 * Spoken phrases are loaded from JSON.
 *
 * Does not start recording automatically.
 */

import {
  loadStudioCommands,
  matchStudioCommand
} from "./commands.js";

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

        const command = matchStudioCommand(
          transcript,
          commands
        );

        if (!command) status(`Command not recognized: ${transcript}`);

        if (
          command &&
          typeof onCommand === "function"
        ) {
          Promise.resolve(onCommand(command))
            .catch(onError);
        }
      }
    };

    recognition.onerror = event => {
      if (typeof onError === "function") {
        onError(
          new Error(
            `Speech recognition: ${event.error}`
          )
        );
      }

      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        enabled = false;
        onStateChange?.(false);
      }
    };

    recognition.onend = () => {
      if (!enabled) return;

      try {
        recognition.start();
      } catch (error) {
        enabled = false;
        onStateChange?.(false);
        onError(error);
      }
    };

    recognition.start();
    enabled = true;
    onStateChange?.(true);

    status("Voice commands listening");
  }

  function stop() {
    enabled = false;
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
    getCommands: () => [...commands]
  };
}
