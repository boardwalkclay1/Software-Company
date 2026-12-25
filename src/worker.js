// ==========================================
// GO TIME - MAIN WORKER
// ==========================================

import pocketWorker from "./modules/pocket-worker.js";
import salesWorker from "./modules/sales-worker.js";

export default {
  async fetch(request, env, ctx) {

    const url = new URL(request.url);
    const path = url.pathname;

    // ======================================
    // POCKET PAGE API
    // ======================================

    if (
      path === "/api/pocket" ||
      path.startsWith("/api/pocket/")
    ) {
      return pocketWorker.fetch(request, env, ctx);
    }

    // ======================================
    // SALES TEAM API
    // ======================================

    if (
      path === "/api/sales" ||
      path.startsWith("/api/sales/")
    ) {
      return salesWorker.fetch(request, env, ctx);
    }

    // ======================================
    // UNKNOWN API ENDPOINT
    // ======================================

    if (path.startsWith("/api/")) {
      return Response.json(
        {
          success: false,
          message: "Go Time API endpoint not configured."
        },
        { status: 404 }
      );
    }

    // ======================================
    // SERVE GO TIME WEBSITE
    // ======================================

    return env.ASSETS.fetch(request);
  }
};
