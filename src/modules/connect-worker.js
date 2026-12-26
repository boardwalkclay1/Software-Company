/*
  GO TIME CONNECT - MAIN API MODULE

  Routes: /api/connect/*
  D1 binding: env.DB

  Statistics:
  src/modules/connect-stats-worker.js
*/

import {
  recordConnectActivity,
  handleConnectStatsRequest
} from "./connect-stats-worker.js";

const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });

const fail = (message, status = 400) =>
  json({ success: false, message }, status);

const uid = () => crypto.randomUUID();

const hex = bytes =>
  Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");

async function sha256(text) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  );
  return hex(new Uint8Array(digest));
}

async function passwordHash(password, salt = null) {
  const s = salt || hex(crypto.getRandomValues(new Uint8Array(16)));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: new TextEncoder().encode(s),
    iterations: 210000,
    hash: "SHA-256"
  }, key, 256);

  return `pbkdf2$210000$${s}$${hex(new Uint8Array(bits))}`;
}

async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");

  if (parts.length !== 4 ||
      parts[0] !== "pbkdf2" ||
      parts[1] !== "210000") return false;

  const actual = await passwordHash(password, parts[2]);
  const a = new TextEncoder().encode(actual);
  const b = new TextEncoder().encode(stored);

  if (a.length !== b.length) return false;

  let difference = 0;
  for (let i = 0; i < a.length; i++) {
    difference |= a[i] ^ b[i];
  }

  return difference === 0;
}

async function readBody(request) {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    throw new Error("JSON body required");
  }

  const text = await request.text();
  if (text.length > 20000) throw new Error("Request too large");

  return JSON.parse(text);
}

async function session(db, userId) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(
    Date.now() + 30 * 86400000
  ).toISOString();

  await db.prepare(`
    INSERT INTO connect_sessions
    (id, user_id, token_hash, expires_at)
    VALUES (?, ?, ?, ?)
  `).bind(uid(), userId, await sha256(token), expires).run();

  return { token, expires_at: expires };
}

async function auth(request, db) {
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Bearer ")) return null;

  const token = header.slice(7).trim();
  if (!/^[a-f0-9]{64}$/.test(token)) return null;

  return db.prepare(`
    SELECT u.id, u.username, u.display_name
    FROM connect_sessions s
    JOIN connect_users u ON u.id = s.user_id
    WHERE s.token_hash = ?
      AND s.revoked_at IS NULL
      AND s.expires_at > ?
      AND u.status = 'active'
  `).bind(await sha256(token), new Date().toISOString()).first();
}

async function register(db, body, env) {
  const username = String(body.username || "").trim().toLowerCase();
  const name = String(body.display_name || "").trim();
  const password = String(body.password || "");

  if (!/^[a-z0-9_.-]{3,30}$/.test(username)) {
    return fail("Invalid username");
  }

  if (!name || name.length > 40) {
    return fail("Invalid display name");
  }

  if (password.length < 12 || password.length > 128) {
    return fail("Password must be 12-128 characters");
  }

  const exists = await db.prepare(
    "SELECT id FROM connect_users WHERE username = ?"
  ).bind(username).first();

  if (exists) return fail("Username unavailable", 409);

  const id = uid();

  try {
    await db.prepare(`
      INSERT INTO connect_users
      (id, username, display_name, password_hash)
      VALUES (?, ?, ?, ?)
    `).bind(
      id, username, name, await passwordHash(password)
    ).run();
  } catch {
    return fail("Registration failed", 409);
  }

  const loginSession = await session(db, id);
  await recordConnectActivity(env, id, "register");

  return json({
    success: true,
    user: { id, username, display_name: name },
    ...loginSession
  }, 201);
}

async function login(db, body, env) {
  const username = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "");

  const user = await db.prepare(`
    SELECT id, username, display_name, password_hash
    FROM connect_users
    WHERE username = ? AND status = 'active'
  `).bind(username).first();

  if (!user || !await verifyPassword(password, user.password_hash)) {
    return fail("Invalid credentials", 401);
  }

  const loginSession = await session(db, user.id);
  await recordConnectActivity(env, user.id, "login");

  return json({
    success: true,
    user: {
      id: user.id,
      username: user.username,
      display_name: user.display_name
    },
    ...loginSession
  });
}

async function contacts(db, user) {
  const { results } = await db.prepare(`
    SELECT u.id, u.username, u.display_name, c.nickname
    FROM connect_contacts c
    JOIN connect_users u ON u.id = c.contact_user_id
    WHERE c.owner_id = ?
    ORDER BY u.display_name
  `).bind(user.id).all();

  return json({ success: true, contacts: results });
}

async function addContact(db, user, body, env) {
  const username = String(body.username || "").trim().toLowerCase();

  const target = await db.prepare(`
    SELECT id FROM connect_users
    WHERE username = ? AND status = 'active'
  `).bind(username).first();

  if (!target || target.id === user.id) {
    return fail("Contact unavailable", 404);
  }

  await db.prepare(`
    INSERT OR IGNORE INTO connect_contacts
    (id, owner_id, contact_user_id)
    VALUES (?, ?, ?)
  `).bind(uid(), user.id, target.id).run();

  await recordConnectActivity(env, user.id, "contact");

  return json({ success: true });
}

async function participant(db, userId, conversationId) {
  return Boolean(await db.prepare(`
    SELECT 1 FROM connect_participants
    WHERE user_id = ? AND conversation_id = ?
  `).bind(userId, conversationId).first());
}

async function blocked(db, first, second) {
  return Boolean(await db.prepare(`
    SELECT 1 FROM connect_blocks
    WHERE (blocker_id = ? AND blocked_id = ?)
       OR (blocker_id = ? AND blocked_id = ?)
  `).bind(first, second, second, first).first());
}

async function createConversation(db, user, body, env) {
  const targetId = String(body.user_id || "");

  if (!targetId || targetId === user.id) {
    return fail("Invalid recipient");
  }

  const target = await db.prepare(`
    SELECT id FROM connect_users
    WHERE id = ? AND status = 'active'
  `).bind(targetId).first();

  if (!target) return fail("Recipient unavailable", 404);
  if (await blocked(db, user.id, targetId)) {
    return fail("Conversation unavailable", 403);
  }

  const existing = await db.prepare(`
    SELECT c.id
    FROM connect_conversations c
    JOIN connect_participants a
      ON a.conversation_id = c.id AND a.user_id = ?
    JOIN connect_participants b
      ON b.conversation_id = c.id AND b.user_id = ?
    WHERE c.type = 'direct'
      AND (SELECT COUNT(*) FROM connect_participants p
           WHERE p.conversation_id = c.id) = 2
    LIMIT 1
  `).bind(user.id, targetId).first();

  if (existing) {
    return json({
      success: true,
      conversation_id: existing.id
    });
  }

  const id = uid();

  await db.batch([
    db.prepare(`
      INSERT INTO connect_conversations
      (id, type, created_by) VALUES (?, 'direct', ?)
    `).bind(id, user.id),

    db.prepare(`
      INSERT INTO connect_participants
      (conversation_id, user_id) VALUES (?, ?)
    `).bind(id, user.id),

    db.prepare(`
      INSERT INTO connect_participants
      (conversation_id, user_id) VALUES (?, ?)
    `).bind(id, targetId)
  ]);

  await recordConnectActivity(env, user.id, "conversation");

  return json({ success: true, conversation_id: id }, 201);
}

async function listConversations(db, user) {
  const { results } = await db.prepare(`
    SELECT c.id, c.type, c.title, c.updated_at
    FROM connect_conversations c
    JOIN connect_participants p ON p.conversation_id = c.id
    WHERE p.user_id = ?
    ORDER BY c.updated_at DESC
    LIMIT 100
  `).bind(user.id).all();

  return json({ success: true, conversations: results });
}

async function listMessages(db, user, id) {
  if (!await participant(db, user.id, id)) {
    return fail("Access denied", 403);
  }

  const { results } = await db.prepare(`
    SELECT id, conversation_id, sender_id,
           message_type, body, created_at
    FROM connect_messages
    WHERE conversation_id = ?
      AND deleted_at IS NULL
    ORDER BY created_at DESC, id DESC
    LIMIT 100
  `).bind(id).all();

  return json({
    success: true,
    messages: results.reverse()
  });
}

async function sendMessage(db, user, body, env) {
  const conversationId = String(body.conversation_id || "");
  const text = String(body.text || "").trim();

  if (!text || text.length > 2000) {
    return fail("Message must be 1-2000 characters");
  }

  if (!await participant(db, user.id, conversationId)) {
    return fail("Access denied", 403);
  }

  const others = await db.prepare(`
    SELECT user_id FROM connect_participants
    WHERE conversation_id = ? AND user_id <> ?
  `).bind(conversationId, user.id).all();

  for (const other of others.results) {
    if (await blocked(db, user.id, other.user_id)) {
      return fail("Messaging unavailable", 403);
    }
  }

  const id = uid();

  await db.batch([
    db.prepare(`
      INSERT INTO connect_messages
      (id, conversation_id, sender_id, message_type, body)
      VALUES (?, ?, ?, 'text', ?)
    `).bind(id, conversationId, user.id, text),

    db.prepare(`
      UPDATE connect_conversations
      SET updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(conversationId)
  ]);

  await recordConnectActivity(env, user.id, "message");

  return json({ success: true, message_id: id }, 201);
}

async function createCall(db, user, body, env) {
  const conversationId = String(body.conversation_id || "");
  const type = body.call_type === "video" ? "video" : "audio";

  if (!await participant(db, user.id, conversationId)) {
    return fail("Access denied", 403);
  }

  const id = uid();

  await db.prepare(`
    INSERT INTO connect_calls
    (id, conversation_id, caller_id, call_type, status)
    VALUES (?, ?, ?, ?, 'ringing')
  `).bind(id, conversationId, user.id, type).run();

  await recordConnectActivity(env, user.id, "call");

  return json({
    success: true,
    call_id: id,
    status: "ringing",
    note: "Call record created. WebRTC signaling is not connected."
  }, 201);
}

async function endCall(db, user, body) {
  const id = String(body.call_id || "");

  const result = await db.prepare(`
    UPDATE connect_calls
    SET status = 'ended', ended_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND status IN ('ringing', 'active')
      AND (
        caller_id = ?
        OR conversation_id IN (
          SELECT conversation_id FROM connect_participants
          WHERE user_id = ?
        )
      )
  `).bind(id, user.id, user.id).run();

  if (!result.meta?.changes) {
    return fail("Call unavailable", 404);
  }

  return json({ success: true, status: "ended" });
}

export async function handleConnectRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method;

  if (!path.startsWith("/api/connect/")) {
    return fail("Not a Connect route", 404);
  }

  if (!env.DB) return fail("D1 DB binding missing", 503);

  // Statistics module is registered before normal API routes.
  if (path.startsWith("/api/connect/stats/")) {
    return handleConnectStatsRequest(request, env);
  }

  try {
    if (path === "/api/connect/health" && method === "GET") {
      await env.DB.prepare("SELECT 1").first();
      return json({
        success: true,
        service: "Go Time Connect",
        database: "connected"
      });
    }

    if (method === "POST" && path === "/api/connect/register") {
      return register(env.DB, await readBody(request), env);
    }

    if (method === "POST" && path === "/api/connect/login") {
      return login(env.DB, await readBody(request), env);
    }

    const user = await auth(request, env.DB);
    if (!user) return fail("Authentication required", 401);

    if (path === "/api/connect/me" && method === "GET") {
      return json({ success: true, user });
    }

    if (path === "/api/connect/heartbeat" && method === "POST") {
      await recordConnectActivity(env, user.id, "heartbeat");
      return json({ success: true });
    }

    if (path === "/api/connect/logout" && method === "POST") {
      const token = request.headers.get("Authorization").slice(7).trim();

      await env.DB.prepare(`
        UPDATE connect_sessions
        SET revoked_at = CURRENT_TIMESTAMP
        WHERE token_hash = ?
      `).bind(await sha256(token)).run();

      return json({ success: true });
    }

    if (path === "/api/connect/contacts") {
      if (method === "GET") return contacts(env.DB, user);
      if (method === "POST") {
        return addContact(env.DB, user, await readBody(request), env);
      }
    }

    if (path === "/api/connect/conversations") {
      if (method === "GET") {
        return listConversations(env.DB, user);
      }
      if (method === "POST") {
        return createConversation(
          env.DB, user, await readBody(request), env
        );
      }
    }

    if (path === "/api/connect/messages") {
      if (method === "GET") {
        return listMessages(
          env.DB,
          user,
          url.searchParams.get("conversation_id") || ""
        );
      }
      if (method === "POST") {
        return sendMessage(
          env.DB, user, await readBody(request), env
        );
      }
    }

    if (path === "/api/connect/calls" && method === "POST") {
      return createCall(
        env.DB, user, await readBody(request), env
      );
    }

    if (path === "/api/connect/calls/end" && method === "POST") {
      return endCall(env.DB, user, await readBody(request));
    }

    return fail("Endpoint not found", 404);

  } catch (error) {
    console.error("Connect API error:", error);

    if (error instanceof SyntaxError) {
      return fail("Invalid JSON", 400);
    }

    if (
      error.message === "JSON body required" ||
      error.message === "Request too large"
    ) {
      return fail(error.message, 400);
    }

    return fail("Internal server error", 500);
  }
}
