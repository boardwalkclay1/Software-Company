export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Backend API
    if (url.pathname.startsWith("/api/")) {
      return Response.json({
        success: false,
        message: "Go Time API endpoint not configured."
      }, { status: 404 });
    }

    // Serve the Go Time website
    return env.ASSETS.fetch(request);
  }
};
