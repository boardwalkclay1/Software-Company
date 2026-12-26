// Go Time Connect - Accounts Module

export const Accounts = {
  getProfile(data) {
    return data.profile;
  },

  updateProfile(data, name) {
    const cleanName = String(name || "").trim();

    if (!cleanName || cleanName.length > 40) {
      throw new Error("Display name must be 1-40 characters.");
    }

    data.profile.name = cleanName;
    return data.profile;
  },

  initials(name) {
    return String(name || "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(word => word.charAt(0).toUpperCase())
      .join("") || "GT";
  },

  validateUsername(username) {
    return /^[a-z0-9_.-]{2,40}$/.test(
      String(username || "").toLowerCase()
    );
  },

  getStatus() {
    return {
      authenticated: false,
      mode: "local-demo",
      backendConnected: false
    };
  }
};
