/*
 * GO TIME WIDGET MAKER
 * Standalone Widget Exporter
 *
 * Features:
 * - Self-contained HTML
 * - Embedded image
 * - Responsive hotspots
 * - Shared action runtime
 * - Accessible hotspot buttons
 * - Safe project data embedding
 * - Usage guide download
 */

import { getActionRuntimeSource } from "./action-engine.js";

function safeFilename(value) {
  return String(value || "my-widget")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "my-widget";
}

function escapeHTML(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeJSON(data) {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;

  document.body.append(anchor);
  anchor.click();
  anchor.remove();

  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function buildWidgetHTML(project) {
  if (!project.image) {
    throw new Error("Upload an image before exporting.");
  }

  const data = safeJSON({
    name: project.name,
    image: project.image,
    hotspots: project.hotspots
  });

  const runtime = getActionRuntimeSource();

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHTML(project.name)}</title>

<style>
* {
  box-sizing: border-box;
}

html, body {
  margin: 0;
  padding: 0;
  background: transparent;
  font-family: Arial, Helvetica, sans-serif;
}

.widget-root {
  position: relative;
  width: 100%;
  max-width: 900px;
  margin: 0 auto;
  overflow: hidden;
}

.widget-image {
  display: block;
  width: 100%;
  height: auto;
  user-select: none;
  pointer-events: none;
  transform-origin: center;
}

.widget-hotspot {
  position: absolute;
  padding: 0;
  margin: 0;
  border: 2px solid transparent;
  background: transparent;
  border-radius: 5px;
  cursor: pointer;
  touch-action: manipulation;
}

.widget-hotspot.visible {
  border: 2px dashed #ffbf32;
  background: rgba(255,191,50,.15);
}

.widget-hotspot:focus-visible {
  outline: 3px solid #ffbf32;
  outline-offset: 2px;
}

.widget-info-panel {
  position: absolute;
  bottom: 5%;
  left: 5%;
  right: 5%;
  z-index: 100;
  padding: 12px;
  border-radius: 8px;
  background: rgba(0,0,0,.88);
  color: white;
  text-align: center;
  overflow-wrap: anywhere;
  pointer-events: none;
}
</style>
</head>

<body>

<div id="widgetRoot" class="widget-root">
  <img id="widgetImage" class="widget-image" alt="">
</div>

<script id="widgetData" type="application/json">${data}</script>

<script>
"use strict";

const createActionRuntime = (${runtime});

const project = JSON.parse(
  document.getElementById("widgetData").textContent
);

const root = document.getElementById("widgetRoot");
const image = document.getElementById("widgetImage");

image.src = project.image;
image.alt = project.name;

const actions = createActionRuntime(root);

for (const hotspot of project.hotspots) {
  const button = document.createElement("button");

  button.type = "button";
  button.className = "widget-hotspot";

  if (hotspot.showOutline) {
    button.classList.add("visible");
  }

  button.setAttribute(
    "aria-label",
    hotspot.name || "Interactive area"
  );

  button.title = hotspot.name || "Interactive area";

  button.style.left = hotspot.x + "%";
  button.style.top = hotspot.y + "%";
  button.style.width = hotspot.width + "%";
  button.style.height = hotspot.height + "%";

  button.addEventListener("click", () => {
    actions.execute(hotspot);
  });

  root.append(button);
}
<\/script>

</body>
</html>`;
}

export function downloadWidget(project) {
  const html = buildWidgetHTML(project);

  downloadBlob(
    new Blob(
      [html],
      { type: "text/html;charset=utf-8" }
    ),
    safeFilename(project.name) + ".html"
  );

  return html;
}

export function downloadWidgetGuide(project) {
  const filename = safeFilename(project.name) + ".html";

  const guide = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Widget Usage Guide</title>
<style>
body {
  max-width: 800px;
  margin: 35px auto;
  padding: 20px;
  font: 16px/1.7 Arial,sans-serif;
  color: #222;
}
h1,h2 { color: #172235; }
code {
  background: #eee;
  padding: 3px 6px;
  border-radius: 4px;
}
pre {
  padding: 15px;
  background: #f1f3f6;
  overflow-x: auto;
  white-space: pre-wrap;
}
</style>
</head>
<body>

<h1>Go Time Widget Maker</h1>
<h2>Your Widget Usage Guide</h2>

<p>
Widget: <strong>${escapeHTML(project.name)}</strong>
</p>

<h2>1. Open Your Widget</h2>
<p>
Find the downloaded file named
<code>${escapeHTML(filename)}</code>.
Open it in your browser.
</p>

<h2>2. Test Your Widget</h2>
<p>
Click each interactive area and confirm that its
assigned function works.
</p>

<h2>3. Upload to Your Website</h2>
<p>
Upload the HTML file to a public folder on your website.
</p>

<h2>4. Embed Your Widget</h2>
<p>
After uploading, copy the public HTTPS address of your
widget into this example:
</p>

<pre>&lt;iframe
  src="YOUR-HOSTED-WIDGET-URL"
  width="600"
  height="400"
  style="border:0;max-width:100%;"
  title="Interactive Widget"
  loading="lazy"&gt;
&lt;/iframe&gt;</pre>

<h2>5. Customize Later</h2>
<p>
Keep your editable Go Time Widget Maker project JSON.
Reopen it in Widget Maker to change interactive areas,
actions, images and settings, then export again.
</p>

<h2>6. Important Notes</h2>
<ul>
<li>Basic local actions do not require an API.</li>
<li>Website links require internet access.</li>
<li>Clipboard and fullscreen features depend on browser permissions.</li>
<li>Some hosting platforms restrict iframe embedding.</li>
<li>Interactive controls should be tested on mobile and desktop.</li>
<li>Never place private API keys inside a downloadable widget.</li>
</ul>

</body>
</html>`;

  downloadBlob(
    new Blob(
      [guide],
      { type: "text/html;charset=utf-8" }
    ),
    safeFilename(project.name) + "-guide.html"
  );
}
