"use strict";

// ======================================
// CLAY PORTABLE STORE INTERACTIVE DEMO
// Browser simulation only
// ======================================

const STORAGE_KEY = "clay-portable-store-demo-v1";

const DEFAULTS = {
  storeName: "Clay's Store",
  productCount: 3,
  products: [
    { name: "Wooden Skate Radio", price: "75.00" },
    { name: "Skate Accessories", price: "15.00" },
    { name: "Custom Merchandise", price: "25.00" },
    ...Array.from({ length: 7 }, () => ({
      name: "",
      price: ""
    }))
  ],
  displayMode: "store",
  adTitle: "BOARDWALK SKATE RADIO",
  wifiName: "CLAYS-GADGET-SHOP",
  wifiPassword: "ClayStore2026",
  wifiProtected: true,
  logo: "",
  advertisingQR: "",
  zelleQR: "",
  nextOrder: 100,
  orders: []
};

const HELP = [
  {
    title: "Connecting to the Store",
    text: "Power on the ESP8266 and connect your phone to its Wi-Fi. The captive portal may open automatically. Otherwise, visit http://192.168.4.1."
  },
  {
    title: "Adding Products",
    text: "Choose between 1 and 10 products. Enter product names and prices, then save. The real device stores the expanded catalog in LittleFS."
  },
  {
    title: "Display Modes",
    text: "Store Only shows products, QR Only shows advertising, and Both shows products and advertising together."
  },
  {
    title: "QR Images",
    text: "The real device accepts separate logo, Zelle QR, and advertising QR uploads. QR images must already contain their intended destinations."
  },
  {
    title: "Managing Orders",
    text: "Customers report payment and receive a ticket number. The seller verifies payment independently, then marks orders fulfilled."
  },
  {
    title: "Wi-Fi Settings",
    text: "The owner can rename the access point, change its password, or make the network open. On real hardware, changes restart the access point."
  },
  {
    title: "Recovery",
    text: "On the supported NodeMCU firmware, holding the FLASH button during startup restores default Wi-Fi credentials."
  },
  {
    title: "Offline Operation",
    text: "The store works locally without internet. Online Zelle transactions and external advertising links require an internet connection."
  }
];

const $ = id => document.getElementById(id);

function freshDefaults() {
  return JSON.parse(JSON.stringify(DEFAULTS));
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || !Array.isArray(saved.products)) {
      return freshDefaults();
    }

    const base = freshDefaults();

    return {
      ...base,
      ...saved,
      products: Array.from({ length: 10 }, (_, i) => ({
        ...base.products[i],
        ...(saved.products[i] || {})
      })),
      orders: Array.isArray(saved.orders) ? saved.orders : []
    };
  } catch {
    return freshDefaults();
  }
}

let state = loadState();
let ticket = null;

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    notify("Browser storage is full or unavailable.");
    return false;
  }
}

function notify(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.style.display = "block";

  // No background synchronization is involved.
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => {
    toast.style.display = "none";
  }, 3000);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function setView(view) {
  const admin = view === "admin";

  $("customerView").hidden = admin;
  $("adminView").hidden = !admin;

  $("customerTab").classList.toggle("active", !admin);
  $("adminTab").classList.toggle("active", admin);

  renderAll();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

$("customerTab").onclick = () => setView("customer");
$("adminTab").onclick = () => setView("admin");

// ======================================
// CUSTOMER STOREFRONT
// ======================================

function imageOrPlaceholder(source, label) {
  if (!source) {
    return `<div class="qr-placeholder">
      ${escapeHTML(label)}<br>Upload in Admin
    </div>`;
  }

  return `<img src="${source}" alt="${escapeHTML(label)}">`;
}

function renderCustomer() {
  $("customerStoreName").textContent = state.storeName;

  $("customerLogo").innerHTML = state.logo
    ? `<img src="${state.logo}" alt="Store logo">`
    : "";

  $("storeArea").hidden =
    state.displayMode === "qr" || ticket !== null;

  $("advertisingArea").hidden =
    state.displayMode === "store" || ticket !== null;

  $("customerStoreName").hidden =
    state.displayMode === "qr" || ticket !== null;

  $("customerLogo").hidden =
    state.displayMode === "qr" || ticket !== null;

  $("ticketArea").hidden = ticket === null;

  $("advertisingHeading").textContent = state.adTitle;

  $("advertisingImage").innerHTML =
    imageOrPlaceholder(state.advertisingQR, "Advertising QR");

  $("zelleImage").innerHTML =
    imageOrPlaceholder(state.zelleQR, "Zelle Payment QR");

  let html = "";

  state.products.slice(0, state.productCount)
    .forEach((product, index) => {
      if (!product.name.trim()) return;

      html += `
        <div class="product-card">
          <h3>${escapeHTML(product.name)}</h3>
          <div class="price">$${escapeHTML(product.price)}</div>
          <input id="nickname-${index}"
            maxlength="32"
            placeholder="Nickname or clothing description">
          <button data-order="${index}">Payment Sent</button>
          <p class="message" id="message-${index}"></p>
        </div>`;
    });

  $("productCards").innerHTML =
    html || "<p>No products currently listed.</p>";

  document.querySelectorAll("[data-order]").forEach(button => {
    button.onclick = () => createOrder(Number(button.dataset.order));
  });

  if (ticket) {
    $("ticketNumber").textContent = "#" + ticket.id;
    $("ticketNickname").textContent = ticket.nickname;
    $("ticketProduct").textContent = ticket.productName;
  }
}

function createOrder(index) {
  const input = $("nickname-" + index);
  const nickname = input.value.trim();

  if (!nickname) {
    $("message-" + index).textContent =
      "Please enter a nickname first.";
    return;
  }

  if (state.orders.length >= 30) {
    notify("Demo order list is full. Remove fulfilled orders.");
    return;
  }

  const product = state.products[index];

  const order = {
    id: state.nextOrder++,
    productIndex: index,
    productName: product.name,
    price: product.price,
    nickname,
    status: "reported"
  };

  state.orders.push(order);
  ticket = order;

  persist();
  renderAll();

  notify("Demo order #" + order.id + " created.");
}

$("backToStore").onclick = () => {
  ticket = null;
  renderCustomer();
};

// ======================================
// PRODUCT EDITOR
// ======================================

function renderProductEditors() {
  const count = Number($("productCount").value);

  $("productEditors").innerHTML = Array.from(
    { length: count },
    (_, index) => {
      const product = state.products[index];

      return `
        <div class="product-editor">
          <h4>Product ${index + 1}</h4>
          <label>Name</label>
          <input id="product-name-${index}"
            maxlength="47"
            value="${escapeHTML(product.name)}">
          <label>Price ($)</label>
          <input id="product-price-${index}"
            type="number" min="0.01" max="999999"
            step="0.01"
            value="${escapeHTML(product.price)}">
        </div>`;
    }
  ).join("");
}

function collectVisibleProducts() {
  const count = Number($("productCount").value);

  for (let i = 0; i < count; i++) {
    state.products[i] = {
      name: $("product-name-" + i).value.trim(),
      price: $("product-price-" + i).value.trim()
    };
  }
}

$("productCount").onchange = () => {
  // Preserve unsaved edits when changing the count.
  document.querySelectorAll(".product-editor").forEach((card, i) => {
    state.products[i] = {
      name: card.querySelector(`#product-name-${i}`).value,
      price: card.querySelector(`#product-price-${i}`).value
    };
  });

  renderProductEditors();
};

$("saveProducts").onclick = () => {
  collectVisibleProducts();

  const count = Number($("productCount").value);

  for (let i = 0; i < count; i++) {
    const product = state.products[i];

    if (product.name && (
      !Number.isFinite(Number(product.price)) ||
      Number(product.price) <= 0
    )) {
      notify("Enter a valid price for product " + (i + 1));
      return;
    }
  }

  state.productCount = count;
  persist();
  renderCustomer();
  notify("Product catalog saved.");
};

// ======================================
// APPEARANCE AND ADVERTISING
// ======================================

$("saveAppearance").onclick = () => {
  state.storeName = $("storeName").value.trim() || "My Store";
  state.displayMode = $("displayMode").value;

  persist();
  renderCustomer();
  notify("Store appearance saved.");
};

$("saveAdvertising").onclick = () => {
  state.adTitle = $("adTitle").value.trim();
  persist();
  renderCustomer();
  notify("Advertising title saved.");
};

function loadImage(inputId, property, maxBytes) {
  $(inputId).addEventListener("change", event => {
    const file = event.target.files[0];
    if (!file) return;

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      notify("Choose a JPG or PNG image.");
      event.target.value = "";
      return;
    }

    if (file.size > maxBytes) {
      notify("Image is too large for this demo.");
      event.target.value = "";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const previous = state[property];
      state[property] = reader.result;

      if (!persist()) {
        state[property] = previous;
        return;
      }

      renderCustomer();
      notify("Image uploaded to the demo.");
    };

    reader.readAsDataURL(file);
  });
}

loadImage("logoUpload", "logo", 30000);
loadImage("adUpload", "advertisingQR", 100000);
loadImage("zelleUpload", "zelleQR", 100000);

$("removeLogo").onclick = () => {
  state.logo = "";
  persist();
  renderCustomer();
  notify("Logo removed.");
};

// ======================================
// WIFI SETTINGS (SIMULATED)
// ======================================

$("saveWifi").onclick = () => {
  const name = $("wifiName").value.trim();
  const password = $("wifiPassword").value;
  const protectedWifi = $("wifiProtected").checked;

  if (!name || name.length > 32) {
    notify("Enter a valid Wi-Fi network name.");
    return;
  }

  if (protectedWifi && (
    password.length < 8 || password.length > 63
  )) {
    notify("Protected Wi-Fi needs 8–63 characters.");
    return;
  }

  state.wifiName = name;
  state.wifiPassword = password;
  state.wifiProtected = protectedWifi;

  persist();
  notify("Wi-Fi settings saved in simulation only.");
};

// ======================================
// ORDER MANAGEMENT
// ======================================

function renderOrders() {
  const counts = {
    reported: 0,
    verified: 0,
    fulfilled: 0
  };

  state.orders.forEach(order => {
    if (counts[order.status] !== undefined) {
      counts[order.status]++;
    }
  });

  $("reportedCount").textContent = counts.reported;
  $("verifiedCount").textContent = counts.verified;
  $("fulfilledCount").textContent = counts.fulfilled;
  $("orderCountBadge").textContent = state.orders.length;

  $("orderList").innerHTML = state.orders.length
    ? [...state.orders].reverse().map(order => `
      <div class="order">
        <h4>Order #${order.id}</h4>
        <p><strong>${escapeHTML(order.nickname)}</strong></p>
        <p>${escapeHTML(order.productName)}</p>
        <p>Price: $${escapeHTML(order.price)}</p>
        <p>Status: <strong>${escapeHTML(order.status.toUpperCase())}</strong></p>
        ${order.status === "reported"
          ? `<button data-action="verify" data-id="${order.id}">
               Verify Payment
             </button>`
          : ""}
        ${order.status === "verified"
          ? `<button data-action="fulfill" data-id="${order.id}">
               Mark Fulfilled
             </button>`
          : ""}
      </div>
    `).join("")
    : "<p>No demo orders yet. Create one in Customer View.</p>";

  document.querySelectorAll("[data-action]").forEach(button => {
    button.onclick = () => {
      const order = state.orders.find(
        o => o.id === Number(button.dataset.id)
      );

      if (!order) return;

      if (button.dataset.action === "verify" &&
          order.status === "reported") {
        order.status = "verified";
        notify("Demo payment marked verified.");
      } else if (button.dataset.action === "fulfill" &&
                 order.status === "verified") {
        order.status = "fulfilled";
        notify("Order marked fulfilled.");
      }

      persist();
      renderOrders();
    };
  });
}

$("clearFulfilled").onclick = () => {
  state.orders = state.orders.filter(
    order => order.status !== "fulfilled"
  );

  persist();
  renderOrders();
  notify("Fulfilled demo orders removed.");
};

// ======================================
// HELP AND RESET
// ======================================

function renderHelp() {
  $("adminHelp").innerHTML = HELP.map(section => `
    <details>
      <summary>${escapeHTML(section.title)}</summary>
      <p>${escapeHTML(section.text)}</p>
    </details>
  `).join("");
}

$("resetDemo").onclick = () => {
  if (!confirm("Reset all simulated products, images, and orders?")) {
    return;
  }

  state = freshDefaults();
  ticket = null;
  persist();
  renderAll();
  notify("Demo reset to defaults.");
};

function renderAll() {
  $("storeName").value = state.storeName;
  $("displayMode").value = state.displayMode;
  $("adTitle").value = state.adTitle;

  $("wifiName").value = state.wifiName;
  $("wifiPassword").value = state.wifiPassword;
  $("wifiProtected").checked = state.wifiProtected;

  $("productCount").innerHTML = Array.from(
    { length: 10 },
    (_, i) => `<option value="${i + 1}">
      ${i + 1} Product${i ? "s" : ""}
    </option>`
  ).join("");

  $("productCount").value = state.productCount;

  renderProductEditors();
  renderCustomer();
  renderOrders();
  renderHelp();
}

renderAll();
setView("customer");
