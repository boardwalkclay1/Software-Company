"use strict";

/*
========================================================
GO TIME SOFTWARE
MAIN HOMEPAGE CONTROLLER

File: public/js/index.js

Connected to:
- public/index.html
- public/css/index.css
- public/js/nav.js

Responsibilities:
- Initialize reusable fullscreen navigation
- Render services and project links
- Render portfolio previews
- Render tool and product dropdowns
- Render sales and employment opportunities
- Render footer navigation
- Reveal sections on scroll
- Update footer year

Future:
- Company-wide forms: /js/forms.js
- Product-specific forms remain in product folders
========================================================
*/

import { initGoTimeNav } from "./nav.js";
import { renderCatalog, dropdown, list } from "./shared/catalog.js";

/* =====================================================
   SERVICES
===================================================== */

const services = [
  {
    icon: "🌐",
    title: "Website Development",
    description:
      "Custom websites, landing pages, business websites and interactive experiences.",
    details: [
      "Responsive layouts",
      "Custom branding and design",
      "Navigation and content sections",
      "Contact and inquiry forms",
      "Optional dashboards and integrations",
      "Deployment planning"
    ],
    links: [
      {
        label: "Learn More",
        href: "/pages/sites.html"
      },
      {
        label: "Request Website",
        href: "/pages/contact.html?type=Website"
      }
    ]
  },
  {
    icon: "📱",
    title: "Custom Applications",
    description:
      "Interactive software, business applications, dashboards and customer-facing systems.",
    details: [
      "Progressive web applications",
      "Business dashboards",
      "Customer management tools",
      "Data-driven applications",
      "Interactive interfaces",
      "Custom software modules"
    ],
    links: [
      {
        label: "Learn More",
        href: "/pages/apps.html"
      },
      {
        label: "Request App",
        href: "/pages/contact.html?type=App"
      }
    ]
  },
  {
    icon: "⚙️",
    title: "Business Automation",
    description:
      "Reduce repetitive work through custom workflows, notifications and connected tools.",
    details: [
      "Automated notifications",
      "Customer inquiry workflows",
      "Data processing",
      "Scheduled operations",
      "Internal workflow tools",
      "System-to-system automation"
    ],
    links: [
      {
        label: "Request Automation",
        href: "/pages/contact.html?type=Automation"
      }
    ]
  },
  {
    icon: "🔗",
    title: "Custom Integrations",
    description:
      "Connect applications, databases, websites and supported third-party services.",
    details: [
      "API connections",
      "Database integrations",
      "Custom backend services",
      "Dashboard integrations",
      "Data synchronization",
      "Existing system upgrades"
    ],
    links: [
      {
        label: "Request Integration",
        href: "/pages/contact.html?type=Integration"
      }
    ]
  },
  {
    icon: "📡",
    title: "IoT & Connected Devices",
    description:
      "Software-connected hardware, sensors, local interfaces and custom device projects.",
    details: [
      "ESP-based projects",
      "Local Wi-Fi interfaces",
      "Sensor dashboards",
      "Device monitoring",
      "Portable digital systems",
      "Custom prototypes"
    ],
    links: [
      {
        label: "Learn More",
        href: "/pages/iot.html"
      },
      {
        label: "Discuss Project",
        href: "/pages/contact.html?type=Integration"
      }
    ]
  },
  {
    icon: "🛠️",
    title: "Electronic Repairs",
    description:
      "Electronics troubleshooting, repair requests and hardware replacement services.",
    details: [
      "Phones and tablets",
      "Laptops",
      "Electronic components",
      "Microcontrollers",
      "Sensors and IoT devices",
      "Custom electronics"
    ],
    links: [
      {
        label: "Repair Information",
        href: "/pages/repair.html"
      },
      {
        label: "Request Repair",
        href: "/pages/contact.html"
      }
    ]
  }
];

/* =====================================================
   PORTFOLIO
===================================================== */

const portfolio = [
  {
    label: "WEBSITE / INTERACTIVE PLATFORM",
    title: "Comic Universe",
    description:
      "An interactive comic platform combining stories, characters, media and connected lore.",
    url: "https://comic-lct.pages.dev/",
    type: "Live Website",
    more: "/pages/sites.html",
    moreLabel: "More Websites",
    details:
      "Comic Universe explores an interconnected fictional world through comics, visual media, storytelling and interactive content."
  },
  {
    label: "APPLICATION / EDUCATIONAL EXPERIENCE",
    title: "The Guild",
    description:
      "A themed educational application using ranks, progression and interactive learning.",
    url: "https://the-guild-855.pages.dev/",
    type: "Live App",
    more: "/pages/apps.html",
    moreLabel: "More Applications",
    details:
      "The Guild teaches options trading concepts through a medieval-themed experience featuring ranks, lore, achievements and progression."
  }
];

/* =====================================================
   SALES & EMPLOYMENT OPPORTUNITIES
===================================================== */

const opportunities = [
  {
    icon: "🤝",
    title: "Sales Opportunities",
    description:
      "Apply to help introduce Go Time services and products to potential customers.",
    details: [
      "Customer introductions",
      "Product demonstrations",
      "Service referrals",
      "Sales application review"
    ],
    note:
      "Compensation and eligibility details will be provided through the program.",
    label: "Apply for Sales",
    href: "/pages/contact.html?type=Sales"
  },
  {
    icon: "💼",
    title: "Employment & Collaboration",
    description:
      "Submit your experience and interests for consideration on Go Time projects.",
    details: [
      "Software development",
      "Web design",
      "UI and UX",
      "Technical support",
      "Hardware and electronics",
      "Project collaboration"
    ],
    note:
      "Submitting an application does not guarantee an available position.",
    label: "Submit Application",
    href: "/pages/contact.html?type=Employment"
  }
];

/* =====================================================
   FOOTER LINKS
===================================================== */

const footerGroups = [
  {
    title: "Company",
    links: [
      ["Home", "/index.html"],
      ["Apps", "/pages/apps.html"],
      ["Websites", "/pages/sites.html"],
      ["Contact", "/pages/contact.html"]
    ]
  },
  {
    title: "Services",
    links: [
      ["Custom App", "/pages/contact.html?type=App"],
      ["Website Development", "/pages/contact.html?type=Website"],
      ["Automation", "/pages/contact.html?type=Automation"],
      ["Integration", "/pages/contact.html?type=Integration"]
    ]
  },
  {
    title: "Products",
    links: [
      ["App Store", "/landing.html#products"],
      ["QR Menu", "/products/qr-menu/index.html"],
      ["Pocket Store", "/products/go-store/pocket-page/index.html"]
    ]
  },
  {
    title: "Opportunities",
    links: [
      ["Sales", "/pages/contact.html?type=Sales"],
      ["Careers", "/pages/contact.html?type=Employment"]
    ]
  }
];

/* =====================================================
   DOM HELPERS
===================================================== */

function element(tag, className = "", text = "") {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }

  node.textContent = text;

  return node;
}

function makeLink(label, href, className = "bubble-link") {
  const link = element("a", className, label);
  link.href = href;
  return link;
}


/* =====================================================
   RENDER SERVICE CARDS
===================================================== */

function renderServices() {
  const container = document.getElementById("serviceGrid");

  if (!container) return;

  const fragment = document.createDocumentFragment();

  services.forEach(service => {
    const actions = element("div", "gt-actions");

    service.links.forEach(link => {
      actions.appendChild(
        makeLink(link.label, link.href, "gt-btn")
      );
    });

    fragment.appendChild(
      dropdown(
        `${service.icon} ${service.title}`,
        "",
        element("p", "", service.description),
        list(service.details),
        actions
      )
    );
  });

  container.replaceChildren(fragment);
}

/* =====================================================
   RENDER PORTFOLIO
===================================================== */

function renderPortfolio() {
  const container = document.getElementById("portfolioGrid");

  if (!container) return;

  const fragment = document.createDocumentFragment();

  portfolio.forEach(project => {
    const iframe = document.createElement("iframe");

    iframe.src = project.url;
    iframe.title = `${project.title} live preview`;
    iframe.loading = "lazy";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";

    const actions = element("div", "gt-actions");

    const external = makeLink(
      `Open ${project.type}`,
      project.url,
      "gt-btn"
    );

    external.target = "_blank";
    external.rel = "noopener noreferrer";

    actions.appendChild(external);

    actions.appendChild(
      makeLink(
        project.moreLabel,
        project.more,
        "gt-btn secondary"
      )
    );

    // A lazy iframe inside a closed dropdown does not load until opened.
    fragment.appendChild(
      dropdown(
        project.title,
        "",
        element("p", "portfolio-label", project.label),
        element("p", "", project.details),
        iframe,
        actions
      )
    );
  });

  container.replaceChildren(fragment);
}

/* =====================================================
   RENDER OPPORTUNITIES
===================================================== */

function renderOpportunities() {
  const container = document.getElementById("opportunityGrid");

  if (!container) return;

  const fragment = document.createDocumentFragment();

  opportunities.forEach(opportunity => {
    fragment.appendChild(
      dropdown(
        `${opportunity.icon} ${opportunity.title}`,
        "",
        element("p", "", opportunity.description),
        list(opportunity.details),
        element("p", "small-note", opportunity.note),
        makeLink(opportunity.label, opportunity.href, "gt-btn")
      )
    );
  });

  container.replaceChildren(fragment);
}

/* =====================================================
   RENDER FOOTER NAVIGATION
===================================================== */

function renderFooter() {
  const container = document.getElementById("footerColumns");

  if (!container) return;

  const fragment = document.createDocumentFragment();

  footerGroups.forEach(group => {
    fragment.appendChild(
      dropdown(
        group.title,
        "",
        ...group.links.map(([label, href]) => makeLink(label, href, "footer-link"))
      )
    );
  });

  container.replaceChildren(fragment);
}

/* =====================================================
   SCROLL REVEAL
===================================================== */

function initializeReveals() {
  const sections = document.querySelectorAll(".section");

  if (
    !("IntersectionObserver" in window) ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    sections.forEach(section => {
      section.classList.add("visible");
    });

    return;
  }

  const observer = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    },
    {
      threshold: 0.08,
      rootMargin: "0px 0px 50px 0px"
    }
  );

  sections.forEach(section => {
    observer.observe(section);
  });

  document.body.classList.add("reveal-ready");
}

/* =====================================================
   INITIALIZATION
===================================================== */

function initialize() {
  // Reusable fullscreen navigation
  initGoTimeNav();

  // Homepage content
  renderServices();
  renderPortfolio();
  renderCatalog(document.getElementById("homeToolsCatalog"), "tools");
  renderCatalog(document.getElementById("homeProductsCatalog"), "products");
  renderOpportunities();
  renderFooter();

  // Section animations
  initializeReveals();

  // Footer copyright year
  const year = document.getElementById("currentYear");

  if (year) {
    year.textContent = String(
      new Date().getFullYear()
    );
  }
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initialize,
    { once: true }
  );
} else {
  initialize();
}
