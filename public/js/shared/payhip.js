const LINKS_URL = "/data/payhip-links.json";

export function validatePayhipUrl(value) {
  if (value === "") return null;
  if (typeof value !== "string") throw new Error("Invalid Payhip link.");

  const url = new URL(value);
  if (url.protocol !== "https:" ||
      !["payhip.com", "www.payhip.com"].includes(url.hostname) ||
      url.username || url.password) {
    throw new Error("Invalid Payhip link.");
  }
  return url.href;
}

export async function getPayhipLink(id) {
  const response = await fetch(LINKS_URL, { cache: "no-cache" });
  if (!response.ok) throw new Error("Unable to load Payhip links.");
  const links = await response.json();
  if (!links || typeof links !== "object" || Array.isArray(links) ||
      !Object.hasOwn(links, id)) {
    throw new Error(`Missing Payhip configuration for ${id}.`);
  }
  return validatePayhipUrl(links[id]);
}
