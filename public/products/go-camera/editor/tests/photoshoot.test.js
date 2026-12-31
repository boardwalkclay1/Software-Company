import test from "node:test";
import assert from "node:assert/strict";
import { createPhotoshoot } from "../../js/modules/photoshoot.js";

test("photoshoot runs five configured steps and stops a cancelled video", async () => {
  const previousDocument = globalThis.document;
  const previousStorage = globalThis.localStorage;
  const nodes = new Map();
  function node() {
    return {
      append() {},
      addEventListener() {},
      querySelector(selector) {
        if (!nodes.has(selector)) nodes.set(selector, node());
        return nodes.get(selector);
      }
    };
  }
  globalThis.document = { createElement: node, body: node() };
  const storage = new Map();
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value)
  };
  const events = [];
  let finish;
  let cancelDuringStart = false;
  let shoot;
  const camera = {
    recording: false,
    takePhoto: async () => { events.push("photo"); return new Blob(["photo"]); }
  };
  const recorder = {
    isRecording: () => camera.recording,
    start: async () => {
      events.push("video start");
      camera.recording = true;
      if (cancelDuringStart) shoot.cancel();
    },
    stop: async () => { events.push("video stop"); camera.recording = false; }
  };
  try {
    shoot = createPhotoshoot({
      camera, recorder,
      ensureCamera: async () => {},
      saveCapture: async () => {},
      message: text => { if (/Photoshoot (complete|cancelled)/.test(text)) finish(text); },
      report: error => { throw error; }
    });
    shoot.setTiming("interval", 0);
    let completed = new Promise(resolve => { finish = resolve; });
    shoot.start();
    assert.equal(await completed, "Photoshoot complete.");
    assert.deepEqual(events, ["photo", "photo", "photo", "photo", "photo"]);

    events.length = 0;
    shoot.setStep(1, "video");
    cancelDuringStart = true;
    completed = new Promise(resolve => { finish = resolve; });
    shoot.start();
    assert.equal(await completed, "Photoshoot cancelled.");
    assert.deepEqual(events, ["video start", "video stop"]);
    assert.equal(camera.recording, false);
  } finally {
    globalThis.document = previousDocument;
    globalThis.localStorage = previousStorage;
  }
});
