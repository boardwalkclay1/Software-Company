// ==========================================
// GO TIME - POCKET PAGE WORKER
// Cloudflare Workers + D1 + R2
// ==========================================
//
// Actual Go Time bindings:
// DB         = go-time D1 database
// GO_TIME_R2 = go-time-assets R2 bucket
//
// Public read-only API.
// ==========================================

const API_PREFIX = "/api/pocket";

// ==========================================
// RESPONSE HELPERS
// ==========================================

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    }
  });
}

function error(message, status = 400) {
  return json({
    success: false,
    error: message
  }, status);
}

// ==========================================
// VALIDATION
// ==========================================

function validSlug(slug) {
  return typeof slug === "string" &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) &&
    slug.length <= 64;
}

function validImageKey(key) {
  return typeof key === "string" &&
    key.length > 0 &&
    key.length <= 500 &&
    !key.includes("..") &&
    !key.startsWith("/") &&
    !key.includes("\\") &&
    !key.split("/").includes(".");
}

function safeSocialLinks(value) {
  try {
    const links = JSON.parse(value || "[]");

    if (!Array.isArray(links)) return [];

    return links.filter(item =>
      item &&
      typeof item.name === "string" &&
      typeof item.url === "string" &&
      /^https:\/\//i.test(item.url)
    ).slice(0, 10);

  } catch {
    return [];
  }
}

// ==========================================
// PUBLIC STORE LOOKUP
// ==========================================

async function getStore(db, slug) {
  return db.prepare(`
    SELECT
      id,
      slug,
      name,
      description,
      about,
      logo_key,
      banner_key,
      background_color,
      accent_color,
      text_color,
      layout,
      social_links,
      currency
    FROM pocket_stores
    WHERE slug = ?
      AND published = 1
    LIMIT 1
  `).bind(slug).first();
}

// ==========================================
// PUBLIC PRODUCT LOOKUP
// ==========================================

async function getProducts(db, storeId) {
  const result = await db.prepare(`
    SELECT
      id,
      name,
      description,
      price_cents,
      image_key,
      category,
      stock_quantity,
      featured,
      sort_order
    FROM pocket_products
    WHERE store_id = ?
      AND visible = 1
    ORDER BY
      featured DESC,
      sort_order ASC,
      created_at DESC
    LIMIT 200
  `).bind(storeId).all();

  return result.results || [];
}

// ==========================================
// IMAGE URL
// ==========================================

function imageUrl(request, storeId, key) {
  if (!key || !validImageKey(key)) return "";

  const url = new URL(request.url);

  return url.origin +
    API_PREFIX +
    "/images/" +
    encodeURIComponent(storeId) +
    "/" +
    key.split("/").map(encodeURIComponent).join("/");
}

// ==========================================
// PUBLIC STORE RESPONSE
// ==========================================

async function publicStore(request, env, slug) {
  if (!validSlug(slug)) {
    return error("Invalid store address", 400);
  }

  const store = await getStore(env.DB, slug);

  if (!store) {
    return error("Store not found", 404);
  }

  const rows = await getProducts(env.DB, store.id);

  const products = rows.map(product => ({
    id: product.id,
    name: product.name,
    description: product.description || "",
    price: product.price_cents / 100,
    price_cents: product.price_cents,

    image: imageUrl(
      request,
      store.id,
      product.image_key
    ),

    category: product.category || "",
    stock_quantity: product.stock_quantity,
    featured: Boolean(product.featured)
  }));

  return json({
    success: true,

    store: {
      id: store.id,
      slug: store.slug,
      name: store.name,
      description: store.description || "",
      about: store.about || "",

      logo: imageUrl(
        request,
        store.id,
        store.logo_key
      ),

      banner: imageUrl(
        request,
        store.id,
        store.banner_key
      ),

      backgroundColor: store.background_color,
      accent: store.accent_color,
      textColor: store.text_color,
      layout: store.layout,
      currency: store.currency,

      social: safeSocialLinks(store.social_links)
    },

    products
  });
}

// ==========================================
// PUBLIC IMAGE DELIVERY
// ==========================================

async function publicImage(request, env, path) {

  // Actual Cloudflare R2 binding
  if (!env.GO_TIME_R2) {
    return error("Image storage unavailable", 503);
  }

  let decodedPath;

  try {
    decodedPath = decodeURIComponent(path);
  } catch {
    return error("Invalid image path", 400);
  }

  const segments = decodedPath.split("/");

  if (segments.length < 2) {
    return error("Invalid image path", 400);
  }

  const storeId = segments.shift();
  const key = segments.join("/");

  if (
    !validImageKey(key) ||
    !/^[a-zA-Z0-9_-]{1,100}$/.test(storeId)
  ) {
    return error("Invalid image path", 400);
  }

  // Confirm the image belongs to a published
  // store and is referenced publicly.

  const store = await env.DB.prepare(`
    SELECT id
    FROM pocket_stores
    WHERE id = ?
      AND published = 1
      AND (
        logo_key = ?
        OR banner_key = ?
        OR EXISTS (
          SELECT 1
          FROM pocket_products
          WHERE store_id = pocket_stores.id
            AND image_key = ?
            AND visible = 1
        )
      )
    LIMIT 1
  `).bind(
    storeId,
    key,
    key,
    key
  ).first();

  if (!store) {
    return error("Image not found", 404);
  }

  // R2 object naming convention:
  // stores/{storeId}/{imageKey}

  const objectKey = `stores/${storeId}/${key}`;

  // Correct R2 binding
  const object = await env.GO_TIME_R2.get(objectKey);

  if (!object) {
    return error("Image not found", 404);
  }

  const contentType =
    object.httpMetadata?.contentType || "";

  const allowedTypes = [
    "image/png",
    "image/jpeg",
    "image/webp",
    "image/gif"
  ];

  if (!allowedTypes.includes(contentType)) {
    return error("Unsupported image type", 415);
  }

  return new Response(object.body, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

// ==========================================
// MAIN WORKER
// ==========================================

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    try {

      // ====================================
      // DATABASE CHECK
      // ====================================

      if (!env.DB) {
        return error("Database not configured", 503);
      }

      // ====================================
      // HEALTH CHECK
      // ====================================

      if (
        path === API_PREFIX + "/health" &&
        request.method === "GET"
      ) {
        await env.DB.prepare("SELECT 1").first();

        return json({
          success: true,
          service: "Go Time Pocket Page",
          database: "connected",
          imageStorage: env.GO_TIME_R2
            ? "connected"
            : "unavailable"
        });
      }

      // ====================================
      // PUBLIC STOREFRONT
      // ====================================

      if (
        path.startsWith(API_PREFIX + "/stores/") &&
        request.method === "GET"
      ) {
        const slug = path.slice(
          (API_PREFIX + "/stores/").length
        );

        return publicStore(request, env, slug);
      }

      // ====================================
      // PUBLIC IMAGES
      // ====================================

      if (
        path.startsWith(API_PREFIX + "/images/") &&
        request.method === "GET"
      ) {
        const imagePath = path.slice(
          (API_PREFIX + "/images/").length
        );

        return publicImage(request, env, imagePath);
      }

      // ====================================
      // BLOCK UNSUPPORTED WRITES
      // ====================================

      if (request.method !== "GET") {
        return error("Method not allowed", 405);
      }

      return error(
        "Pocket Page endpoint not found",
        404
      );

    } catch (err) {
      console.error("Pocket Page API error:", err);

      return error("Internal server error", 500);
    }
  }
};

// ==========================================
// END OF POCKET-WORKER.JS
// ==========================================
