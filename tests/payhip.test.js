import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getCatalogItems } from "../public/js/shared/catalog-data.js";
import { getPayhipLink, validatePayhipUrl } from "../public/js/shared/payhip.js";

test("every catalog item has a configurable checkout entry", async () => {
  const links = JSON.parse(await readFile(new URL("../public/data/payhip-links.json", import.meta.url)));
  for (const item of getCatalogItems()) assert.ok(Object.hasOwn(links, item.id), item.id);
});

test("checkout links accept only HTTPS Payhip URLs", () => {
  assert.equal(validatePayhipUrl(""), null);
  assert.equal(validatePayhipUrl("https://payhip.com/b/abc"), "https://payhip.com/b/abc");
  for (const value of ["http://payhip.com/b/abc", "https://payhip.com.example.com/", "https://payhip.com@evil.example/", null]) {
    assert.throws(() => validatePayhipUrl(value));
  }
});

test("missing and unavailable checkout configuration is reported", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ camera: "" }) });
    assert.equal(await getPayhipLink("camera"), null);
    await assert.rejects(getPayhipLink("missing"), /Missing Payhip configuration/);
    globalThis.fetch = async () => ({ ok: false });
    await assert.rejects(getPayhipLink("camera"), /Unable to load/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
