import type { MiddlewareHandler } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { AppBindings, AppVariables } from "./env";
import { isSafeConfiguredSecret } from "./security";

const SESSION_COOKIE = "ab_session";
const HOST_SESSION_COOKIE = "__Host-ab_session";
const SESSION_TTL_DAYS = 30;
const ADMIN_SESSION_COOKIE = "ab_admin_session";
const HOST_ADMIN_SESSION_COOKIE = "__Host-ab_admin_session";
const ADMIN_SESSION_TTL_SECONDS = 4 * 3600;

/**
 * Constant-time dummy PBKDF2 hash used when login email does not exist,
 * preventing timing-based user enumeration side channels.
 */
export const DUMMY_PASSWORD_HASH =
  "pbkdf2_sha256$100000$00112233445566778899aabbccddeeff$0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const arr = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < arr.length; i++) {
    arr[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return arr;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function constantTimeStringEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100_000, hash: "SHA-256" },
    key,
    256
  );
  return `pbkdf2_sha256$100000$${toHex(salt)}$${toHex(new Uint8Array(derived))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 100_000 || iterations > 600_000) {
    return false;
  }
  if (!/^[0-9a-f]{32}$/i.test(parts[2]) || !/^[0-9a-f]{64}$/i.test(parts[3])) {
    return false;
  }
  const salt = fromHex(parts[2]);
  const expected = fromHex(parts[3]);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    256
  );
  return constantTimeEqual(new Uint8Array(derived), expected);
}

export function generateToken(bytesLength = 24): string {
  const bytes = crypto.getRandomValues(new Uint8Array(bytesLength));
  return toHex(bytes);
}

/**
 * One-way SHA-256 digest of raw session cookie token so D1 never stores raw bearer tokens.
 */
export async function hashSessionToken(rawToken: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawToken));
  return toHex(new Uint8Array(digest));
}

export async function createSession(
  db: D1Database,
  userId: string,
  studioId: string
): Promise<{ token: string; tokenHash: string; expiresAt: string }> {
  const token = generateToken(24);
  const tokenHash = await hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400 * 1000).toISOString();
  await db
    .prepare("INSERT INTO sessions (id, user_id, studio_id, expires_at) VALUES (?, ?, ?, ?)")
    .bind(tokenHash, userId, studioId, expiresAt)
    .run();
  return { token, tokenHash, expiresAt };
}

export function setSessionCookie(c: Parameters<typeof setCookie>[0], token: string): void {
  const isHttps = new URL(c.req.url).protocol === "https:";
  const cookieName = isHttps ? HOST_SESSION_COOKIE : SESSION_COOKIE;
  setCookie(c, cookieName, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: isHttps,
    path: "/",
    maxAge: SESSION_TTL_DAYS * 86400,
  });
}

export function getSessionToken(c: Parameters<typeof getCookie>[0]): string | undefined {
  return getCookie(c, HOST_SESSION_COOKIE) || getCookie(c, SESSION_COOKIE);
}

export function clearSessionCookie(c: Parameters<typeof deleteCookie>[0]): void {
  const isHttps = new URL(c.req.url).protocol === "https:";
  if (isHttps) {
    deleteCookie(c, HOST_SESSION_COOKIE, {
      path: "/",
      secure: true,
      httpOnly: true,
      sameSite: "Lax",
    });
  }
  deleteCookie(c, SESSION_COOKIE, {
    path: "/",
    secure: isHttps,
    httpOnly: true,
    sameSite: "Lax",
  });
}

export const requireAuth: MiddlewareHandler<{
  Bindings: AppBindings;
  Variables: AppVariables;
}> = async (c, next) => {
  const token = getSessionToken(c);
  if (!token) {
    return c.json({ error: "Non autenticato" }, 401);
  }
  const tokenHash = await hashSessionToken(token);
  const session = await c.env.DB.prepare(
    "SELECT user_id, studio_id, expires_at FROM sessions WHERE id = ?"
  )
    .bind(tokenHash)
    .first<{ user_id: string; studio_id: string; expires_at: string }>();

  if (!session || new Date(session.expires_at).getTime() <= Date.now()) {
    if (session) {
      await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(tokenHash).run();
    }
    clearSessionCookie(c);
    return c.json({ error: "Sessione scaduta" }, 401);
  }

  c.set("userId", session.user_id);
  c.set("studioId", session.studio_id);
  await next();
};

async function signAdminPayload(payload: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(`admin_v1.${payload}`));
  return toHex(new Uint8Array(sig));
}

export async function createAdminSessionToken(secret: string): Promise<string> {
  const expiresAtMs = Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000;
  const nonceHex = generateToken(16);
  const payload = `${expiresAtMs}.${nonceHex}`;
  const hmacHex = await signAdminPayload(payload, secret);
  return `${payload}.${hmacHex}`;
}

export async function verifyAdminSessionToken(
  token: string | undefined,
  secret: string | undefined
): Promise<boolean> {
  const normalizedSecret = (secret || "").trim();
  if (!token || !isSafeConfiguredSecret(normalizedSecret)) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expiresAtStr, nonceHex, hmacHex] = parts;
  if (!expiresAtStr || !nonceHex || !/^[0-9a-f]{64}$/i.test(hmacHex)) return false;
  const expiresAtMs = Number(expiresAtStr);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) return false;
  const expectedHmac = await signAdminPayload(`${expiresAtStr}.${nonceHex}`, normalizedSecret);
  return constantTimeStringEqual(hmacHex.toLowerCase(), expectedHmac);
}

export async function revokeAdminSessionToken(
  db: D1Database | undefined,
  token: string | undefined
): Promise<void> {
  if (!db || typeof db.prepare !== "function" || !token) return;
  const expiresAtMs = Number(token.split(".")[0]);
  const expiresAt =
    Number.isFinite(expiresAtMs) && expiresAtMs > Date.now()
      ? new Date(expiresAtMs).toISOString()
      : new Date(Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000).toISOString();
  const tokenHash = await hashSessionToken(token);
  try {
    await db
      .prepare("INSERT OR IGNORE INTO admin_session_revocations (token_hash, expires_at) VALUES (?, ?)")
      .bind(tokenHash, expiresAt)
      .run();
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/no such table:\s*admin_session_revocations/i.test(msg)) {
      return;
    }
    throw err;
  }
}

export async function isAdminSessionRevoked(
  db: D1Database | undefined,
  token: string | undefined
): Promise<boolean> {
  if (!db || typeof db.prepare !== "function" || !token) return false;
  const tokenHash = await hashSessionToken(token);
  try {
    const row = await db
      .prepare("SELECT token_hash FROM admin_session_revocations WHERE token_hash = ? LIMIT 1")
      .bind(tokenHash)
      .first<{ token_hash: string }>();
    return Boolean(row);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/no such table:\s*admin_session_revocations/i.test(msg)) {
      return false;
    }
    throw err;
  }
}

export function setAdminSessionCookie(
  c: Parameters<typeof setCookie>[0],
  token: string
): void {
  const isHttps = new URL(c.req.url).protocol === "https:";
  const cookieName = isHttps ? HOST_ADMIN_SESSION_COOKIE : ADMIN_SESSION_COOKIE;
  setCookie(c, cookieName, token, {
    httpOnly: true,
    sameSite: "Strict",
    secure: isHttps,
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  });
}

export function getAdminSessionToken(
  c: Parameters<typeof getCookie>[0]
): string | undefined {
  return getCookie(c, HOST_ADMIN_SESSION_COOKIE) || getCookie(c, ADMIN_SESSION_COOKIE);
}

export function clearAdminSessionCookie(c: Parameters<typeof deleteCookie>[0]): void {
  const isHttps = new URL(c.req.url).protocol === "https:";
  if (isHttps) {
    deleteCookie(c, HOST_ADMIN_SESSION_COOKIE, {
      path: "/",
      secure: true,
      httpOnly: true,
      sameSite: "Strict",
    });
  }
  deleteCookie(c, ADMIN_SESSION_COOKIE, {
    path: "/",
    secure: isHttps,
    httpOnly: true,
    sameSite: "Strict",
  });
}

export const requirePlatformAdmin: MiddlewareHandler<{
  Bindings: AppBindings;
  Variables: AppVariables;
}> = async (c, next) => {
  const secret = (c.env.PLATFORM_ADMIN_SECRET || "").trim();
  if (!isSafeConfiguredSecret(secret)) {
    return c.json(
      { error: "Accesso amministratore non configurato (imposta PLATFORM_ADMIN_SECRET)" },
      503
    );
  }
  const token = getAdminSessionToken(c);
  if (
    !(await verifyAdminSessionToken(token, secret)) ||
    (await isAdminSessionRevoked(c.env.DB, token))
  ) {
    clearAdminSessionCookie(c);
    return c.json({ error: "Sessione amministratore non valida o scaduta" }, 401);
  }
  await next();
};
