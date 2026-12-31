import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadStudioCommands, matchStudioCommand } from "../js/commands.js";
import { loadStudioActionRegistry } from "../js/actions/registry.js";
import { createStudioDispatcher } from "../js/actions/dispatcher.js";
import { createVoiceActionBridge } from "../js/actions/voice-actions.js";
import { createLayerManager } from "../js/layers.js";
import { createStudioVoice } from "../js/voice.js";

globalThis.fetch = async path => {
  try {
    const data = await readFile(new URL(`../../../..${path}`, import.meta.url), "utf8");
    return { ok: true, json: async () => JSON.parse(data) };
  } catch (error) {
    if (error.code === "ENOENT") return { ok: false };
    throw error;
  }
};

test("command phrases accept spoken numbers and preserve fixed parameters", async () => {
  const commands = await loadStudioCommands();
  assert.equal(matchStudioCommand("set brightness to one hundred twenty", commands).value, 120);
  assert.equal(matchStudioCommand("video speed 0.5", commands).value, 0.5);
  assert.equal(matchStudioCommand("rotate left", commands).direction, "left");
  assert.equal(matchStudioCommand("set volume to bananas", commands), null);
});

test("every configured command resolves to a registered handler", async () => {
  const commands = await loadStudioCommands();
  const registry = await loadStudioActionRegistry();
  const dispatcher = createStudioDispatcher({ editor: {} });
  for (const command of commands) {
    const action = registry.getAction(command.action);
    assert.ok(action, `${command.id} is missing its action`);
    assert.ok(dispatcher.hasAction(action.handler), `${action.handler} is missing`);
  }
});

test("voice bridge dispatches the action id even when the handler has another name", async () => {
  const received = [];
  const registry = { getAction: id => id === "json-id" ? { handler: "js-handler" } : null };
  const dispatcher = createStudioDispatcher({ editor: {} });
  dispatcher.register("js-handler", command => received.push(command.value));
  dispatcher.setRegistry(registry);
  const bridge = createVoiceActionBridge({ dispatcher, registry });
  await bridge.execute({ action: "json-id", value: 42 });
  assert.deepEqual(received, [42]);
});

test("photo layers retain the source needed for rendering and duplication", () => {
  const layers = createLayerManager();
  const original = layers.addLayer({ sourceId: "source-1", width: 4, height: 2 });
  const copy = layers.addLayer({ ...original, name: "copy" });
  assert.equal(original.sourceId, "source-1");
  assert.equal(copy.sourceId, "source-1");
  assert.notEqual(copy.id, original.id);
});

test("voice controller dispatches recognized commands and stops listening", async () => {
  let recognition;
  class Recognition {
    constructor() { recognition = this; }
    start() {}
    abort() { this.aborted = true; }
  }
  globalThis.window = { SpeechRecognition: Recognition };
  const heard = [];
  const states = [];
  const voice = createStudioVoice({
    onCommand: command => heard.push(command),
    onStateChange: state => states.push(state)
  });
  await voice.initialize();
  voice.start();
  recognition.onresult({
    resultIndex: 0,
    results: [{ 0: { transcript: "rotate left" }, isFinal: true }]
  });
  await Promise.resolve();
  assert.equal(heard[0].direction, "left");
  voice.stop();
  assert.equal(recognition.aborted, true);
  assert.deepEqual(states, [true, false]);
  delete globalThis.window;
});

test("voice ignores routine speech errors and stops on microphone denial", () => {
  let recognition;
  class Recognition {
    constructor() { recognition = this; }
    start() {}
    abort() {}
  }
  globalThis.window = { SpeechRecognition: Recognition };
  const errors = [];
  const states = [];
  const voice = createStudioVoice({
    onError: error => errors.push(error.message),
    onStateChange: state => states.push(state)
  });
  voice.start();
  recognition.onerror({ error: "no-speech" });
  recognition.onerror({ error: "aborted" });
  assert.equal(voice.isEnabled(), true);
  assert.deepEqual(errors, []);
  recognition.onerror({ error: "not-allowed" });
  assert.equal(voice.isEnabled(), false);
  assert.match(errors[0], /permission denied/i);
  assert.deepEqual(states, [true, false]);
  delete globalThis.window;
});

test("synchronous voice command errors reach the error handler", async () => {
  let recognition;
  class Recognition {
    constructor() { recognition = this; }
    start() {}
    abort() {}
  }
  globalThis.window = { SpeechRecognition: Recognition };
  const errors = [];
  const voice = createStudioVoice({
    onCommand: () => { throw new Error("command failed"); },
    onError: error => errors.push(error.message)
  });
  await voice.initialize();
  voice.start();
  recognition.onresult({
    resultIndex: 0,
    results: [{ 0: { transcript: "rotate left" }, isFinal: true }]
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(errors, ["command failed"]);
  voice.stop();
  delete globalThis.window;
});
