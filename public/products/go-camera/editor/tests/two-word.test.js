import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { expandWords, registerWords, removeWords } from "../../js/modules/two-word.js";

const store = new Map();
globalThis.localStorage = {
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value)
};

const builtIns = ["delete photo", "save copy"];

test("a registered pair expands to its built-in phrase until removed", () => {
  registerWords("camera", { verb: "delete", word: "Picture!", target: "delete photo" }, builtIns);

  assert.equal(expandWords("camera", "Delete picture."), "delete photo");
  assert.equal(expandWords("studio", "delete picture"), "delete picture");

  removeWords("camera", "delete picture");
  assert.equal(expandWords("camera", "delete picture"), "delete picture");
});

test("registration rejects pairs that do not make sense", () => {
  const register = (verb, word, target) =>
    () => registerWords("camera", { verb, word, target }, builtIns);

  assert.throws(register("save", "shot", "delete photo"), /belongs/);
  assert.throws(register("delete", "my shot", "delete photo"), /single word/);
  assert.throws(register("delete", "photo", "delete photo"), /already/);
  assert.throws(register("launch", "shot", "delete photo"), /Choose/);
});

test("every camera two-word command has a handler", async () => {
  const root = new URL("../../", import.meta.url);
  const { commands } = JSON.parse(await readFile(new URL("data/commands/two-word.json", root), "utf8"));
  const { readdir } = await import("node:fs/promises");
  const folder = new URL("js/modules/actions/", root);
  const sources = await Promise.all([
    ...(await readdir(folder)).map(name => readFile(new URL(name, folder), "utf8")),
    readFile(new URL("js/index.js", root), "utf8")
  ]);

  for (const { action } of commands) {
    assert.match(sources.join("\n"), new RegExp(`\\b${action}\\b`), action);
  }
});
