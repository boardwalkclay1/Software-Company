"use strict";

/*
========================================================
GO TIME SOFTWARE
REUSABLE FULLSCREEN NAVIGATION

File: public/js/nav.js

Required HTML:
#menuTrigger
#navPanel
#closeNav
#navLinks

Usage:
import { initGoTimeNav } from "./nav.js";
initGoTimeNav();

This module can be imported by other Go Time pages.
========================================================
*/

export const GO_TIME_NAV_LINKS = [
  // COMPANY
  {
    label: "Home",
    href: "/index.html",
    group: "Company"
  },
  {
    label: "Build With Go Time",
    href: "/index.html#build-options",
    group: "Company"
  },
  {
    label: "Services",
    href: "/index.html#services",
    group: "Company"
  },
  {
    label: "Our Work",
    href: "/index.html#portfolio",
    group: "Company"
  },
  {
    label: "Products",
    href: "/index.html#products",
    group: "Company"
  },
  {
    label: "Contact",
    href: "/pages/contact.html",
    group: "Company"
  },

  // SERVICES
  {
    label: "Applications",
    href: "/pages/apps.html",
    group: "Services"
  },
  {
    label: "Websites",
    href: "/pages/sites.html",
    group: "Services"
  },
  {
    label: "IoT Systems",
    href: "/pages/iot.html",
    group: "Services"
  },
  {
    label: "Developer Tools",
    href: "/landing.html#tools",
    group: "Services"
  },
  {
    label: "Widgets",
    href: "/pages/widgets.html",
    group: "Services"
  },
  {
    label: "Electronic Repairs",
    href: "/pages/repair.html",
    group: "Services"
  },
  {
    label: "Pricing",
    href: "/pages/pricing.html",
    group: "Services"
  },

  // CUSTOM PROJECT REQUESTS
  {
    label: "Request Custom App",
    href: "/pages/contact.html?type=App",
    group: "Project Requests"
  },
  {
    label: "Request Website",
    href: "/pages/contact.html?type=Website",
    group: "Project Requests"
  },
  {
    label: "Request Automation",
    href: "/pages/contact.html?type=Automation",
    group: "Project Requests"
  },
  {
    label: "Request Integration",
    href: "/pages/contact.html?type=Integration",
    group: "Project Requests"
  },

  // PRODUCTS
  {
    label: "Go Time App Store",
    href: "/landing.html#products",
    group: "Products"
  },
  {
    label: "Pocket Store",
    href: "/products/go-store/pocket-page/index.html",
    group: "Products"
  },
  {
    label: "Go Time QR Menu",
    href: "/products/qr-menu/index.html",
    group: "Products"
  },
  {
    label: "QR Menu Demo",
    href: "/products/qr-menu/pages/demo.html",
    group: "Products"
  },

  // OPPORTUNITIES
  {
    label: "Sales Team",
    href: "/products/go-store/sales/index.html",
    group: "Opportunities"
  },
  {
    label: "Sales Application",
    href: "/pages/contact.html?type=Sales",
    group: "Opportunities"
  },
  {
    label: "Employment Application",
    href: "/pages/contact.html?type=Employment",
    group: "Opportunities"
  }
];

/*
========================================================
INITIALIZE NAVIGATION
========================================================
*/

export function initGoTimeNav(options = {}) {
  const trigger = document.getElementById(
    options.triggerId || "menuTrigger"
  );

  const panel = document.getElementById(
    options.panelId || "navPanel"
  );

  const closeButton = document.getElementById(
    options.closeId || "closeNav"
  );

  const linksContainer = document.getElementById(
    options.linksId || "navLinks"
  );

  if (!trigger || !panel || !closeButton || !linksContainer) {
    console.warn(
      "Go Time navigation could not initialize. Required elements are missing."
    );
    return null;
  }

  if (panel.dataset.navInitialized === "true") {
    return null;
  }

  panel.dataset.navInitialized = "true";

  const links = options.links || GO_TIME_NAV_LINKS;

  const groups = [
    ...new Set(links.map(link => link.group))
  ];

  linksContainer.replaceChildren();

  /*
  --------------------------------------------------------
  BUILD NAVIGATION GROUPS
  --------------------------------------------------------
  */

  groups.forEach(group => {
    const section = document.createElement("details");
    section.className = "nav-group";

    const heading = document.createElement("summary");
    heading.className = "nav-group-label";
    heading.textContent = group;

    section.appendChild(heading);
    linksContainer.appendChild(section);

    links
      .filter(link => link.group === group)
      .forEach(link => {
        const anchor = document.createElement("a");

        anchor.href = link.href;
        anchor.textContent = link.label;

        const targetUrl = new URL(
          link.href,
          window.location.origin
        );

        if (
          window.location.pathname === targetUrl.pathname
        ) {
          anchor.classList.add("current-page");
        }

        section.appendChild(anchor);
      });
  });

  // Start with the current page's group open, otherwise the first.
  const current =
    linksContainer.querySelector(".current-page")?.parentElement ||
    linksContainer.querySelector("details");

  if (current) current.open = true;

  /*
  --------------------------------------------------------
  OPEN / CLOSE
  --------------------------------------------------------
  */

  let lastFocused = null;

  function openNav() {
    lastFocused = document.activeElement;

    panel.inert = false;
    panel.removeAttribute("inert");

    panel.classList.add("open");
    panel.setAttribute("aria-hidden", "false");

    trigger.setAttribute("aria-expanded", "true");

    document.body.classList.add("nav-open");

    closeButton.focus();
  }

  function closeNav() {
    panel.classList.remove("open");

    panel.setAttribute("aria-hidden", "true");
    panel.inert = true;

    trigger.setAttribute("aria-expanded", "false");

    document.body.classList.remove("nav-open");

    if (lastFocused && lastFocused.isConnected) {
      lastFocused.focus();
    }
  }

  /*
  --------------------------------------------------------
  EVENTS
  --------------------------------------------------------
  */

  trigger.addEventListener("click", () => {
    if (panel.classList.contains("open")) {
      closeNav();
    } else {
      openNav();
    }
  });

  closeButton.addEventListener("click", closeNav);

  linksContainer.addEventListener("click", event => {
    if (event.target.closest("a")) {
      closeNav();
    }
  });

  panel.addEventListener("click", event => {
    if (event.target === panel) {
      closeNav();
    }
  });

  document.addEventListener("keydown", event => {
    if (!panel.classList.contains("open")) return;

    if (event.key === "Escape") {
      closeNav();
      return;
    }

    if (event.key === "Tab") {
      const focusable = [
        closeButton,
        ...linksContainer.querySelectorAll(
          "summary, details[open] > a[href]"
        )
      ];

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (
        event.shiftKey &&
        document.activeElement === first
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === last
      ) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  return {
    open: openNav,
    close: closeNav
  };
}
