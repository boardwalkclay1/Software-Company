import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadStudioCommands, matchStudioCommand } from "../js/commands.js";
import { loadCommands, matchCommand } from "../../js/modules/commands.js";
import { splitSegments, removeSegment, trimSegment, indexAt } from "../js/segments.js";
import { createCameraActions } from "../../js/modules/actions/camera-actions.js";

globalThis.fetch = async path => {
  const data = await readFile(new URL(`../../../..${path}`, import.meta.url), "utf8");
  return { ok: true, json: async () => JSON.parse(data) };
};
globalThis.localStorage = { getItem: () => null };

test("studio voice opens numbered media and keeps free text casing", async () => {
  const commands = await loadStudioCommands();
  const match = phrase => matchStudioCommand(phrase, commands);
  const pick = ({ action, number, type }) => ({ action, number, type });

  assert.deepEqual(pick(match("View twenty one")), { action: "viewMedia", number: 21, type: undefined });
  assert.deepEqual(pick(match("view to")), { action: "viewMedia", number: 2, type: undefined });
  assert.deepEqual(pick(match("view voice note three")), { action: "viewMedia", number: 3, type: "audio" });
  assert.deepEqual(pick(match("play video 2")), { action: "viewMedia", number: 2, type: "video" });
  assert.equal(match("play video").action, "playVideo");
  assert.equal(match("add text Happy Birthday").text, "Happy Birthday");
  assert.equal(match("crop square").shape, "square");
  assert.equal(match("apply black and white filter").filter, "black and white");
  assert.equal(match("split").action, "splitClip");
});

test("camera voice views numbered media and plays video", async () => {
  await loadCommands();

  assert.equal(matchCommand("view two").index, 2);
  assert.equal(matchCommand("view voice note three").index, 3);
  assert.equal(matchCommand("play video").action, "playSelectedVideo");
  assert.equal(matchCommand("set photoshoot step two to video").number, 2);
  assert.equal(matchCommand("set photoshoot step two to video").type, "video");
  assert.equal(matchCommand("set photoshoot interval to twenty one seconds").number, 21);
  assert.equal(matchCommand("set photoshoot video duration to five seconds").number, 5);
  assert.equal(matchCommand("quick filter black and white").filter, "black and white");
});

test("splitting, deleting and trimming clips keeps source ranges", () => {
  const split = splitSegments([{ start: 0, end: 10 }], 4);
  assert.deepEqual(split, [{ start: 0, end: 4 }, { start: 4, end: 10 }]);
  assert.throws(() => splitSegments(split, 4.01), /further/);

  const kept = removeSegment(split, 0);
  assert.equal(indexAt(kept, 2), -1);
  assert.deepEqual(trimSegment(kept, 8, "end"), [{ start: 4, end: 8 }]);
  assert.throws(() => removeSegment(kept, 0), /at least one/);
});

test("unsupported camera modes do not pretend to apply an effect", async () => {
  const actions = createCameraActions({ camera: { recording: false } });
  assert.equal(await actions.setCameraMode({ mode: "standard" }), "standard");
  await assert.rejects(actions.setCameraMode({ mode: "portrait" }), /unavailable/i);
  await assert.rejects(actions.setCameraMode({ mode: "slow-motion" }), /unavailable/i);
});
