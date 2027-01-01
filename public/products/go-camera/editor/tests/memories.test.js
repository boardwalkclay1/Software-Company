import test from "node:test";
import assert from "node:assert/strict";
import { GoGallery } from "../../js/modules/gallery.js";
import { createGalleryActions } from "../../js/modules/actions/gallery-actions.js";

test("capture timestamps take precedence and invalid dates fall back to saved time", () => {
  const gallery = Object.create(GoGallery.prototype);
  const captured = "2021-06-05T12:00:00.000Z";
  const saved = "2024-01-01T12:00:00.000Z";
  assert.equal(gallery.getItemDate({ timestamp: captured, createdAt: saved }).toISOString(), captured);
  assert.equal(gallery.getItemDate({ timestamp: "invalid", createdAt: saved }).toISOString(), saved);
  assert.equal(gallery.getItemDate({ timestamp: "invalid", createdAt: "invalid" }), null);
});

test("places only includes valid saved coordinates and keeps voice numbering aligned", () => {
  const gallery = Object.create(GoGallery.prototype);
  const blob = new Blob(["memory"]);
  gallery.items = [
    { id: 1, type: "photo", blob },
    { id: 2, type: "photo", blob, location: { latitude: 0, longitude: 0 } },
    { id: 3, type: "photo", blob, metadata: { location: { latitude: 91, longitude: 0 } } },
    { id: 4, type: "photo", blob, location: { latitude: 1, longitude: 2 } }
  ];
  gallery.filter = "all";
  gallery.categoryFilter = "all";
  gallery.recentIds = null;
  gallery.sortBy = "name";
  gallery.viewMode = "places";
  assert.deepEqual(gallery.getVisibleItems().map(item => item.id), [2, 4]);
  gallery.viewMode = "grid";
  assert.equal(gallery.getVisibleItems().length, 4);
});

test("smart navigation opens the gallery and selects the requested view", async () => {
  const calls = [];
  const gallery = { setViewMode: mode => calls.push(mode) };
  const actions = createGalleryActions({
    gallery,
    showGallery: async (open, filter) => calls.push([open, filter])
  });
  await actions.openTimeRewind();
  await actions.openPlacesInTime();
  assert.deepEqual(calls, [[true, "all"], "rewind", [true, "all"], "places"]);
});

test("time rewind uses local time boundaries and groups invalid dates separately", () => {
  const originalDocument = globalThis.document;
  const createElement = tag => ({
    tag, children: [],
    append(...children) { this.children.push(...children); },
    addEventListener() {}
  });
  globalThis.document = { createElement };
  try {
    const gallery = Object.create(GoGallery.prototype);
    gallery.viewMode = "rewind";
    gallery.smartExpanded = new Set();
    gallery.container = createElement("main");
    gallery.createMediaCard = (item, number) => ({ id: item.id, number });
    const at = hour => new Date(2024, 0, 3, hour).toISOString();
    gallery.renderSmartView([
      { id: 1, timestamp: at(4) }, { id: 2, timestamp: at(5) },
      { id: 3, timestamp: at(12) }, { id: 4, timestamp: at(17) },
      { id: 5, timestamp: at(21) }, { id: 6, timestamp: "invalid" }
    ]);
    const year = gallery.container.children[0];
    const day = year.children[1].children[1];
    assert.deepEqual(day.children.slice(1).map(group => group.children[0].textContent.split(" (")[0]),
      ["Late Night", "Morning", "Afternoon", "Evening", "Late Night"]);
    assert.equal(gallery.container.children[1].children[0].textContent, "Unknown date · 1");
  } finally {
    globalThis.document = originalDocument;
  }
});
