export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

export function buildSite({ name, headline, about, email, color }) {
  const accent = /^#[0-9a-f]{6}$/i.test(color) ? color : "#d72b2b";
  const contact = email ? `<a href="mailto:${escapeHtml(encodeURIComponent(email))}">${escapeHtml(email)}</a>` : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(name)}</title><style>
body{margin:0;font:18px/1.6 system-ui,sans-serif;color:#222}header,main,footer{padding:2rem max(6%,calc((100% - 1100px)/2))}header{background:#151515;color:white}header strong{color:${accent}}h1{font-size:clamp(2rem,6vw,4rem);line-height:1.1}main{min-height:35vh}p{white-space:pre-wrap}a{color:${accent}}footer{background:#eee}
</style></head><body><header><strong>${escapeHtml(name)}</strong><h1>${escapeHtml(headline)}</h1></header>
<main><h2>About us</h2><p>${escapeHtml(about)}</p></main><footer><h2>Contact</h2>${contact || "Contact information coming soon."}</footer></body></html>`;
}
