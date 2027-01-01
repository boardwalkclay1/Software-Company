"use strict";

/*
========================================
GO TIME SOFTWARE
SHARED LOGO NAVIGATION
========================================
*/

const navigation = [
  { label: "Home", href: "/" },
  { label: "Tools", href: "/pages/tools.html" },
  { label: "Products", href: "/products/" },
  { label: "Demos", href: "/#demos" },
  { label: "About", href: "/#about" },
  { label: "Contact", href: "/#contact" }
];

function createLink(label, href, className = "") {
  const link = document.createElement("a");
  link.href = href;
  link.textContent = label;
  link.className = className;
  return link;
}

export function initializeLogoNavigation(options = {}) {
  const container = document.querySelector(
    options.selector || "[data-gotime-navigation]"
  );

  if (!container) return;

  const header = document.createElement("header");
  header.className = "gt-site-header";

  const brand = createLink("GO TIME", "/", "gt-site-logo");

  const menuButton = document.createElement("button");
  menuButton.type = "button";
  menuButton.className = "gt-menu-toggle";
  menuButton.textContent = "Menu";
  menuButton.setAttribute("aria-expanded", "false");
  menuButton.setAttribute("aria-label", "Toggle navigation");

  const nav = document.createElement("nav");
  nav.className = "gt-site-nav";
  nav.setAttribute("aria-label", "Main navigation");

  navigation.forEach(item => {
    const link = createLink(item.label, item.href);

    if (window.location.pathname === item.href) {
      link.setAttribute("aria-current", "page");
    }

    nav.appendChild(link);
  });

  menuButton.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    menuButton.setAttribute("aria-expanded", String(open));
  });

  nav.addEventListener("click", event => {
    if (event.target.closest("a")) {
      nav.classList.remove("open");
      menuButton.setAttribute("aria-expanded", "false");
    }
  });

  header.append(brand, menuButton, nav);
  container.replaceChildren(header);
}
