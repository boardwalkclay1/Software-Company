/*
  GO TIME CONNECT - STATISTICS MODULE
  D1 binding: env.DB
  Admin secret: env.CONNECT_STATS_KEY
*/

const reply = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });

const count = async (db, sql, ...params) => {
  const row = await db.prepare(sql).bind(...params).first();
  return Number(row?.total || 0);
};

export async function recordConnectActivity(
  env,
  userId,
  eventType
) {
  if (!env.DB || !userId) return;

  const allowed = [
    "login",
    "register",
    "message",
    "conversation",
    "call",
    "contact",
    "heartbeat"
  ];

  if (!allowed.includes(eventType)) return;

  await env.DB.prepare(`
    INSERT INTO connect_activity
    (id, user_id, event_type)
    VALUES (?, ?, ?)
  `).bind(
    crypto.randomUUID(),
    userId,
    eventType
  ).run();
}

export async function handleConnectStatsRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method;

  if (!env.DB) {
    return reply({ success: false, error: "DB binding missing" }, 503);
  }

  // Admin authentication is required for every statistics endpoint.
  if (!env.CONNECT_STATS_KEY) {
    return reply({
      success: false,
      error: "Statistics admin secret not configured"
    }, 503);
  }

  const authorization = request.headers.get("Authorization") || "";
  const expected = `Bearer ${env.CONNECT_STATS_KEY}`;

  const encoder = new TextEncoder();
  const supplied = encoder.encode(authorization);
  const required = encoder.encode(expected);

  let difference = supplied.length ^ required.length;
  const length = Math.max(supplied.length, required.length);

  for (let i = 0; i < length; i++) {
    difference |= (supplied[i] || 0) ^ (required[i] || 0);
  }

  if (difference !== 0) {
    return reply({
      success: false,
      error: "Unauthorized"
    }, 401);
  }

  if (method !== "GET") {
    return reply({ success: false, error: "Method not allowed" }, 405);
  }

  try {
    const db = env.DB;

    if (path === "/api/connect/stats/overview") {
      const [
        users,
        active24h,
        active7d,
        active30d,
        online,
        messages,
        messagesToday,
        conversations,
        calls,
        activeCalls,
        contacts,
        radioChannels
      ] = await Promise.all([
        count(db, `
          SELECT COUNT(*) total FROM connect_users
          WHERE status = 'active'
        `),
        count(db, `
          SELECT COUNT(DISTINCT user_id) total
          FROM connect_activity
          WHERE created_at >= datetime('now', '-1 day')
        `),
        count(db, `
          SELECT COUNT(DISTINCT user_id) total
          FROM connect_activity
          WHERE created_at >= datetime('now', '-7 days')
        `),
        count(db, `
          SELECT COUNT(DISTINCT user_id) total
          FROM connect_activity
          WHERE created_at >= datetime('now', '-30 days')
        `),
        count(db, `
          SELECT COUNT(DISTINCT user_id) total
          FROM connect_activity
          WHERE event_type = 'heartbeat'
            AND created_at >= datetime('now', '-2 minutes')
        `),
        count(db, `
          SELECT COUNT(*) total FROM connect_messages
          WHERE deleted_at IS NULL
        `),
        count(db, `
          SELECT COUNT(*) total FROM connect_messages
          WHERE created_at >= date('now')
            AND deleted_at IS NULL
        `),
        count(db, `
          SELECT COUNT(*) total FROM connect_conversations
        `),
        count(db, `
          SELECT COUNT(*) total FROM connect_calls
        `),
        count(db, `
          SELECT COUNT(*) total FROM connect_calls
          WHERE status = 'active'
        `),
        count(db, `
          SELECT COUNT(*) total FROM connect_contacts
        `),
        count(db, `
          SELECT COUNT(*) total FROM connect_radio_channels
          WHERE status = 'active'
        `)
      ]);

      return reply({
        success: true,
        generated_at: new Date().toISOString(),
        stats: {
          registered_users: users,
          active_24h: active24h,
          active_7d: active7d,
          active_30d: active30d,
          recently_online: online,
          total_messages: messages,
          messages_today: messagesToday,
          conversations,
          total_calls: calls,
          active_calls: activeCalls,
          saved_contacts: contacts,
          radio_channels: radioChannels
        }
      });
    }

    if (path === "/api/connect/stats/daily") {
      const { results } = await db.prepare(`
        SELECT
          date(created_at) AS day,
          COUNT(*) AS events,
          COUNT(DISTINCT user_id) AS users,
          SUM(CASE WHEN event_type = 'login' THEN 1 ELSE 0 END)
            AS logins,
          SUM(CASE WHEN event_type = 'message' THEN 1 ELSE 0 END)
            AS message_events,
          SUM(CASE WHEN event_type = 'call' THEN 1 ELSE 0 END)
            AS call_events
        FROM connect_activity
        WHERE created_at >= datetime('now', '-30 days')
        GROUP BY date(created_at)
        ORDER BY day ASC
      `).all();

      return reply({ success: true, daily: results });
    }

    if (path === "/api/connect/stats/users") {
      const { results } = await db.prepare(`
        SELECT
          u.id,
          u.username,
          u.display_name,
          u.status,
          u.created_at,
          MAX(a.created_at) AS last_activity,
          COUNT(a.id) AS activity_events
        FROM connect_users u
        LEFT JOIN connect_activity a ON a.user_id = u.id
        GROUP BY u.id
        ORDER BY last_activity DESC, u.created_at DESC
        LIMIT 100
      `).all();

      return reply({ success: true, users: results });
    }

    if (path === "/api/connect/stats/features") {
      const { results } = await db.prepare(`
        SELECT event_type, COUNT(*) AS total,
               COUNT(DISTINCT user_id) AS unique_users
        FROM connect_activity
        GROUP BY event_type
        ORDER BY total DESC
      `).all();

      return reply({ success: true, features: results });
    }

    return reply({
      success: false,
      error: "Statistics endpoint not found"
    }, 404);

  } catch (error) {
    console.error("Connect stats error:", error);
    return reply({
      success: false,
      error: "Statistics query failed"
    }, 500);
  }
}
