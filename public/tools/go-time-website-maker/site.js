export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

export const defaults = {
  layout: "classic",
  name: "Your business",
  headline: "Welcome to your new website",
  intro: "",
  about: "Tell visitors what makes your business special.",
  servicesHeading: "Our services",
  services: "",
  buttonText: "Get in touch",
  email: "",
  color: "#d72b2b"
};

const limits = { name: 100, headline: 160, intro: 500, about: 3000, servicesHeading: 100, services: 1200, buttonText: 50, email: 254 };
const layouts = ["classic", "modern", "bold"];

export function normalizeDraft(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Draft must be an object.");
  const result = { ...defaults };
  for (const [field, limit] of Object.entries(limits)) {
    if (value[field] !== undefined) {
      if (typeof value[field] !== "string" || value[field].length > limit) throw new Error(`Invalid ${field} in draft.`);
      result[field] = value[field];
    }
  }
  if (value.layout !== undefined) {
    if (!layouts.includes(value.layout)) throw new Error("Invalid layout in draft.");
    result.layout = value.layout;
  }
  if (value.color !== undefined) {
    if (typeof value.color !== "string" || !/^#[0-9a-f]{6}$/i.test(value.color)) throw new Error("Invalid color in draft.");
    result.color = value.color;
  }
  return result;
}

export function buildSite(input) {
  const site = normalizeDraft(input);
  const { name, headline, intro, about, servicesHeading, services, buttonText, email, color, layout } = site;
  const contact = email ? `<a href="mailto:${escapeHtml(encodeURIComponent(email))}">${escapeHtml(email)}</a>` : "Contact information coming soon.";
  const button = email ? `<a class="button" href="#contact">${escapeHtml(buttonText || "Get in touch")}</a>` : "";
  const items = services.split(/\r?\n/).map((item) => item.trim()).filter(Boolean).slice(0, 6);
  const serviceSection = items.length ? `<section class="services" id="services"><h2>${escapeHtml(servicesHeading || "Our services")}</h2><ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></section>` : "";
  const css = {
    classic: `body{background:#fff;color:#222}header{background:#151515;color:#fff}.hero{padding-block:3rem}main{background:#fff}footer{background:#eee}.services li{border-left:4px solid ${color};background:#f4f4f4}`,
    modern: `body{background:#f4f6f7;color:#172125}header{background:#fff}.hero{background:#e5ecee;border-radius:1.5rem;padding:3rem;margin-bottom:2rem}main,footer{background:#f4f6f7}.services li{background:#fff;border-top:4px solid ${color};border-radius:.5rem}`,
    bold: `body{background:#141414;color:#fff}header{background:#090909}.hero{padding-block:4rem;border-bottom:5px solid ${color}}main{background:#141414}footer{background:#242424}.services li{border:1px solid #777;border-top:4px solid ${color};background:#242424}`
  }[layout];
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(name)}</title><style>
*{box-sizing:border-box}body{margin:0;font:18px/1.6 system-ui,sans-serif}header,main,footer{padding:2rem max(6%,calc((100% - 1100px)/2))}header strong{border-bottom:4px solid ${color}}h1{font-size:clamp(2rem,6vw,4.5rem);line-height:1.1;max-width:18ch}p{white-space:pre-wrap;max-width:70ch}section{padding-block:1.5rem}.services ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:1rem;list-style:none;padding:0}.services li{padding:1.25rem;overflow-wrap:anywhere}.button{display:inline-block;padding:.75rem 1rem;border:2px solid currentColor;border-radius:.3rem;font-weight:700;color:inherit}footer a{color:inherit;overflow-wrap:anywhere}${css}@media(max-width:600px){.hero{padding:2rem 0}.modern .hero{padding:2rem}}
</style></head><body class="${layout}"><header><strong>${escapeHtml(name)}</strong><div class="hero"><h1>${escapeHtml(headline)}</h1>${intro ? `<p>${escapeHtml(intro)}</p>` : ""}${button}</div></header>
<main><section id="about"><h2>About us</h2><p>${escapeHtml(about)}</p></section>${serviceSection}</main><footer id="contact"><h2>Contact</h2>${contact}</footer></body></html>`;
}
