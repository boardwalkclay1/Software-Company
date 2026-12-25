// ==========================================
// GO TIME - POCKET PAGE
// Public storefront JavaScript
// ==========================================

// DEMO STORE DATA
// Later this will come from Cloudflare D1/API.

const store = {
  id: "demo",
  name: "My Pocket Store",
  description: "Unique finds, great products, and a store that's always with you.",
  about: "Welcome to our Pocket Page! Browse our products and support our independent business.",
  logo: "",
  accent: "#14b88c",
  social: []
};

const products = [
  {
    id: 1,
    name: "Signature T-Shirt",
    description: "Comfortable everyday style with a unique design.",
    price: 25,
    image: ""
  },
  {
    id: 2,
    name: "Classic Cap",
    description: "A clean and stylish accessory for any day.",
    price: 20,
    image: ""
  },
  {
    id: 3,
    name: "Limited Edition Item",
    description: "A special addition to the collection.",
    price: 35,
    image: ""
  }
];

let cart = [];
let searchTerm = "";
let sortMode = "default";

const $ = id => document.getElementById(id);

function money(value) {
  return "$" + Number(value).toFixed(2);
}

// ==========================================
// STORE BRANDING
// ==========================================

function loadStore() {
  document.title = store.name + " | Pocket Page";

  $("storeName").textContent = store.name;
  $("storeDescription").textContent = store.description;
  $("aboutText").textContent = store.about;

  document.documentElement.style.setProperty(
    "--accent",
    store.accent
  );

  const logo = $("storeLogo");

  if (store.logo) {
    const image = document.createElement("img");
    image.src = store.logo;
    image.alt = store.name + " logo";
    logo.replaceChildren(image);
  } else {
    logo.textContent = store.name.charAt(0).toUpperCase();
  }

  const socials = $("socialLinks");
  socials.replaceChildren();

  store.social.forEach(item => {
    if (!/^https:\/\//i.test(item.url)) return;

    const link = document.createElement("a");
    link.href = item.url;
    link.textContent = item.name;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    socials.appendChild(link);
  });
}

// ==========================================
// PRODUCTS
// ==========================================

function getFilteredProducts() {
  let result = products.filter(p =>
    p.name.toLowerCase().includes(searchTerm) ||
    p.description.toLowerCase().includes(searchTerm)
  );

  result = [...result];

  if (sortMode === "low") {
    result.sort((a, b) => a.price - b.price);
  }

  if (sortMode === "high") {
    result.sort((a, b) => b.price - a.price);
  }

  if (sortMode === "name") {
    result.sort((a, b) => a.name.localeCompare(b.name));
  }

  return result;
}

function renderProducts() {
  const grid = $("productGrid");
  grid.replaceChildren();

  const filtered = getFilteredProducts();

  $("productCount").textContent =
    filtered.length + " products";

  if (!filtered.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No products found.";
    grid.appendChild(empty);
    return;
  }

  filtered.forEach(product => {
    const card = document.createElement("article");
    card.className = "product-card";

    const visual = document.createElement("div");
    visual.className = "product-image";

    if (product.image) {
      const image = document.createElement("img");
      image.src = product.image;
      image.alt = product.name;
      image.loading = "lazy";
      visual.appendChild(image);
    } else {
      visual.textContent = "✦";
    }

    const info = document.createElement("div");
    info.className = "product-info";

    const title = document.createElement("h3");
    title.textContent = product.name;

    const description = document.createElement("p");
    description.className = "product-description";
    description.textContent = product.description;

    const price = document.createElement("div");
    price.className = "product-price";
    price.textContent = money(product.price);

    const button = document.createElement("button");
    button.className = "add-button";
    button.textContent = "Add to Cart";
    button.addEventListener("click", () => addToCart(product.id));

    info.append(title, description, price, button);
    card.append(visual, info);
    grid.appendChild(card);
  });
}

// ==========================================
// SHOPPING CART
// ==========================================

function addToCart(id) {
  const product = products.find(p => p.id === id);
  if (!product) return;

  const existing = cart.find(item => item.id === id);

  if (existing) {
    existing.quantity++;
  } else {
    cart.push({ id, quantity: 1 });
  }

  renderCart();
  showToast(product.name + " added to cart");
}

function changeQuantity(id, amount) {
  const item = cart.find(item => item.id === id);
  if (!item) return;

  item.quantity += amount;

  if (item.quantity <= 0) {
    cart = cart.filter(item => item.id !== id);
  }

  renderCart();
}

function renderCart() {
  const container = $("cartItems");
  container.replaceChildren();

  let total = 0;
  let count = 0;

  if (!cart.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Your cart is empty.";
    container.appendChild(empty);
  }

  cart.forEach(item => {
    const product = products.find(p => p.id === item.id);
    if (!product) return;

    total += product.price * item.quantity;
    count += item.quantity;

    const row = document.createElement("div");
    row.className = "cart-item";

    const details = document.createElement("div");

    const name = document.createElement("strong");
    name.textContent = product.name;

    const price = document.createElement("small");
    price.textContent = money(product.price);

    details.append(name, price);

    const controls = document.createElement("div");
    controls.className = "quantity-controls";

    const minus = document.createElement("button");
    minus.textContent = "−";
    minus.setAttribute("aria-label", "Remove one " + product.name);
    minus.addEventListener("click", () =>
      changeQuantity(item.id, -1)
    );

    const quantity = document.createElement("span");
    quantity.textContent = item.quantity;

    const plus = document.createElement("button");
    plus.textContent = "+";
    plus.setAttribute("aria-label", "Add one " + product.name);
    plus.addEventListener("click", () =>
      changeQuantity(item.id, 1)
    );

    controls.append(minus, quantity, plus);
    row.append(details, controls);
    container.appendChild(row);
  });

  $("cartCount").textContent = count;
  $("cartTotal").textContent = money(total);
  $("checkoutButton").disabled = true;
}

// ==========================================
// CART PANEL
// ==========================================

function openCart() {
  $("cartPanel").classList.add("open");
  $("cartPanel").setAttribute("aria-hidden", "false");
  $("cartOverlay").hidden = false;
  $("closeCart").focus();
}

function closeCart() {
  $("cartPanel").classList.remove("open");
  $("cartPanel").setAttribute("aria-hidden", "true");
  $("cartOverlay").hidden = true;
  $("cartToggle").focus();
}

// ==========================================
// NOTIFICATIONS
// ==========================================

let toastTimer;

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2500);
}

// ==========================================
// EVENTS
// ==========================================

$("productSearch").addEventListener("input", event => {
  searchTerm = event.target.value.toLowerCase().trim();
  renderProducts();
});

$("sortProducts").addEventListener("change", event => {
  sortMode = event.target.value;
  renderProducts();
});

$("cartToggle").addEventListener("click", openCart);
$("closeCart").addEventListener("click", closeCart);
$("cartOverlay").addEventListener("click", closeCart);

document.addEventListener("keydown", event => {
  if (event.key === "Escape" &&
      $("cartPanel").classList.contains("open")) {
    closeCart();
  }
});

// ==========================================
// INITIALIZE
// ==========================================

loadStore();
renderProducts();
renderCart();
