import { buildProject, previewProject } from "./project.js";
import { zipFiles } from "./zip.js";

const form = document.querySelector("#editor");
const status = document.querySelector("#status");
const preview = document.querySelector("#preview");
const key = "go-time-app-draft-v1";
const defaults = { name: "My Go Time App", description: "An app made for getting things done.", color: "#d72b2b", tasks: true };
function data() {
  return { name: form.elements.name.value, description: form.elements.description.value, color: form.elements.color.value, tasks: form.elements.tasks.checked };
}
function render() { preview.srcdoc = previewProject(buildProject(data())); }
try {
  const saved = localStorage.getItem(key);
  const draft = saved ? { ...defaults, ...JSON.parse(saved) } : defaults;
  for (const field of ["name", "description", "color"]) form.elements[field].value = draft[field];
  form.elements.tasks.checked = draft.tasks;
} catch {
  for (const field of ["name", "description", "color"]) form.elements[field].value = defaults[field];
  form.elements.tasks.checked = defaults.tasks;
  status.textContent = "Could not load the saved draft. Your browser storage may be unavailable.";
}
render();
form.addEventListener("input", render);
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
  const url = URL.createObjectURL(zipFiles(buildProject(data())));
  const link = document.createElement("a");
  link.href = url;
  link.download = "go-time-app.zip";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = "App project downloaded. Save your draft separately if you want to edit it later.";
});
