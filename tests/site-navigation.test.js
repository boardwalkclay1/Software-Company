import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { SETTINGS_PAGES } from "../public/products/go-camera/js/modules/settings.js";

test("camera settings destinations exist", async () => {
  for (const url of Object.values(SETTINGS_PAGES)) {
    await access(join("public", decodeURIComponent(url)));
  }
});

test("repair selections show a quote and clear stale details", async () => {
  for (const [kind, modelKey, model] of [
    ["phone", "phoneModel", "13"],
    ["laptop", "laptopBrand", "windows"]
  ]) {
    const nodes = new Map();
    const getNode = id => {
      if (!nodes.has(id)) {
        const classes = new Set(["hidden"]);
        nodes.set(id, {
          value: "", innerHTML: "", textContent: "", parentElement: {},
          classList: {
            add: value => classes.add(value),
            remove: value => classes.delete(value),
            contains: value => classes.has(value)
          },
          addEventListener(event, callback) { this[event] = callback; }
        });
      }
      return nodes.get(id);
    };
    const code = await readFile(`public/js/pages/${kind}-repair.js`, "utf8");
    runInNewContext(code, { document: { getElementById: getNode } });
    getNode(modelKey).value = model;
    getNode("repairType").value = "screen";
    getNode("repairType").change();
    assert.match(getNode("totalPrice").textContent, /^\$\d+$/);
    assert.equal(getNode("priceBox").classList.contains("hidden"), false);
    getNode("repairType").value = "";
    getNode("repairType").change();
    assert.equal(getNode("priceBox").classList.contains("hidden"), true);
  }
});

test("nonempty HTML documents include the shared scrollbar style", async () => {
  async function checkDirectory(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await checkDirectory(path);
      else if (entry.isFile() && path.endsWith(".html")) {
        const html = await readFile(path, "utf8");
        if (html.includes("</head>")) {
          assert.match(html, /href="\/css\/scrollbars\.css"/, path);
        }
      }
    }
  }
  await checkDirectory("public");
});
