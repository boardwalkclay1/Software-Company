import test from "node:test";
import assert from "node:assert/strict";
import { findPanoramaOffset } from "../../js/modules/panorama.js";

test("panorama aligns overlapping frames and rejects featureless images", () => {
  const width = 80;
  const height = 40;
  const offset = 30;
  const sceneWidth = width + offset;
  const scene = new Uint8Array(sceneWidth * height);
  let seed = 123456;
  for (let i = 0; i < scene.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    scene[i] = seed >>> 24;
  }
  const left = new Uint8Array(width * height);
  const right = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    left.set(scene.subarray(y * sceneWidth, y * sceneWidth + width), y * width);
    right.set(scene.subarray(y * sceneWidth + offset, y * sceneWidth + offset + width), y * width);
  }
  const match = findPanoramaOffset(left, right, width, height);
  assert.equal(match.dx, offset);
  assert.equal(match.dy, 0);
  assert.throws(() => findPanoramaOffset(left.fill(1), right.fill(1), width, height), /detail/);
});
