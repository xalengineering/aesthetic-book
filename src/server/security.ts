import type { MiddlewareHandler } from "hono";
import type { AppBindings, AppVariables } from "./env";
import { hashAnonymizedIp } from "./gdpr";

export type AllowedPhotoMime = "image/webp" | "image/jpeg" | "image/png";

const ALLOWED_PHOTO_MIMES = new Set<string>(["image/webp", "image/jpeg", "image/png"]);
const MAX_DECODED_PHOTO_BYTES = 380_000;

export function isSafeImageMime(mime: string | null | undefined): mime is AllowedPhotoMime {
  return Boolean(mime && ALLOWED_PHOTO_MIMES.has(mime.toLowerCase()));
}

export function extensionForImageMime(mime: AllowedPhotoMime): "webp" | "jpg" | "png" {
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/png") return "png";
  return "webp";
}

function detectImageMagicBytes(bytes: Uint8Array): AllowedPhotoMime | null {
  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: "RIFF" (0..3) .... "WEBP" (8..11)
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

/**
 * Validate uploaded photo data URL against strict MIME allowlist (no SVG/HTML XSS)
 * and verify actual binary magic bytes before storing in R2 or D1.
 */
export function validatePhotoUpload(
  dataUrl: string | undefined | null,
  declaredMime?: string | null
):
  | {
      ok: true;
      bytes: Uint8Array;
      mimeType: AllowedPhotoMime;
      ext: "webp" | "jpg" | "png";
      normalizedDataUrl: string;
    }
  | { ok: false; error: string } {
  if (!dataUrl || typeof dataUrl !== "string") {
    return { ok: false, error: "Immagine non valida" };
  }
  if (dataUrl.length > 520_000) {
    return { ok: false, error: "Foto troppo grande (max ~350KB compressa)" };
  }
  if (declaredMime && !isSafeImageMime(declaredMime)) {
    return { ok: false, error: "Formato immagine non consentito (solo JPEG, PNG o WebP)" };
  }

  const match = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) {
    return { ok: false, error: "Formato immagine non consentito (solo JPEG, PNG o WebP)" };
  }

  const cleanBase64 = match[2].replace(/\s+/g, "");
  let bin: string;
  try {
    bin = atob(cleanBase64);
  } catch {
    return { ok: false, error: "Codifica base64 immagine non valida" };
  }

  if (bin.length < 12 || bin.length > MAX_DECODED_PHOTO_BYTES) {
    return { ok: false, error: "Dimensione immagine non valida (max ~350KB)" };
  }

  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }

  const detectedMime = detectImageMagicBytes(bytes);
  if (!detectedMime) {
    return {
      ok: false,
      error: "Contenuto binario immagine non valido (richiesti magic bytes JPEG, PNG o WebP)",
    };
  }

  return {
    ok: true,
    bytes,
    mimeType: detectedMime,
    ext: extensionForImageMime(detectedMime),
    normalizedDataUrl: `data:${detectedMime};base64,${cleanBase64}`,
  };
}

/**
 * Prevent SSRF via Web Push subscriptions by enforcing HTTPS, forbidding IP literals / ports / credentials,
 * and restricting push endpoints to official browser push vendor domains.
 */
export function validateWebPushEndpoint(endpoint: string | undefined | null): boolean {
  if (!endpoint || typeof endpoint !== "string" || endpoint.length > 2048) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== "443") return false;

  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    return false;
  }
  // Reject IPv4 and IPv6 literals
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":") || host.startsWith("[")) {
    return false;
  }

  const allowedExact = new Set([
    "fcm.googleapis.com",
    "updates.push.services.mozilla.com",
    "android.googleapis.com",
  ]);
  if (allowedExact.has(host)) return true;

  const allowedSuffixes = [
    ".fcm.googleapis.com",
    ".push.services.mozilla.com",
    ".push.apple.com",
    ".notify.windows.com",
  ];
  return allowedSuffixes.some((suffix) => host.endsWith(suffix) && host.length > suffix.length);
}

/**
 * Escape SQLite LIKE wildcards (%, _, \) so user search strings cannot alter pattern semantics.
 */
export function escapeSqlLike(raw: string): string {
  return raw.replace(/[\\%_]/g, "\\$&");
}

const INSECURE_PLACEHOLDER_SECRETS = new Set([
  "replace-with-random-secret",
  "aesthetic-book-verify-token",
  "aesthetic-book-ig-verify",
  "changeme",
  "secret",
  "password",
  "12345678",
]);

/**
 * Validate that a configured server secret is non-empty, at least 8 chars,
 * and not one of the known example/placeholder values.
 */
export function isSafeConfiguredSecret(secret: string | undefined): boolean {
  const trimmed = (secret || "").trim();
  if (trimmed.length < 8) return false;
  return !INSECURE_PLACEHOLDER_SECRETS.has(trimmed.toLowerCase());
}

/**
 * Persist webhook event IDs in D1 to prevent replay/duplicate processing.
 */
export async function claimWebhookEvent(
  db: D1Database | undefined,
  channel: string,
  eventId: string | null | undefined,
  ttlSeconds = 86400
): Promise<boolean> {
  if (!db || typeof db.prepare !== "function" || !eventId || !eventId.trim()) {
    return true;
  }
  const dedupKey = `${channel}:${eventId.trim().slice(0, 160)}`;
  const expiresAt = Math.floor(Date.now() / 1000) + Math.max(60, ttlSeconds);
  try {
    const res = await db
      .prepare("INSERT OR IGNORE INTO webhook_dedup (event_id, channel, expires_at) VALUES (?, ?, ?)")
      .bind(dedupKey, channel, expiresAt)
      .run();
    return (res.meta?.changes ?? 1) > 0;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/no such table:\s*webhook_dedup/i.test(msg)) {
      return true;
    }
    throw err;
  }
}

const SESSION_COOKIE_NAMES = new Set([
  "__Host-ab_session",
  "ab_session",
  "__Host-ab_admin_session",
  "ab_admin_session",
]);

function hasSessionCookieHeader(cookieHeader: string | undefined): boolean {
  if (!cookieHeader) return false;
  for (const part of cookieHeader.split(";")) {
    const eqIdx = part.indexOf("=");
    const name = (eqIdx === -1 ? part : part.slice(0, eqIdx)).trim();
    if (SESSION_COOKIE_NAMES.has(name)) {
      return true;
    }
  }
  return false;
}

function buildAllowedOrigins(reqUrl: string, appBaseUrl: string | undefined): Set<string> {
  const allowedOrigins = new Set<string>();
  try {
    allowedOrigins.add(new URL(reqUrl).origin);
  } catch {
    // ignore
  }
  if (appBaseUrl) {
    try {
      allowedOrigins.add(new URL(appBaseUrl).origin);
    } catch {
      // ignore invalid APP_BASE_URL
    }
  }
  return allowedOrigins;
}

/**
 * CSRF & Content-Type enforcement for state-changing API routes (excludes external HMAC/secret webhooks & cron).
 */
export const enforceCsrfAndJsonOrigin: MiddlewareHandler<{
  Bindings: AppBindings;
  Variables: AppVariables;
}> = async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return next();
  }

  const path = c.req.path;
  if (path.startsWith("/api/webhooks/") || path.startsWith("/api/cron/")) {
    return next();
  }

  const secFetchSite = c.req.header("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site" || secFetchSite === "same-site") {
    return c.json({ error: "Richiesta cross-site non consentita (CSRF)" }, 403);
  }

  const allowedOrigins = buildAllowedOrigins(c.req.url, c.env?.APP_BASE_URL);
  const origin = c.req.header("origin")?.trim();
  const referer = c.req.header("referer")?.trim();

  if (origin) {
    if (!allowedOrigins.has(origin)) {
      return c.json({ error: "Origin non autorizzata (CSRF)" }, 403);
    }
  } else if (referer) {
    let refererOrigin = "";
    try {
      refererOrigin = new URL(referer).origin;
    } catch {
      return c.json({ error: "Referer non autorizzato (CSRF)" }, 403);
    }
    if (!allowedOrigins.has(refererOrigin)) {
      return c.json({ error: "Referer non autorizzato (CSRF)" }, 403);
    }
  }

  let isHttps = false;
  try {
    isHttps = new URL(c.req.url).protocol === "https:";
  } catch {
    isHttps = false;
  }

  if (isHttps && hasSessionCookieHeader(c.req.header("cookie"))) {
    const hasCustomHeader = c.req.header("x-requested-with") === "AestheticBook";
    if (!origin && secFetchSite !== "same-origin" && !hasCustomHeader) {
      return c.json({ error: "Intestazioni CSRF mancanti per richiesta autenticata" }, 403);
    }
  }

  const contentType = c.req.header("content-type")?.trim().toLowerCase();
  const contentLength = Number(c.req.header("content-length") || "0");
  if (contentType && !contentType.includes("application/json")) {
    return c.json({ error: "Content-Type non valido: richiesto application/json" }, 415);
  }
  if (!contentType && contentLength > 0) {
    return c.json({ error: "Content-Type mancante: richiesto application/json" }, 415);
  }

  return next();
};

/**
 * D1-backed fixed-window rate limiter using anonymized IP or identifier hashes.
 */
export async function checkRateLimit(
  db: D1Database | undefined,
  params: {
    bucket: string;
    identifier: string;
    maxRequests: number;
    windowSeconds: number;
    nowMs?: number;
  }
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  if (!db || typeof db.prepare !== "function") {
    return { allowed: true, retryAfterSec: 0 };
  }

  const key = `${params.bucket}:${params.identifier}`.slice(0, 180);
  const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const nextReset = nowSec + Math.max(1, Math.floor(params.windowSeconds));

  try {
    const upsertRow = await db
      .prepare(
        `INSERT INTO rate_limits (key, count, window_reset_at)
         VALUES (?, 1, ?)
         ON CONFLICT(key) DO UPDATE SET
           count = CASE WHEN rate_limits.window_reset_at <= ? THEN 1 ELSE rate_limits.count + 1 END,
           window_reset_at = CASE WHEN rate_limits.window_reset_at <= ? THEN ? ELSE rate_limits.window_reset_at END
         RETURNING count, window_reset_at`
      )
      .bind(key, nextReset, nowSec, nowSec, nextReset)
      .first<{ count: number; window_reset_at: number }>();

    if (upsertRow) {
      if (Number(upsertRow.count) > params.maxRequests) {
        return {
          allowed: false,
          retryAfterSec: Math.max(1, Number(upsertRow.window_reset_at) - nowSec),
        };
      }
      return { allowed: true, retryAfterSec: 0 };
    }

    // Legacy mock DB fallback when INSERT ... RETURNING is not implemented in test mocks
    const existing = await db
      .prepare("SELECT count, window_reset_at FROM rate_limits WHERE key = ? LIMIT 1")
      .bind(key)
      .first<{ count: number; window_reset_at: number }>();

    if (!existing || Number(existing.window_reset_at) <= nowSec) {
      await db
        .prepare(
          `INSERT INTO rate_limits (key, count, window_reset_at)
           VALUES (?, 1, ?)
           ON CONFLICT(key) DO UPDATE SET count = 1, window_reset_at = excluded.window_reset_at`
        )
        .bind(key, nextReset)
        .run();
      return { allowed: true, retryAfterSec: 0 };
    }

    const currentCount = Number(existing.count ?? 0);
    const resetAt = Number(existing.window_reset_at);
    if (currentCount >= params.maxRequests) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, resetAt - nowSec),
      };
    }

    await db
      .prepare("UPDATE rate_limits SET count = count + 1 WHERE key = ?")
      .bind(key)
      .run();

    return { allowed: true, retryAfterSec: 0 };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/no such table:\s*rate_limits/i.test(msg)) {
      console.warn("[security:warn] rate_limits table not migrated yet");
      return { allowed: true, retryAfterSec: 0 };
    }
    throw err;
  }
}

export async function buildRateLimitClientKey(
  rawIp: string | null | undefined
): Promise<string> {
  return (await hashAnonymizedIp(rawIp)) || "anon";
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Append a structured, PII-free security audit entry into `security_audit_logs`.
 */
export async function logSecurityEvent(
  db: D1Database | undefined,
  params: {
    studioId?: string | null;
    eventType: string;
    ipAddress?: string | null;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  if (!db || typeof db.prepare !== "function") return;
  try {
    const ipHash = await hashAnonymizedIp(params.ipAddress);
    const safeMeta = JSON.stringify(params.metadata ?? {}).slice(0, 1000);
    await db
      .prepare(
        `INSERT INTO security_audit_logs (id, studio_id, event_type, actor_ip_hash, metadata_json)
         VALUES (?, ?, ?, ?, ?)`
      )
      .bind(
        crypto.randomUUID(),
        params.studioId ?? null,
        params.eventType.slice(0, 80),
        ipHash,
        safeMeta
      )
      .run();
  } catch {
    // Non bloccare il flusso principale se la tabella audit non è ancora migrata nei mock
  }
}
