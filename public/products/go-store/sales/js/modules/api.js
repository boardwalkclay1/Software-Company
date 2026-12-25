"use strict";

export class SalesAPI {
  constructor() {
    this.base = "/api/sales";
    this.token = "";
  }

  setToken(token) {
    this.token = typeof token === "string"
      ? token.trim()
      : "";
  }

  clearToken() {
    this.token = "";
  }

  isAuthenticated() {
    return this.token.length > 0;
  }

  async request(endpoint, options = {}) {
    if (!this.isAuthenticated()) {
      throw new Error("Please sign in to access sales data.");
    }

    const response = await fetch(this.base + endpoint, {
      method: options.method || "GET",
      cache: "no-store",
      headers: {
        "Authorization": "Bearer " + this.token,
        "Content-Type": "application/json"
      },
      body: options.data
        ? JSON.stringify(options.data)
        : undefined
    });

    const data = await response.json();

    if (!response.ok || data.success === false) {
      throw new Error(
        data.error || "Sales API request failed."
      );
    }

    return data;
  }

  // Representative identity
  async getMe() {
    return this.request("/me");
  }

  // Sales representatives (admin only)
  async getRepresentatives() {
    return this.request("/reps");
  }

  async createRepresentative(data) {
    return this.request("/reps", {
      method: "POST",
      data
    });
  }

  // Leads
  async getLeads() {
    return this.request("/leads");
  }

  async createLead(data) {
    return this.request("/leads", {
      method: "POST",
      data
    });
  }

  async updateLead(id, data) {
    return this.request(
      "/leads/" + encodeURIComponent(id),
      { method: "PATCH", data }
    );
  }

  // Sales
  async getTransactions() {
    return this.request("/transactions");
  }

  async createTransaction(data) {
    return this.request("/transactions", {
      method: "POST",
      data
    });
  }

  async updateTransactionStatus(id, status) {
    return this.request(
      "/transactions/" + encodeURIComponent(id) + "/status",
      {
        method: "PATCH",
        data: { status }
      }
    );
  }

  // Commissions
  async getCommissions() {
    return this.request("/commissions");
  }

  async approveCommission(id) {
    return this.request(
      "/commissions/" + encodeURIComponent(id) + "/approve",
      {
        method: "PATCH",
        data: {}
      }
    );
  }

  // Payouts
  async getPayouts() {
    return this.request("/payouts");
  }

  async recordPayout(data) {
    return this.request("/payouts", {
      method: "POST",
      data
    });
  }
}
