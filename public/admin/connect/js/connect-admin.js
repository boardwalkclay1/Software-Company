// ==========================================
// GO TIME CONNECT - ADMIN CONTROLLER
// ==========================================

import { ConnectAPI } from "./modules/connect-api.js";
import { ConnectStats } from "./modules/connect-stats.js";
import { ConnectUsers } from "./modules/connect-users.js";
import { ConnectCharts } from "./modules/connect-charts.js";
import { ConnectExports } from "./modules/connect-exports.js";

const $ = id => document.getElementById(id);

const state = {
  connected: false,
  overview: null,
  daily: [],
  users: [],
  features: []
};

function toast(message) {
  const element = $("adminToast");
  element.textContent = message;
  element.classList.add("show");
}

function setConnection(connected) {
  state.connected = connected;

  $("systemStatus").textContent =
    connected ? "Statistics connected" : "Not connected";

  $("footerConnectionStatus").textContent =
    connected ? "Connected" : "Disconnected";

  const indicator = document.querySelector(".status-indicator");
  if (indicator) {
    indicator.classList.toggle("connected", connected);
  }
}

function setView(view) {
  const titles = {
    overview: ["Overview", "Connect platform statistics"],
    users: ["Users", "Registered accounts and activity"],
    activity: ["Activity", "Recorded platform activity"],
    messages: ["Messaging", "Message and conversation statistics"],
    calls: ["Calls", "Calling statistics"],
    radio: ["Radio Channels", "Radio network statistics"],
    reports: ["Reports", "Export statistics"],
    settings: ["Settings", "Statistics API connection"]
  };

  if (!titles[view]) return;

  document.querySelectorAll(".view").forEach(section => {
    section.classList.toggle(
      "active",
      section.id === `${view}View`
    );
  });

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.view === view
    );
  });

  $("pageTitle").textContent = titles[view][0];
  $("pageSubtitle").textContent = titles[view][1];
}

async function loadDashboard() {
  if (!ConnectAPI.hasKey()) {
    setConnection(false);
    setView("settings");
    toast("Enter your statistics admin key.");
    return;
  }

  $("refreshBtn").disabled = true;
  $("refreshBtn").textContent = "Loading...";

  try {
    const [overview, daily, users, features] = await Promise.all([
      ConnectAPI.overview(),
      ConnectAPI.daily(),
      ConnectAPI.users(),
      ConnectAPI.features()
    ]);

    state.overview = overview;
    state.daily = daily.daily || [];
    state.users = users.users || [];
    state.features = features.features || [];

    ConnectStats.render(overview.stats);
    ConnectStats.renderActivity(state.daily);
    ConnectStats.renderFeatureSummary(state.features);

    ConnectUsers.setUsers(state.users);

    ConnectCharts.daily(state.daily);
    ConnectCharts.features(state.features);

    $("lastUpdated").textContent =
      "Updated " + new Date().toLocaleTimeString();

    setConnection(true);
    toast("Statistics updated.");

  } catch (error) {
    setConnection(false);
    toast(error.message || "Unable to load statistics.");
  } finally {
    $("refreshBtn").disabled = false;
    $("refreshBtn").textContent = "Refresh";
  }
}

function connectDashboard() {
  const key = $("adminKey").value.trim();

  if (!key) {
    toast("Enter your admin key.");
    return;
  }

  ConnectAPI.setKey(key);
  loadDashboard();
}

function disconnectDashboard() {
  ConnectAPI.clearKey();
  $("adminKey").value = "";

  state.connected = false;
  state.overview = null;
  state.daily = [];
  state.users = [];
  state.features = [];

  setConnection(false);
  toast("Dashboard disconnected.");
}

function initNavigation() {
  document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => {
      setView(button.dataset.view);
    });
  });
}

function initExports() {
  $("exportOverviewBtn").addEventListener("click", () => {
    if (!state.overview) {
      toast("Load statistics first.");
      return;
    }

    ConnectExports.overview(state.overview);
  });

  $("exportActivityBtn").addEventListener("click", () => {
    if (!state.connected) {
      toast("Load statistics first.");
      return;
    }

    ConnectExports.activity(state.daily);
  });

  $("exportUsersBtn").addEventListener("click", () => {
    if (!state.connected) {
      toast("Load statistics first.");
      return;
    }

    ConnectExports.users(state.users);
  });
}

function init() {
  initNavigation();
  initExports();
  ConnectUsers.init();

  $("refreshBtn").addEventListener("click", loadDashboard);
  $("connectApiBtn").addEventListener("click", connectDashboard);
  $("disconnectApiBtn").addEventListener(
    "click",
    disconnectDashboard
  );

  setConnection(false);
  setView("settings");
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
