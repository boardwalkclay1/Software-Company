// ==========================================
// GO TIME SALES TEAM WORKER
// D1 binding: DB
// Secret: SALES_ADMIN_KEY
// ==========================================

const BASE = "/api/sales";

// ==========================================
// RESPONSE HELPERS
// ==========================================

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function fail(message, status = 400) {
  return reply({ success: false, error: message }, status);
}

function validText(value, max = 200) {
  return typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= max;
}

function optionalText(value, max = 5000) {
  return typeof value === "string"
    ? value.slice(0, max)
    : "";
}

function validCents(value) {
  return Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 100000000000;
}

function id() {
  return crypto.randomUUID();
}

// ==========================================
// AUTHENTICATION
// ==========================================

async function hash(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);

  return Array.from(new Uint8Array(digest))
    .map(x => x.toString(16).padStart(2, "0"))
    .join("");
}

function token() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));

  return Array.from(bytes)
    .map(x => x.toString(16).padStart(2, "0"))
    .join("");
}

async function authenticate(request, env) {
  const header = request.headers.get("Authorization") || "";

  if (!header.startsWith("Bearer ")) return null;

  const key = header.slice(7).trim();

  if (!key || key.length > 256) return null;

  if (env.SALES_ADMIN_KEY) {
    const provided = await hash(key);
    const expected = await hash(env.SALES_ADMIN_KEY);

    if (provided === expected) {
      return { role: "admin" };
    }
  }

  const keyHash = await hash(key);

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

function requireAdmin(user) {
  return user && user.role === "admin";
}

// ==========================================
// REQUEST BODY
// ==========================================

async function body(request) {
  if (Number(request.headers.get("Content-Length") || 0) > 16384) {
    throw new Error("Request too large");
  }

  const text = await request.text();

  if (text.length > 16384) {
    throw new Error("Request too large");
  }

  return JSON.parse(text);
}

// ==========================================
// CREATE SALES REPRESENTATIVE
// ==========================================

async function createRep(env, data) {
  if (
    !validText(data.name, 120) ||
    !validText(data.email, 254) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email) ||
    !Number.isInteger(data.commission_bps) ||
    data.commission_bps < 0 ||
    data.commission_bps > 10000
  ) {
    return fail("Invalid representative information");
  }

  const repId = id();
  const accessToken = token();

  await env.DB.prepare(`
    INSERT INTO sales_reps
      (id, name, email, token_hash, commission_bps)
    VALUES (?, ?, ?, ?, ?)
  `).bind(
    repId,
    data.name.trim(),
    data.email.trim().toLowerCase(),
    await hash(accessToken),
    data.commission_bps
  ).run();

  return reply({
    success: true,
    id: repId,
    access_token: accessToken,
    message: "Save this token securely. It is shown once."
  }, 201);
}

// ==========================================
// CREATE SALES LEAD
// ==========================================

async function createLead(env, data) {
  const rep = await env.DB.prepare(`
    SELECT id FROM sales_reps
    WHERE id = ? AND status = 'active'
  `).bind(data.rep_id).first();

  if (!rep || !validText(data.customer_name, 120)) {
    return fail("Invalid lead or representative");
  }

  const leadId = id();

  await env.DB.prepare(`
    INSERT INTO sales_leads
      (id, rep_id, customer_name, customer_email,
       customer_phone, product_interest, notes, next_followup)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    leadId,
    data.rep_id,
    data.customer_name.trim(),
    optionalText(data.customer_email, 254),
    optionalText(data.customer_phone, 40),
    optionalText(data.product_interest, 120) || "Go-Store",
    optionalText(data.notes),
    data.next_followup || null
  ).run();

  return reply({
    success: true,
    id: leadId
  }, 201);
}

// ==========================================
// UPDATE SALES LEAD
// ==========================================

async function updateLead(env, user, leadId, data) {
  const lead = await env.DB.prepare(`
    SELECT * FROM sales_leads WHERE id = ?
  `).bind(leadId).first();

  if (!lead) return fail("Lead not found", 404);

  if (user.role !== "admin" && lead.rep_id !== user.id) {
    return fail("Forbidden", 403);
  }

  const allowed = [
    "new",
    "contacted",
    "qualified",
    "won",
    "lost"
  ];

  if (!allowed.includes(data.status)) {
    return fail("Invalid lead status");
  }

  await env.DB.prepare(`
    UPDATE sales_leads
    SET status = ?, notes = ?, next_followup = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).bind(
    data.status,
    optionalText(data.notes),
    data.next_followup || null,
    leadId
  ).run();

  return reply({ success: true });
}

// ==========================================
// CREATE SALE
// ==========================================

async function createSale(env, data) {
  if (
    !validText(data.product_name, 150) ||
    !validText(data.customer_name, 120) ||
    !validCents(data.amount_cents)
  ) {
    return fail("Invalid sale");
  }

  const rep = await env.DB.prepare(`
    SELECT id, commission_bps
    FROM sales_reps
    WHERE id = ? AND status = 'active'
  `).bind(data.rep_id).first();

  if (!rep) {
    return fail("Representative not found", 404);
  }

  if (data.lead_id) {
    const lead = await env.DB.prepare(`
      SELECT id FROM sales_leads
      WHERE id = ? AND rep_id = ?
    `).bind(data.lead_id, rep.id).first();

    if (!lead) {
      return fail("Lead does not belong to representative");
    }
  }

  const saleId = id();
  const commissionId = id();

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
      data.product_name.trim(),
      data.customer_name.trim(),
      optionalText(data.customer_email, 254),
      data.amount_cents,
      data.external_payment_id || null,
      data.pocket_store_id || null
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

  return reply({
    success: true,
    sale_id: saleId,
    status: "pending",
    commission_cents: commission
  }, 201);
}

// ==========================================
// CHANGE SALE STATUS
// ==========================================

async function changeSaleStatus(env, saleId, status) {
  if (!["confirmed", "refunded"].includes(status)) {
    return fail("Invalid sale status");
  }

  const sale = await env.DB.prepare(`
    SELECT status
    FROM sales_transactions
    WHERE id = ?
  `).bind(saleId).first();

  if (!sale) return fail("Sale not found", 404);

  if (
    sale.status !== "pending" &&
    status === "confirmed"
  ) {
    return fail(
      "Only pending sales can be confirmed",
      409
    );
  }

  if (
    sale.status !== "confirmed" &&
    status === "refunded"
  ) {
    return fail(
      "Only confirmed sales can be refunded",
      409
    );
  }

  if (status === "refunded") {
    const commission = await env.DB.prepare(`
      SELECT status
      FROM sales_commissions
      WHERE sale_id = ?
    `).bind(saleId).first();

    if (commission?.status === "paid") {
      return fail(
        "Paid commission requires manual reconciliation",
        409
      );
    }
  }

  await env.DB.batch([
    env.DB.prepare(`
      UPDATE sales_transactions
      SET status = ?
      WHERE id = ?
    `).bind(status, saleId),

    env.DB.prepare(`
      UPDATE sales_commissions
      SET status = ?
      WHERE sale_id = ?
    `).bind(
      status === "confirmed" ? "pending" : "void",
      saleId
    )
  ]);

  return reply({
    success: true,
    status
  });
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
        SELECT 1
        FROM sales_transactions
        WHERE id = sales_commissions.sale_id
          AND status = 'confirmed'
      )
    RETURNING id
  `).bind(commissionId).first();

  if (!result) {
    return fail(
      "Commission cannot be approved",
      409
    );
  }

  return reply({ success: true });
}

// ==========================================
// RECORD PAYOUT
// ==========================================

async function recordPayout(env, data) {
  if (
    !validText(data.rep_id, 100) ||
    !Array.isArray(data.commission_ids) ||
    data.commission_ids.length === 0 ||
    data.commission_ids.length > 50 ||
    new Set(data.commission_ids).size !==
      data.commission_ids.length
  ) {
    return fail("Invalid payout");
  }

  const placeholders =
    data.commission_ids.map(() => "?").join(",");

  const rows = await env.DB.prepare(`
    SELECT id, amount_cents
    FROM sales_commissions
    WHERE rep_id = ?
      AND status = 'approved'
      AND id IN (${placeholders})
  `).bind(
    data.rep_id,
    ...data.commission_ids
  ).all();

  if (
    rows.results.length !==
    data.commission_ids.length
  ) {
    return fail(
      "One or more commissions are not approved",
      409
    );
  }

  const payoutId = id();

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
      optionalText(data.payment_reference, 200)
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
          AND status = 'approved'
      `).bind(item.id)
    );
  }

  await env.DB.batch(statements);

  return reply({
    success: true,
    payout_id: payoutId,
    amount_cents: total
  }, 201);
}

// ==========================================
// LIST DATA
// ==========================================

async function listData(env, user, type) {
  const admin = user.role === "admin";

  if (type === "reps") {
    if (!admin) return fail("Forbidden", 403);

    const result = await env.DB.prepare(`
      SELECT id, name, email, commission_bps,
             status, created_at
      FROM sales_reps
      ORDER BY created_at DESC
      LIMIT 200
    `).all();

    return reply({
      success: true,
      reps: result.results
    });
  }

  if (type === "leads") {
    const sql = admin
      ? `SELECT * FROM sales_leads
         ORDER BY created_at DESC LIMIT 200`
      : `SELECT * FROM sales_leads
         WHERE rep_id = ?
         ORDER BY created_at DESC LIMIT 200`;

    const stmt = env.DB.prepare(sql);

    const result = await (
      admin ? stmt : stmt.bind(user.id)
    ).all();

    return reply({
      success: true,
      leads: result.results
    });
  }

  if (type === "transactions") {
    const sql = admin
      ? `SELECT * FROM sales_transactions
         ORDER BY created_at DESC LIMIT 200`
      : `SELECT * FROM sales_transactions
         WHERE rep_id = ?
         ORDER BY created_at DESC LIMIT 200`;

    const stmt = env.DB.prepare(sql);

    const result = await (
      admin ? stmt : stmt.bind(user.id)
    ).all();

    return reply({
      success: true,
      transactions: result.results
    });
  }

  if (type === "commissions") {
    const sql = admin
      ? `SELECT * FROM sales_commissions
         ORDER BY created_at DESC LIMIT 200`
      : `SELECT * FROM sales_commissions
         WHERE rep_id = ?
         ORDER BY created_at DESC LIMIT 200`;

    const stmt = env.DB.prepare(sql);

    const result = await (
      admin ? stmt : stmt.bind(user.id)
    ).all();

    return reply({
      success: true,
      commissions: result.results
    });
  }

  if (type === "payouts") {
    const sql = admin
      ? `SELECT * FROM sales_payouts
         ORDER BY paid_at DESC LIMIT 200`
      : `SELECT * FROM sales_payouts
         WHERE rep_id = ?
         ORDER BY paid_at DESC LIMIT 200`;

    const stmt = env.DB.prepare(sql);

    const result = await (
      admin ? stmt : stmt.bind(user.id)
    ).all();

    return reply({
      success: true,
      payouts: result.results
    });
  }

  return fail("Unknown resource", 404);
}

// ==========================================
// MAIN ROUTER
// ==========================================

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (
      path !== BASE &&
      !path.startsWith(BASE + "/")
    ) {
      return fail("Endpoint not found", 404);
    }

    if (!env.DB || !env.SALES_ADMIN_KEY) {
      return fail(
        "Worker configuration incomplete",
        503
      );
    }

    try {
      const user = await authenticate(request, env);

      if (!user) {
        return fail("Unauthorized", 401);
      }

      // ====================================
      // GET REQUESTS
      // ====================================

      if (request.method === "GET") {
        if (path === BASE + "/me") {
          return reply({
            success: true,
            user
          });
        }

        const resource = path.slice(BASE.length + 1);

        return listData(env, user, resource);
      }

      // ====================================
      // METHOD VALIDATION
      // ====================================

      if (
        request.method !== "POST" &&
        request.method !== "PATCH"
      ) {
        return fail("Method not allowed", 405);
      }

      const data = await body(request);

      // ====================================
      // POST REQUESTS
      // ====================================

      if (request.method === "POST") {
        if (!requireAdmin(user)) {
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

      // ====================================
      // PATCH REQUESTS
      // ====================================

      if (request.method === "PATCH") {
        const leadMatch = path.match(
          /^\/api\/sales\/leads\/([a-f0-9-]+)$/
        );

        if (leadMatch) {
          return updateLead(
            env,
            user,
            leadMatch[1],
            data
          );
        }

        if (!requireAdmin(user)) {
          return fail("Forbidden", 403);
        }

        const saleMatch = path.match(
          /^\/api\/sales\/transactions\/([a-f0-9-]+)\/status$/
        );

        if (saleMatch) {
          return changeSaleStatus(
            env,
            saleMatch[1],
            data.status
          );
        }

        const commissionMatch = path.match(
          /^\/api\/sales\/commissions\/([a-f0-9-]+)\/approve$/
        );

        if (commissionMatch) {
          return approveCommission(
            env,
            commissionMatch[1]
          );
        }
      }

      return fail("Endpoint not found", 404);

    } catch (err) {
      console.error("Sales API error", err);

      if (err instanceof SyntaxError) {
        return fail("Invalid JSON", 400);
      }

      if (err.message === "Request too large") {
