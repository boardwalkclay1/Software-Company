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
- Render Pocket Store and QR Menu with photos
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
        href: "/pages/forms/website-request.html"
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
        href: "/pages/forms/app-request.html"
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
        href: "/pages/forms/automation-request.html"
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
        href: "/pages/forms/integration-request.html"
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
        href: "/pages/forms/integration-request.html"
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
   FEATURED GO TIME PRODUCTS

   Product images:
   /assets/img/products/pocket-store.png
   /assets/img/products/qr-menu.png

   The images are displayed inside matching frames.
   If an image is missing, the product icon appears.
===================================================== */

const products = [
  {
    image: "/assets/img/products/pocket-store.png",
    icon: "🛍️",
    title: "Go Time Pocket Store",
    description:
      "A portable digital storefront designed around local Wi-Fi access, allowing vendors to showcase products and interact with nearby customers.",
    details: [
      "Portable customer storefront",
      "Local Wi-Fi product catalog",
      "QR code display",
      "Owner configuration and product management"
    ],
    status: "Prototype",
    links: [
      {
        label: "Explore Pocket Store",
        href: "/products/go-store/pocket-page/index.html"
      }
    ]
  },
  {
    image: "/assets/img/products/qr-menu.png",
    icon: "▦",
    title: "Go Time QR Menu",
    description:
      "A digital menu platform for restaurants, cafes, food trucks and vendors, with an interactive demonstration of both the customer and owner experience.",
    details: [
      "Mobile-friendly digital menus",
      "Menu and product management",
      "QR code sharing workflow",
      "Interactive customer and owner demo"
    ],
    status: "In Development",
    links: [
      {
        label: "Explore QR Menu",
        href: "/products/qr-menu/index.html"
      },
      {
        label: "Try Interactive Demo",
        href: "/products/qr-menu/pages/demo.html"
      }
    ]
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
    href: "/pages/forms/sales-application.html"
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
    href: "/pages/forms/employment-application.html"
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
      ["Custom App", "/pages/forms/app-request.html"],
      ["Website Development", "/pages/forms/website-request.html"],
      ["Automation", "/pages/forms/automation-request.html"],
      ["Integration", "/pages/forms/integration-request.html"]
    ]
  },
  {
    title: "Products",
    links: [
      ["App Store", "/pages/app-store.html"],
      ["QR Menu", "/products/qr-menu/index.html"],
      ["Pocket Store", "/products/go-store/pocket-page/index.html"]
    ]
  },
  {
    title: "Opportunities",
    links: [
      ["Sales", "/pages/forms/sales-application.html"],
      ["Careers", "/pages/forms/employment-application.html"]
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

function makeList(items) {
  const list = document.createElement("ul");

  items.forEach(text => {
    list.appendChild(
      element("li", "", text)
    );
  });

  return list;
}

function makeDetails(summaryText, items, note = "") {
  const details = element("details", "service-dropdown");
  const summary = element("summary", "", summaryText);
  const content = element("div", "dropdown-content");

  content.appendChild(makeList(items));

  if (note) {
    content.appendChild(
      element("p", "", note)
    );
  }

  details.append(summary, content);

  return details;
}

/* =====================================================
   RENDER SERVICE CARDS
===================================================== */

function renderServices() {
  const container = document.getElementById("serviceGrid");

  if (!container) return;

  const fragment = document.createDocumentFragment();

  services.forEach(service => {
    const card = element("article", "service-card");

    card.appendChild(
      element("div", "service-icon", service.icon)
    );

    card.appendChild(
      element("h3", "", service.title)
    );

    card.appendChild(
      element("p", "", service.description)
    );

    card.appendChild(
      makeDetails(
        "What's Included?",
        service.details
      )
    );

    const actions = element("div", "service-actions");

    service.links.forEach(link => {
      actions.appendChild(
        makeLink(link.label, link.href)
      );
    });

    card.appendChild(actions);
    fragment.appendChild(card);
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
    const card = element("article", "preview-card");

    card.appendChild(
      element("div", "portfolio-label", project.label)
    );

    card.appendChild(
      element("h3", "stone-text", project.title)
    );

    card.appendChild(
      element("p", "stone-text", project.description)
    );

    const iframe = document.createElement("iframe");

    iframe.src = project.url;
    iframe.title = `${project.title} live preview`;
    iframe.loading = "lazy";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";

    card.appendChild(iframe);

    const actions = element("div", "portfolio-actions");

    const external = makeLink(
      `Open ${project.type}`,
      project.url
    );

    external.target = "_blank";
    external.rel = "noopener noreferrer";

    actions.appendChild(external);

    actions.appendChild(
      makeLink(
        project.moreLabel,
        project.more
      )
    );

    card.appendChild(actions);

    const details = element("details", "portfolio-details");

    details.appendChild(
      element("summary", "", "Project Description")
    );

    details.appendChild(
      element("p", "stone-text", project.details)
    );

    card.appendChild(details);
    fragment.appendChild(card);
  });

  container.replaceChildren(fragment);
}

/* =====================================================
   RENDER PRODUCT CARDS WITH PHOTOS
===================================================== */

function renderProducts() {
  const container = document.getElementById("productGrid");

  if (!container) return;

  const fragment = document.createDocumentFragment();

  products.forEach(product => {
    const card = element("article", "product-card");

    /*
    --------------------------------------------
    PRODUCT IMAGE
    --------------------------------------------
    */

    const photo = element("div", "product-photo");
    const image = document.createElement("img");

    image.alt = `${product.title} product preview`;
    image.loading = "lazy";
    image.decoding = "async";

    image.onerror = () => {
      photo.replaceChildren(
        element(
          "div",
          "product-photo-fallback",
          product.icon
        )
      );
    };

    image.src = product.image;

    photo.appendChild(image);
    card.appendChild(photo);

    /*
    --------------------------------------------
    PRODUCT INFORMATION
    --------------------------------------------
    */

    card.appendChild(
      element("h3", "", product.title)
    );

    card.appendChild(
      element("p", "", product.description)
    );

    card.appendChild(
      makeList(product.details)
    );

    card.appendChild(
      element(
        "span",
        "product-status",
        product.status
      )
    );

    /*
    --------------------------------------------
    PRODUCT LINKS
    --------------------------------------------
    */

    const actions = element("div", "product-actions");

    product.links.forEach(link => {
      actions.appendChild(
        makeLink(link.label, link.href)
      );
    });

    card.appendChild(actions);
    fragment.appendChild(card);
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
    const card = element("article", "opportunity-card");

    card.appendChild(
      element("div", "service-icon", opportunity.icon)
    );

    card.appendChild(
      element("h3", "", opportunity.title)
    );

    card.appendChild(
      element("p", "", opportunity.description)
    );

    card.appendChild(
      makeDetails(
        "Learn About This Opportunity",
        opportunity.details,
        opportunity.note
      )
    );

    card.appendChild(
      makeLink(
        opportunity.label,
        opportunity.href,
        "primary-action"
      )
    );

    fragment.appendChild(card);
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
    const column = element("div", "footer-column");

    column.appendChild(
      element("h4", "", group.title)
    );

    group.links.forEach(([label, href]) => {
      column.appendChild(
        makeLink(label, href, "")
      );
    });

    fragment.appendChild(column);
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
  renderProducts();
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
