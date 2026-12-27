"use strict";

/*
========================================
GO TIME SOFTWARE
SCROLLING CATALOG CARDS
========================================
*/

import {
  getCatalogItems,
  getCategories
} from "./catalog-data.js";

function createElement(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function createCard(item) {
  const card = createElement("article", "gt-catalog-card");

  if (item.image) {
    const image = document.createElement("img");
    image.src = item.image;
    image.alt = item.name;
    image.loading = "lazy";
    image.className = "gt-catalog-image";
    card.appendChild(image);
  }

  const content = createElement("div", "gt-catalog-content");

  content.appendChild(
    createElement("span", "gt-catalog-category", item.category)
  );

  content.appendChild(
    createElement("h3", "gt-catalog-title", item.name)
  );

  content.appendChild(
    createElement("p", "gt-catalog-description", item.description)
  );

  const features = createElement("ul", "gt-catalog-features");

  item.features.forEach(feature => {
    features.appendChild(
      createElement("li", "", feature)
    );
  });

  content.appendChild(features);

  content.appendChild(
    createElement("span", "gt-catalog-status", item.status)
  );

  const actions = createElement("div", "gt-catalog-actions");

  const demo = createElement("a", "gt-catalog-button", "View Demo");
  demo.href = item.demoUrl || item.url;
  actions.appendChild(demo);

  const details = createElement(
    "a",
    "gt-catalog-button secondary",
    "View Details"
  );
  details.href = item.url;
  actions.appendChild(details);

  content.appendChild(actions);
  card.appendChild(content);

  return card;
}

function createCategorySection(category, items) {
  const section = createElement("section", "gt-category-section");

  section.appendChild(
    createElement("h2", "gt-category-heading", category)
  );

  const wrapper = createElement("div", "gt-carousel-wrapper");
  const track = createElement("div", "gt-carousel-track");

  track.setAttribute("tabindex", "0");
  track.setAttribute("aria-label", `${category} catalog`);

  items.forEach(item => {
    track.appendChild(createCard(item));
  });

  const previous = createElement(
    "button",
    "gt-carousel-arrow",
    "‹"
  );

  previous.type = "button";
  previous.setAttribute("aria-label", `Scroll ${category} left`);

  const next = createElement(
    "button",
    "gt-carousel-arrow",
    "›"
  );

  next.type = "button";
  next.setAttribute("aria-label", `Scroll ${category} right`);

  previous.addEventListener("click", () => {
    track.scrollBy({
      left: -Math.max(280, track.clientWidth * 0.8),
      behavior: "smooth"
    });
  });

  next.addEventListener("click", () => {
    track.scrollBy({
      left: Math.max(280, track.clientWidth * 0.8),
      behavior: "smooth"
    });
  });

  wrapper.append(previous, track, next);
  section.appendChild(wrapper);

  return section;
}

export function initializeScrollingCards(options = {}) {
  const container = document.querySelector(
    options.selector || "[data-gotime-catalog]"
  );

  if (!container) return;

  const type =
    options.type ||
    container.dataset.gotimeCatalog ||
    "all";

  const items = getCatalogItems(type);
  const categories = getCategories(type);

  container.replaceChildren();

  categories.forEach(category => {
    const matching = items.filter(
      item => item.category === category
    );

    if (matching.length) {
      container.appendChild(
        createCategorySection(category, matching)
      );
    }
  });
}
