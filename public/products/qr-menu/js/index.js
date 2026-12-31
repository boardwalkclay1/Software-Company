"use strict";

/*
=====================================================
GO TIME QR MENU
Public Landing Page Controller

Path:
products/qr-menu/js/index.js

Responsibilities:
- Go Time logo rendering
- Mobile navigation
- Screenshot / preview gallery
- FAQ interactions
- Footer year

Future modules can be imported here without
rewriting the landing page.

IMPORTANT:
Authentication, subscription verification,
and billing must be enforced server-side.
=====================================================
*/

const CONFIG = Object.freeze({
  productName: "Go Time QR Menu",

  /*
    REPLACE THIS WITH YOUR ACTUAL GO TIME LOGO PATH.

    The path is relative to the website root.
    Example:
    /assets/img/logos/go-time-logo.png
  */
  logoPath: "/assets/img/logos/go-time-logo.png",

  routes: Object.freeze({
    home: "./index.html",
    features: "./pages/features.html",
    howItWorks: "./pages/how-it-works.html",
    useCases: "./pages/use-cases.html",
    pricing: "./pages/pricing.html",
    signup: "./pages/signup.html",
    login: "./pages/login.html"
  })
});

/*
=====================================================
SCREENSHOT / PREVIEW DATA

Until real screenshots are available, the gallery
uses clearly labeled interface concept previews.

Later, replace the image paths with screenshots
from the actual dashboard and customer menu.
=====================================================
*/

const screenshots = [
  {
    id: "customer-menu",
    title: "Customer Digital Menu",
    description:
      "A mobile-friendly interface where customers browse products, categories, prices, and photos.",
    icon: "📱",
    image: "",
    link: "./pages/features.html#digital-menu"
  },
  {
    id: "dashboard",
    title: "Business Dashboard",
    description:
      "A central workspace designed for owners to manage their digital menu.",
    icon: "⚙️",
    image: "",
    link: "./pages/features.html#dashboard"
  },
  {
    id: "menu-editor",
    title: "Menu Item Editor",
    description:
      "A management interface for editing names, descriptions, prices, categories, and availability.",
    icon: "✏️",
    image: "",
    link: "./pages/features.html#menu-management"
  },
  {
    id: "qr-sharing",
    title: "QR Menu Sharing",
    description:
      "A planned QR sharing experience for tables, counters, signs, and printed materials.",
    icon: "▦",
    image: "",
    link: "./pages/features.html#qr-codes"
  }
];

/*
=====================================================
FAQ DATA
=====================================================
*/

const faqs = [
  {
    question: "What is Go Time QR Menu?",
    answer:
      "Go Time QR Menu is a digital menu product being developed for restaurants, cafes, food trucks, and other businesses. Its goal is to let owners manage their menus and share them through QR codes."
  },
  {
    question: "Do customers need to download an app?",
    answer:
      "The planned online version uses mobile-friendly web pages. Customers will be able to open a published menu through their phone browser without installing a separate app."
  },
  {
    question: "Can I update my menu after creating it?",
    answer:
      "Yes. The menu management experience is designed to support changes to products, descriptions, categories, prices, and availability."
  },
  {
    question: "Can I add my own business logo and photos?",
    answer:
      "Business branding and product images are part of the planned management experience. Hosted image uploads will be connected in a later development layer."
  },
  {
    question: "Can Go Time QR Menu work without internet?",
    answer:
      "The online version requires access to the hosted menu. A separate offline edition could be developed using a local Wi-Fi server, but that is not included in this landing-page foundation."
  },
  {
    question: "Can customers place orders and pay?",
    answer:
      "Ordering and online payments are planned extensions. They are not connected in the current prototype and should not be advertised as active features."
  },
  {
    question: "How will business accounts be protected?",
    answer:
      "The commercial version will require server-side authentication, business ownership checks, and subscription validation before protected management actions are allowed."
  }
];

/*
=====================================================
DOM HELPERS
=====================================================
*/

const $ = id => document.getElementById(id);

function createElement(tag, className = "", text = "") {
  const element = document.createElement(tag);

  if (className) {
    element.className = className;
  }

  if (text) {
    element.textContent = text;
  }

  return element;
}

/*
=====================================================
GO TIME LOGO
=====================================================
*/

function initializeBrandLogos() {
  const logos = document.querySelectorAll("[data-gt-logo]");

  logos.forEach(image => {
    const fallback = image.parentElement.querySelector(
      "[data-logo-fallback]"
    );

    if (!CONFIG.logoPath) {
      image.hidden = true;
      if (fallback) fallback.hidden = false;
      return;
    }

    image.onload = () => {
      image.hidden = false;
      if (fallback) fallback.hidden = true;
    };

    image.onerror = () => {
      image.hidden = true;
      if (fallback) fallback.hidden = false;
    };

    image.src = CONFIG.logoPath;
  });
}

/*
=====================================================
MOBILE NAVIGATION
=====================================================
*/

function initializeNavigation() {
  const toggle = $("mobileMenuButton");
  const navigation = $("mainNavigation");

  if (!toggle || !navigation) return;

  function closeMenu() {
    navigation.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Open navigation");
  }

  toggle.addEventListener("click", () => {
    const isOpen = navigation.classList.toggle("open");

    toggle.setAttribute("aria-expanded", String(isOpen));
    toggle.setAttribute(
      "aria-label",
      isOpen ? "Close navigation" : "Open navigation"
    );
  });

  navigation.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", closeMenu);
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeMenu();
    }
  });
}

/*
=====================================================
SCREENSHOT GALLERY
=====================================================
*/

function createScreenshotCard(item) {
  const card = createElement("article", "screenshot-card");

  const visual = createElement("div", "screenshot-visual");

  if (item.image) {
    const image = document.createElement("img");
    image.src = item.image;
    image.alt = item.title;
    image.loading = "lazy";

    image.onerror = () => {
      visual.replaceChildren();

      visual.appendChild(
        createElement("span", "screenshot-icon", item.icon)
      );

      visual.appendChild(
        createElement("small", "concept-label", "Interface Concept")
      );
    };

    visual.appendChild(image);
  } else {
    visual.appendChild(
      createElement("span", "screenshot-icon", item.icon)
    );

    visual.appendChild(
      createElement("small", "concept-label", "Interface Concept")
    );
  }

  const content = createElement("div", "screenshot-content");

  content.appendChild(createElement("h3", "", item.title));
  content.appendChild(createElement("p", "", item.description));

  const link = createElement(
    "a",
    "screenshot-link",
    "Explore Feature →"
  );

  link.href = item.link;

  content.appendChild(link);
  card.append(visual, content);

  return card;
}

function initializeScreenshotGallery() {
  const gallery = $("screenshotGallery");

  if (!gallery) return;

  const fragment = document.createDocumentFragment();

  screenshots.forEach(item => {
    fragment.appendChild(createScreenshotCard(item));
  });

  gallery.replaceChildren(fragment);
}

/*
=====================================================
FAQ ACCORDION
=====================================================
*/

function createFaqItem(item) {
  const details = createElement("details", "faq-item");
  const summary = createElement("summary", "faq-question");

  summary.textContent = item.question;

  const answer = createElement("div", "faq-answer");
  answer.appendChild(createElement("p", "", item.answer));

  details.append(summary, answer);

  return details;
}

function initializeFaqs() {
  const list = $("faqList");

  if (!list) return;

  const fragment = document.createDocumentFragment();

  faqs.forEach(item => {
    fragment.appendChild(createFaqItem(item));
  });

  list.replaceChildren(fragment);
}

/*
=====================================================
FOOTER
=====================================================
*/

function initializeFooter() {
  const year = $("currentYear");

  if (year) {
    year.textContent = String(new Date().getFullYear());
  }
}

/*
=====================================================
PUBLIC MODULE REGISTRY

Future landing page modules can register through
this interface.

Example:

GoTimeLanding.registerModule("analytics", {
  init(app) {
    // Initialize analytics integration.
  }
});

Modules should not be used to bypass server-side
authorization or subscription enforcement.
=====================================================
*/

const modules = new Map();

export const GoTimeLanding = Object.freeze({
  config: CONFIG,

  registerModule(name, module) {
    if (
      typeof name !== "string" ||
      !name.trim() ||
      modules.has(name)
    ) {
      throw new Error("Invalid or duplicate module name.");
    }

    if (!module || typeof module.init !== "function") {
      throw new Error("Module must provide an init() function.");
    }

    modules.set(name, module);
    module.init(this);
  },

  getModule(name) {
    return modules.get(name) || null;
  },

  getRoutes() {
    return { ...CONFIG.routes };
  }
});

/*
=====================================================
INITIALIZATION
=====================================================
*/

function initialize() {
  initializeBrandLogos();
  initializeNavigation();
  initializeScreenshotGallery();
  initializeFaqs();
  initializeFooter();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initialize, {
    once: true
  });
} else {
  initialize();
}
