// GO TIME SALES TEAM WORKER
// D1 binding: DB
// Secret: SALES_ADMIN_KEY

const BASE = '/api/sales';

const ok = (data, status = 200) =>
  Response.json({ success: true, ...data }, {
    status,
    headers: { 'Cache-Control': 'no-store' }
  });

const fail = (error, status = 400) =>
  Response.json({ success: false, error }, { status });

const id = () => crypto.randomUUID();

const str = (v, n = 5000) =>
  typeof v === 'string' ? v.trim().slice(0, n) : '';

const validMoney = v =>
  Number.isSafeInteger(v) && v >= 0 && v <= 100000000000;

async function hash(v) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(v)
    )
  );
  return Array.from(bytes)
    .map(x => x.toString(16).padStart(2, '0'))
    .join('');
}

function newToken() {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(32))
  ).map(x => x.toString(16).padStart(2, '0')).join('');
}

async function auth(req, env) {
  const h = req.headers.get('Authorization') || '';
  if (!h.startsWith('Bearer ')) return null;

  const key = h.slice(7).trim();
  if (!key || key.length > 256) return null;

  const digest = await hash(key);
  if (digest === await hash(env.SALES_ADMIN_KEY)) {
    return { role: 'admin' };
  }

  const rep = await env.DB.prepare(
    "SELECT id,name FROM sales_reps WHERE token_hash=? AND status='active'"
  ).bind(digest).first();

  return rep
    ? { role: 'rep', id: rep.id, name: rep.name }
    : null;
}

async function input(req) {
  const raw = await req.text();
  if (raw.length > 16384) throw new Error('Request too large');

  const data = JSON.parse(raw);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new SyntaxError('Invalid object');
  }
  return data;
}

async function listing(env, user, kind) {
  const tables = {
    reps: 'sales_reps',
    leads: 'sales_leads',
    transactions: 'sales_transactions',
    commissions: 'sales_commissions',
    payouts: 'sales_payouts'
  };

  if (!Object.prototype.hasOwnProperty.call(tables, kind)) {
    return fail('Not found', 404);
  }

  if (kind === 'reps' && user.role !== 'admin') {
    return fail('Forbidden', 403);
  }

  const cols = kind === 'reps'
    ? 'id,name,email,commission_bps,status,created_at'
    : '*';

  const order = kind === 'payouts' ? 'paid_at' : 'created_at';
  const admin = user.role === 'admin';

  const query =
    `SELECT ${cols} FROM ${tables[kind]}` +
    (admin ? '' : ' WHERE rep_id=?') +
    ` ORDER BY ${order} DESC LIMIT 200`;

  const stmt = env.DB.prepare(query);
  const result = await (admin ? stmt : stmt.bind(user.id)).all();

  const data = { success: true };
  data[kind] = result.results || [];

  return Response.json(data);
}

async function createRep(env, d) {
  const name = str(d.name, 120);
  const email = str(d.email, 254).toLowerCase();
  const rate = d.commission_bps;

  if (
    !name ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !Number.isInteger(rate) ||
    rate < 0 ||
    rate > 10000
  ) {
    return fail('Invalid representative');
  }

  const repId = id();
  const access = newToken();

  await env.DB.prepare(
    'INSERT INTO sales_reps (id,name,email,token_hash,commission_bps) VALUES (?,?,?,?,?)'
  ).bind(
    repId, name, email, await hash(access), rate
  ).run();

  return ok({
    id: repId,
    access_token: access,
    message: 'Save this token securely; shown once.'
  }, 201);
}

async function createLead(env, d) {
  if (!str(d.customer_name, 120)) {
    return fail('Customer name required');
  }

  const rep = await env.DB.prepare(
    "SELECT id FROM sales_reps WHERE id=? AND status='active'"
  ).bind(str(d.rep_id, 100)).first();

  if (!rep) return fail('Representative not found', 404);

  const leadId = id();

  await env.DB.prepare(
    'INSERT INTO sales_leads (id,rep_id,customer_name,customer_email,customer_phone,product_interest,notes,next_followup) VALUES (?,?,?,?,?,?,?,?)'
  ).bind(
    leadId,
    rep.id,
    str(d.customer_name, 120),
    str(d.customer_email, 254),
    str(d.customer_phone, 40),
    str(d.product_interest, 120) || 'Go-Store',
    str(d.notes),
    str(d.next_followup, 40) || null
  ).run();

  return ok({ id: leadId }, 201);
}

async function updateLead(env, user, leadId, d) {
  if (!['new','contacted','qualified','won','lost'].includes(d.status)) {
    return fail('Invalid status');
  }

  const admin = user.role === 'admin';

  const query =
    'UPDATE sales_leads SET status=?,notes=?,next_followup=?,updated_at=CURRENT_TIMESTAMP WHERE id=?' +
    (admin ? '' : ' AND rep_id=?') +
    ' RETURNING id';

  const args = [
    d.status,
    str(d.notes),
    str(d.next_followup, 40) || null,
    leadId
  ];

  if (!admin) args.push(user.id);

  const row = await env.DB.prepare(query).bind(...args).first();
  return row ? ok({}) : fail('Lead not found', 404);
}

async function createSale(env, d) {
  if (
    !str(d.product_name, 150) ||
    !str(d.customer_name, 120) ||
    !validMoney(d.amount_cents)
  ) {
    return fail('Invalid sale');
  }

  const rep = await env.DB.prepare(
    "SELECT id,commission_bps FROM sales_reps WHERE id=? AND status='active'"
  ).bind(str(d.rep_id, 100)).first();

  if (!rep) return fail('Representative not found', 404);

  if (d.lead_id) {
    const lead = await env.DB.prepare(
      'SELECT id FROM sales_leads WHERE id=? AND rep_id=?'
    ).bind(d.lead_id, rep.id).first();

    if (!lead) return fail('Lead does not belong to representative');
  }

  const saleId = id();
  const commissionId = id();

  const commission = Math.round(
    d.amount_cents * rep.commission_bps / 10000
  );

  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO sales_transactions (id,rep_id,lead_id,product_name,customer_name,customer_email,amount_cents,external_payment_id,pocket_store_id) VALUES (?,?,?,?,?,?,?,?,?)'
    ).bind(
      saleId,
      rep.id,
      d.lead_id || null,
      str(d.product_name, 150),
      str(d.customer_name, 120),
      str(d.customer_email, 254),
      d.amount_cents,
      str(d.external_payment_id, 200) || null,
      str(d.pocket_store_id, 100) || null
    ),
    env.DB.prepare(
      'INSERT INTO sales_commissions (id,sale_id,rep_id,rate_bps,amount_cents) VALUES (?,?,?,?,?)'
    ).bind(
      commissionId, saleId, rep.id, rep.commission_bps, commission
    )
  ]);

  return ok({
    sale_id: saleId,
    status: 'pending',
    commission_cents: commission
  }, 201);
}

async function saleStatus(env, saleId, status) {
  if (!['confirmed','refunded'].includes(status)) {
    return fail('Invalid status');
  }

  const sale = await env.DB.prepare(
    'SELECT status FROM sales_transactions WHERE id=?'
  ).bind(saleId).first();

  if (!sale) return fail('Sale not found', 404);

  const previous = status === 'confirmed' ? 'pending' : 'confirmed';
  if (sale.status !== previous) {
    return fail('Invalid sale transition', 409);
  }

  const commission = await env.DB.prepare(
    'SELECT status FROM sales_commissions WHERE sale_id=?'
  ).bind(saleId).first();

  if (status === 'refunded' && commission?.status === 'paid') {
    return fail('Paid commission needs reconciliation', 409);
  }

  await env.DB.batch([
    env.DB.prepare(
      'UPDATE sales_transactions SET status=? WHERE id=? AND status=?'
    ).bind(status, saleId, previous),
    env.DB.prepare(
      "UPDATE sales_commissions SET status=? WHERE sale_id=? AND status!='paid'"
    ).bind(status === 'refunded' ? 'void' : 'pending', saleId)
  ]);

  return ok({ status });
}

async function approve(env, commissionId) {
  const row = await env.DB.prepare(
    "UPDATE sales_commissions SET status='approved' WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM sales_transactions WHERE id=sales_commissions.sale_id AND status='confirmed') RETURNING id"
  ).bind(commissionId).first();

  return row
    ? ok({})
    : fail('Commission cannot be approved', 409);
}

async function payout(env, d) {
  const ids = d.commission_ids;

  if (
    !str(d.rep_id, 100) ||
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 50 ||
    ids.some(x => typeof x !== 'string') ||
    new Set(ids).size !== ids.length ||
    !str(d.payment_reference, 200)
  ) {
    return fail('Invalid payout or missing payment reference');
  }

  const marks = ids.map(() => '?').join(',');

  const rows = await env.DB.prepare(
    `SELECT id,amount_cents FROM sales_commissions WHERE rep_id=? AND status='approved' AND id IN (${marks})`
  ).bind(d.rep_id, ...ids).all();

  if (rows.results.length !== ids.length) {
    return fail('Commissions not approved', 409);
  }

  const payoutId = id();
  const total = rows.results.reduce(
    (sum, r) => sum + r.amount_cents, 0
  );

  const statements = [
    env.DB.prepare(
      'INSERT INTO sales_payouts (id,rep_id,amount_cents,payment_reference) VALUES (?,?,?,?)'
    ).bind(
      payoutId, d.rep_id, total, str(d.payment_reference, 200)
    )
  ];

  for (const r of rows.results) {
    statements.push(
      env.DB.prepare(
        'INSERT INTO sales_payout_items (payout_id,commission_id) VALUES (?,?)'
      ).bind(payoutId, r.id)
    );

    statements.push(
      env.DB.prepare(
        "UPDATE sales_commissions SET status='paid' WHERE id=? AND rep_id=? AND status='approved'"
      ).bind(r.id, d.rep_id)
    );
  }

  await env.DB.batch(statements);

  return ok({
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

    if (path !== BASE && !path.startsWith(BASE + '/')) {
      return fail('Endpoint not found', 404);
    }

    if (!env.DB || !env.SALES_ADMIN_KEY) {
      return fail('Worker configuration incomplete', 503);
    }

    try {
      const user = await auth(request, env);
      if (!user) return fail('Unauthorized', 401);

      if (request.method === 'GET') {
        if (path === BASE + '/me') {
          return ok({ user });
        }

        return listing(env, user, path.slice(BASE.length + 1));
      }

      if (!['POST','PATCH'].includes(request.method)) {
        return fail('Method not allowed', 405);
      }

      const d = await input(request);

      if (request.method === 'POST') {
        if (user.role !== 'admin') {
          return fail('Forbidden', 403);
        }

        if (path === BASE + '/reps') return createRep(env, d);
        if (path === BASE + '/leads') return createLead(env, d);
        if (path === BASE + '/transactions') return createSale(env, d);
        if (path === BASE + '/payouts') return payout(env, d);
      }

      if (request.method === 'PATCH') {
        const lead = path.match(
          /^\/api\/sales\/leads\/([a-f0-9-]+)$/
        );

        if (lead) {
          return updateLead(env, user, lead[1], d);
        }

        if (user.role !== 'admin') {
          return fail('Forbidden', 403);
        }

        const sale = path.match(
          /^\/api\/sales\/transactions\/([a-f0-9-]+)\/status$/
        );

        if (sale) {
          return saleStatus(env, sale[1], d.status);
        }

        const commission = path.match(
          /^\/api\/sales\/commissions\/([a-f0-9-]+)\/approve$/
        );

        if (commission) {
          return approve(env, commission[1]);
        }
      }

      return fail('Endpoint not found', 404);

    } catch (err) {
      console.error('Sales API error', err);

      if (err instanceof SyntaxError) {
        return fail('Invalid JSON', 400);
      }

      if (err.message === 'Request too large') {
        return fail('Request too large', 413);
      }

      return fail('Request failed', 500);
    }
  }
};
