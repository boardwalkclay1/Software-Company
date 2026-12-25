"use strict";

export class SalesAPI {
  constructor() {
    this.base = "/api/sales";
    this.token = "";
  }

  setToken(token) {
    this.token = String(token || "").trim();
  }

  clearToken() {
    this.token = "";
  }

  isAuthenticated() {
    return Boolean(this.token);
  }

  async request(path, method = "GET", data = null) {
    if (!this.token) {
      throw new Error("Sales login required.");
    }

    const response = await fetch(this.base + path, {
      method,
      cache: "no-store",
      headers: {
        "Authorization": "Bearer " + this.token,
        "Content-Type": "application/json"
      },
      body: data === null ? undefined : JSON.stringify(data)
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.error || "Request failed.");
    }

    return result;
  }

  getMe() { return this.request("/me"); }
  getRepresentatives() { return this.request("/reps"); }
  getLeads() { return this.request("/leads"); }
  getTransactions() { return this.request("/transactions"); }
  getCommissions() { return this.request("/commissions"); }
  getPayouts() { return this.request("/payouts"); }

  createRepresentative(data) {
    return this.request("/reps", "POST", data);
  }

  createLead(data) {
    return this.request("/leads", "POST", data);
  }

  updateLead(id, data) {
    return this.request(
      "/leads/" + encodeURIComponent(id),
      "PATCH",
      data
    );
  }

  createTransaction(data) {
    return this.request("/transactions", "POST", data);
  }

  updateTransactionStatus(id, status) {
    return this.request(
      "/transactions/" + encodeURIComponent(id) + "/status",
      "PATCH",
      { status }
    );
  }

  approveCommission(id) {
    return this.request(
      "/commissions/" + encodeURIComponent(id) + "/approve",
      "PATCH",
      {}
    );
  }

  recordPayout(data) {
    return this.request("/payouts", "POST", data);
  }
}
