// ==========================================
// GO TIME SALES TEAM WORKER
// D1: env.DB
// Secret: env.SALES_ADMIN_KEY
// ==========================================

const BASE = "/api/sales";

function send(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

function fail(error, status = 400) {
  return send({ success: false, error }, status);
}

function uid() {
  return crypto.randomUUID();
}

function text(value, max = 5000) {
  return typeof value === "string"
    ? value.trim().slice(0, max)
    : "";
}

function validMoney(value) {
  return Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 100000000000;
}

async function hash(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);

  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));

  return Array.from(bytes)
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

// ==========================================
// AUTHENTICATION
// ==========================================

async function auth(request, env) {
  const header = request.headers.get("Authorization") || "";

  if (!header.startsWith("Bearer ")) return null;

  const key = header.slice(7).trim();

  if (!key || key.length > 256) return null;

  const keyHash = await hash(key);

  if (keyHash === await hash(env.SALES_ADMIN_KEY)) {
    return { role: "admin" };
  }

  const rep = await env.DB.prepare(`
    SELECT id, name
    FROM sales_reps
    WHERE token_hash = ?
      AND status = 'active'
  `).bind(keyHash).first();

  return rep
    ? { role: "rep", id: rep.id, name: rep.name }
    : null;
}

async function readBody(request) {
  const raw = await request.text();

  if (raw.length > 16384) {
    throw new Error("Request too large");
  }

  const data = JSON.parse(raw);

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new SyntaxError("Invalid JSON object");
  }

  return data;
}

// ==========================================
// LIST SALES DATA
// ==========================================

async function listData(env, user, resource) {
  const tables = {
    reps: "sales_reps",
    leads: "sales_leads",
    transactions: "sales_transactions",
    commissions: "sales_commissions",
    payouts: "sales_payouts"
  };

  if (!Object.prototype.hasOwnProperty.call(tables, resource)) {
    return fail("Not found", 404);
  }

  const admin = user.role === "admin";

  if (resource === "reps" && !admin) {
    return fail("Forbidden", 403);
  }

  const table = tables[resource];
  const order = resource === "payouts" ? "paid_at" : "created_at";

  const columns = resource === "reps"
    ? "id,name,email,commission_bps,status,created_at"
    : "*";

  const sql = `SELECT ${columns} FROM ${table}` +
    (admin ? "" : " WHERE rep_id = ?") +
    ` ORDER BY ${order} DESC LIMIT 200`;

  const stmt = env.DB.prepare(sql);
  const result = await (admin ? stmt : stmt.bind(user.id)).all();

  return send({
    success: true,
    [resource\]: result.results
  });
}

// ==========================================
// CREATE SALES REPRESENTATIVE
// ==========================================

async function createRep(env, data) {
  const name = text(data.name, 120);
  const email = text(data.email, 254).toLowerCase();
  const rate = data.commission_bps;

  if (
    !name ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !Number.isInteger(rate) ||
    rate < 0 ||
    rate > 10000
  ) {
    return fail("Invalid representative");
  }

  const repId = uid();
  const accessToken = newToken();

  await env.DB.prepare(`
    INSERT INTO sales_reps
      (id, name, email, token_hash, commission_bps)
    VALUES (?, ?, ?, ?, ?)
  `).bind(
    repId,
    name,
    email,
    await hash(accessToken),
    rate
  ).run();

  return send({
    success: true,
    id: repId,
    access_token: accessToken,
    message: "Save this token securely. It is shown once."
  }, 201);
}

// ==========================================
// CREATE LEAD
// ==========================================

async function createLead(env, data) {
  const name = text(data.customer_name, 120);

  if (!name) return fail("Customer name required");

  const rep = await env.DB.prepare(`
    SELECT id
    FROM sales_reps
    WHERE id = ? AND status = 'active'
  `).bind(data.rep_id || "").first();

  if (!rep) return fail("Representative not found", 404);

  const leadId = uid();

  await env.DB.prepare(`
    INSERT INTO sales_leads
      (id, rep_id, customer_name, customer_email,
       customer_phone, product_interest, notes, next_followup)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    leadId,
    rep.id,
    name,
    text(data.customer_email, 254),
    text(data.customer_phone, 40),
    text(data.product_interest, 120) || "Go-Store",
    text(data.notes),
    text(data.next_followup, 40) || null
  ).run();

  return send({ success: true, id: leadId }, 201);
}

// ==========================================
// UPDATE LEAD
// ==========================================

async function updateLead(env, user, leadId, data) {
  const statuses = [
    "new", "contacted", "qualified", "won", "lost"
  ];

  if (!statuses.includes(data.status)) {
    return fail("Invalid status");
  }

  const sql = `
    UPDATE sales_leads
    SET status = ?,
        notes = ?,
        next_followup = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  ` + (user.role === "admin" ? "" : " AND rep_id = ?") +
    " RETURNING id";

  const args = [
    data.status,
    text(data.notes),
    text(data.next_followup, 40) || null,
    leadId
  ];

  if (user.role !== "admin") args.push(user.id);

  const result = await env.DB.prepare(sql)
    .bind(...args)
    .first();

  return result
    ? send({ success: true })
    : fail("Lead not found", 404);
}

// ==========================================
// CREATE SALE
// ==========================================

async function createSale(env, data) {
  if (
    !text(data.product_name, 150) ||
    !text(data.customer_name, 120) ||
    !validMoney(data.amount_cents)
  ) {
    return fail("Invalid sale");
  }

  const rep = await env.DB.prepare(`
    SELECT id, commission_bps
    FROM sales_reps
    WHERE id = ? AND status = 'active'
  `).bind(data.rep_id || "").first();

  if (!rep) return fail("Representative not found", 404);

  if (data.lead_id) {
    const lead = await env.DB.prepare(`
      SELECT id FROM sales_leads
      WHERE id = ? AND rep_id = ?
    `).bind(data.lead_id, rep.id).first();

    if (!lead) {
      return fail("Lead does not belong to representative");
    }
  }

  const saleId = uid();
  const commissionId = uid();

  const commission = Math.round(
    data.amount_cents * rep.commission_bps / 10000
  );

  await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO sales_transactions
        (id, rep_id, lead_id, product_name, customer_name,
         customer_email, amount_cents, external_payment_id,
         pocket_store_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      saleId,
      rep.id,
      data.lead_id || null,
      text(data.product_name, 150),
      text(data.customer_name, 120),
      text(data.customer_email, 254),
      data.amount_cents,
      text(data.external_payment_id, 200) || null,
      text(data.pocket_store_id, 100) || null
    ),

    env.DB.prepare(`
      INSERT INTO sales_commissions
        (id, sale_id, rep_id, rate_bps, amount_cents)
      VALUES (?, ?, ?, ?, ?)
    `).bind(
      commissionId,
      saleId,
      rep.id,
      rep.commission_bps,
      commission
    )
  ]);

  return send({
    success: true,
    sale_id: saleId,
    status: "pending",
    commission_cents: commission
  }, 201);
}

// ==========================================
// CHANGE SALE STATUS
// ==========================================

async function saleStatus(env, saleId, status) {
  if (!["confirmed", "refunded"].includes(status)) {
    return fail("Invalid status");
  }

  const sale = await env.DB.prepare(`
    SELECT status
    FROM sales_transactions
    WHERE id = ?
  `).bind(saleId).first();

  if (!sale) return fail("Sale not found", 404);

  const previous = status === "confirmed"
    ? "pending"
    : "confirmed";

  if (sale.status !== previous) {
    return fail("Invalid sale transition", 409);
  }

  if (status === "refunded") {
    const commission = await env.DB.prepare(`
      SELECT status
      FROM sales_commissions
      WHERE sale_id = ?
    `).bind(saleId).first();

    if (commission?.status === "paid") {
      return fail("Paid commission needs reconciliation", 409);
    }
  }

  // Guard the transition and commission update together.
  await env.DB.batch([
    env.DB.prepare(`
      UPDATE sales_transactions
      SET status = ?
      WHERE id = ? AND status = ?
    `).bind(status, saleId, previous),

    env.DB.prepare(`
      UPDATE sales_commissions
      SET status = ?
      WHERE sale_id = ? AND status != 'paid'
    `).bind(
      status === "refunded" ? "void" : "pending",
      saleId
    )
  ]);

  return send({ success: true, status });
}

// ==========================================
// APPROVE COMMISSION
// ==========================================

async function approveCommission(env, commissionId) {
  const result = await env.DB.prepare(`
    UPDATE sales_commissions
    SET status = 'approved'
    WHERE id = ?
      AND status = 'pending'
      AND EXISTS (
        SELECT 1 FROM sales_transactions
        WHERE id = sales_commissions.sale_id
          AND status = 'confirmed'
      )
    RETURNING id
  `).bind(commissionId).first();

  return result
    ? send({ success: true })
    : fail("Commission cannot be approved", 409);
}

// ==========================================
// RECORD PAYOUT
// ==========================================

async function recordPayout(env, data) {
  const ids = data.commission_ids;

  if (
    !text(data.rep_id, 100) ||
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > 50 ||
    ids.some(value => typeof value !== "string") ||
    new Set(ids).size !== ids.length ||
    !text(data.payment_reference, 200)
  ) {
    return fail("Invalid payout or missing payment reference");
  }

  const placeholders = ids.map(() => "?").join(",");

  const rows = await env.DB.prepare(`
    SELECT id, amount_cents
    FROM sales_commissions
    WHERE rep_id = ?
      AND status = 'approved'
      AND id IN (${placeholders})
  `).bind(data.rep_id, ...ids).all();

  if (rows.results.length !== ids.length) {
    return fail("Commissions not approved", 409);
  }

  const payoutId = uid();

  const total = rows.results.reduce(
    (sum, item) => sum + item.amount_cents,
    0
  );

  const statements = [
    env.DB.prepare(`
      INSERT INTO sales_payouts
        (id, rep_id, amount_cents, payment_reference)
      VALUES (?, ?, ?, ?)
    `).bind(
      payoutId,
      data.rep_id,
      total,
      text(data.payment_reference, 200)
    )
  ];

  for (const item of rows.results) {
    statements.push(
      env.DB.prepare(`
        INSERT INTO sales_payout_items
          (payout_id, commission_id)
        VALUES (?, ?)
      `).bind(payoutId, item.id)
    );

    statements.push(
      env.DB.prepare(`
        UPDATE sales_commissions
        SET status = 'paid'
        WHERE id = ?
          AND rep_id = ?
          AND status = 'approved'
      `).bind(item.id, data.rep_id)
    );
  }

  await env.DB.batch(statements);

  return send({
    success: true,
    payout_id: payoutId,
    amount_cents: total
  }, 201);
}

// ==========================================
// MAIN ROUTER
// ==========================================

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;

    if (path !== BASE && !path.startsWith(BASE + "/")) {
      return fail("Endpoint not found", 404);
    }

    if (!env.DB || !env.SALES_ADMIN_KEY) {
      return fail("Worker configuration incomplete", 503);
    }

    try {
      const user = await auth(request, env);

      if (!user) return fail("Unauthorized", 401);

      if (request.method === "GET") {
        if (path === BASE + "/me") {
          return send({ success: true, user });
        }

        return listData(
          env,
          user,
          path.slice(BASE.length + 1)
        );
      }

      if (!["POST", "PATCH"].includes(request.method)) {
        return fail("Method not allowed", 405);
      }

      const data = await readBody(request);

      if (request.method === "POST") {
        if (user.role !== "admin") {
          return fail("Forbidden", 403);
        }

        if (path === BASE + "/reps") {
          return createRep(env, data);
        }

        if (path === BASE + "/leads") {
          return createLead(env, data);
        }

        if (path === BASE + "/transactions") {
          return createSale(env, data);
        }

        if (path === BASE + "/payouts") {
          return recordPayout(env, data);
        }
      }

      if (request.method === "PATCH") {
        const lead = path.match(
          /^\/api\/sales\/leads\/([a-f0-9-]+)$/
        );

        if (lead) {
          return updateLead(env, user, lead[1], data);
        }

        if (user.role !== "admin") {
          return fail("Forbidden", 403);
        }

        const sale = path.match(
          /^\/api\/sales\/transactions\/([a-f0-9-]+)\/status$/
        );

        if (sale) {
          return saleStatus(env, sale[1], data.status);
        }

        const commission = path.match(
          /^\/api\/sales\/commissions\/([a-f0-9-]+)\/approve$/
        );

        if (commission) {
          return approveCommission(env, commission[1]);
        }
      }

      return fail("Endpoint not found", 404);

    } catch (err) {
      console.error("Sales Worker error:", err);

      if (err instanceof SyntaxError) {
        return fail("Invalid JSON", 400);
      }

      if (err.message === "Request too large") {
        return fail("Request too large", 413);
      }

      return fail("Request failed", 500);
    }
  }
};

// ==========================================
// END OF SALES-WORKER.JS
// ==========================================
