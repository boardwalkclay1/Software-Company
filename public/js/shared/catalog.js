"use strict";

/*
========================================
GO TIME SOFTWARE
CATALOG DROPDOWNS
========================================
*/

import { getCatalogItems, landingUrl, demoUrl } from "./catalog-data.js";

export function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

export function link(label, href, className = "gt-btn") {
  const node = el("a", className, label);
  node.href = href;
  return node;
}

export function list(items, tag = "ul", className = "gt-list") {
  const node = el(tag, className);
  node.append(...items.map(text => el("li", "", text)));
  return node;
}

export function dropdown(title, meta, ...content) {
  const details = el("details", "gt-drop");
  const summary = el("summary");
  summary.append(el("span", "gt-drop-title", title));
  if (meta) summary.append(el("span", "gt-drop-meta", meta));

  const body = el("div", "gt-drop-body");
  body.append(...content);
  details.append(summary, body);
  return details;
}

function itemRow(item) {
  const row = el("li", "gt-item");
  const actions = el("div", "gt-actions");

  actions.append(
    link("Try Demo", demoUrl(item)),
    link("Details", landingUrl(item), "gt-btn secondary")
  );

  row.append(
    el("h3", "", item.name),
    el("p", "", item.description),
    actions
  );

  return row;
}

// One dropdown per category, each holding its tools or products.
export function renderCatalog(container, type) {
  if (!container) return;

  const items = getCatalogItems(type);
  const categories = [...new Set(items.map(item => item.category))];

  container.replaceChildren(...categories.map(category => {
    const matching = items.filter(item => item.category === category);
    const rows = el("ul", "gt-items");
    rows.append(...matching.map(itemRow));
    return dropdown(category, `${matching.length}`, rows);
  }));
}
