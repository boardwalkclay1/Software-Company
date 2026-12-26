import { escapeHtml } from "../go-time-website-maker/site.js";

const appScript = `const form = document.querySelector("#task-form");
const input = document.querySelector("#task-input");
const list = document.querySelector("#tasks");
const status = document.querySelector("#task-status");
const key = "go-time-generated-tasks:" + location.pathname;
let tasks = [];
try { tasks = JSON.parse(localStorage.getItem(key) || "[]"); if (!Array.isArray(tasks) || !tasks.every(task => typeof task === "string")) throw new Error("Invalid tasks"); }
catch { tasks = []; status.textContent = "Could not load saved tasks."; }
function draw() {
  list.replaceChildren();
  tasks.forEach((task, index) => {
    const item = document.createElement("li");
    const text = document.createElement("span");
    text.textContent = task;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => { tasks.splice(index, 1); save(); });
    item.append(text, remove);
    list.append(item);
  });
}
function save() {
  try { localStorage.setItem(key, JSON.stringify(tasks)); status.textContent = "Saved in this browser."; }
  catch { status.textContent = "Could not save tasks in this browser."; }
  draw();
}
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const task = input.value.trim();
  if (!task) return;
  tasks.push(task); input.value = ""; save();
});
draw();
`;

export function buildProject({ name, description, color, tasks }) {
  const accent = /^#[0-9a-f]{6}$/i.test(color) ? color : "#d72b2b";
  const taskMarkup = tasks ? `<section><h2>Tasks</h2><form id="task-form"><label for="task-input">New task</label><input id="task-input" maxlength="200" required><button>Add task</button></form><p id="task-status" role="status"></p><ul id="tasks"></ul></section>` : "";
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(name)}</title><link rel="stylesheet" href="style.css"></head>
<body><header><h1>${escapeHtml(name)}</h1><p>${escapeHtml(description)}</p></header><main>${taskMarkup || "<p>Your app is ready to customize.</p>"}</main>${tasks ? '<script src="app.js" defer></script>' : ""}</body></html>`;
  const css = `body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#f4f4f5;color:#202020}header{background:#171719;color:white;border-bottom:5px solid ${accent};padding:2rem}main{max-width:800px;margin:auto;padding:2rem}section{background:white;padding:1.5rem;border-radius:.5rem}label{display:block}input{padding:.7rem;max-width:100%}button{background:${accent};color:white;border:0;border-radius:.25rem;padding:.7rem;cursor:pointer}li{margin:1rem 0}li button{margin-left:1rem}`;
  const readme = `# Generated Go Time app

Open index.html in a browser to use the app. Edit index.html and style.css to
customize it.${tasks ? " The task list is implemented in app.js and stored in the browser's local storage." : ""}

This is a static web app. It has no user accounts, messaging, server, cloud sync,
or native Android/iOS wrapper. Browser data can be cleared; back up anything
important. Hosting and native packaging must be set up separately.
`;
  const files = { "index.html": html, "style.css": css, "README.md": readme };
  if (tasks) files["app.js"] = appScript;
  return files;
}

export function previewProject(project) {
  const css = project["style.css"];
  return project["index.html"]
    .replace('<link rel="stylesheet" href="style.css">', `<style>${css}</style>`)
    .replace('<script src="app.js" defer></script>', "");
}
