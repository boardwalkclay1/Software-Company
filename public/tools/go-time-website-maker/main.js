import { buildSite } from "./site.js";

const form = document.querySelector("#editor");
const status = document.querySelector("#status");
const preview = document.querySelector("#preview");
const key = "go-time-website-draft-v1";
const fields = ["name", "headline", "about", "email", "color"];
const defaults = { name: "Your business", headline: "Welcome to your new website", about: "Tell visitors what makes your business special.", email: "", color: "#d72b2b" };

function data() {
  return Object.fromEntries(fields.map((field) => [field, form.elements[field].value]));
}
function render() { preview.srcdoc = buildSite(data()); }
try {
  const saved = localStorage.getItem(key);
  const draft = saved ? { ...defaults, ...JSON.parse(saved) } : defaults;
  for (const field of fields) form.elements[field].value = draft[field];
} catch {
  for (const field of fields) form.elements[field].value = defaults[field];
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
  const url = URL.createObjectURL(new Blob([buildSite(data())], { type: "text/html;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "index.html";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = "Website downloaded. Save your draft separately if you want to edit it later.";
});
