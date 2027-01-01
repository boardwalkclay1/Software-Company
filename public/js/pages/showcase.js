"use strict";

/*
========================================
GO TIME SOFTWARE
LANDING PAGE AND DEMO PAGE

/landing.html            every tool and product
/landing.html?id=ITEM    landing page for one item
/demo.html?id=ITEM       that item running inside the page
========================================
*/

import {
  getCatalogItems,
  getCatalogItem,
  landingUrl,
  demoUrl
} from "../shared/catalog-data.js";
import { el, link, list, dropdown, renderCatalog } from "../shared/catalog.js";
import { initializePurchaseLinks } from "../shared/purchase-links.js";

const root = document.getElementById("showcase");
const id = new URLSearchParams(location.search).get("id");
const item = id ? getCatalogItem(id) : null;

function hero(eyebrow, title, description, ...actions) {
  const header = el("header", "gt-hero");
  const row = el("div", "gt-actions");
  row.append(...actions);
  header.append(
    el("span", "gt-eyebrow", eyebrow),
    el("h1", "", title),
    el("p", "", description),
    row
  );
  return header;
}

function section(title, ...content) {
  const node = el("section", "gt-panel");
  node.append(el("h2", "", title), ...content);
  return node;
}

function renderOverview() {
  const tools = el("div");
  const products = el("div");
  renderCatalog(tools, "tools");
  renderCatalog(products, "products");

  const toolSection = section("Tools", tools);
  toolSection.id = "tools";
  const productSection = section("Products", products);
  productSection.id = "products";

  root.replaceChildren(
    hero(
      "Go Time Software",
      "Tools & Products",
      "Try our browser tools and see what we are building.",
      link("Browse Tools", "#tools"),
      link("Browse Products", "#products", "gt-btn secondary")
    ),
    toolSection,
    productSection
  );

  if (location.hash) {
    document.querySelector(location.hash)?.scrollIntoView();
  }
}

function renderLanding() {
  document.title = `${item.name} | Go Time`;

  const nodes = [
    hero(
      item.category,
      item.name,
      item.description,
      link("Try the Demo", demoUrl(item)),
      link("Open Full App", item.app, "gt-btn secondary")
    )
  ];

  if (item.note) nodes.push(el("p", "gt-note", item.note));

  const purchase = el("div");
  purchase.dataset.gotimePurchase = item.id;
  nodes.push(
    section("Features", list(item.features)),
    section("How it works", list(item.steps, "ol")),
    section(
      "Interested?",
      purchase,
      link("Contact Go Time", "/pages/contact.html"),
      link("All Tools & Products", "/landing.html", "gt-btn secondary")
    )
  );

  root.replaceChildren(...nodes);
  initializePurchaseLinks(root);
}

function demoPicker() {
  const label = el("label", "gt-picker", "Choose a demo ");
  const select = el("select");

  for (const [type, title] of [["tools", "Tools"], ["products", "Products"]]) {
    const group = document.createElement("optgroup");
    group.label = title;
    group.append(...getCatalogItems(type).map(
      entry => new Option(entry.name, entry.id, false, entry === item)
    ));
    select.append(group);
  }

  select.addEventListener("change", () => {
    location.search = `?id=${select.value}`;
  });

  label.append(select);
  return label;
}

function renderDemo() {
  const current = item || getCatalogItems()[0];
  document.title = `${current.name} Demo | Go Time`;

  const frame = el("iframe", "gt-frame");
  frame.title = `${current.name} demo`;
  frame.allow = "camera; microphone; clipboard-write; fullscreen; web-share";
  frame.src = current.app;

  const actions = el("div", "gt-actions");
  actions.append(
    link("Open Full Screen", current.app),
    link("Details", landingUrl(current), "gt-btn secondary")
  );

  const nodes = [
    demoPicker(),
    el("h1", "gt-demo-title", current.name)
  ];

  if (current.note) nodes.push(el("p", "gt-note", current.note));

  nodes.push(
    dropdown("How to try it", "", list(current.steps, "ol")),
    actions,
    frame
  );

  root.replaceChildren(...nodes);
}

if (document.body.dataset.page === "demo") {
  renderDemo();
} else if (item) {
  renderLanding();
} else {
  renderOverview();
}
