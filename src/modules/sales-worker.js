// GO TIME SALES TEAM WORKER
// D1: env.DB
// Secret: env.SALES_ADMIN_KEY

const BASE = "/api/sales";

const send = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });

const fail = (error, status = 400) =>
  send({ success: false, error }, status);

const uid = () => crypto.randomUUID();

const text = (v, max = 5000) =>
  typeof v === "string" ? v.slice(0, max).trim() : "";

const validMoney = v =>
  Number.isSafeInteger(v) && v >= 0 && v <= 100000000000;

async function hash(value) {
  const bytes = new TextEncoder().encode(value);
  const result = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(result))
    .map(x => x.toString(16).padStart(2, "0")).join("");
}

function newToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map(x => x.toString(16).padStart(2, "0")).join("");
}

async function auth(request, env) {
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Bearer ")) return null;

  const key = header.slice(7).trim();
  if (!key || key.length > 256) return null;

  if (await hash(key) === await hash(env.SALES_ADMIN_KEY)) {
    return { role: "admin" };
  }

  const rep = await env.DB.prepare(`
    SELECT id, name FROM sales_reps
    WHERE token_hash = ? AND status = 'active'
  `).bind(await hash(key)).first();

  return rep ? { role: "rep", ...rep } : null;
}

async function readBody(request) {
  const raw = await request.text();
  if (raw.length > 16384) throw new Error("Request too large");
  const data = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new SyntaxError("Invalid JSON object");
  }
  return data;
}

async function list(env, user, resource) {
  const tables = {
    reps: "sales_reps",
    leads: "sales_leads",
    transactions: "sales_transactions",
    commissions: "sales_commissions",
    payouts: "sales_payouts"
  };

  if (!Object.hasOwn(tables, resource)) return fail("Not found", 404);
  if (resource === "reps" && user.role !== "admin") {
    return fail("Forbidden", 403);
  }

  const table = tables[resource];
  const order = resource === "payouts" ? "paid_at" : "created_at";
  const admin = user.role === "admin";

  const columns = resource === "reps"
    ? "id,name,email,commission_bps,status,created_at"
    : "*";

  const sql = `SELECT ${columns} FROM ${table}` +
    (admin ? "" : " WHERE rep_id = ?") +
    ` ORDER BY ${order} DESC LIMIT 200`;

  const stmt = env.DB.prepare(sql);
  const result = await (admin ? stmt : stmt.bind(user.id)).all();

  return send({ success: true, [resource\]: result.results });
}

async function createRep(env, d) {
  const name = text(d.name, 120);
  const email = text(d.email, 254).toLowerCase();
  const rate = d.commission_bps;

  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !Number.isInteger(rate) || rate < 0 || rate > 10000) {
    return fail("Invalid representative");
  }

  const id = uid();
  const accessToken = newToken();

  await env.DB.prepare(`
    INSERT INTO sales_reps
    (id,name,email,token_hash,commission_bps)
    VALUES (?,?,?,?,?)
  `).bind(id, name, email, await hash(accessToken), rate).run();

  return send({
    success: true, id, access_token: accessToken,
    message: "Save this token securely. It is shown once."
  }, 201);
}

async function createLead(env, d) {
  const name = text(d.customer_name, 120);
  if (!name) return fail("Customer name required");

  const rep = await env.DB.prepare(`
    SELECT id FROM sales_reps
    WHERE id = ? AND status = 'active'
  `).bind(d.rep_id || "").first();

  if (!rep) return fail("Representative not found", 404);

  const id = uid();

  await env.DB.prepare(`
    INSERT INTO sales_leads
    (id,rep_id,customer_name,customer_email,
     customer_phone,product_interest,notes,next_followup)
    VALUES (?,?,?,?,?,?,?,?)
  `).bind(
    id, rep.id, name, text(d.customer_email, 254),
    text(d.customer_phone, 40),
    text(d.product_interest, 120) || "Go-Store",
    text(d.notes), text(d.next_followup, 40) || null
  ).run();

  return send({ success: true, id }, 201);
}

async function updateLead(env, user, id, d) {
  const statuses = ["new","contacted","qualified","won","lost"];
  if (!statuses.includes(d.status)) return fail("Invalid status");

  const stmt = env.DB.prepare(`
    UPDATE sales_leads SET
      status = ?, notes = ?, next_followup = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  ` + (user.role === "admin" ? "" : " AND rep_id = ?") +
  " RETURNING id");

  const args = [
    d.status, text(d.notes),
    text(d.next_followup, 40) || null, id
  ];
  if (user.role !== "admin") args.push(user.id);

  const result = await stmt.bind(...args).first();
  return result ? send({ success: true }) : fail("Lead not found", 404);
}

async function createSale(env, d) {
  if (!text(d.product_name, 150) ||
      !text(d.customer_name, 120) ||
      !validMoney(d.amount_cents)) {
    return fail("Invalid sale");
  }

  const rep = await env.DB.prepare(`
    SELECT id,commission_bps FROM sales_reps
    WHERE id = ? AND status = 'active'
  `).bind(d.rep_id || "").first();

  if (!rep) return fail("Representative not found", 404);

  if (d.lead_id) {
    const lead = await env.DB.prepare(`
      SELECT id FROM sales_leads WHERE id = ? AND rep_id = ?
    `).bind(d.lead_id, rep.id).first();
    if (!lead) return fail("Lead does not belong to representative");
  }

  const saleId = uid();
  const commissionId = uid();
  const amount = Math.round(
    d.amount_cents * rep.commission_bps / 10000
  );

  await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO sales_transactions
      (id,rep_id,lead_id,product_name,customer_name,
       customer_email,amount_cents,external_payment_id,pocket_store_id)
      VALUES (?,?,?,?,?,?,?,?,?)
    `).bind(
      saleId, rep.id, d.lead_id || null,
      text(d.product_name, 150), text(d.customer_name, 120),
      text(d.customer_email, 254), d.amount_cents,
      text(d.external_payment_id, 200) || null,
      text(d.pocket_store_id, 100) || null
    ),
    env.DB.prepare(`
      INSERT INTO sales_commissions
      (id,sale_id,rep_id,rate_bps,amount_cents)
      VALUES (?,?,?,?,?)
    `).bind(
      commissionId, saleId, rep.id, rep.commission_bps, amount
    )
  ]);

  return send({
    success: true, sale_id: saleId,
    status: "pending", commission_cents: amount
  }, 201);
}

async function saleStatus(env, id, status) {
  if (!["confirmed","refunded"].includes(status)) {
    return fail("Invalid status");
  }

  const sale = await env.DB.prepare(`
    SELECT status FROM sales_transactions WHERE id = ?
  `).bind(id).first();

  if (!sale) return fail("Sale not found", 404);

  if ((status === "confirmed" && sale.status !== "pending") ||
      (status === "refunded" && sale.status !== "confirmed")) {
    return fail("Invalid sale transition", 409);
  }

  if (status === "refunded") {
    const commission = await env.DB.prepare(`
      SELECT status FROM sales_commissions WHERE sale_id = ?
    `).bind(id).first();
    if (commission?.status === "paid") {
      return fail("Paid commission needs reconciliation", 409);
    }
  }

  // Guard the status transition at write time.
  const previous = status === "confirmed" ? "pending" : "confirmed";
  const result = await env.DB.prepare(`
    UPDATE sales_transactions SET status = ?
    WHERE id = ? AND status = ?
    RETURNING id
  `).bind(status, id, previous).first();

  if (!result) return fail("Sale status changed", 409);

  await env.DB.prepare(`
    UPDATE sales_commissions SET status = ?
    WHERE sale_id = ? AND status != 'paid'
  `).bind(status === "refunded" ? "void" : "pending", id).run();

  return send({ success: true, status });
}

async function approve(env, id) {
  const result = await env.DB.prepare(`
    UPDATE sales_commissions SET status = 'approved'
    WHERE id = ? AND status = 'pending'
      AND EXISTS (
        SELECT 1 FROM sales_transactions
        WHERE id = sales_commissions.sale_id
          AND status = 'confirmed'
      )
    RETURNING id
  `).bind(id).first();

  return result
    ? send({ success: true })
    : fail("Commission cannot be approved", 409);
}

async function payout(env, d) {
  if (!text(d.rep_id, 100) ||
      !Array.isArray(d.commission_ids) ||
      !d.commission_ids.length ||
      d.commission_ids.length > 50 ||
      d.commission_ids.some(x => typeof x !== "string") ||
      new Set(d.commission_ids).size !== d.commission_ids.length ||
      !text(d.payment_reference, 200)) {
    return fail("Invalid payout or missing payment reference");
  }

  const marks = d.commission_ids.map(() => "?").join(",");
  const result = await env.DB.prepare(`
    SELECT id,amount_cents FROM sales_commissions
    WHERE rep_id = ? AND status = 'approved'
      AND id IN (${marks})
  `).bind(d.rep_id, ...d.commission_ids).all();

  if (result.results.length !== d.commission_ids.length) {
    return fail("Commissions not approved", 409);
  }

  const id = uid();
  const total = result.results.reduce(
    (sum, x) => sum + x.amount_cents, 0
  );

  const statements = [
    env.DB.prepare(`
      INSERT INTO sales_payouts
      (id,rep_id,amount_cents,payment_reference)
      VALUES (?,?,?,?)
    `).bind(id, d.rep_id, total, text(d.payment_reference, 200))
  ];

  for (const row of result.results) {
    statements.push(env.DB.prepare(`
      INSERT INTO sales_payout_items (payout_id,commission_id)
      SELECT ?,id FROM sales_commissions
      WHERE id = ? AND rep_id = ? AND status = 'approved'
    `).bind(id, row.id, d.rep_id));

    statements.push(env.DB.prepare(`
      UPDATE sales_commissions SET status = 'paid'
      WHERE id = ? AND rep_id = ? AND status = 'approved'
    `).bind(row.id, d.rep_id));
  }

  await env.DB.batch(statements);

  return send({ success: true, payout_id: id, amount_cents: total }, 201);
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
        return list(env, user, path.slice(BASE.length + 1));
      }

      if (!["POST","PATCH"].includes(request.method)) {
        return fail("Method not allowed", 405);
      }

      const d = await readBody(request);

      if (request.method === "POST") {
        if (user.role !== "admin") return fail("Forbidden", 403);

        if (path === BASE + "/reps") return createRep(env, d);
        if (path === BASE + "/leads") return createLead(env, d);
        if (path === BASE + "/transactions") return createSale(env, d);
        if (path === BASE + "/payouts") return payout(env, d);
      }

      if (request.method === "PATCH") {
        const lead = path.match(
          /^\/api\/sales\/leads\/([a-f0-9-]+)$/
        );
        if (lead) return updateLead(env, user, lead[1], d);

        if (user.role !== "admin") return fail("Forbidden", 403);

        const sale = path.match(
          /^\/api\/sales\/transactions\/([a-f0-9-]+)\/status$/
        );
        if (sale) return saleStatus(env, sale[1], d.status);

        const commission = path.match(
          /^\/api\/sales\/commissions\/([a-f0-9-]+)\/approve$/
        );
        if (commission) return approve(env, commission[1]);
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

// END OF SALES WORKER
