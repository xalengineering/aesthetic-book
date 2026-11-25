import type { MiddlewareHandler } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { AppBindings, AppVariables } from "./env";

const SESSION_COOKIE = "ab_session";
const SESSION_TTL_DAYS = 30;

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

export async function createSession(
  db: D1Database,
  userId: string,
  studioId: string
): Promise<{ token: string; expiresAt: string }> {
  const token = generateToken(24);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400 * 1000).toISOString();
  await db
    .prepare("INSERT INTO sessions (id, user_id, studio_id, expires_at) VALUES (?, ?, ?, ?)")
    .bind(token, userId, studioId, expiresAt)
    .run();
  return { token, expiresAt };
}

export function setSessionCookie(c: Parameters<typeof setCookie>[0], token: string): void {
  const isHttps = new URL(c.req.url).protocol === "https:";
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: isHttps,
    path: "/",
    maxAge: SESSION_TTL_DAYS * 86400,
  });
}

export function getSessionToken(c: Parameters<typeof getCookie>[0]): string | undefined {
  return getCookie(c, SESSION_COOKIE);
}

export function clearSessionCookie(c: Parameters<typeof deleteCookie>[0]): void {
  const isHttps = new URL(c.req.url).protocol === "https:";
  deleteCookie(c, SESSION_COOKIE, {
    path: "/",
    secure: isHttps,
    sameSite: "Lax",
  });
}

export const requireAuth: MiddlewareHandler<{
  Bindings: AppBindings;
  Variables: AppVariables;
}> = async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) {
    return c.json({ error: "Non autenticato" }, 401);
  }
  const session = await c.env.DB.prepare(
    "SELECT user_id, studio_id, expires_at FROM sessions WHERE id = ?"
  )
    .bind(token)
    .first<{ user_id: string; studio_id: string; expires_at: string }>();

  if (!session || new Date(session.expires_at).getTime() <= Date.now()) {
    if (session) {
      await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(token).run();
    }
    clearSessionCookie(c);
    return c.json({ error: "Sessione scaduta" }, 401);
  }

  c.set("userId", session.user_id);
  c.set("studioId", session.studio_id);
  await next();
};
