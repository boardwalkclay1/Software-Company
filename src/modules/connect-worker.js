/*
  GO TIME CONNECT
  Backend API Worker Module

  Routes: /api/connect/*
  D1 binding: env.DB

  No default export.
  Import handleConnectRequest into your main Worker.
*/

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });

const fail = (message, status = 400) =>
  json({ success: false, message }, status);

const uid = () => crypto.randomUUID();

const bytesToHex = bytes =>
  Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");

async function sha256(value) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );
  return bytesToHex(new Uint8Array(digest));
}

async function hashPassword(password, salt = null) {
  const actualSalt = salt ||
    bytesToHex(crypto.getRandomValues(new Uint8Array(16)));

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const hash = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: new TextEncoder().encode(actualSalt),
    iterations: 210000,
    hash: "SHA-256"
  }, key, 256);

  return `pbkdf2$210000$${actualSalt}$${bytesToHex(new Uint8Array(hash))}`;
}

async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");

  if (
    parts.length !== 4 ||
    parts[0] !== "pbkdf2" ||
    parts[1] !== "210000"
  ) return false;

  const calculated = await hashPassword(password, parts[2]);
  const expected = new TextEncoder().encode(stored);
  const actual = new TextEncoder().encode(calculated);

  if (expected.length !== actual.length) return false;

  let difference = 0;
  for (let i = 0; i < expected.length; i++) {
    difference |= expected[i] ^ actual[i];
  }
  return difference === 0;
}

async function bodyJSON(request) {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    throw new Error("JSON body required");
  }
  const text = await request.text();
  if (text.length > 20000) throw new Error("Request too large");
  return JSON.parse(text);
}

async function createSession(db, userId) {
  const token = bytesToHex(
    crypto.getRandomValues(new Uint8Array(32))
  );

  const expires = new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  await db.prepare(`
    INSERT INTO connect_sessions
    (id, user_id, token_hash, expires_at)
    VALUES (?, ?, ?, ?)
  `).bind(uid(), userId, await sha256(token), expires).run();

  return { token, expires_at: expires };
}

async function authenticate(request, db) {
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

async function register(db, body) {
  const username = String(body.username || "").trim().toLowerCase();
  const displayName = String(body.display_name || "").trim();
  const password = String(body.password || "");

  if (!/^[a-z0-9_.-]{3,30}$/.test(username)) {
    return fail("Invalid username");
  }
  if (!displayName || displayName.length > 40) {
    return fail("Invalid display name");
  }
  if (password.length < 12 || password.length > 128) {
    return fail("Password must be 12-128 characters");
  }

  const existing = await db.prepare(
    "SELECT id FROM connect_users WHERE username = ?"
  ).bind(username).first();

  if (existing) return fail("Username unavailable", 409);

  const id = uid();

  try {
    await db.prepare(`
      INSERT INTO connect_users
      (id, username, display_name, password_hash)
      VALUES (?, ?, ?, ?)
    `).bind(
      id, username, displayName, await hashPassword(password)
    ).run();
  } catch {
    return fail("Registration failed", 409);
  }

  const session = await createSession(db, id);

  return json({
    success: true,
    user: { id, username, display_name: displayName },
    ...session
  }, 201);
}

async function login(db, body) {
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

  const session = await createSession(db, user.id);

  return json({
    success: true,
    user: {
      id: user.id,
      username: user.username,
      display_name: user.display_name
    },
    ...session
  });
}

async function listContacts(db, user) {
  const { results } = await db.prepare(`
    SELECT u.id, u.username, u.display_name, c.nickname
    FROM connect_contacts c
    JOIN connect_users u ON u.id = c.contact_user_id
    WHERE c.owner_id = ?
    ORDER BY u.display_name
  `).bind(user.id).all();

  return json({ success: true, contacts: results });
}

async function addContact(db, user, body) {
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

  return json({ success: true });
}

async function createConversation(db, user, body) {
  const targetId = String(body.user_id || "");

  if (!targetId || targetId === user.id) {
    return fail("Invalid recipient");
  }

  const target = await db.prepare(`
    SELECT id FROM connect_users
    WHERE id = ? AND status = 'active'
  `).bind(targetId).first();

  if (!target) return fail("Recipient unavailable", 404);

  const blocked = await db.prepare(`
    SELECT 1 FROM connect_blocks
    WHERE (blocker_id = ? AND blocked_id = ?)
       OR (blocker_id = ? AND blocked_id = ?)
  `).bind(user.id, targetId, targetId, user.id).first();

  if (blocked) return fail("Conversation unavailable", 403);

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
    return json({ success: true, conversation_id: existing.id });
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

  return json({ success: true, conversation_id: id }, 201);
}

async function isParticipant(db, userId, conversationId) {
  return Boolean(await db.prepare(`
    SELECT 1 FROM connect_participants
    WHERE user_id = ? AND conversation_id = ?
  `).bind(userId, conversationId).first());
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

async function listMessages(db, user, conversationId) {
  if (!await isParticipant(db, user.id, conversationId)) {
    return fail("Access denied", 403);
  }

  const { results } = await db.prepare(`
    SELECT id, conversation_id, sender_id,
           message_type, body, created_at
    FROM connect_messages
    WHERE conversation_id = ? AND deleted_at IS NULL
    ORDER BY created_at DESC, id DESC
    LIMIT 100
  `).bind(conversationId).all();

  return json({ success: true, messages: results.reverse() });
}

async function sendMessage(db, user, body) {
  const conversationId = String(body.conversation_id || "");
  const text = String(body.text || "").trim();

  if (!text || text.length > 2000) {
    return fail("Message must be 1-2000 characters");
  }

  if (!await isParticipant(db, user.id, conversationId)) {
    return fail("Access denied", 403);
  }

  const blocked = await db.prepare(`
    SELECT 1 FROM connect_blocks b
    JOIN connect_participants p
      ON p.user_id = b.blocker_id OR p.user_id = b.blocked_id
    WHERE p.conversation_id = ?
      AND (
        (b.blocker_id = ? AND b.blocked_id = p.user_id)
        OR
        (b.blocked_id = ? AND b.blocker_id = p.user_id)
      )
    LIMIT 1
  `).bind(conversationId, user.id, user.id).first();

  if (blocked) return fail("Messaging unavailable", 403);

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

  return json({ success: true, message_id: id }, 201);
}

async function createCall(db, user, body) {
  const conversationId = String(body.conversation_id || "");
  const type = body.call_type === "video" ? "video" : "audio";

  if (!await isParticipant(db, user.id, conversationId)) {
    return fail("Access denied", 403);
  }

  const id = uid();

  await db.prepare(`
    INSERT INTO connect_calls
    (id, conversation_id, caller_id, call_type, status)
    VALUES (?, ?, ?, ?, 'ringing')
  `).bind(id, conversationId, user.id, type).run();

  return json({
    success: true,
    call_id: id,
    status: "ringing",
    note: "Call record only. WebRTC signaling not connected."
  }, 201);
}

async function endCall(db, user, body) {
  const callId = String(body.call_id || "");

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
  `).bind(callId, user.id, user.id).run();

  if (!result.meta?.changes) {
    return fail("Call unavailable", 404);
  }

  return json({ success: true, status: "ended" });
}

// Main route controller
export async function handleConnectRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method;

  if (!path.startsWith("/api/connect/") &&
      path !== "/api/connect") {
    return fail("Not a Connect route", 404);
  }

  if (!env.DB) return fail("D1 DB binding missing", 503);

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
      return await register(env.DB, await bodyJSON(request));
    }

    if (method === "POST" && path === "/api/connect/login") {
      return await login(env.DB, await bodyJSON(request));
    }

    const user = await authenticate(request, env.DB);
    if (!user) return fail("Authentication required", 401);

    if (path === "/api/connect/me" && method === "GET") {
      return json({ success: true, user });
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

    if (path === "/api/connect/contacts" && method === "GET") {
      return listContacts(env.DB, user);
    }

    if (path === "/api/connect/contacts" && method === "POST") {
      return addContact(env.DB, user, await bodyJSON(request));
    }

    if (path === "/api/connect/conversations" && method === "GET") {
      return listConversations(env.DB, user);
    }

    if (path === "/api/connect/conversations" && method === "POST") {
      return createConversation(env.DB, user, await bodyJSON(request));
    }

    if (path === "/api/connect/messages" && method === "GET") {
      return listMessages(
        env.DB,
        user,
        url.searchParams.get("conversation_id") || ""
      );
    }

    if (path === "/api/connect/messages" && method === "POST") {
      return sendMessage(env.DB, user, await bodyJSON(request));
    }

    if (path === "/api/connect/calls" && method === "POST") {
      return createCall(env.DB, user, await bodyJSON(request));
    }

    if (path === "/api/connect/calls/end" && method === "POST") {
      return endCall(env.DB, user, await bodyJSON(request));
    }

    return fail("Endpoint not found", 404);

  } catch (error) {
    console.error("Go Time Connect:", error);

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
