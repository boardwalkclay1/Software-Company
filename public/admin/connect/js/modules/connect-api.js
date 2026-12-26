// GO TIME CONNECT - ADMIN API

const BASE = "/api/connect/stats";

let adminKey = "";

export const ConnectAPI = {
  setKey(key) {
    adminKey = String(key || "").trim();
  },

  clearKey() {
    adminKey = "";
  },

  hasKey() {
    return Boolean(adminKey);
  },

  async get(endpoint) {
    if (!adminKey) {
      throw new Error("Enter your statistics admin key.");
    }

    const response = await fetch(`${BASE}/${endpoint}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${adminKey}`,
        Accept: "application/json"
      },
      cache: "no-store"
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(
        data.error || data.message || `API error ${response.status}`
      );
    }

    return data;
  },

  overview() {
    return this.get("overview");
  },

  daily() {
    return this.get("daily");
  },

  users() {
    return this.get("users");
  },

  features() {
    return this.get("features");
  }
};
