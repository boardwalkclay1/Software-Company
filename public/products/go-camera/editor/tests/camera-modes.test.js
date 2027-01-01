import test from "node:test";
import assert from "node:assert/strict";
import { GoCamera } from "../../js/modules/camera.js";

test("explicit front and rear selection requests the actual facing camera", async () => {
  const requests = [];
  const camera = new GoCamera({ style: {}, play: async () => {} }, {});
  const previous = navigator.mediaDevices;
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async constraints => {
      requests.push(constraints);
      const facing = constraints.video.facingMode.exact;
      const track = { stop() {}, getSettings: () => ({ facingMode: facing }) };
      return { getTracks: () => [track], getVideoTracks: () => [track] };
    } }
  });
  try {
    await camera.setFacing("user");
    assert.equal(requests[0].video.facingMode.exact, "user");
    await camera.setFacing("user");
    assert.equal(requests.length, 1);
    await camera.setFacing("environment");
    assert.equal(requests[1].video.facingMode.exact, "environment");
    camera.recording = true;
    await assert.rejects(camera.setFacing("user"), /recording/);
  } finally {
    camera.recording = false;
    await camera.stop();
    if (previous === undefined) delete navigator.mediaDevices;
    else Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: previous });
  }
});

test("portrait mode requires and enables real hardware background blur", async () => {
  let blur = false;
  const track = {
    getCapabilities: () => ({ backgroundBlur: [false, true] }),
    getSettings: () => ({ backgroundBlur: blur }),
    applyConstraints: async constraints => { blur = constraints.advanced[0].backgroundBlur; }
  };
  const camera = new GoCamera({ style: {} }, {});
  camera.stream = { getVideoTracks: () => [track] };
  await camera.setCreativeMode("portrait");
  assert.equal(blur, true);
  assert.equal(camera.creativeMode, "portrait");
  await camera.setCreativeMode("standard");
  assert.equal(blur, false);
  assert.equal(camera.creativeMode, "standard");
  track.getCapabilities = () => ({});
  await assert.rejects(camera.setCreativeMode("portrait"), /not supported/i);
  assert.equal(camera.creativeMode, "standard");
});

test("slow motion requires high frame rate and restores previous constraints", async () => {
  const previousDocument = globalThis.document;
  const previousRecorder = globalThis.MediaRecorder;
  globalThis.document = { createElement: () => ({ captureStream() {} }) };
  globalThis.MediaRecorder = class { static isTypeSupported() { return true; } };
  let constraints = { frameRate: { ideal: 30 } };
  let frameRate = 30;
  const track = {
    getCapabilities: () => ({ frameRate: { max: 60 } }),
    getSettings: () => ({ frameRate }),
    getConstraints: () => constraints,
    applyConstraints: async value => {
      constraints = value;
      frameRate = value.frameRate?.min === 50 ? 60 : 30;
    }
  };
  try {
    const camera = new GoCamera({ style: {} }, {});
    camera.stream = { getVideoTracks: () => [track] };
    await camera.setCreativeMode("slow-motion");
    assert.equal(frameRate, 60);
    await camera.setCreativeMode("standard");
    assert.deepEqual(constraints, { frameRate: { ideal: 30 } });
    track.getCapabilities = () => ({ frameRate: { max: 30 } });
    await assert.rejects(camera.setCreativeMode("slow-motion"), /at least 50/);
    assert.equal(camera.creativeMode, "standard");
  } finally {
    globalThis.document = previousDocument;
    globalThis.MediaRecorder = previousRecorder;
  }
});
