import { buildSite, defaults, normalizeDraft } from "./site.js";

const form = document.querySelector("#editor");
const status = document.querySelector("#status");
const preview = document.querySelector("#preview");
const key = "go-time-website-draft-v1";
const fields = Object.keys(defaults);

function data() {
  return Object.fromEntries(fields.map((field) => [field, form.elements.namedItem(field).value]));
}
function populate(draft) {
  for (const field of fields) form.elements.namedItem(field).value = draft[field];
}
function render() {
  const serviceCount = data().services.split(/\r?\n/).filter((line) => line.trim()).length;
  form.elements.namedItem("services").setCustomValidity(serviceCount > 6 ? "Enter no more than six services." : "");
  preview.srcdoc = buildSite(data());
}
function download(content, type, filename) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
try {
  const saved = localStorage.getItem(key);
  populate(saved ? normalizeDraft(JSON.parse(saved)) : defaults);
} catch {
  populate(defaults);
  status.textContent = "Could not load the saved draft. Your browser storage or saved data may be unavailable.";
}
render();
form.addEventListener("input", render);
form.addEventListener("change", render);
form.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    localStorage.setItem(key, JSON.stringify(data()));
    status.textContent = "Draft saved in this browser.";
  } catch {
    status.textContent = "Could not save the draft. Check browser storage settings.";
  }
});
document.querySelector("#download").addEventListener("click", () => {
  if (!form.reportValidity()) return;
  download(buildSite(data()), "text/html;charset=utf-8", "index.html");
  status.textContent = "Website downloaded. Save or download a draft separately to edit it later.";
});
document.querySelector("#export-draft").addEventListener("click", () => {
  if (!form.reportValidity()) return;
  download(JSON.stringify({ type: "go-time-website-draft", version: 1, draft: data() }, null, 2), "application/json", "go-time-website-draft.json");
  status.textContent = "Draft downloaded. Keep this file to edit the site later.";
});
document.querySelector("#import-draft").addEventListener("change", async (event) => {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 20000) throw new Error("Draft file is too large.");
    const backup = JSON.parse(await file.text());
    if (!backup || backup.type !== "go-time-website-draft" || backup.version !== 1) throw new Error("Unsupported draft format.");
    const draft = normalizeDraft(backup.draft);
    if (draft.services.split(/\r?\n/).filter((line) => line.trim()).length > 6) throw new Error("Draft has more than six services.");
    populate(draft);
    render();
    status.textContent = "Draft opened. Save it in this browser to keep it here.";
  } catch (error) {
    status.textContent = `Could not open draft: ${error.message}`;
  } finally {
    input.value = "";
  }
});
