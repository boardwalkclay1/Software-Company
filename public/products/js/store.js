const STORE_DATA_URL = "/products/data/products.json";

document.addEventListener("DOMContentLoaded", initializeStore);

async function initializeStore() {
  const productId = document.body.dataset.product;
  const message = document.getElementById("purchase-message");

  if (!productId) return;

  try {
    const response = await fetch(STORE_DATA_URL, {
      cache: "no-cache"
    });

    if (!response.ok) {
      throw new Error("Unable to load products.");
    }

    const data = await response.json();
    const product = data.products.find(
      item => item.id === productId
    );

    if (!product) {
      throw new Error("Product not found.");
    }

    renderProduct(product);
  } catch (error) {
    console.error("Go Time Store:", error);
    if (message) {
      message.textContent =
        "Product information is temporarily unavailable.";
    }
  }
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value || "";
}

function renderProduct(product) {
  document.title = `${product.name} | Go Time`;

  setText("product-name", product.name);
  setText("product-tagline", product.tagline);
  setText("product-description", product.description);
  setText("purchase-name", product.name);
  setText("purchase-description", product.purchaseDescription);

  const price = Number(product.price);
  setText(
    "product-price",
    Number.isFinite(price)
      ? new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: "USD"
        }).format(price)
      : "Price coming soon"
  );

  renderFeatures(product.features || []);
  configureCheckout(product);
}

function renderFeatures(features) {
  const container = document.getElementById("product-features");
  if (!container) return;

  container.replaceChildren();

  features.forEach(feature => {
    const card = document.createElement("article");
    card.className = "feature-card";

    const heading = document.createElement("h3");
    heading.textContent = feature.title;

    const description = document.createElement("p");
    description.textContent = feature.description;

    card.append(heading, description);
    container.appendChild(card);
  });
}

function configureCheckout(product) {
  const button = document.getElementById("buy-button");
  const message = document.getElementById("purchase-message");

  if (!button) return;

  button.hidden = true;
  button.removeAttribute("href");

  // Use the direct checkout URL from Payhip.
  const url = product.payhipCheckoutUrl;

  if (!product.available || !url) {
    if (message) {
      message.textContent = "Purchasing will be available soon.";
    }
    return;
  }

  try {
    const parsed = new URL(url);

    if (
      parsed.protocol !== "https:" ||
      !["payhip.com", "www.payhip.com"].includes(parsed.hostname)
    ) {
      throw new Error("Invalid Payhip checkout URL.");
    }

    button.href = parsed.href;
    button.textContent = `Buy ${product.name}`;
    button.hidden = false;

    if (message) message.textContent = "";
  } catch (error) {
    console.error("Checkout configuration:", error);
    if (message) {
      message.textContent = "Checkout is not configured yet.";
    }
  }
}
