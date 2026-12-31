import test from "node:test";
import assert from "node:assert/strict";
import { shouldResumeVoice, setVoicePreference } from "../js/voice-preferences.js";

test("voice resumes only with an enabled preference and granted microphone access", async () => {
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const values = new Map();
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };
  globalThis.sessionStorage = {
    getItem: key => key === "go-camera-media-access" ? "granted" : null
  };
  let state = "granted";
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { permissions: { query: async () => ({ state }) } }
  });

  try {
    assert.equal(await shouldResumeVoice(), true);
    state = "denied";
    assert.equal(await shouldResumeVoice(), false);
    state = "prompt";
    assert.equal(await shouldResumeVoice(), false);
    navigator.permissions.query = async () => { throw new Error("unsupported"); };
    assert.equal(await shouldResumeVoice(), true);
    setVoicePreference(false);
    assert.equal(await shouldResumeVoice(), false);
    setVoicePreference(true);
    state = "granted";
    navigator.permissions.query = async () => ({ state });
    assert.equal(await shouldResumeVoice(), true);
  } finally {
    if (originalNavigator) Object.defineProperty(globalThis, "navigator", originalNavigator);
    else delete globalThis.navigator;
    delete globalThis.localStorage;
    delete globalThis.sessionStorage;
  }
});
