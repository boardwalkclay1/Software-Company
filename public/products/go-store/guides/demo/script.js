"use strict";

/*
====================================================
GO TIME POCKET STORE
INTERACTIVE CUSTOMER + ADMIN DEMO

Path:
public/products/go-store/guides/js/script.js

Local demonstration only.

Features:
- 10 product slots
- Product editing
- Store branding
- Logo and background previews
- QR uploads
- Three display modes
- Simulated Go-Zone settings
- Simulated customer orders
- Order status management
- Local browser persistence
- Reset demo

No real payments, Wi-Fi changes or device
communication occur in this file.
====================================================
*/

const STORAGE_KEY = "gotime_pocket_store_demo_v3";

const MAX_PRODUCTS = 10;
const MAX_ORDERS = 30;
const MAX_IMAGE_BYTES = 350000;

const $ = id => document.getElementById(id);

const defaultProducts = [
  {
    name: "Pocket Store Hat",
    price: 25,
    description: "Go Time branded hat.",
    visible: true
  },
  {
    name: "Pocket Store Shirt",
    price: 30,
    description: "Comfortable Go Time apparel.",
    visible: true
  },
  {
    name: "Go Time Sticker Pack",
    price: 8,
    description: "A collection of Go Time stickers.",
    visible: true
  }
];

function emptyProduct() {
  return {
    name: "",
    price: 0,
    description: "",
    visible: true
  };
}

function defaults() {
  return {
    storeName: "My Pocket Store",
    displayMode: "both",
    productCount: 3,
    products: [
      ...defaultProducts,
      ...Array.from(
        { length: MAX_PRODUCTS - defaultProducts.length },
        emptyProduct
      )
    ],
    logo: "",
    background: "",
    advertisingTitle: "Explore My Go-Zone",
    advertisingImage: "",
    paymentImage: "",
    wifiName: "POCKET-STORE",
    wifiPassword: "",
    wifiProtected: false,
    nextOrder: 100,
    orders: []
  };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function validImage(value) {
  return typeof value === "string" &&
    value.startsWith("data:image/") &&
    value.length < 500000;
}

function normalize(raw) {
  if (!raw || typeof raw !== "object") {
    return defaults();
  }

  const base = defaults();

  base.storeName = String(
    raw.storeName || base.storeName
  ).slice(0, 50);

  base.displayMode =
    ["store", "qr", "both"].includes(raw.displayMode)
      ? raw.displayMode
      : "both";

  base.productCount = Math.min(
    MAX_PRODUCTS,
    Math.max(1, Number(raw.productCount) || 3)
  );

  if (Array.isArray(raw.products)) {
    base.products = Array.from(
      { length: MAX_PRODUCTS },
      (_, index) => {
        const item = raw.products[index] || emptyProduct();

        const price = Number(item.price);

        return {
          name: String(item.name || "").slice(0, 48),
          price:
            Number.isFinite(price) && price >= 0
              ? Math.min(price, 99999)
              : 0,
          description: String(
            item.description || ""
          ).slice(0, 160),
          visible: item.visible !== false
        };
      }
    );
  }

  for (const key of [
    "logo",
    "background",
    "advertisingImage",
    "paymentImage"
  ]) {
    base[key] = validImage(raw[key]) ? raw[key] : "";
  }

  base.advertisingTitle = String(
    raw.advertisingTitle || base.advertisingTitle
  ).slice(0, 64);

  base.wifiName = String(
    raw.wifiName || base.wifiName
  ).slice(0, 32);

  base.wifiPassword = String(
    raw.wifiPassword || ""
  ).slice(0, 63);

  base.wifiProtected = raw.wifiProtected === true;

  base.nextOrder = Math.max(
    100,
    Number(raw.nextOrder) || 100
  );

  if (Array.isArray(raw.orders)) {
    base.orders = raw.orders.slice(-MAX_ORDERS)
      .filter(order =>
        order &&
        Number.isFinite(Number(order.id))
      )
      .map(order => ({
        id: Number(order.id),
        nickname: String(order.nickname || "").slice(0, 32),
        product: String(order.product || "").slice(0, 48),
        quantity: Math.max(1, Number(order.quantity) || 1),
        total: Math.max(0, Number(order.total) || 0),
        status: ["reported", "verified", "fulfilled"]
          .includes(order.status)
            ? order.status
            : "reported"
      }));
  }

  return base;
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? normalize(JSON.parse(saved)) : defaults();
  } catch {
    return defaults();
  }
}

let state = loadState();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    notify(
      "Browser storage is full or unavailable. " +
      "Some changes may not persist."
    );
    return false;
  }
}

function notify(message) {
  $("demoMessage").textContent = message;
  $("demoMessage").hidden = false;
}

function money(amount) {
  return "$" + Number(amount).toFixed(2);
}

function node(tag, className = "", text = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

function imageElement(data, alt) {
  const image = document.createElement("img");
  image.src = data;
  image.alt = alt;
  return image;
}

/* =====================================================
   VIEW SWITCHING
===================================================== */

function switchView(view) {
  const customer = view === "customer";

  $("customerView").hidden = !customer;
  $("adminView").hidden = customer;

  $("customerTab").classList.toggle("active", customer);
  $("adminTab").classList.toggle("active", !customer);

  $("customerTab").setAttribute(
    "aria-pressed", String(customer)
  );

  $("adminTab").setAttribute(
    "aria-pressed", String(!customer)
  );

  renderAll();

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

/* =====================================================
   CUSTOMER STOREFRONT
===================================================== */

function activeProducts() {
  return state.products
    .slice(0, state.productCount)
    .map((product, index) => ({ ...product, index }))
    .filter(product =>
      product.visible &&
      product.name.trim() &&
      product.price > 0
    );
}

function renderCustomer() {
  $("customerStoreName").textContent = state.storeName;
  $("phoneNetwork").textContent = state.wifiName;

  const logo = $("customerLogo");
  logo.replaceChildren();

  if (state.logo) {
    logo.appendChild(imageElement(state.logo, "Store logo"));
  }

  const phone = $("phoneContent");

  phone.classList.toggle(
    "has-background",
    Boolean(state.background)
  );

  phone.style.backgroundImage = state.background
    ? `linear-gradient(
        rgba(255,248,223,.6),
        rgba(255,248,223,.6)
      ), url("${state.background}")`
    : "";

  const showStore = state.displayMode !== "qr";
  const showAd = state.displayMode !== "store";

  $("storeArea").hidden = !showStore;
  $("advertisingArea").hidden = !showAd;

  $("advertisingHeading").textContent =
    state.advertisingTitle;

  renderImage(
    "advertisingImage",
    state.advertisingImage,
    "Advertising QR not uploaded"
  );

  renderImage(
    "zelleImage",
    state.paymentImage,
    "Payment QR not uploaded"
  );

  renderCustomerProducts();
}

function renderImage(id, data, placeholder) {
  const container = $(id);
  container.replaceChildren();

  if (data) {
    container.appendChild(
      imageElement(data, placeholder)
    );
  } else {
    container.appendChild(
      node("div", "qr-placeholder", placeholder)
    );
  }
}

function renderCustomerProducts() {
  const container = $("productCards");
  const select = $("customerProduct");

  container.replaceChildren();
  select.replaceChildren();

  const products = activeProducts();

  if (!products.length) {
    container.appendChild(
      node("p", "", "No products are currently available.")
    );
  }

  products.forEach(product => {
    const card = node("article", "customer-product");

    card.appendChild(node("h3", "", product.name));
    card.appendChild(node("p", "", product.description));
    card.appendChild(
      node("strong", "", money(product.price))
    );

    container.appendChild(card);

    const option = document.createElement("option");
    option.value = String(product.index);
    option.textContent =
      `${product.name} - ${money(product.price)}`;

    select.appendChild(option);
  });

  updateEstimate();
}

function updateEstimate() {
  const index = Number($("customerProduct").value);
  const quantity = Math.max(
    1,
    Math.min(20, Number($("customerQuantity").value) || 1)
  );

  const product = activeProducts().find(
    item => item.index === index
  );

  $("customerTotal").textContent = product
    ? money(product.price * quantity)
    : "$0.00";

  $("paymentSent").disabled =
    !product || state.displayMode === "qr";
}

/* =====================================================
   CUSTOMER ORDER
===================================================== */

function createOrder() {
  const nickname = $("customerNickname").value.trim();
  const index = Number($("customerProduct").value);

  const product = activeProducts().find(
    item => item.index === index
  );

  const quantity = Number($("customerQuantity").value);

  if (!nickname) {
    notify("Enter a nickname or clothing description.");
    return;
  }

  if (!product) {
    notify("Choose an available product.");
    return;
  }

  if (!Number.isInteger(quantity) ||
      quantity < 1 || quantity > 20) {
    notify("Choose a quantity between 1 and 20.");
    return;
  }

  const order = {
    id: state.nextOrder++,
    nickname: nickname.slice(0, 32),
    product: product.name,
    quantity,
    total: Math.round(product.price * quantity * 100) / 100,
    status: "reported"
  };

  state.orders.push(order);

  if (state.orders.length > MAX_ORDERS) {
    state.orders.shift();
  }

  persist();
  renderOrders();
  showTicket(order);
}

function showTicket(order) {
  $("storeArea").hidden = true;
  $("advertisingArea").hidden = true;
  $("ticketArea").hidden = false;

  $("ticketNumber").textContent = "#" + order.id;
  $("ticketNickname").textContent = order.nickname;

  $("ticketProduct").textContent =
    `${order.quantity} × ${order.product} — ${money(order.total)}`;

  $("ticketStatus").textContent =
    "Payment Reported - Awaiting Seller Verification";
}

function backToStore() {
  $("ticketArea").hidden = true;
  $("customerNickname").value = "";
  $("customerQuantity").value = 1;
  renderCustomer();
}

/* =====================================================
   PRODUCT EDITORS
===================================================== */

function renderProductEditors() {
  const countSelect = $("productCount");
  countSelect.replaceChildren();

  for (let count = 1; count <= MAX_PRODUCTS; count++) {
    const option = document.createElement("option");
    option.value = count;
    option.textContent = count + " Products";
    countSelect.appendChild(option);
  }

  countSelect.value = state.productCount;
  buildProductEditors();
}

function buildProductEditors() {
  const container = $("productEditors");
  container.replaceChildren();

  const count = Number($("productCount").value);

  for (let i = 0; i < count; i++) {
    const product = state.products[i];

    const card = node("div", "product-editor");
    card.appendChild(
      node("h4", "", `Product ${i + 1}`)
    );

    const grid = node("div", "product-editor-grid");

    const name = makeInput(
      "Product Name",
      "text",
      product.name,
      48
    );

    const price = makeInput(
      "Price",
      "number",
      String(product.price),
      null
    );

    price.input.step = "0.01";
    price.input.min = "0";

    const description = makeInput(
      "Description",
      "text",
      product.description,
      160
    );

    description.wrapper.classList.add("full");

    const visible = document.createElement("label");
    visible.className = "checkline full";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = product.visible;

    visible.append(
      checkbox,
      document.createTextNode(" Show to customers")
    );

    grid.append(
      name.wrapper,
      price.wrapper,
      description.wrapper,
      visible
    );

    card.appendChild(grid);
    container.appendChild(card);

    card.dataset.index = i;
  }
}

function makeInput(labelText, type, value, maxLength) {
  const wrapper = document.createElement("div");
  const label = node("label", "", labelText);
  const input = document.createElement("input");

  input.type = type;
  input.value = value;

  if (maxLength) input.maxLength = maxLength;

  wrapper.append(label, input);
  return { wrapper, input };
}

function saveProducts() {
  const cards = [
    ...document.querySelectorAll(".product-editor")
  ];

  const updated = clone(state.products);

  for (const card of cards) {
    const index = Number(card.dataset.index);
    const inputs = card.querySelectorAll("input");

    const name = inputs[0].value.trim();
    const price = Number(inputs[1].value);
    const description = inputs[2].value.trim();
    const visible = inputs[3].checked;

    if (!Number.isFinite(price) ||
        price < 0 || price > 99999) {
      notify(`Invalid price for Product ${index + 1}.`);
      return;
    }

    updated[index] = {
      name: name.slice(0, 48),
      price: Math.round(price * 100) / 100,
      description: description.slice(0, 160),
      visible
    };
  }

  state.products = updated;
  state.productCount = cards.length;

  persist();
  renderCustomer();
  notify("Demo products saved successfully.");
}

/* =====================================================
   APPEARANCE
===================================================== */

function saveAppearance() {
  state.storeName =
    $("storeName").value.trim().slice(0, 50) ||
    "My Pocket Store";

  state.displayMode = $("displayMode").value;

  persist();
  renderCustomer();

  notify("Store appearance saved.");
}

function saveAdvertising() {
  state.advertisingTitle =
    $("adTitle").value.trim().slice(0, 64) ||
    "Explore My Go-Zone";

  persist();
  renderCustomer();

  notify("Advertising settings saved.");
}

/* =====================================================
   IMAGE UPLOADS
===================================================== */

function handleImageUpload(inputId, key) {
  $(inputId).addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!["image/png", "image/jpeg"].includes(file.type)) {
      notify("Use a PNG or JPEG image.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      notify("For this demo, images must be under 350 KB.");
      event.target.value = "";
      return;
    }

    try {
      const data = await readImage(file);
      state[key] = data;
      persist();
      renderCustomer();
      notify("Demo image updated.");
    } catch {
      notify("Unable to read the selected image.");
    }

    event.target.value = "";
  });
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;

    reader.readAsDataURL(file);
  });
}

function removeImage(key) {
  state[key] = "";
  persist();
  renderCustomer();
  notify("Demo image removed.");
}

/* =====================================================
   GO-ZONE SETTINGS
===================================================== */

function saveWifi() {
  const name = $("wifiName").value.trim();
  const password = $("wifiPassword").value;
  const protectedMode = $("wifiProtected").checked;

  if (!name || name.length > 32) {
    notify("Enter a Go-Zone name of up to 32 characters.");
    return;
  }

  if (protectedMode &&
      (password.length < 8 || password.length > 63)) {
    notify(
      "Protected Wi-Fi passwords must contain " +
      "between 8 and 63 characters."
    );
    return;
  }

  state.wifiName = name;
  state.wifiPassword = protectedMode ? password : "";
  state.wifiProtected = protectedMode;

  persist();
  renderCustomer();

  notify("Simulated Go-Zone settings saved.");
}

/* =====================================================
   ORDERS
===================================================== */

function renderOrders() {
  const list = $("orderList");
  list.replaceChildren();

  const counts = {
    reported: 0,
    verified: 0,
    fulfilled: 0
  };

  state.orders.forEach(order => {
    counts[order.status]++;
  });

  $("reportedCount").textContent = counts.reported;
  $("verifiedCount").textContent = counts.verified;
  $("fulfilledCount").textContent = counts.fulfilled;
  $("orderCountBadge").textContent = state.orders.length;

  if (!state.orders.length) {
    list.appendChild(
      node("p", "hint", "No demo orders yet.")
    );
    return;
  }

  [...state.orders].reverse().forEach(order => {
    const card = node("article", "order-row");

    const header = node("div", "order-row-header");
    header.appendChild(
      node("h4", "", `Order #${order.id}`)
    );

    header.appendChild(
      node("strong", "", order.status.toUpperCase())
    );

    card.appendChild(header);
    card.appendChild(
      node("p", "", `Customer: ${order.nickname}`)
    );
    card.appendChild(
      node(
        "p",
        "",
        `${order.quantity} × ${order.product}`
      )
    );
    card.appendChild(
      node("p", "", `Total: ${money(order.total)}`)
    );

    const actions = node("div", "order-actions");

    for (const status of [
      "reported",
      "verified",
      "fulfilled"
    ]) {
      const button = node(
        "button",
        order.status === status ? "active" : "",
        status.charAt(0).toUpperCase() + status.slice(1)
      );

      button.type = "button";

      button.addEventListener("click", () => {
        order.status = status;
        persist();
        renderOrders();
      });

      actions.appendChild(button);
    }

    card.appendChild(actions);
    list.appendChild(card);
  });
}

function clearFulfilled() {
  state.orders = state.orders.filter(
    order => order.status !== "fulfilled"
  );

  persist();
  renderOrders();
  notify("Fulfilled demo orders removed.");
}

/* =====================================================
   ADMIN HELP
===================================================== */

function renderHelp() {
  const container = $("adminHelp");
  container.replaceChildren();

  const topics = [
    [
      "Products & Pricing",
      "Configure up to 10 product slots. Set names, prices, descriptions and visibility."
    ],
    [
      "Store Appearance",
      "Change the storefront name, upload branding and choose Store, QR or Both display modes."
    ],
    [
      "Advertising",
      "Upload an advertising QR image and customize the heading displayed to customers."
    ],
    [
      "Payment QR",
      "Upload a payment QR image. Customers report payment, while the seller verifies it separately."
    ],
    [
      "Go-Zone",
      "The physical device hosts a local Wi-Fi network. This demo only simulates the network configuration."
    ],
    [
      "Orders",
      "Customers receive numbered tickets. Owners can mark orders as reported, verified or fulfilled."
    ],
    [
      "Offline Operation",
      "The local storefront does not require internet access for browsing and local order submission."
    ]
  ];

  topics.forEach(([title, description]) => {
    const section = document.createElement("div");
    section.appendChild(node("h4", "", title));
    section.appendChild(node("p", "hint", description));
    container.appendChild(section);
  });
}

/* =====================================================
   RENDER ADMIN
===================================================== */

function renderAdmin() {
  $("storeName").value = state.storeName;
  $("displayMode").value = state.displayMode;
  $("adTitle").value = state.advertisingTitle;

  $("wifiName").value = state.wifiName;
  $("wifiPassword").value = state.wifiPassword;
  $("wifiProtected").checked = state.wifiProtected;

  renderProductEditors();
  renderOrders();
  renderHelp();
}

function renderAll() {
  renderCustomer();
  renderAdmin();
}

/* =====================================================
   RESET
===================================================== */

function resetDemo() {
  if (!confirm("Reset the Pocket Store demo?")) return;

  state = defaults();

  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Browser storage may be disabled.
  }

  $("ticketArea").hidden = true;
  $("customerNickname").value = "";
  $("customerQuantity").value = 1;

  renderAll();
  switchView("customer");

  notify("Pocket Store demo reset.");
}

/* =====================================================
   INITIALIZATION
===================================================== */

function initialize() {
  $("customerTab").addEventListener(
    "click",
    () => switchView("customer")
  );

  $("adminTab").addEventListener(
    "click",
    () => switchView("admin")
  );

  $("previewCustomer").addEventListener(
    "click",
    () => switchView("customer")
  );

  $("resetDemo").addEventListener(
    "click",
    resetDemo
  );

  $("productCount").addEventListener(
    "change",
    buildProductEditors
  );

  $("saveProducts").addEventListener(
    "click",
    saveProducts
  );

  $("saveAppearance").addEventListener(
    "click",
    saveAppearance
  );

  $("saveAdvertising").addEventListener(
    "click",
    saveAdvertising
  );

  $("saveWifi").addEventListener(
    "click",
    saveWifi
  );

  $("customerProduct").addEventListener(
    "change",
    updateEstimate
  );

  $("customerQuantity").addEventListener(
    "input",
    updateEstimate
  );

  $("paymentSent").addEventListener(
    "click",
    createOrder
  );

  $("backToStore").addEventListener(
    "click",
    backToStore
  );

  $("clearFulfilled").addEventListener(
    "click",
    clearFulfilled
  );

  handleImageUpload("logoUpload", "logo");
  handleImageUpload("backgroundUpload", "background");
  handleImageUpload("adUpload", "advertisingImage");
  handleImageUpload("zelleUpload", "paymentImage");

  $("removeLogo").addEventListener(
    "click",
    () => removeImage("logo")
  );

  $("removeBackground").addEventListener(
    "click",
    () => removeImage("background")
  );

  $("removeAd").addEventListener(
    "click",
    () => removeImage("advertisingImage")
  );

  $("removePaymentQR").addEventListener(
    "click",
    () => removeImage("paymentImage")
  );

  renderAll();
  switchView("customer");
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
