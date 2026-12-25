"use strict";

import { initializeClipboard } from "./modules/clipboard.js";
import { SalesAPI } from "./modules/api.js";
import { initializeDashboard } from "./modules/dashboard.js";

document.addEventListener("DOMContentLoaded", () => {
  initializeSalesDashboard();
});

async function initializeSalesDashboard() {
  const status = document.getElementById("salesStatus");

  function showStatus(message) {
    if (status) {
      status.textContent = message;
    }
  }

  // Existing sales pitch and referral controls
  initializeClipboard(showStatus);

  // Backend connection
  const api = new SalesAPI();

  // Sales dashboard
  await initializeDashboard(api, showStatus);
}
