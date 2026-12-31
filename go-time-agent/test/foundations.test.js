import test from "node:test";
import assert from "node:assert/strict";
import { train, generate } from "../src/model.js";
import { buildSite, normalizeDraft } from "../../public/tools/go-time-website-maker/site.js";
import { buildProject, previewProject } from "../../public/tools/real-app-maker/project.js";
import { zipFiles } from "../../public/tools/real-app-maker/zip.js";

test("the model trains from provided text and generates using learned transitions", () => {
  const model = JSON.parse(JSON.stringify(train("ababab")));
  assert.equal(generate(model, "aba", 3, () => 0), "ababab");
  assert.throws(() => train(""), /empty/);
  assert.throws(() => generate(model, "", 0), /Length/);
  assert.throws(() => generate({}, "", 2), /Invalid/);
});

test("website export escapes content and rejects invalid colors", () => {
  const html = buildSite({ name: "<script>", headline: '"hello"', about: "A & B", email: "hello@example.com", color: "#d72b2b" });
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /A &amp; B/);
  assert.match(html, /solid #d72b2b/);
  assert.match(html, /mailto:hello%40example.com/);
  assert.throws(() => buildSite({ color: "red;}</style><script>" }), /Invalid color/);
});

test("website layouts preserve old drafts and render optional services and contact button safely", () => {
  const old = normalizeDraft({ name: "Old shop", headline: "Welcome", about: "About", email: "", color: "#112233" });
  assert.equal(old.layout, "classic");
  assert.equal(old.name, "Old shop");
  const html = buildSite({ ...old, layout: "modern", intro: "<hello>", services: "Design\n<script>bad</script>\n\nBuild", servicesHeading: "What we do", buttonText: "Say hello", email: "hi@example.com" });
  assert.match(html, /class="modern"/);
  assert.match(html, /&lt;hello&gt;/);
  assert.match(html, /<li>&lt;script&gt;bad&lt;\/script&gt;<\/li>/);
  assert.match(html, /href="#contact">Say hello/);
  assert.doesNotMatch(buildSite(old), /class="services"/);
  assert.doesNotMatch(buildSite(old), /class="button"/);
  assert.throws(() => normalizeDraft({ layout: "unknown" }), /Invalid layout/);
  assert.throws(() => normalizeDraft({ name: 7 }), /Invalid name/);
});

test("app export includes the chosen feature and escapes user input", () => {
  const project = buildProject({ name: "<img src=x>", description: "Test & go", color: "#123456", tasks: true });
  assert.match(project["index.html"], /&lt;img src=x&gt;/);
  assert.match(project["index.html"], /id="task-form"/);
  assert.ok(project["app.js"]);
  assert.doesNotMatch(previewProject(project), /<script/);
  const simple = buildProject({ name: "App", description: "Test", color: "#123456", tasks: false });
  assert.equal(simple["app.js"], undefined);
  assert.doesNotMatch(simple["index.html"], /task-form/);
});

test("app ZIP includes all generated file names", async () => {
  const files = buildProject({ name: "App", description: "Test", color: "#123456", tasks: true });
  const bytes = new Uint8Array(await zipFiles(files).arrayBuffer());
  const view = new DataView(bytes.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50);
  assert.equal(view.getUint16(bytes.length - 12, true), Object.keys(files).length);
});
