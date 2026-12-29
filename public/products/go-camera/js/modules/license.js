/**
 * GO CAMERA - PAYHIP LICENSE GATE
 * Go Time Software
 *
 * One-file browser activation interface.
 * Requires a secure server verification endpoint.
 *
 * Never store Payhip secrets in this file.
 */

const LICENSE_CONFIG = {
  product: "Go Camera",
  price: "$20.00",

  // Replace with your actual Payhip product URL.
  purchaseUrl: "",

  // Replace with your secure verification endpoint.
  verifyUrl: "",

  storageKey: "goCameraLicenseKey"
};

let activationOverlay = null;

function createElement(tag, text = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function showError(text) {
  const status = document.getElementById("goLicenseStatus");

  if (status) {
    status.textContent = text;
  }
}

function createActivationScreen() {
  if (activationOverlay) return activationOverlay;

  const overlay = createElement("section");
  overlay.id = "goLicenseGate";

  Object.assign(overlay.style, {
    position: "fixed",
    inset: "0",
    zIndex: "20000",
    background: "#080a0f",
    color: "#ffffff",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "24px",
    textAlign: "center",
    fontFamily: "Arial, sans-serif"
  });

  const logo = document.createElement("img");
  logo.src = "./img/go-time-background-removed%20(1).png";
  logo.alt = "Go Time Software";

  Object.assign(logo.style, {
    width: "180px",
    maxWidth: "60vw",
    height: "auto",
    marginBottom: "20px",
    filter: "drop-shadow(0 0 16px rgba(0,170,255,.35))"
  });

  const title = createElement("h1", "GO CAMERA");
  const subtitle = createElement(
    "p",
    "Activate your Go Time Software license"
  );

  const price = createElement("h2", LICENSE_CONFIG.price);

  const input = document.createElement("input");
  input.id = "goLicenseInput";
  input.type = "text";
  input.placeholder = "Enter your Payhip license key";
  input.autocomplete = "off";
  input.spellcheck = false;

  Object.assign(input.style, {
    width: "100%",
    maxWidth: "340px",
    padding: "14px",
    borderRadius: "10px",
    border: "1px solid #4a5568",
    background: "#141b28",
    color: "#ffffff",
    margin: "12px 0"
  });

  const activate = createElement("button", "Verify & Unlock");
  activate.type = "button";

  const purchase = createElement("button", "Purchase Go Camera");
  purchase.type = "button";

  for (const button of [activate, purchase]) {
    Object.assign(button.style, {
      padding: "13px 22px",
      margin: "7px",
      border: "0",
      borderRadius: "10px",
      background: "#00aaff",
      color: "#06101b",
      fontWeight: "bold",
      cursor: "pointer"
    });
  }

  const status = createElement("p", "");
  status.id = "goLicenseStatus";
  status.setAttribute("role", "status");

  activate.addEventListener("click", async () => {
    const key = input.value.trim();

    if (!key) {
      showError("Enter your license key.");
      return;
    }

    activate.disabled = true;
    showError("Verifying your purchase...");

    try {
      const valid = await verifyLicense(key);

      if (!valid) {
        showError("Invalid or disabled license.");
        return;
      }

      localStorage.setItem(LICENSE_CONFIG.storageKey, key);

      showError("License activated.");
      closeActivationScreen();

      document.dispatchEvent(
        new CustomEvent("go-camera-license-verified")
      );
    } catch (error) {
      console.error("[Go Camera License]", error);
      showError("Verification unavailable. Try again.");
    } finally {
      activate.disabled = false;
    }
  });

  purchase.addEventListener("click", () => {
    if (!LICENSE_CONFIG.purchaseUrl) {
      showError("Payhip purchase link has not been configured.");
      return;
    }

    window.location.href = LICENSE_CONFIG.purchaseUrl;
  });

  overlay.append(
    logo,
    title,
    subtitle,
    price,
    input,
    activate,
    purchase,
    status
  );

  document.body.append(overlay);

  activationOverlay = overlay;
  return overlay;
}

function closeActivationScreen() {
  activationOverlay?.remove();
  activationOverlay = null;
}

async function verifyLicense(key) {
  if (!LICENSE_CONFIG.verifyUrl) {
    throw new Error("Verification endpoint not configured.");
  }

  const response = await fetch(LICENSE_CONFIG.verifyUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      product: "go-camera",
      licenseKey: key
    })
  });

  if (!response.ok) {
    throw new Error("License verification failed.");
  }

  const data = await response.json();

  return data.valid === true;
}

/**
 * Call before starting camera permissions.
 *
 * Returns true only after server verification.
 */
export async function requireGoCameraLicense() {
  const savedKey = localStorage.getItem(
    LICENSE_CONFIG.storageKey
  );

  if (savedKey) {
    try {
      if (await verifyLicense(savedKey)) {
        return true;
      }
    } catch (error) {
      console.warn("[Go Camera License]", error);
    }
  }

  createActivationScreen();
  return false;
}
