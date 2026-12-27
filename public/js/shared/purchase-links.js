"use strict";

/*
========================================
GO TIME SOFTWARE
REUSABLE PURCHASE LINKS
========================================
*/

import { getCatalogItem } from "./catalog-data.js";

function createPurchaseElement(item) {
  const wrapper = document.createElement("div");
  wrapper.className = "gt-purchase-widget";

  const title = document.createElement("strong");
  title.textContent = item.name;

  const description = document.createElement("p");
  description.textContent =
    "Interested in using this Go Time product?";

  wrapper.append(title, description);

  if (item.purchaseUrl) {
    const button = document.createElement("a");
    button.href = item.purchaseUrl;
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

export function initializePurchaseLinks() {
  document.querySelectorAll(
    "[data-gotime-purchase]"
  ).forEach(container => {
    const id = container.dataset.gotimePurchase;
    const item = getCatalogItem(id);

    if (!item) {
      container.textContent = "Product information unavailable.";
      return;
    }

    container.replaceChildren(createPurchaseElement(item));
  });
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initializePurchaseLinks,
    { once: true }
  );
} else {
  initializePurchaseLinks();
}
