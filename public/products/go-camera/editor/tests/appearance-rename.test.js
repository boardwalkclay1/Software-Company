import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { applyAppearance } from "../../js/modules/appearance.js";
import { GoGallery } from "../../js/modules/gallery.js";
import { goStorage } from "../../js/modules/storage.js";
import { createGalleryActions } from "../../js/modules/actions/gallery-actions.js";
import { loadCommands, matchCommand } from "../../js/modules/commands.js";

test("custom colors and device fonts apply safely with fallbacks", () => {
  const properties = {};
  const root = { dataset: {}, style: { setProperty: (key, value) => { properties[key] = value; } } };
  applyAppearance({
    theme: "custom", backgroundColor: "#123456", surfaceColor: "#ffffff",
    textColor: "#000000", accentColor: "bad", fontFamily: "Georgia"
  }, root);
  assert.equal(properties["--go-bg"], "#123456");
  assert.equal(properties["--go-accent"], "#ff858b");
  assert.equal(properties["--go-font"], "Georgia");
  applyAppearance({ theme: "dark", fontFamily: "Arial; color:red" }, root);
  assert.equal(properties["--go-font"], "system-ui");
  assert.equal(properties["--go-accent"], "#ff858b");
  assert.equal(root.dataset.goTheme, "dark");
});

test("photo rename preserves media, extension and rejects invalid targets", async () => {
  const originalGet = goStorage.get;
  const originalUpdate = goStorage.update;
  const blob = new Blob(["photo"], { type: "image/jpeg" });
  let item = { id: 1, type: "photo", name: "original.jpg", blob };
  goStorage.get = async id => id === 1 ? item : null;
  goStorage.update = async (id, changes) => { item = { ...item, ...changes }; return item; };
  const gallery = Object.create(GoGallery.prototype);
  gallery.load = async () => {};
  gallery.setStatus = () => {};
  try {
    const updated = await gallery.renamePhoto(1, "Family Trip");
    assert.equal(updated.name, "Family Trip.jpg");
    assert.equal(updated.blob, blob);
    await assert.rejects(gallery.renamePhoto(1, "../bad"), /slashes/);
    await assert.rejects(gallery.renamePhoto(2, "missing"), /not found/i);
    item.type = "video";
    await assert.rejects(gallery.renamePhoto(1, "video"), /photo not found/i);
  } finally {
    goStorage.get = originalGet;
    goStorage.update = originalUpdate;
  }
});

test("rename voice commands preserve spoken names and select only the intended photo", async () => {
  const oldFetch = globalThis.fetch;
  const oldStorage = globalThis.localStorage;
  globalThis.fetch = async path => {
    try {
      return { ok: true, json: async () => JSON.parse(await readFile(new URL(`../../../..${path}`, import.meta.url), "utf8")) };
    } catch (error) {
      if (error.code === "ENOENT") return { ok: false };
      throw error;
    }
  };
  globalThis.localStorage = { getItem: () => null };
  try {
    await loadCommands();
    assert.equal(matchCommand("open time rewind").action, "openTimeRewind");
    assert.equal(matchCommand("open places in time").action, "openPlacesInTime");
    const command = matchCommand("Rename photo 2 to Family Trip");
    assert.equal(command.name, "Family Trip");
    assert.equal(command.index, 2);
    const items = [{ id: 1, type: "photo" }, { id: 2, type: "photo" }];
    const gallery = {
      items, viewerItemId: null,
      getVisibleItems: type => type ? items.filter(item => item.type === type) : items,
      getSelectedItems: () => items,
      renamePhoto: async (id, name) => ({ id, name })
    };
    const actions = createGalleryActions({ gallery });
    assert.deepEqual(await actions.renamePhoto(command), { id: 2, name: "Family Trip" });
    await assert.rejects(actions.renamePhoto({ name: "Unsafe" }), /exactly one/);
    gallery.viewerItemId = 1;
    assert.deepEqual(await actions.renamePhoto({ name: "Portrait" }), { id: 1, name: "Portrait" });
  } finally {
    globalThis.fetch = oldFetch;
    globalThis.localStorage = oldStorage;
  }
});
