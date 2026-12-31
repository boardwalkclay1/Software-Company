"use strict";

/*
====================================================
GO TIME QR MENU - INTERACTIVE DEMO
Path: products/qr-menu/js/demo.js

This is an isolated demo.
It does NOT connect to:
- Real business accounts
- Subscription records
- Customer databases
- Payments
- Live orders

Future commercial modules will be separate.
====================================================
*/

const STORAGE_KEY = "gotime_qr_demo_v1";

const demoDefaults = {
  business: {
    name: "Go Time Sample Cafe",
    description: "Fresh food, delicious drinks, and daily favorites.",
    hours: "Mon–Sat, 9 AM–7 PM",
    phone: "(555) 010-2026",
    currency: "USD"
  },
  products: [
    {
      id: "item-1",
      name: "House Burger",
      description: "Grilled burger with lettuce, tomato, and house sauce.",
      category: "Food",
      price: 12.99,
      image: "",
      emoji: "🍔",
      available: true
    },
    {
      id: "item-2",
      name: "Fresh Lemonade",
      description: "Refreshing lemonade served cold.",
      category: "Drinks",
      price: 3.99,
      image: "",
      emoji: "🥤",
      available: true
    },
    {
      id: "item-3",
      name: "Chocolate Cake",
      description: "Rich chocolate cake by the slice.",
      category: "Desserts",
      price: 5.50,
      image: "",
      emoji: "🍰",
      available: true
    },
    {
      id: "item-4",
      name: "Garden Salad",
      description: "Mixed greens with seasonal vegetables.",
      category: "Food",
      price: 8.99,
      image: "",
      emoji: "🥗",
      available: true
    },
    {
      id: "item-5",
      name: "Iced Coffee",
      description: "Fresh coffee poured over ice.",
      category: "Drinks",
      price: 4.25,
      image: "",
      emoji: "☕",
      available: true
    },
    {
      id: "item-6",
      name: "Blueberry Muffin",
      description: "Soft muffin filled with blueberries.",
      category: "Bakery",
      price: 3.75,
      image: "",
      emoji: "🧁",
      available: false
    }
  ]
};

const clone = value => JSON.parse(JSON.stringify(value));
const $ = id => document.getElementById(id);

function validImage(value) {
  if (!value) return "";

  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function normalizeSaved(raw) {
  if (!raw || !raw.business || !Array.isArray(raw.products)) {
    throw new Error("Invalid demo data");
  }

  if (raw.products.length > 100) {
    throw new Error("Too many products");
  }

  const business = raw.business;
  const currency = ["USD", "EUR", "GBP"].includes(business.currency)
    ? business.currency : "USD";

  const ids = new Set();

  const products = raw.products.map(product => {
    const id = String(product.id || "");
    const name = String(product.name || "").trim();
    const category = String(product.category || "").trim();
    const price = Number(product.price);

    if (!id || ids.has(id) || !name || !category ||
        name.length > 100 || category.length > 50 ||
        !Number.isFinite(price) || price < 0 || price > 99999) {
      throw new Error("Invalid product");
    }

    ids.add(id);

    return {
      id,
      name,
      description: String(product.description || "").slice(0,300),
      category,
      price: Math.round(price * 100) / 100,
      image: validImage(product.image),
      emoji: String(product.emoji || "🍽️").slice(0,8),
      available: product.available === true
    };
  });

  return {
    business: {
      name: String(business.name || "Sample Business").slice(0,80),
      description: String(business.description || "").slice(0,250),
      hours: String(business.hours || "").slice(0,100),
      phone: String(business.phone || "").slice(0,30),
      currency
    },
    products
  };
}

function loadDemo() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? normalizeSaved(JSON.parse(saved)) : clone(demoDefaults);
  } catch {
    return clone(demoDefaults);
  }
}

const state = {
  data: loadDemo(),
  cart: new Map(),
  category: "All",
  search: "",
  view: "customer"
};

function saveDemo() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data));
  } catch {
    notify("Browser storage is unavailable. Changes may not persist.");
  }
}

function money(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: state.data.business.currency
  }).format(value);
}

function node(tag, className = "", text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function actionButton(text, className, callback) {
  const button = node("button", className, text);
  button.type = "button";
  button.addEventListener("click", callback);
  return button;
}

function notify(message) {
  $("demoNotice").textContent = message;
  $("demoNotice").hidden = false;
}

function setView(view) {
  state.view = view;

  $("customerView").hidden = view !== "customer";
  $("ownerView").hidden = view !== "owner";

  $("showCustomer").classList.toggle("active", view === "customer");
  $("showOwner").classList.toggle("active", view === "owner");

  $("showCustomer").setAttribute(
    "aria-pressed", String(view === "customer")
  );
  $("showOwner").setAttribute(
    "aria-pressed", String(view === "owner")
  );

  renderAll();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderBusiness() {
  const business = state.data.business;

  $("customerBusinessName").textContent = business.name;
  $("customerBusinessDescription").textContent = business.description;
  $("customerHours").textContent = business.hours;
  $("customerPhone").textContent = business.phone;

  $("businessName").value = business.name;
  $("businessDescription").value = business.description;
  $("businessHours").value = business.hours;
  $("businessPhone").value = business.phone;
  $("businessCurrency").value = business.currency;
}

function renderCategories() {
  const container = $("categoryFilters");
  container.replaceChildren();

  const categories = [
    "All",
    ...new Set(
      state.data.products
        .filter(product => product.available)
        .map(product => product.category)
    )
  ];

  if (!categories.includes(state.category)) {
    state.category = "All";
  }

  categories.forEach(category => {
    const button = actionButton(category, "category-btn", () => {
      state.category = category;
      renderCategories();
      renderCustomerMenu();
    });

    button.classList.toggle("active", state.category === category);
    container.appendChild(button);
  });
}

function renderCustomerMenu() {
  const container = $("customerMenu");
  container.replaceChildren();

  const query = state.search.toLowerCase();

  const products = state.data.products.filter(product => {
    return product.available &&
      (state.category === "All" ||
       product.category === state.category) &&
      `${product.name} ${product.description} ${product.category}`
        .toLowerCase()
        .includes(query);
  });

  if (!products.length) {
    container.appendChild(
      node("div", "empty", "No matching products are available.")
    );
    return;
  }

  products.forEach(product => {
    const card = node("article", "menu-card");
    const visual = node("div", "menu-card-image");

    if (product.image) {
      const image = document.createElement("img");
      image.src = product.image;
      image.alt = product.name;
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";

      image.onerror = () => {
        visual.replaceChildren(
          node("span", "", product.emoji)
        );
      };

      visual.appendChild(image);
    } else {
      visual.appendChild(node("span", "", product.emoji));
    }

    const body = node("div", "menu-card-body");
    body.appendChild(node("span", "menu-category", product.category));
    body.appendChild(node("h3", "", product.name));
    body.appendChild(node("p", "", product.description));

    const bottom = node("div", "menu-card-bottom");
    bottom.appendChild(node("span", "menu-price", money(product.price)));

    bottom.appendChild(
      actionButton("Add +", "menu-add", () => addToCart(product.id))
    );

    body.appendChild(bottom);
    card.append(visual, body);
    container.appendChild(card);
  });
}

function addToCart(id) {
  const product = state.data.products.find(
    item => item.id === id && item.available
  );

  if (!product) return;

  const quantity = state.cart.get(id) || 0;
  if (quantity >= 99) return;

  state.cart.set(id, quantity + 1);
  renderStats();
  notify(`${product.name} added to the sample cart.`);
}

function cartEntries() {
  return [...state.cart.entries()]
    .map(([id, quantity]) => ({
      product: state.data.products.find(
        item => item.id === id && item.available
      ),
      quantity
    }))
    .filter(entry => entry.product);
}

function renderCart() {
  const container = $("cartItems");
  container.replaceChildren();

  const entries = cartEntries();
  let total = 0;

  if (!entries.length) {
    container.appendChild(node("p", "empty", "Your cart is empty."));
  }

  entries.forEach(({product, quantity}) => {
    total += product.price * quantity;

    const row = node("div", "cart-row");
    const details = node("div");

    details.appendChild(node("strong", "", product.name));
    details.appendChild(node("p", "", money(product.price)));

    const controls = node("div", "quantity-controls");

    controls.appendChild(actionButton("−", "small-btn", () => {
      if (quantity <= 1) state.cart.delete(product.id);
      else state.cart.set(product.id, quantity - 1);
      renderCart();
      renderStats();
    }));

    controls.appendChild(node("strong", "", String(quantity)));

    controls.appendChild(actionButton("+", "small-btn", () => {
      if (quantity < 99) state.cart.set(product.id, quantity + 1);
      renderCart();
      renderStats();
    }));

    row.append(details, controls);
    container.appendChild(row);
  });

  $("cartTotal").textContent = money(total);
  $("prepareSummary").disabled = entries.length === 0;
  $("summaryPanel").hidden = true;
}

function renderStats() {
  const products = state.data.products;
  const available = products.filter(item => item.available);

  $("statItems").textContent = products.length;
  $("statAvailable").textContent = available.length;
  $("statCategories").textContent =
    new Set(products.map(item => item.category)).size;

  const cartCount = [...state.cart.values()]
    .reduce((sum, quantity) => sum + quantity, 0);

  $("statCart").textContent = cartCount;
  $("cartCount").textContent = cartCount;
}

function renderOwnerProducts() {
  const container = $("ownerProductList");
  container.replaceChildren();

  state.data.products.forEach(product => {
    const row = node("div", "owner-product");
    const details = node("div");

    details.appendChild(node("strong", "", product.name));
    details.appendChild(node(
      "p", "",
      `${product.category} | ${money(product.price)} | ${
        product.available ? "Available" : "Hidden"
      }`
    ));

    const actions = node("div", "owner-actions");

    actions.appendChild(actionButton("Edit", "small-btn", () => {
      editProduct(product.id);
    }));

    actions.appendChild(actionButton(
      product.available ? "Hide" : "Show",
      "small-btn",
      () => {
        product.available = !product.available;
        saveDemo();
        renderAll();
      }
    ));

    actions.appendChild(actionButton("Delete", "small-btn danger", () => {
      if (!confirm(`Delete "${product.name}" from the demo?`)) return;

      state.data.products = state.data.products.filter(
        item => item.id !== product.id
      );

      state.cart.delete(product.id);
      saveDemo();
      renderAll();
    }));

    row.append(details, actions);
    container.appendChild(row);
  });
}

function editProduct(id) {
  const product = state.data.products.find(item => item.id === id);
  if (!product) return;

  $("productId").value = product.id;
  $("productName").value = product.name;
  $("productDescription").value = product.description;
  $("productCategory").value = product.category;
  $("productPrice").value = product.price;
  $("productImage").value = product.image;
  $("productAvailable").checked = product.available;

  $("productFormHeading").textContent = "Edit Menu Product";
  $("productForm").scrollIntoView({ behavior: "smooth" });
}

function resetProductForm() {
  $("productForm").reset();
  $("productId").value = "";
  $("productAvailable").checked = true;
  $("productFormHeading").textContent = "Add Menu Product";
}

function saveProduct(event) {
  event.preventDefault();

  const id = $("productId").value;
  const name = $("productName").value.trim();
  const category = $("productCategory").value.trim();
  const price = Number($("productPrice").value);
  const rawImage = $("productImage").value.trim();

  if (!name || !category || !Number.isFinite(price) ||
      price < 0 || price > 99999) {
    notify("Enter a valid product name, category, and price.");
    return;
  }

  if (rawImage && !validImage(rawImage)) {
    notify("Photo URLs must use HTTPS.");
    return;
  }

  if (!id && state.data.products.length >= 100) {
    notify("This demo supports up to 100 products.");
    return;
  }

  const existing = state.data.products.find(
    item => item.id === id
  );

  const product = {
    id: id || crypto.randomUUID(),
    name: name.slice(0,100),
    description: $("productDescription").value.slice(0,300),
    category: category.slice(0,50),
    price: Math.round(price * 100) / 100,
    image: validImage(rawImage),
    emoji: existing?.emoji || "🍽️",
    available: $("productAvailable").checked
  };

  const index = state.data.products.findIndex(
    item => item.id === id
  );

  if (index >= 0) {
    state.data.products[index] = product;
  } else {
    state.data.products.push(product);
  }

  saveDemo();
  resetProductForm();
  renderAll();
  notify("Sample product saved. Switch to Customer Experience to see it.");
}

function saveBusiness(event) {
  event.preventDefault();

  state.data.business = {
    name: $("businessName").value.trim().slice(0,80) || "Sample Business",
    description: $("businessDescription").value.trim().slice(0,250),
    hours: $("businessHours").value.trim().slice(0,100),
    phone: $("businessPhone").value.trim().slice(0,30),
    currency: $("businessCurrency").value
  };

  saveDemo();
  renderAll();
  notify("Sample business profile updated.");
}

function prepareSummary() {
  const entries = cartEntries();
  if (!entries.length) return;

  const subtotal = entries.reduce(
    (sum, entry) =>
      sum + entry.product.price * entry.quantity,
    0
  );

  const lines = [
    state.data.business.name,
    "SAMPLE ORDER - NOT SUBMITTED",
    "",
    ...entries.map(({product, quantity}) =>
      `${quantity} x ${product.name} = ${money(product.price * quantity)}`
    ),
    "",
    `Estimated subtotal: ${money(subtotal)}`,
    "",
    "Demo only. No order or payment was processed."
  ];

  $("orderSummary").value = lines.join("\n");
  $("summaryPanel").hidden = false;
}

function renderAll() {
  renderBusiness();
  renderCategories();
  renderCustomerMenu();
  renderOwnerProducts();
  renderStats();
  renderCart();
}

function initializeLogo() {
  // Replace with the actual shared Go Time logo URL.
  const logoPath = "/assets/img/logos/go-time-logo.png";

  document.querySelectorAll("[data-gt-logo]").forEach(image => {
    const fallback = image.parentElement.querySelector(
      "[data-logo-fallback]"
    );

    image.onload = () => {
      image.hidden = false;
      if (fallback) fallback.hidden = true;
    };

    image.onerror = () => {
      image.hidden = true;
      if (fallback) fallback.hidden = false;
    };

    image.src = logoPath;
  });
}

function initialize() {
  initializeLogo();

  $("showCustomer").addEventListener("click", () => setView("customer"));
  $("showOwner").addEventListener("click", () => setView("owner"));
  $("previewChanges").addEventListener("click", () => setView("customer"));

  $("menuSearch").addEventListener("input", event => {
    state.search = event.target.value.trim();
    renderCustomerMenu();
  });

  $("businessForm").addEventListener("submit", saveBusiness);
  $("productForm").addEventListener("submit", saveProduct);
  $("cancelProductEdit").addEventListener("click", resetProductForm);

  $("viewCart").addEventListener("click", () => {
    renderCart();
    $("cartDialog").showModal();
  });

  $("closeCart").addEventListener("click", () => {
    $("cartDialog").close();
  });

  $("clearCart").addEventListener("click", () => {
    state.cart.clear();
    renderCart();
    renderStats();
  });

  $("prepareSummary").addEventListener("click", prepareSummary);

  $("copySummary").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("orderSummary").value);
      notify("Sample order summary copied.");
    } catch {
      $("orderSummary").select();
      notify("Select and copy the sample summary manually.");
    }
  });

  $("resetDemo").addEventListener("click", () => {
    if (!confirm("Reset the entire demo to its original sample data?")) return;

    state.data = clone(demoDefaults);
    state.cart.clear();
    state.category = "All";
    state.search = "";

    $("menuSearch").value = "";
    resetProductForm();
    saveDemo();
    renderAll();
    setView("customer");
    notify("Demo reset to its original sample data.");
  });

  renderAll();
}

initialize();
