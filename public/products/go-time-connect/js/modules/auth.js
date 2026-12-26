// ==========================================
// GO TIME CONNECT - AUTH MODULE
// ==========================================

const API = "/api/connect";
const TOKEN_KEY = "gt_connect_token";
const USER_KEY = "gt_connect_user";

export const Auth = {

  getToken() {
    return sessionStorage.getItem(TOKEN_KEY);
  },

  getUser() {
    try {
      return JSON.parse(
        sessionStorage.getItem(USER_KEY) || "null"
      );
    } catch {
      return null;
    }
  },

  saveSession(data) {
    if (!data?.token || !data?.user) {
      throw new Error("Invalid authentication session.");
    }

    sessionStorage.setItem(TOKEN_KEY, data.token);
    sessionStorage.setItem(
      USER_KEY,
      JSON.stringify(data.user)
    );
  },

  clearSession() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  },

  async request(endpoint, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set("Accept", "application/json");

    if (options.body !== undefined) {
      headers.set("Content-Type", "application/json");
    }

    const token = this.getToken();

    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    let response;

    try {
      response = await fetch(`${API}${endpoint}`, {
        ...options,
        headers,
        cache: "no-store"
      });
    } catch {
      throw new Error("Unable to connect to Go Time Connect.");
    }

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error("Invalid server response.");
    }

    if (!response.ok || !data.success) {
      throw new Error(
        data.message ||
        data.error ||
        `Request failed (${response.status}).`
      );
    }

    return data;
  },

  async register(displayName, username, password) {
    const data = await this.request("/register", {
      method: "POST",
      body: JSON.stringify({
        display_name: displayName,
        username,
        password
      })
    });

    this.saveSession(data);
    return data.user;
  },

  async login(username, password) {
    const data = await this.request("/login", {
      method: "POST",
      body: JSON.stringify({
        username,
        password
      })
    });

    this.saveSession(data);
    return data.user;
  },

  async validate() {
    if (!this.getToken()) return null;

    try {
      const data = await this.request("/me");

      sessionStorage.setItem(
        USER_KEY,
        JSON.stringify(data.user)
      );

      return data.user;
    } catch (error) {
      // Do not discard a session during a temporary outage.
      if (
        error.message.includes("Authentication required") ||
        error.message.includes("Unauthorized")
      ) {
        this.clearSession();
      }

      throw error;
    }
  },

  async logout() {
    try {
      if (this.getToken()) {
        await this.request("/logout", {
          method: "POST"
        });
      }
    } finally {
      this.clearSession();
    }
  }
};
