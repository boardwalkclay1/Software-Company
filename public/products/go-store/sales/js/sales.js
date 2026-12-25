"use strict";

import { SalesAPI } from "./modules/api.js";
import { initializeClipboard } from "./modules/clipboard.js";
import { initializeDashboard } from "./modules/dashboard.js";
import { initializeLeads } from "./modules/leads.js";
import { initializeManagement } from "./modules/management.js";

document.addEventListener("DOMContentLoaded", () => {
  const api = new SalesAPI();
  const $ = id => document.getElementById(id);

  const status = message => {
    $("salesStatus").textContent = message;
  };

  initializeClipboard(status);

  let currentUser = null;

  async function refresh() {
    if (!api.isAuthenticated()) return;

    try {
      const identity = await api.getMe();
      currentUser = identity.user;

      $("dashboard").hidden = false;
      $("loginSection").hidden = true;
      $("adminTools").hidden = currentUser.role !== "admin";

      $("repName").textContent =
        currentUser.name || "Go Time Administrator";

      $("repRole").textContent = currentUser.role;

      const [leads, sales, commissions, payouts] =
        await Promise.all([
          api.getLeads(),
          api.getTransactions(),
          api.getCommissions(),
          api.getPayouts()
        ]);

      initializeDashboard({
        leads: leads.leads || [],
        sales: sales.transactions || [],
        commissions: commissions.commissions || [],
        payouts: payouts.payouts || []
      });

      initializeLeads(
        api,
        leads.leads || [],
        refresh,
        status
      );

      if (currentUser.role === "admin") {
        const reps = await api.getRepresentatives();

        initializeManagement(
          api,
          reps.reps || [],
          commissions.commissions || [],
          refresh,
          status
        );
      }

      status("Sales dashboard updated.");

    } catch (error) {
      status(error.message);
    }
  }

  $("salesLogin").addEventListener("click", async () => {
    const token = $("salesToken").value.trim();

    if (!token) {
      status("Enter your sales access token.");
      return;
    }

    api.setToken(token);
    $("salesToken").value = "";

    try {
      await api.getMe();
      await refresh();
    } catch (error) {
      api.clearToken();
      status(error.message);
    }
  });

  $("salesLogout").addEventListener("click", () => {
    api.clearToken();
    currentUser = null;
    $("dashboard").hidden = true;
    $("loginSection").hidden = false;
    status("Signed out.");
  });

  $("refreshSales").addEventListener("click", refresh);
});
