"use strict";

/*
========================================
GO TIME SOFTWARE
REUSABLE PURCHASE LINKS
========================================
*/

import { getCatalogItem } from "./catalog-data.js";
import { getPayhipLink } from "./payhip.js";

function createPurchaseElement(item, url) {
  const wrapper = document.createElement("div");
  wrapper.className = "gt-purchase-widget";

  const title = document.createElement("strong");
  title.textContent = item.name;

  const description = document.createElement("p");
  description.textContent =
    "Interested in using this Go Time product?";

  wrapper.append(title, description);

  if (url) {
    const button = document.createElement("a");
    button.href = url;
    button.textContent = `Purchase ${item.name}`;
    button.className = "gt-purchase-button";
    button.rel = "noopener noreferrer";
    button.target = "_blank";
    wrapper.appendChild(button);
  } else {
    const status = document.createElement("span");
    status.className = "gt-purchase-unavailable";
    status.textContent = "Purchase options coming soon.";
    wrapper.appendChild(status);
  }

  return wrapper;
}

export async function initializePurchaseLinks(root = document) {
  await Promise.all([...root.querySelectorAll(
    "[data-gotime-purchase]"
  )].map(async container => {
    const id = container.dataset.gotimePurchase;
    const item = getCatalogItem(id);

    if (!item) {
      container.textContent = "Product information unavailable.";
      return;
    }

    container.textContent = "Loading purchase options…";
    try {
      const url = await getPayhipLink(id);
      container.replaceChildren(createPurchaseElement(item, url));
    } catch (error) {
      console.error("Purchase configuration:", error);
      container.textContent = "Purchase options are temporarily unavailable.";
    }
  }));
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    () => initializePurchaseLinks(),
    { once: true }
  );
} else {
  initializePurchaseLinks();
}
