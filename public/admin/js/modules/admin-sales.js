"use strict";

// ==========================================
// GO TIME - ADMIN SALES CONTROLLER
// ==========================================

const API_BASE = "/api/sales";

export function createAdminSalesController(options = {}) {
  const getToken = options.getToken || (() => "");
  const onStatus = options.onStatus || (() => {});

  let state = {
    representatives: [],
    leads: [],
    transactions: [],
    commissions: [],
    payouts: [],
    loading: false,
    connected: false
  };

  const listeners = new Set();

  // ========================================
  // STATE MANAGEMENT
  // ========================================

  function getState() {
    return {
      ...state,
      representatives: [...state.representatives],
      leads: [...state.leads],
      transactions: [...state.transactions],
      commissions: [...state.commissions],
      payouts: [...state.payouts]
    };
  }

  function subscribe(callback) {
    if (typeof callback !== "function") {
      return () => {};
    }

    listeners.add(callback);
    callback(getState());

    return () => listeners.delete(callback);
  }

  function updateState(changes) {
    state = { ...state, ...changes };

    for (const listener of listeners) {
      listener(getState());
    }
  }

  function status(message) {
    onStatus(message);
  }

  // ========================================
  // API COMMUNICATION
  // ========================================

  async function request(endpoint, method = "GET", data = null) {
    const token = await getToken();

    if (!token) {
      throw new Error("Sales administrator authentication required.");
    }

    const response = await fetch(API_BASE + endpoint, {
      method,
      cache: "no-store",
      headers: {
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: data === null ? undefined : JSON.stringify(data)
    });

    const result = await response.json();

    if (!response.ok || result.success === false) {
      throw new Error(
        result.error || "Sales API request failed."
      );
    }

    return result;
  }

  // ========================================
  // LOAD SALES ADMINISTRATION
  // ========================================

  async function refresh() {
    if (state.loading) return getState();

    updateState({ loading: true });
    status("Loading sales administration...");

    try {
      const identity = await request("/me");

      if (identity.user?.role !== "admin") {
        throw new Error("Administrator access required.");
      }

      const [
        repsData,
        leadsData,
        transactionsData,
        commissionsData,
        payoutsData
      ] = await Promise.all([
        request("/reps"),
        request("/leads"),
        request("/transactions"),
        request("/commissions"),
        request("/payouts")
      ]);

      updateState({
        representatives: repsData.reps || [],
        leads: leadsData.leads || [],
        transactions: transactionsData.transactions || [],
        commissions: commissionsData.commissions || [],
        payouts: payoutsData.payouts || [],
        connected: true,
        loading: false
      });

      status("Sales administration updated.");
      return getState();

    } catch (error) {
      updateState({
        connected: false,
        loading: false
      });

      status(error.message);
      throw error;
    }
  }

  // ========================================
  // REPRESENTATIVE MANAGEMENT
  // ========================================

  async function createRepresentative(data) {
    const result = await request("/reps", "POST", data);
    await refresh();
    return result;
  }

  // ========================================
  // LEAD MANAGEMENT
  // ========================================

  async function createLead(data) {
    const result = await request("/leads", "POST", data);
    await refresh();
    return result;
  }

  async function updateLead(id, data) {
    const result = await request(
      "/leads/" + encodeURIComponent(id),
      "PATCH",
      data
    );

    await refresh();
    return result;
  }

  // ========================================
  // SALES MANAGEMENT
  // ========================================

  async function recordSale(data) {
    const result = await request(
      "/transactions",
      "POST",
      data
    );

    await refresh();
    return result;
  }

  async function confirmSale(id) {
    const result = await request(
      "/transactions/" + encodeURIComponent(id) + "/status",
      "PATCH",
      { status: "confirmed" }
    );

    await refresh();
    return result;
  }

  async function recordRefund(id) {
    const result = await request(
      "/transactions/" + encodeURIComponent(id) + "/status",
      "PATCH",
      { status: "refunded" }
    );

    await refresh();
    return result;
  }

  // ========================================
  // COMMISSION MANAGEMENT
  // ========================================

  async function approveCommission(id) {
    const result = await request(
      "/commissions/" + encodeURIComponent(id) + "/approve",
      "PATCH",
      {}
    );

    await refresh();
    return result;
  }

  // ========================================
  // PAYOUT MANAGEMENT
  // ========================================

  async function recordPayout(data) {
    const result = await request(
      "/payouts",
      "POST",
      data
    );

    await refresh();
    return result;
  }

  // ========================================
  // DASHBOARD TOTALS
  // ========================================

  function getSummary() {
    const transactions = state.transactions;
    const commissions = state.commissions;
    const payouts = state.payouts;

    return {
      representatives: state.representatives.length,
      leads: state.leads.length,

      pendingSales: transactions.filter(
        sale => sale.status === "pending"
      ).length,

      confirmedSales: transactions.filter(
        sale => sale.status === "confirmed"
      ).length,

      confirmedRevenueCents: transactions
        .filter(sale => sale.status === "confirmed")
        .reduce(
          (total, sale) =>
            total + Number(sale.amount_cents || 0),
          0
        ),

      pendingCommissionsCents: commissions
        .filter(c => c.status === "pending")
        .reduce(
          (total, c) =>
            total + Number(c.amount_cents || 0),
          0
        ),

      approvedCommissionsCents: commissions
        .filter(c => c.status === "approved")
        .reduce(
          (total, c) =>
            total + Number(c.amount_cents || 0),
          0
        ),

      recordedPayoutsCents: payouts.reduce(
        (total, payout) =>
          total + Number(payout.amount_cents || 0),
        0
      )
    };
  }

  // ========================================
  // RESET
  // ========================================

  function reset() {
    updateState({
      representatives: [],
      leads: [],
      transactions: [],
      commissions: [],
      payouts: [],
      loading: false,
      connected: false
    });
  }

  // ========================================
  // PUBLIC CONTROLLER
  // ========================================

  return {
    refresh,
    reset,
    subscribe,
    getState,
    getSummary,

    createRepresentative,
    createLead,
    updateLead,

    recordSale,
    confirmSale,
    recordRefund,

    approveCommission,
    recordPayout
  };
}
