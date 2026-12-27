"use strict";

/*
  GO TIME QR MENU
  Version: 0.1 - Local Prototype

  Future modules:
    ./modules/api.js
    ./modules/auth.js
    ./modules/subscriptions.js
    ./modules/orders.js
    ./modules/qr.js
    ./modules/uploads.js

  IMPORTANT:
  This browser code does not enforce licenses or authentication.
  Future protected operations must be checked by the server.
*/

const STORAGE_KEY = "gotime_qr_menu_demo_v1";

const demoData = {
  business: {
    name: "Go Time Demo Cafe",
    description: "Fresh food, great drinks, and a better way to order.",
    hours: "Monday–Saturday, 9 AM–7 PM",
    phone: "",
    currency: "USD"
  },
  items: [
    {
      id: "demo-1",
      name: "House Burger",
      description: "Grilled burger with lettuce, tomato, and house sauce.",
      category: "Food",
      price: 12.99,
      image: "",
      available: true
    },
    {
      id: "demo-2",
      name: "Fresh Lemonade",
      description: "Refreshing homemade-style lemonade.",
      category: "Drinks",
      price: 3.99,
      image: "",
      available: true
    },
    {
      id: "demo-3",
      name: "Chocolate Cake",
      description: "Rich chocolate cake served by the slice.",
      category: "Desserts",
      price: 5.50,
      image: "",
      available: true
    }
  ]
};

const clone = value => JSON.parse(JSON.stringify(value));

function validImageUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function normalizeData(raw) {
  if (!raw || typeof raw !== "object" ||
      !raw.business || !Array.isArray(raw.items)) {
    throw new Error("Invalid Go Time menu file.");
  }

  if (raw.items.length > 500) {
    throw new Error("Maximum 500 menu items per import.");
  }

  const business = raw.business;
  const currency = ["USD", "EUR", "GBP"].includes(business.currency)
    ? business.currency : "USD";

  const ids = new Set();

  const items = raw.items.map(item => {
    if (!item || typeof item !== "object") {
      throw new Error("Invalid menu item.");
    }

    const id = String(item.id || "");
    const name = String(item.name || "").trim();
    const category = String(item.category || "").trim();
    const price = Number(item.price);

    if (!id || id.length > 100 || ids.has(id) ||
        !name || name.length > 100 ||
        !category || category.length > 60 ||
        !Number.isFinite(price) || price < 0 || price > 99999) {
      throw new Error("Invalid or duplicate menu item.");
    }

    ids.add(id);

    return {
      id,
      name,
      description: String(item.description || "").slice(0,400),
      category,
      price: Math.round(price * 100) / 100,
      image: validImageUrl(item.image),
      available: item.available === true
    };
  });

  return {
    business: {
      name: String(business.name || "My Business").slice(0,80),
      description: String(business.description || "").slice(0,300),
      hours: String(business.hours || "").slice(0,120),
      phone: String(business.phone || "").slice(0,30),
      currency
    },
    items
  };
}

function loadData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? normalizeData(JSON.parse(saved)) : clone(demoData);
  } catch (error) {
    console.warn("Using demo data:", error);
    return clone(demoData);
  }
}

const state = {
  data: loadData(),
  cart: new Map(),
  category: "All",
  search: "",
  view: "menu"
};

const extensions = new Map();

export const GoTimeQRMenu = {
  getData() {
    return clone(state.data);
  },

  getCart() {
    return [...state.cart.entries()].map(([id, quantity]) => ({
      id,
      quantity
    }));
  },

  registerModule(name, module) {
    if (!name || extensions.has(name)) {
      throw new Error("Module name is missing or already registered.");
    }
    extensions.set(name, module);
    if (typeof module.init === "function") {
      module.init(this);
    }
  },

  getModule(name) {
    return extensions.get(name);
  },

  refresh() {
    renderAll();
  }
};

function $(id) {
  return document.getElementById(id);
}

function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function button(label, className, action) {
  const node = el("button", className, label);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function money(amount) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: state.data.business.currency
  }).format(amount);
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data));
    return true;
  } catch {
    showNotice("Browser storage is unavailable. Changes may not persist.");
    return false;
  }
}

function showNotice(message) {
  const notice = $("notice");
  notice.textContent = message;
  notice.hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setView(view) {
  if (!["menu", "cart", "admin"].includes(view)) return;

  state.view = view;

  for (const name of ["menu", "cart", "admin"]) {
    $(`${name}View`).hidden = name !== view;
  }

  document.querySelectorAll("[data-view]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.view === view);
  });

  if (view === "cart") renderCart();
  if (view === "admin") renderAdmin();

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderBusiness() {
  const business = state.data.business;

  $("businessName").textContent = business.name;
  $("businessDescription").textContent = business.description;
  $("businessHours").textContent = business.hours || "Hours not set";
  $("businessPhone").textContent = business.phone;

  $("editBusinessName").value = business.name;
  $("editDescription").value = business.description;
  $("editHours").value = business.hours;
  $("editPhone").value = business.phone;
  $("editCurrency").value = business.currency;
}

function renderCategories() {
  const categories = [
    "All",
    ...new Set(
      state.data.items
        .filter(item => item.available)
        .map(item => item.category)
    )
  ];

  const container = $("categoryFilters");
  container.replaceChildren();

  if (!categories.includes(state.category)) {
    state.category = "All";
  }

  categories.forEach(category => {
    const control = button(category, "filter", () => {
      state.category = category;
      renderCategories();
      renderMenu();
    });

    control.classList.toggle("active", state.category === category);
    container.appendChild(control);
  });
}

function renderMenu() {
  const grid = $("menuGrid");
  grid.replaceChildren();

  const search = state.search.toLowerCase();

  const items = state.data.items.filter(item => {
    if (!item.available) return false;

    const matchesCategory =
      state.category === "All" || item.category === state.category;

    const matchesSearch =
      `${item.name} ${item.description} ${item.category}`
        .toLowerCase()
        .includes(search);

    return matchesCategory && matchesSearch;
  });

  if (!items.length) {
    grid.appendChild(el("div", "empty", "No matching menu items."));
    return;
  }

  items.forEach(item => {
    const card = el("article", "menu-card");
    const imageArea = el("div", "menu-image");

    if (item.image) {
      const image = document.createElement("img");
      image.src = item.image;
      image.alt = item.name;
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      image.onerror = () => {
        imageArea.replaceChildren(el("span", "", "🍽️"));
      };
      imageArea.appendChild(image);
    } else {
      imageArea.appendChild(el("span", "", "🍽️"));
    }

    const content = el("div", "menu-content");
    content.appendChild(el("span", "category-label", item.category));
    content.appendChild(el("h3", "", item.name));
    content.appendChild(el("p", "", item.description));

    const bottom = el("div", "menu-bottom");
    bottom.appendChild(el("span", "price", money(item.price)));
    bottom.appendChild(button("Add +", "btn primary", () => addToCart(item.id)));

    content.appendChild(bottom);
    card.append(imageArea, content);
    grid.appendChild(card);
  });
}

function addToCart(id) {
  const item = state.data.items.find(i => i.id === id && i.available);
  if (!item) return;

  const current = state.cart.get(id) || 0;
  if (current >= 99) return;

  state.cart.set(id, current + 1);
  updateCartCount();
}

function updateCartCount() {
  const count = [...state.cart.values()].reduce((a,b) => a+b, 0);
  $("cartCount").textContent = count;
}

function cartEntries() {
  return [...state.cart.entries()]
    .map(([id, quantity]) => ({
      item: state.data.items.find(i => i.id === id && i.available),
      quantity
    }))
    .filter(entry => entry.item);
}

function renderCart() {
  const container = $("cartItems");
  container.replaceChildren();

  const entries = cartEntries();
  let total = 0;

  if (!entries.length) {
    container.appendChild(el("div", "empty", "Your cart is empty."));
  }

  entries.forEach(({item, quantity}) => {
    total += item.price * quantity;

    const row = el("div", "cart-item");
    const details = el("div");
    details.appendChild(el("strong", "", item.name));
    details.appendChild(el("p", "", `${money(item.price)} each`));

    const actions = el("div", "item-actions");
    actions.appendChild(button("−", "btn secondary", () => {
      if (quantity <= 1) state.cart.delete(item.id);
      else state.cart.set(item.id, quantity - 1);
      updateCartCount();
      renderCart();
    }));

    actions.appendChild(el("strong", "", String(quantity)));

    actions.appendChild(button("+", "btn secondary", () => {
      if (quantity < 99) state.cart.set(item.id, quantity + 1);
      updateCartCount();
      renderCart();
    }));

    row.append(details, actions);
    container.appendChild(row);
  });

  $("cartTotal").textContent = money(total);
  $("requestOrder").disabled = !entries.length;
  $("orderSummary").hidden = true;
}

function prepareOrderSummary() {
  const entries = cartEntries();
  if (!entries.length) return;

  const lines = [
    state.data.business.name,
    "ORDER SUMMARY (NOT SUBMITTED)",
    "",
    ...entries.map(({item, quantity}) =>
      `${quantity} x ${item.name} = ${money(item.price * quantity)}`
    ),
    "",
    `Estimated subtotal: ${money(entries.reduce(
      (sum, entry) => sum + entry.item.price * entry.quantity, 0
    ))}`,
    "",
    "Please confirm availability, taxes, fees and payment with the business."
  ];

  $("orderText").value = lines.join("\n");
  $("orderSummary").hidden = false;
}

function renderAdmin() {
  const container = $("adminItems");
  container.replaceChildren();

  $("itemCount").textContent = `${state.data.items.length} items`;

  state.data.items.forEach(item => {
    const row = el("div", "admin-item");
    const details = el("div");

    details.appendChild(el("strong", "", item.name));
    details.appendChild(el(
      "p", "",
      `${item.category} • ${money(item.price)} • ${
        item.available ? "Available" : "Unavailable"
      }`
    ));

    const actions = el("div", "item-actions");

    actions.appendChild(button("Edit", "btn secondary", () => editItem(item.id)));

    actions.appendChild(button(
      item.available ? "Hide" : "Show",
      "btn secondary",
      () => {
        item.available = !item.available;
        saveData();
        renderAll();
      }
    ));

    actions.appendChild(button("Delete", "btn danger", () => {
      if (!confirm(`Delete "${item.name}"?`)) return;
      state.data.items = state.data.items.filter(i => i.id !== item.id);
      state.cart.delete(item.id);
      saveData();
      renderAll();
    }));

    row.append(details, actions);
    container.appendChild(row);
  });
}

function resetItemForm() {
  $("itemForm").reset();
  $("itemId").value = "";
  $("itemAvailable").checked = true;
  $("itemFormTitle").textContent = "Add Menu Item";
}

function editItem(id) {
  const item = state.data.items.find(i => i.id === id);
  if (!item) return;

  $("itemId").value = item.id;
  $("itemName").value = item.name;
  $("itemDescription").value = item.description;
  $("itemCategory").value = item.category;
  $("itemPrice").value = item.price;
  $("itemImage").value = item.image;
  $("itemAvailable").checked = item.available;
  $("itemFormTitle").textContent = "Edit Menu Item";
  $("itemForm").scrollIntoView({ behavior: "smooth" });
}

function saveItem(event) {
  event.preventDefault();

  const id = $("itemId").value;
  const name = $("itemName").value.trim();
  const category = $("itemCategory").value.trim();
  const price = Number($("itemPrice").value);
  const imageInput = $("itemImage").value.trim();

  if (!name || !category || !Number.isFinite(price) ||
      price < 0 || price > 99999) {
    showNotice("Enter a valid name, category and price.");
    return;
  }

  if (imageInput && !validImageUrl(imageInput)) {
    showNotice("Image URLs must use HTTPS.");
    return;
  }

  if (!id && state.data.items.length >= 500) {
    showNotice("The demo supports up to 500 items.");
    return;
  }

  const item = {
    id: id || crypto.randomUUID(),
    name: name.slice(0,100),
    description: $("itemDescription").value.slice(0,400),
    category: category.slice(0,60),
    price: Math.round(price * 100) / 100,
    image: validImageUrl(imageInput),
    available: $("itemAvailable").checked
  };

  const index = state.data.items.findIndex(i => i.id === id);

  if (index >= 0) state.data.items[index] = item;
  else state.data.items.push(item);

  saveData();
  resetItemForm();
  renderAll();
}

function renderAll() {
  renderBusiness();
  renderCategories();
  renderMenu();
  renderCart();
  renderAdmin();
  updateCartCount();
}

function downloadJson() {
  const blob = new Blob(
    [JSON.stringify(state.data, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "gotime-qr-menu.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importJson(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    if (file.size > 1024 * 1024) {
      throw new Error("JSON file must be smaller than 1 MB.");
    }

    const imported = JSON.parse(await file.text());
    const validated = normalizeData(imported);

    if (!confirm("Replace your current local menu with this file?")) return;

    state.data = validated;
    state.cart.clear();
    state.category = "All";

    saveData();
    resetItemForm();
    renderAll();
    showNotice("Menu imported successfully.");
  } catch (error) {
    showNotice(`Import failed: ${error.message}`);
  } finally {
    event.target.value = "";
  }
}

function init() {
  document.querySelectorAll("[data-view]").forEach(btn => {
    btn.addEventListener("click", () => setView(btn.dataset.view));
  });

  $("openCart").addEventListener("click", () => setView("cart"));

  $("menuSearch").addEventListener("input", event => {
    state.search = event.target.value.trim();
    renderMenu();
  });

  $("businessForm").addEventListener("submit", event => {
    event.preventDefault();

    state.data.business = {
      name: $("editBusinessName").value.trim().slice(0,80) || "My Business",
      description: $("editDescription").value.trim().slice(0,300),
      hours: $("editHours").value.trim().slice(0,120),
      phone: $("editPhone").value.trim().slice(0,30),
      currency: $("editCurrency").value
    };

    saveData();
    renderAll();
    showNotice("Business details saved locally.");
  });

  $("itemForm").addEventListener("submit", saveItem);
  $("cancelEdit").addEventListener("click", resetItemForm);

  $("clearCart").addEventListener("click", () => {
    state.cart.clear();
    renderCart();
    updateCartCount();
  });

  $("requestOrder").addEventListener("click", prepareOrderSummary);

  $("copyOrder").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("orderText").value);
      showNotice("Order summary copied.");
    } catch {
      $("orderText").select();
      showNotice("Select and copy the order summary manually.");
    }
  });

  $("exportJson").addEventListener("click", downloadJson);
  $("importJson").addEventListener("change", importJson);

  $("resetDemo").addEventListener("click", () => {
    if (!confirm("Reset all local menu changes?")) return;

    state.data = clone(demoData);
    state.cart.clear();
    state.category = "All";
    state.search = "";
    $("menuSearch").value = "";

    saveData();
    resetItemForm();
    renderAll();
  });

  renderAll();
}

init();
