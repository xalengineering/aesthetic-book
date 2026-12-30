import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppBindings, AppVariables } from "./env";
import {
  DUMMY_PASSWORD_HASH,
  clearAdminSessionCookie,
  clearSessionCookie,
  constantTimeStringEqual,
  createAdminSessionToken,
  createSession,
  generateToken,
  getAdminSessionToken,
  getSessionToken,
  hashPassword,
  hashSessionToken,
  isAdminSessionRevoked,
  requireAuth,
  requirePlatformAdmin,
  revokeAdminSessionToken,
  setAdminSessionCookie,
  setSessionCookie,
  verifyAdminSessionToken,
  verifyPassword,
} from "./auth";
import {
  StudioValidationError,
  mapStudioRow,
  normalizePhoneE164,
  withStudioScope,
} from "./db/tenant";
import {
  buildRateLimitClientKey,
  checkRateLimit,
  claimWebhookEvent,
  enforceCsrfAndJsonOrigin,
  extensionForImageMime,
  isSafeConfiguredSecret,
  isSafeImageMime,
  logSecurityEvent,
  sha256Hex,
  validatePhotoUpload,
  validateWebPushEndpoint,
} from "./security";
import {
  getAvailableSlots,
  getDayClosureInfo,
  getLocalDateStr,
  hasBlockedHalfDayOverlap,
  isWithinBookingHorizon,
  localDateTimeToUtc,
} from "./scheduling/slots";
import { currentPeriodYm, runHourlyReminders } from "./cron/reminders";
import { runGdprRetentionCleanup } from "./cron/retention";
import { reconcileCompletedAppointments } from "./finance/reconcile";
import {
  computeClientRetentionExpiry,
  eraseClientData,
  eraseStudioAccount,
  exportClientData,
  exportStudioAccount,
  listClientConsentRecords,
  recordConsentEvent,
} from "./gdpr";
import { sendFreeformWhatsAppText, verifyMetaSignature } from "./whatsapp/client";
import { notifyStudioOwner, sendWebPushToStudio } from "./notifications/webpush";
import { handleIncomingStudioMessage } from "./ai/agent";
import { isWithinInstagram24hWindow, sendInstagramDm } from "./instagram/client";
import {
  DEFAULT_BOOKING_RULES,
  DEFAULT_OPENING_HOURS,
  PRIVACY_POLICY_VERSION,
  type ServiceItem,
  type StudioClosureEntry,
} from "../shared/types";
import { isValidPhoneE164 } from "../shared/phone";
import { computeServicesBundle } from "../shared/services";

const app = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>();

// Security headers (GDPR Art. 32 — Referrer-Policy, HSTS, Clickjacking, CSP & MIME hardening)
app.use("*", async (c, next) => {
  await next();
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (!c.res.headers.has("Content-Security-Policy")) {
    c.header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  }
  if (c.req.path.startsWith("/api/") && c.req.path !== "/api/health" && !c.res.headers.has("Cache-Control")) {
    c.header("Cache-Control", "no-store");
  }
  if (new URL(c.req.url).protocol === "https:") {
    c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
});

// Request body size limits per route class before route handlers
const photoBodyLimit = bodyLimit({
  maxSize: 600 * 1024,
  onError: (c) => c.json({ error: "Payload troppo esteso" }, 413),
});
const webhookBodyLimit = bodyLimit({
  maxSize: 256 * 1024,
  onError: (c) => c.json({ error: "Payload troppo esteso" }, 413),
});
const defaultApiBodyLimit = bodyLimit({
  maxSize: 64 * 1024,
  onError: (c) => c.json({ error: "Payload troppo esteso" }, 413),
});

app.use("/api/*", async (c, next) => {
  const path = c.req.path;
  if (c.req.method.toUpperCase() === "POST" && /^\/api\/clients\/[^/]+\/photos$/.test(path)) {
    return photoBodyLimit(c, next);
  }
  if (path.startsWith("/api/webhooks/")) {
    return webhookBodyLimit(c, next);
  }
  return defaultApiBodyLimit(c, next);
});

// CSRF Origin / Sec-Fetch-Site & JSON Content-Type enforcement on state-changing API routes
app.use("/api/*", enforceCsrfAndJsonOrigin);

// Generic RFC 7807 error handler: never expose stack traces, SQL errors or PII
app.onError((err, c) => {
  const correlationId = crypto.randomUUID();
  console.error(`[api:error] correlationId=${correlationId} name=${err.name}`);
  return c.json(
    {
      type: "https://aesthetic-book.local/errors/internal",
      title: "Errore interno del server",
      status: 500,
      detail: "Si è verificato un errore imprevisto.",
      error: "Si è verificato un errore imprevisto.",
      correlationId,
    },
    500
  );
});

async function runInBackground(
  c: Context<{ Bindings: AppBindings; Variables: AppVariables }>,
  promise: Promise<unknown>
): Promise<void> {
  try {
    c.executionCtx.waitUntil(promise);
  } catch {
    await promise;
  }
}

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "studio";
}

function getRegistrationMode(env: AppBindings): "invite_only" | "open" {
  return (env.REGISTRATION_MODE || "").trim().toLowerCase() === "open" ? "open" : "invite_only";
}

const MANAGE_TOKEN_EXPIRY_MS = 3 * 86_400_000;
const CONFIRM_WINDOW_HOURS = 36;

function isManageTokenExpired(
  endsAtOrStartsAt: string | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!endsAtOrStartsAt) return false;
  const parsedMs = Date.parse(endsAtOrStartsAt);
  if (Number.isNaN(parsedMs)) return false;
  return nowMs > parsedMs + MANAGE_TOKEN_EXPIRY_MS;
}

const MANAGE_TOKEN_EXPIRED_MSG =
  "Questo link di gestione appuntamento è scaduto. Contatta direttamente lo studio.";

// ============================================================================
// HEALTH
// ============================================================================
app.get("/api/health", (c) =>
  c.json({ ok: true, service: "aesthetic-book", timestamp: new Date().toISOString() })
);

// ============================================================================
// AUTH (Registrazione, Login, Logout, Me)
// ============================================================================
app.get("/api/auth/registration-config", (c) =>
  c.json({ mode: getRegistrationMode(c.env) })
);

app.post("/api/auth/register", async (c) => {
  const body = await c.req.json<{
    email?: string;
    password?: string;
    studioName?: string;
    category?: string;
    ownerWhatsapp?: string;
    privacy_accepted?: boolean;
    inviteCode?: string;
  }>();

  const email = (body.email || "").trim().toLowerCase();
  const password = body.password || "";
  const studioName = (body.studioName || "").trim();

  if (!email || !email.includes("@") || email.length > 254) {
    return c.json({ error: "Inserisci un'email valida" }, 400);
  }
  if (password.length < 12 || password.length > 256) {
    return c.json({ error: "La password deve avere almeno 12 caratteri" }, 400);
  }
  if (!studioName || studioName.length > 120) {
    return c.json({ error: "Inserisci il nome del tuo studio" }, 400);
  }
  if (!body.privacy_accepted) {
    return c.json({ error: "Accetta l'informativa sulla privacy per registrarti" }, 400);
  }

  const rawIp = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for");
  const clientIpKey = await buildRateLimitClientKey(rawIp);
  const regLimit = await checkRateLimit(c.env.DB, {
    bucket: "auth_register",
    identifier: clientIpKey,
    maxRequests: 6,
    windowSeconds: 3600,
  });
  if (!regLimit.allowed) {
    c.header("Retry-After", String(regLimit.retryAfterSec));
    return c.json({ error: "Troppi tentativi di registrazione. Riprova più tardi." }, 429);
  }

  const nowIso = new Date().toISOString();
  const registrationMode = getRegistrationMode(c.env);
  const normalizedCode = (body.inviteCode || "").trim().toUpperCase().slice(0, 64);
  let inviteCodeToConsume: string | null = null;
  let inviteCodeUsed: string | null = null;

  if (registrationMode === "invite_only") {
    if (!normalizedCode) {
      return c.json(
        {
          error:
            "La registrazione è su invito. Inserisci un codice invito valido oppure iscriviti alla lista d'attesa.",
        },
        403
      );
    }

    const masterCode = (c.env.BETA_INVITE_CODE || "").trim().toUpperCase();
    if (masterCode && constantTimeStringEqual(normalizedCode, masterCode)) {
      inviteCodeUsed = normalizedCode;
    } else {
      const invite = await c.env.DB.prepare(
        "SELECT code, max_uses, used_count, active, expires_at FROM invite_codes WHERE UPPER(code) = ? LIMIT 1"
      )
        .bind(normalizedCode)
        .first<{
          code: string;
          max_uses: number;
          used_count: number;
          active: number;
          expires_at: string | null;
        }>();

      const isExpired = Boolean(invite?.expires_at && invite.expires_at <= nowIso);
      if (
        !invite ||
        invite.active !== 1 ||
        invite.used_count >= invite.max_uses ||
        isExpired
      ) {
        await logSecurityEvent(c.env.DB, {
          eventType: "invite_code_invalid",
          ipAddress: rawIp,
        });
        return c.json(
          {
            error:
              "Codice invito non valido, scaduto o già utilizzato. Puoi comunque iscriverti alla lista d'attesa.",
          },
          403
        );
      }

      inviteCodeToConsume = invite.code;
      inviteCodeUsed = invite.code;
    }
  }

  const existing = await c.env.DB.prepare("SELECT id FROM users WHERE email = ?")
    .bind(email)
    .first();
  if (existing) {
    return c.json({ error: "Esiste già un account con questa email" }, 409);
  }

  if (inviteCodeToConsume) {
    const consumed = await c.env.DB.prepare(
      `UPDATE invite_codes
       SET used_count = used_count + 1
       WHERE code = ?
         AND active = 1
         AND used_count < max_uses
         AND (expires_at IS NULL OR expires_at > ?)`
    )
      .bind(inviteCodeToConsume, nowIso)
      .run();

    if ((consumed.meta?.changes ?? 0) !== 1) {
      return c.json(
        {
          error:
            "Codice invito non valido, scaduto o già utilizzato. Puoi comunque iscriverti alla lista d'attesa.",
        },
        403
      );
    }
  }

  const userId = crypto.randomUUID();
  const studioId = crypto.randomUUID();
  const passwordHash = await hashPassword(password);
  const baseSlug = slugify(studioName);
  const slugConflict = await c.env.DB.prepare("SELECT id FROM studios WHERE slug = ?")
    .bind(baseSlug)
    .first();
  const finalSlug = slugConflict ? `${baseSlug}-${studioId.slice(0, 4)}` : baseSlug;
  const category = ["lash", "nail", "aesthetics"].includes(body.category || "")
    ? body.category!
    : "lash";

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO users (id, email, password_hash, privacy_policy_version, privacy_accepted_at)
       VALUES (?, ?, ?, ?, ?)`
    ).bind(userId, email, passwordHash, PRIVACY_POLICY_VERSION, nowIso),
    c.env.DB.prepare(
      `INSERT INTO studios (id, owner_user_id, name, slug, category, opening_hours_json, booking_rules_json, owner_alert_whatsapp, invite_code_used)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      studioId,
      userId,
      studioName,
      finalSlug,
      category,
      JSON.stringify(DEFAULT_OPENING_HOURS),
      JSON.stringify(DEFAULT_BOOKING_RULES),
      normalizePhoneE164(body.ownerWhatsapp),
      inviteCodeUsed
    ),
  ]);

  await recordConsentEvent(c.env.DB, {
    studioId,
    subjectType: "studio_user",
    subjectId: userId,
    purpose: "account_privacy_ack",
    granted: true,
    mechanism: "studio_registration",
    ipAddress: c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for"),
    userAgent: c.req.header("user-agent"),
    createdAt: nowIso,
  });

  const session = await createSession(c.env.DB, userId, studioId);
  setSessionCookie(c, session.token);

  const studio = await withStudioScope(c.env.DB, studioId).getStudio();
  return c.json({ studio }, 201);
});

const WAITLIST_EMAIL_REGEX =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const WAITLIST_IG_REGEX = /^[a-zA-Z0-9._]{1,30}$/;
const WAITLIST_UNIFORM_RESPONSE = {
  ok: true,
  message:
    "Richiesta ricevuta! Se il tuo studio non era già in lista, ti contatteremo appena sarà disponibile un invito.",
};

function stripControlChars(input: string): string {
  return input.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
}

app.post("/api/waitlist", async (c) => {
  const body = await c.req.json<{
    email?: string;
    studioName?: string;
    category?: string;
    instagramHandle?: string;
    whatsappPhone?: string;
    notes?: string;
    privacy_accepted?: boolean;
    website_url?: string;
    ab_hp_ref?: string;
  }>();

  const rawIp = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || null;
  const waitlistIpKey = await buildRateLimitClientKey(rawIp);
  const waitlistLimit = await checkRateLimit(c.env.DB, {
    bucket: "waitlist",
    identifier: waitlistIpKey,
    maxRequests: 5,
    windowSeconds: 3600,
  });
  if (!waitlistLimit.allowed) {
    c.header("Retry-After", String(waitlistLimit.retryAfterSec));
    return c.json({ error: "Troppe richieste inviate. Riprova più tardi." }, 429);
  }

  // SEC-LP-02: Honeypot anti-bot cookie-free (ab_hp_ref + fallback legacy website_url)
  const honeypotValue =
    (typeof body.ab_hp_ref === "string" && body.ab_hp_ref.trim()) ||
    (typeof body.website_url === "string" && body.website_url.trim()) ||
    "";
  if (honeypotValue.length > 0) {
    await logSecurityEvent(c.env.DB, {
      eventType: "waitlist_honeypot_triggered",
      ipAddress: rawIp,
    });
    return c.json(WAITLIST_UNIFORM_RESPONSE, 200);
  }

  const rawEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const studioName = typeof body.studioName === "string" ? stripControlChars(body.studioName) : "";

  if (
    !rawEmail ||
    rawEmail.length > 254 ||
    /[\u0000-\u001F\u007F\s]/.test(rawEmail) ||
    !WAITLIST_EMAIL_REGEX.test(rawEmail)
  ) {
    return c.json({ error: "Inserisci un'email valida" }, 400);
  }
  if (studioName.length < 2 || studioName.length > 120) {
    return c.json({ error: "Inserisci il nome del tuo studio (2-120 caratteri)" }, 400);
  }
  if (body.privacy_accepted !== true) {
    return c.json({ error: "Accetta l'informativa sulla privacy per inviare la richiesta" }, 400);
  }

  const rawIg =
    typeof body.instagramHandle === "string"
      ? body.instagramHandle.trim().replace(/^@+/, "")
      : "";
  if (rawIg.length > 0 && !WAITLIST_IG_REGEX.test(rawIg)) {
    return c.json(
      { error: "Username Instagram non valido (usa solo lettere, numeri, punti o underscore)" },
      400
    );
  }
  const instagramHandle = rawIg || null;

  const rawPhone = typeof body.whatsappPhone === "string" ? body.whatsappPhone.trim() : "";
  let whatsappPhone: string | null = null;
  if (rawPhone.length > 0) {
    const normalizedPhone = normalizePhoneE164(rawPhone);
    if (!normalizedPhone || !isValidPhoneE164(normalizedPhone)) {
      return c.json({ error: "Numero WhatsApp non valido (es. +39 333 1234567)" }, 400);
    }
    whatsappPhone = normalizedPhone;
  }

  const cleanedNotes = typeof body.notes === "string" ? stripControlChars(body.notes) : "";
  if (cleanedNotes.length > 400) {
    return c.json({ error: "Le note possono contenere al massimo 400 caratteri" }, 400);
  }
  const notes = cleanedNotes || null;

  // Rate limit secondario per email (SHA-256) contro spam distribuito sullo stesso indirizzo
  const emailHash = await sha256Hex(rawEmail);
  const emailLimit = await checkRateLimit(c.env.DB, {
    bucket: "waitlist_email",
    identifier: emailHash,
    maxRequests: 3,
    windowSeconds: 3600,
  });
  if (!emailLimit.allowed) {
    c.header("Retry-After", String(emailLimit.retryAfterSec));
    return c.json({ error: "Troppe richieste per questa email. Riprova più tardi." }, 429);
  }

  const category = ["lash", "nail", "aesthetics"].includes(body.category || "")
    ? body.category!
    : "lash";
  const nowIso = new Date().toISOString();

  // SEC-LP-01: Inserimento atomico anti-TOCTOU + risposta uniforme anti-enumerazione
  await c.env.DB.prepare(
    `INSERT INTO waitlist_leads (
       id, email, studio_name, category, instagram_handle, whatsapp_phone, notes,
       privacy_policy_version, privacy_accepted_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(email) DO NOTHING`
  )
    .bind(
      crypto.randomUUID(),
      rawEmail,
      studioName,
      category,
      instagramHandle,
      whatsappPhone,
      notes,
      PRIVACY_POLICY_VERSION,
      nowIso
    )
    .run();

  return c.json(WAITLIST_UNIFORM_RESPONSE, 200);
});

app.post("/api/auth/login", async (c) => {
  const body = await c.req.json<{ email?: string; password?: string }>();
  const email = (body.email || "").trim().toLowerCase().slice(0, 254);
  const password = (body.password || "").slice(0, 256);

  const rawIp = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for");
  const ipKey = await buildRateLimitClientKey(rawIp);
  const emailKey = email ? await sha256Hex(email) : "empty";

  const [ipLimit, emailLimit] = await Promise.all([
    checkRateLimit(c.env.DB, {
      bucket: "auth_login_ip",
      identifier: ipKey,
      maxRequests: 15,
      windowSeconds: 900,
    }),
    checkRateLimit(c.env.DB, {
      bucket: "auth_login_email",
      identifier: emailKey,
      maxRequests: 8,
      windowSeconds: 900,
    }),
  ]);
  if (!ipLimit.allowed || !emailLimit.allowed) {
    const retryAfter = Math.max(ipLimit.retryAfterSec, emailLimit.retryAfterSec);
    c.header("Retry-After", String(retryAfter));
    return c.json({ error: "Troppi tentativi di accesso. Riprova tra qualche minuto." }, 429);
  }

  const user = email
    ? await c.env.DB.prepare("SELECT id, password_hash FROM users WHERE email = ?")
        .bind(email)
        .first<{ id: string; password_hash: string }>()
    : null;

  // Always run PBKDF2 even when user does not exist to prevent timing-based email enumeration
  const passwordValid = await verifyPassword(
    password,
    user?.password_hash ?? DUMMY_PASSWORD_HASH
  );
  if (!user || !passwordValid) {
    await logSecurityEvent(c.env.DB, {
      eventType: "auth_login_failed",
      ipAddress: rawIp,
    });
    return c.json({ error: "Email o password non corretti" }, 401);
  }

  const studioRow = await c.env.DB.prepare(
    "SELECT id FROM studios WHERE owner_user_id = ? LIMIT 1"
  )
    .bind(user.id)
    .first<{ id: string }>();

  if (!studioRow) {
    return c.json({ error: "Nessuno studio associato" }, 404);
  }

  const session = await createSession(c.env.DB, user.id, studioRow.id);
  setSessionCookie(c, session.token);

  const studio = await withStudioScope(c.env.DB, studioRow.id).getStudio();
  return c.json({ studio });
});

app.post("/api/auth/logout", async (c) => {
  const token = getSessionToken(c);
  if (token) {
    const tokenHash = await hashSessionToken(token);
    await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(tokenHash).run();
  }
  clearSessionCookie(c);
  return c.json({ ok: true });
});

app.post("/api/auth/logout-all", requireAuth, async (c) => {
  await c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?")
    .bind(c.get("userId"))
    .run();
  clearSessionCookie(c);
  return c.json({ ok: true });
});

app.get("/api/auth/me", requireAuth, async (c) => {
  const studio = await withStudioScope(c.env.DB, c.get("studioId")).getStudio();
  return c.json({ studio });
});

// ============================================================================
// STUDIO SETTINGS (Protette)
// ============================================================================
app.get("/api/studio", requireAuth, async (c) => {
  const studio = await withStudioScope(c.env.DB, c.get("studioId")).getStudio();
  return c.json({ studio });
});

app.put("/api/studio", requireAuth, async (c) => {
  const body = await c.req.json();
  try {
    const studio = await withStudioScope(c.env.DB, c.get("studioId")).updateStudio(body);
    return c.json({ studio });
  } catch (err) {
    if (err instanceof StudioValidationError) {
      return c.json({ error: err.message }, err.statusCode);
    }
    throw err;
  }
});

// ============================================================================
// SERVICES (Listino trattamenti & prezzi)
// ============================================================================
app.get("/api/services", requireAuth, async (c) => {
  const services = await withStudioScope(c.env.DB, c.get("studioId")).listServices();
  return c.json({ services });
});

app.post("/api/services/seed-examples", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const repo = withStudioScope(c.env.DB, studioId);
  const existing = await repo.listServices();
  if (existing.length > 0) {
    return c.json({ services: existing });
  }

  const studio = await repo.getStudio();
  const category = studio?.category || "lash";

  const presets: Record<
    string,
    Array<{ name: string; description: string; price_cents: number; duration_minutes: number; is_refill: number; refill_weeks: number | null }>
  > = {
    lash: [
      { name: "Extension Ciglia Naturale (Esempio)", description: "Primo impianto classico", price_cents: 5000, duration_minutes: 90, is_refill: 0, refill_weeks: 3 },
      { name: "Refill Ciglia (Esempio)", description: "Ritocco entro 3 settimane", price_cents: 4500, duration_minutes: 75, is_refill: 1, refill_weeks: 3 },
      { name: "Laminazione Ciglia (Esempio)", description: "Curvatura naturale", price_cents: 3500, duration_minutes: 60, is_refill: 0, refill_weeks: 6 },
    ],
    nail: [
      { name: "Semipermanente Mani (Esempio)", description: "Copertura unghie naturali", price_cents: 3000, duration_minutes: 60, is_refill: 0, refill_weeks: 3 },
      { name: "Refill Gel / Acrygel (Esempio)", description: "Ritocco mensile", price_cents: 4500, duration_minutes: 90, is_refill: 1, refill_weeks: 3 },
      { name: "Ricostruzione Unghie (Esempio)", description: "Allungamento completo", price_cents: 6000, duration_minutes: 120, is_refill: 0, refill_weeks: 3 },
    ],
    aesthetics: [
      { name: "Pulizia Viso (Esempio)", description: "Trattamento base purificante", price_cents: 4500, duration_minutes: 60, is_refill: 0, refill_weeks: 4 },
      { name: "Ceretta Gambe Complete + Inguine (Esempio)", description: "Epilazione classica", price_cents: 3500, duration_minutes: 45, is_refill: 0, refill_weeks: 4 },
      { name: "Pedicure Estetico (Esempio)", description: "Cura piede e smalto", price_cents: 3000, duration_minutes: 45, is_refill: 0, refill_weeks: 4 },
    ],
  };

  const list = presets[category] || presets.lash;
  await c.env.DB.batch(
    list.map((item, idx) =>
      c.env.DB.prepare(
        `INSERT INTO services (id, studio_id, name, description, price_cents, duration_minutes, is_refill, refill_weeks_recommended, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        crypto.randomUUID(),
        studioId,
        item.name,
        item.description,
        item.price_cents,
        item.duration_minutes,
        item.is_refill,
        item.refill_weeks,
        idx + 1
      )
    )
  );

  const services = await repo.listServices();
  return c.json({ services }, 201);
});

app.post("/api/services", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const body = await c.req.json<{
    name: string;
    description?: string;
    price_cents: number;
    duration_minutes: number;
    addon_duration_minutes?: number | null;
    is_refill?: boolean;
    refill_weeks_recommended?: number | null;
  }>();

  let addonDuration: number | null = null;
  if (body.addon_duration_minutes !== undefined && body.addon_duration_minutes !== null && String(body.addon_duration_minutes) !== "") {
    const parsedAddon = Math.round(Number(body.addon_duration_minutes));
    if (!Number.isFinite(parsedAddon) || parsedAddon <= 0 || parsedAddon > 720) {
      return c.json({ error: "Durata se abbinato non valida (1..720 min)" }, 400);
    }
    addonDuration = parsedAddon;
  }

  if (
    !body.name?.trim() ||
    body.name.trim().length > 120 ||
    !Number.isFinite(body.duration_minutes) ||
    body.duration_minutes <= 0 ||
    body.duration_minutes > 720 ||
    !Number.isFinite(body.price_cents) ||
    body.price_cents < 0 ||
    body.price_cents > 10_000_000
  ) {
    return c.json({ error: "Nome, prezzo non negativo e durata valida sono obbligatori" }, 400);
  }

  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO services (id, studio_id, name, description, price_cents, duration_minutes, addon_duration_minutes, is_refill, refill_weeks_recommended)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      studioId,
      body.name.trim(),
      body.description?.trim().slice(0, 500) || null,
      Math.round(body.price_cents),
      Math.round(body.duration_minutes),
      addonDuration,
      body.is_refill ? 1 : 0,
      body.refill_weeks_recommended ?? null
    )
    .run();

  const service = await withStudioScope(c.env.DB, studioId).getService(id);
  return c.json({ service }, 201);
});

app.put("/api/services/:id", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const id = c.req.param("id");
  const body = await c.req.json<{
    name?: string;
    description?: string | null;
    price_cents?: number;
    duration_minutes?: number;
    addon_duration_minutes?: number | null;
    is_refill?: boolean;
    refill_weeks_recommended?: number | null;
    active?: boolean;
  }>();

  const existing = await withStudioScope(c.env.DB, studioId).getService(id);
  if (!existing) return c.json({ error: "Servizio non trovato" }, 404);

  const nextName = body.name !== undefined ? body.name.trim() : existing.name;
  const nextPrice =
    body.price_cents !== undefined ? Math.round(Number(body.price_cents)) : existing.price_cents;
  const nextDuration =
    body.duration_minutes !== undefined
      ? Math.round(Number(body.duration_minutes))
      : existing.duration_minutes;

  let nextAddonDuration: number | null = existing.addon_duration_minutes ?? null;
  if (body.addon_duration_minutes !== undefined) {
    if (body.addon_duration_minutes === null || String(body.addon_duration_minutes) === "") {
      nextAddonDuration = null;
    } else {
      const parsedAddon = Math.round(Number(body.addon_duration_minutes));
      if (!Number.isFinite(parsedAddon) || parsedAddon <= 0 || parsedAddon > 720) {
        return c.json({ error: "Durata se abbinato non valida (1..720 min)" }, 400);
      }
      nextAddonDuration = parsedAddon;
    }
  }

  if (
    !nextName ||
    nextName.length > 120 ||
    !Number.isFinite(nextPrice) ||
    nextPrice < 0 ||
    nextPrice > 10_000_000 ||
    !Number.isFinite(nextDuration) ||
    nextDuration <= 0 ||
    nextDuration > 720
  ) {
    return c.json({ error: "Parametri servizio non validi (prezzo >= 0, durata 1..720 min)" }, 400);
  }

  await c.env.DB.prepare(
    `UPDATE services
     SET name = ?, description = ?, price_cents = ?, duration_minutes = ?,
         addon_duration_minutes = ?, is_refill = ?, refill_weeks_recommended = ?, active = ?
     WHERE id = ? AND studio_id = ?`
  )
    .bind(
      nextName,
      body.description !== undefined
        ? body.description
          ? body.description.slice(0, 500)
          : null
        : existing.description,
      nextPrice,
      nextDuration,
      nextAddonDuration,
      body.is_refill !== undefined ? (body.is_refill ? 1 : 0) : existing.is_refill ? 1 : 0,
      body.refill_weeks_recommended !== undefined
        ? body.refill_weeks_recommended
        : existing.refill_weeks_recommended,
      body.active !== undefined ? (body.active ? 1 : 0) : existing.active ? 1 : 0,
      id,
      studioId
    )
    .run();

  const service = await withStudioScope(c.env.DB, studioId).getService(id);
  return c.json({ service });
});

app.delete("/api/services/:id", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const id = c.req.param("id");
  await c.env.DB.prepare("DELETE FROM services WHERE id = ? AND studio_id = ?")
    .bind(id, studioId)
    .run();
  return c.json({ ok: true });
});

// ============================================================================
// ACCOUNT GDPR (Export Art. 15/20 & Erasure Art. 17)
// ============================================================================
app.get("/api/account/export", requireAuth, async (c) => {
  const payload = await exportStudioAccount(c.env.DB, c.get("userId"), c.get("studioId"));
  if (!payload) return c.json({ error: "Account non trovato" }, 404);
  return c.json(payload);
});

app.delete("/api/account", requireAuth, async (c) => {
  const userId = c.get("userId");
  const deleteLimit = await checkRateLimit(c.env.DB, {
    bucket: "account_delete",
    identifier: userId,
    maxRequests: 5,
    windowSeconds: 900,
  });
  if (!deleteLimit.allowed) {
    c.header("Retry-After", String(deleteLimit.retryAfterSec));
    return c.json({ error: "Troppi tentativi di eliminazione account. Riprova più tardi." }, 429);
  }

  const body = await c.req.json<{ password?: string }>().catch(() => ({ password: "" }));
  const password = body.password || "";
  if (!password) {
    return c.json({ error: "Inserisci la password per confermare l'eliminazione" }, 400);
  }
  const user = await c.env.DB.prepare("SELECT password_hash FROM users WHERE id = ?")
    .bind(userId)
    .first<{ password_hash: string }>();
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return c.json({ error: "Password non corretta" }, 403);
  }
  await eraseStudioAccount(c.env, userId, c.get("studioId"));
  clearSessionCookie(c);
  return c.json({ ok: true });
});

// ============================================================================
// CLIENTS & TECHNICAL PROFILE + PRIVATE PHOTOS (GDPR)
// ============================================================================
app.get("/api/clients", requireAuth, async (c) => {
  const search = c.req.query("q");
  const clients = await withStudioScope(c.env.DB, c.get("studioId")).listClients(search);
  return c.json({ clients });
});

app.post("/api/clients", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const body = await c.req.json<{
    full_name: string;
    phone_e164?: string;
    ig_username?: string;
    notes?: string;
    allergies?: string;
    technical_profile?: Record<string, unknown>;
    gdpr_health_consent?: boolean;
    photo_consent?: boolean;
  }>();

  if (!body.full_name?.trim()) {
    return c.json({ error: "Il nome cliente è obbligatorio" }, 400);
  }
  const techProfileJson = JSON.stringify(body.technical_profile || {});
  if (
    (body.notes && body.notes.length > 2000) ||
    (body.allergies && body.allergies.length > 2000) ||
    techProfileJson.length > 8192
  ) {
    return c.json({ error: "Note, allergie o scheda tecnica troppo estesi" }, 400);
  }
  if (body.allergies?.trim() && !body.gdpr_health_consent) {
    return c.json(
      { error: "Attiva il consenso GDPR Art. 9 prima di salvare dati su allergie o sensibilità" },
      400
    );
  }

  const rawPhone = body.phone_e164?.trim() || "";
  const normalizedPhone = normalizePhoneE164(rawPhone);
  if (rawPhone && !isValidPhoneE164(normalizedPhone)) {
    return c.json(
      { error: "Numero di telefono non valido (usa prefisso internazionale, es. +39 333...)" },
      400
    );
  }
  if (normalizedPhone) {
    const dupPhone = await c.env.DB.prepare(
      "SELECT id, full_name FROM clients WHERE studio_id = ? AND phone_e164 = ? LIMIT 1"
    )
      .bind(studioId, normalizedPhone)
      .first<{ id: string; full_name: string }>();
    if (dupPhone) {
      return c.json(
        {
          error: `Esiste già una cliente con questo numero di telefono (${dupPhone.full_name}).`,
        },
        409
      );
    }
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const retentionExpiry = computeClientRetentionExpiry();
  try {
    await c.env.DB.prepare(
      `INSERT INTO clients (
         id, studio_id, full_name, phone_e164, ig_username, notes, allergies,
         technical_profile_json, gdpr_health_consent_at, photo_consent_at, retention_expires_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        studioId,
        body.full_name.trim().slice(0, 120),
        normalizedPhone,
        body.ig_username?.trim().replace(/^@+/, "").slice(0, 60) || null,
        body.notes?.trim() || null,
        body.allergies?.trim() || null,
        techProfileJson,
        body.gdpr_health_consent ? now : null,
        body.photo_consent ? now : null,
        retentionExpiry
      )
      .run();
  } catch (err) {
    if (err instanceof Error && /unique/i.test(err.message)) {
      return c.json(
        { error: "Esiste già una cliente registrata con questo numero di telefono o contatto." },
        409
      );
    }
    throw err;
  }

  const ip = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for");
  const ua = c.req.header("user-agent");
  if (body.gdpr_health_consent) {
    await recordConsentEvent(c.env.DB, {
      studioId,
      subjectType: "client",
      subjectId: id,
      purpose: "health_data_art9",
      granted: true,
      mechanism: "studio_client_create",
      ipAddress: ip,
      userAgent: ua,
      createdAt: now,
    });
  }
  if (body.photo_consent) {
    await recordConsentEvent(c.env.DB, {
      studioId,
      subjectType: "client",
      subjectId: id,
      purpose: "technical_photos",
      granted: true,
      mechanism: "studio_client_create",
      ipAddress: ip,
      userAgent: ua,
      createdAt: now,
    });
  }

  const client = await withStudioScope(c.env.DB, studioId).getClient(id);
  return c.json({ client }, 201);
});

app.get("/api/clients/:id", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const id = c.req.param("id");
  const repo = withStudioScope(c.env.DB, studioId);
  const client = await repo.getClient(id);
  if (!client) return c.json({ error: "Cliente non trovata" }, 404);

  const [{ results: history }, { results: photoRows }, consents] = await Promise.all([
    c.env.DB.prepare(
      `SELECT a.*, COALESCE(a.service_names_snapshot, s.name) AS service_name
       FROM appointments a
       LEFT JOIN services s ON s.id = a.service_id AND s.studio_id = a.studio_id
       WHERE a.studio_id = ? AND a.client_id = ?
       ORDER BY a.starts_at DESC`
    )
      .bind(studioId, id)
      .all(),
    c.env.DB.prepare(
      `SELECT id, client_id, label, mime_type, created_at
       FROM client_photos
       WHERE studio_id = ? AND client_id = ?
       ORDER BY created_at DESC`
    )
      .bind(studioId, id)
      .all<{ id: string; client_id: string; label: string; mime_type: string; created_at: string }>(),
    listClientConsentRecords(c.env.DB, studioId, id),
  ]);

  const photos = photoRows.map((p) => ({
    ...p,
    url: `/api/clients/${id}/photos/${p.id}`,
  }));

  return c.json({ client, history, photos, consents });
});

app.get("/api/clients/:id/export", requireAuth, async (c) => {
  const payload = await exportClientData(c.env.DB, c.get("studioId"), c.req.param("id"));
  if (!payload) return c.json({ error: "Cliente non trovata" }, 404);
  return c.json(payload);
});

app.delete("/api/clients/:id", requireAuth, async (c) => {
  const res = await eraseClientData(c.env, c.get("studioId"), c.req.param("id"));
  if (!res.deletedClient) return c.json({ error: "Cliente non trovata" }, 404);
  return c.json({ ok: true, deletedPhotos: res.deletedPhotos });
});

app.put("/api/clients/:id", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const id = c.req.param("id");
  const existing = await withStudioScope(c.env.DB, studioId).getClient(id);
  if (!existing) return c.json({ error: "Cliente non trovata" }, 404);

  const body = await c.req.json<{
    full_name?: string;
    phone_e164?: string | null;
    ig_username?: string | null;
    notes?: string | null;
    allergies?: string | null;
    technical_profile?: Record<string, unknown>;
    gdpr_health_consent?: boolean;
    photo_consent?: boolean;
    wa_reminder_opt_out?: boolean;
    processing_restricted?: boolean;
    no_show_count?: number;
    booking_blocked?: boolean;
  }>();

  const now = new Date().toISOString();
  const healthConsentAt =
    body.gdpr_health_consent === undefined
      ? existing.gdpr_health_consent_at
      : body.gdpr_health_consent
        ? existing.gdpr_health_consent_at || now
        : null;

  const nextNotes = body.notes !== undefined ? body.notes : existing.notes;
  const nextAllergies = body.allergies !== undefined ? body.allergies : existing.allergies;
  const nextTechProfileJson = JSON.stringify(body.technical_profile ?? existing.technical_profile);
  if (
    (nextNotes && nextNotes.length > 2000) ||
    (nextAllergies && nextAllergies.length > 2000) ||
    nextTechProfileJson.length > 8192
  ) {
    return c.json({ error: "Note, allergie o scheda tecnica troppo estesi" }, 400);
  }
  if (nextAllergies?.trim() && !healthConsentAt) {
    return c.json(
      { error: "Attiva il consenso GDPR Art. 9 prima di salvare dati su allergie o sensibilità" },
      400
    );
  }

  const photoConsentAt =
    body.photo_consent === undefined
      ? existing.photo_consent_at
      : body.photo_consent
        ? existing.photo_consent_at || now
        : null;

  const nextWaOptOut =
    body.wa_reminder_opt_out === undefined
      ? Boolean(existing.wa_reminder_opt_out)
      : Boolean(body.wa_reminder_opt_out);
  const waConsentAt =
    body.wa_reminder_opt_out === undefined
      ? (existing.wa_reminder_consent_at ?? null)
      : nextWaOptOut
        ? null
        : existing.wa_reminder_consent_at || now;

  const nextRestricted =
    body.processing_restricted === undefined
      ? Boolean(existing.processing_restricted)
      : Boolean(body.processing_restricted);

  const nextNoShowCount =
    body.no_show_count !== undefined
      ? Math.max(0, Math.floor(Number(body.no_show_count)))
      : existing.no_show_count;

  const nextBookingBlocked =
    body.booking_blocked !== undefined
      ? Boolean(body.booking_blocked)
      : Boolean(existing.booking_blocked);

  const nextFullName =
    body.full_name !== undefined ? body.full_name.trim() : existing.full_name;
  if (!nextFullName || nextFullName.length > 120) {
    return c.json({ error: "Il nome della cliente è obbligatorio (max 120 caratteri)" }, 400);
  }

  let nextPhone = existing.phone_e164;
  if (body.phone_e164 !== undefined) {
    const rawPhone = body.phone_e164?.trim() || "";
    nextPhone = normalizePhoneE164(rawPhone);
    if (rawPhone && !isValidPhoneE164(nextPhone)) {
      return c.json(
        { error: "Numero di telefono non valido (usa prefisso internazionale, es. +39 333...)" },
        400
      );
    }
    if (nextPhone) {
      const dupPhone = await c.env.DB.prepare(
        "SELECT id, full_name FROM clients WHERE studio_id = ? AND phone_e164 = ? AND id != ? LIMIT 1"
      )
        .bind(studioId, nextPhone, id)
        .first<{ id: string; full_name: string }>();
      if (dupPhone) {
        return c.json(
          {
            error: `Esiste già una cliente con questo numero di telefono (${dupPhone.full_name}).`,
          },
          409
        );
      }
    }
  }

  const retentionExpiry = computeClientRetentionExpiry();

  try {
    await c.env.DB.prepare(
      `UPDATE clients
       SET full_name = ?, phone_e164 = ?, ig_username = ?, notes = ?, allergies = ?,
           technical_profile_json = ?, gdpr_health_consent_at = ?, photo_consent_at = ?,
           wa_reminder_consent_at = ?, wa_reminder_opt_out = ?, processing_restricted = ?,
           no_show_count = ?, booking_blocked = ?, retention_expires_at = ?
       WHERE id = ? AND studio_id = ?`
    )
      .bind(
        nextFullName,
        nextPhone,
        body.ig_username !== undefined
          ? body.ig_username?.trim().replace(/^@+/, "").slice(0, 60) || null
          : existing.ig_username,
        body.notes !== undefined ? body.notes : existing.notes,
        nextAllergies,
        nextTechProfileJson,
        healthConsentAt,
        photoConsentAt,
        waConsentAt,
        nextWaOptOut ? 1 : 0,
        nextRestricted ? 1 : 0,
        nextNoShowCount,
        nextBookingBlocked ? 1 : 0,
        retentionExpiry,
        id,
        studioId
      )
      .run();
  } catch (err) {
    if (err instanceof Error && /unique/i.test(err.message)) {
      return c.json(
        { error: "Esiste già una cliente registrata con questo numero di telefono o contatto." },
        409
      );
    }
    throw err;
  }

  const ip = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for");
  const ua = c.req.header("user-agent");
  if (
    body.gdpr_health_consent !== undefined &&
    Boolean(body.gdpr_health_consent) !== Boolean(existing.gdpr_health_consent_at)
  ) {
    await recordConsentEvent(c.env.DB, {
      studioId,
      subjectType: "client",
      subjectId: id,
      purpose: "health_data_art9",
      granted: Boolean(body.gdpr_health_consent),
      mechanism: "studio_client_card",
      ipAddress: ip,
      userAgent: ua,
      createdAt: now,
    });
  }
  if (
    body.photo_consent !== undefined &&
    Boolean(body.photo_consent) !== Boolean(existing.photo_consent_at)
  ) {
    await recordConsentEvent(c.env.DB, {
      studioId,
      subjectType: "client",
      subjectId: id,
      purpose: "technical_photos",
      granted: Boolean(body.photo_consent),
      mechanism: "studio_client_card",
      ipAddress: ip,
      userAgent: ua,
      createdAt: now,
    });
  }
  if (
    body.wa_reminder_opt_out !== undefined &&
    nextWaOptOut !== Boolean(existing.wa_reminder_opt_out)
  ) {
    await recordConsentEvent(c.env.DB, {
      studioId,
      subjectType: "client",
      subjectId: id,
      purpose: "wa_reminders",
      granted: !nextWaOptOut,
      mechanism: "studio_client_card",
      ipAddress: ip,
      userAgent: ua,
      createdAt: now,
    });
  }
  if (
    body.processing_restricted !== undefined &&
    nextRestricted !== Boolean(existing.processing_restricted)
  ) {
    await recordConsentEvent(c.env.DB, {
      studioId,
      subjectType: "client",
      subjectId: id,
      purpose: "processing_restriction",
      granted: nextRestricted,
      mechanism: "studio_client_card",
      ipAddress: ip,
      userAgent: ua,
      createdAt: now,
    });
  }

  const client = await withStudioScope(c.env.DB, studioId).getClient(id);
  return c.json({ client });
});

app.post("/api/clients/:id/photos", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const clientId = c.req.param("id");
  const client = await withStudioScope(c.env.DB, studioId).getClient(clientId);
  if (!client) return c.json({ error: "Cliente non trovata" }, 404);
  if (!client.photo_consent_at) {
    return c.json({ error: "Attiva prima il consenso GDPR foto nella scheda cliente" }, 400);
  }

  const body = await c.req.json<{ label?: string; data_url?: string; mime_type?: string }>();
  const validation = validatePhotoUpload(body.data_url, body.mime_type);
  if (!validation.ok) {
    return c.json({ error: validation.error }, 400);
  }

  const photoId = crypto.randomUUID();
  const { bytes, mimeType, normalizedDataUrl } = validation;
  const safeLabel = (body.label || "Prima/Dopo").trim().slice(0, 80) || "Prima/Dopo";

  if (c.env.PHOTOS) {
    const r2Key = `${studioId}/${clientId}/${photoId}`;
    await c.env.PHOTOS.put(r2Key, bytes, { httpMetadata: { contentType: mimeType } });
    await c.env.DB.prepare(
      "INSERT INTO client_photos (id, studio_id, client_id, label, mime_type, r2_key) VALUES (?, ?, ?, ?, ?, ?)"
    )
      .bind(photoId, studioId, clientId, safeLabel, mimeType, r2Key)
      .run();
  } else {
    await c.env.DB.prepare(
      "INSERT INTO client_photos (id, studio_id, client_id, label, mime_type, data_url) VALUES (?, ?, ?, ?, ?, ?)"
    )
      .bind(photoId, studioId, clientId, safeLabel, mimeType, normalizedDataUrl)
      .run();
  }

  return c.json(
    {
      photo: {
        id: photoId,
        client_id: clientId,
        label: safeLabel,
        mime_type: mimeType,
        url: `/api/clients/${clientId}/photos/${photoId}`,
      },
    },
    201
  );
});

app.get("/api/clients/:id/photos/:photoId", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const clientId = c.req.param("id");
  const photoId = c.req.param("photoId");

  const row = await c.env.DB.prepare(
    "SELECT mime_type, r2_key, data_url FROM client_photos WHERE id = ? AND client_id = ? AND studio_id = ?"
  )
    .bind(photoId, clientId, studioId)
    .first<{ mime_type: string; r2_key: string | null; data_url: string | null }>();

  if (!row) return c.json({ error: "Foto non trovata" }, 404);

  const safeMime = isSafeImageMime(row.mime_type) ? row.mime_type : null;
  const contentType = safeMime ?? "application/octet-stream";
  const ext = safeMime ? extensionForImageMime(safeMime) : "bin";
  const disposition = safeMime
    ? `inline; filename="photo.${ext}"`
    : `attachment; filename="photo.${ext}"`;

  const applyPhotoSecurityHeaders = (headers: Headers) => {
    headers.set("Content-Type", contentType);
    headers.set("Content-Disposition", disposition);
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("X-Frame-Options", "DENY");
    headers.set("Referrer-Policy", "no-referrer");
    headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
    headers.set("Cache-Control", "private, no-store");
  };

  if (row.r2_key && c.env.PHOTOS) {
    const obj = await c.env.PHOTOS.get(row.r2_key);
    if (!obj) return c.json({ error: "File R2 mancante" }, 404);
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    applyPhotoSecurityHeaders(headers);
    headers.set("etag", obj.httpEtag);
    return new Response(obj.body, { headers });
  }

  if (row.data_url) {
    const base64 = row.data_url.split(",")[1] || "";
    let bin: string;
    try {
      bin = atob(base64);
    } catch {
      return c.json({ error: "Dati foto corrotti" }, 500);
    }
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const headers = new Headers();
    applyPhotoSecurityHeaders(headers);
    return new Response(bytes, { headers });
  }

  return c.json({ error: "Dati foto non disponibili" }, 404);
});

app.delete("/api/clients/:id/photos/:photoId", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const clientId = c.req.param("id");
  const photoId = c.req.param("photoId");

  const row = await c.env.DB.prepare(
    "SELECT r2_key FROM client_photos WHERE id = ? AND client_id = ? AND studio_id = ?"
  )
    .bind(photoId, clientId, studioId)
    .first<{ r2_key: string | null }>();

  if (row?.r2_key && c.env.PHOTOS) {
    await c.env.PHOTOS.delete(row.r2_key);
  }
  await c.env.DB.prepare(
    "DELETE FROM client_photos WHERE id = ? AND client_id = ? AND studio_id = ?"
  )
    .bind(photoId, clientId, studioId)
    .run();
  return c.json({ ok: true });
});

// ============================================================================
// APPOINTMENTS (Calendario + Stato Anti-Buca)
// ============================================================================
app.get("/api/appointments", requireAuth, async (c) => {
  const from = c.req.query("from");
  const to = c.req.query("to");
  const appointments = await withStudioScope(c.env.DB, c.get("studioId")).listAppointments(
    from,
    to
  );
  return c.json({ appointments });
});

async function resolveRequestedServices(
  repo: ReturnType<typeof withStudioScope>,
  serviceIdsInput?: string[],
  singleServiceId?: string | null,
  onlyActive = false
): Promise<ServiceItem[]> {
  const rawList =
    Array.isArray(serviceIdsInput) && serviceIdsInput.length > 0
      ? serviceIdsInput
      : singleServiceId
        ? [singleServiceId]
        : [];
  const uniqueIds = Array.from(
    new Set(rawList.map((id) => String(id || "").trim()).filter(Boolean))
  ).slice(0, 10);
  const resolved: ServiceItem[] = [];
  for (const sid of uniqueIds) {
    const svc = await repo.getService(sid);
    if (!svc || (onlyActive && !svc.active)) {
      throw new StudioValidationError("Uno o più trattamenti selezionati non sono disponibili", 404 as 400);
    }
    resolved.push(svc);
  }
  return resolved;
}

app.post("/api/appointments", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const body = await c.req.json<{
    client_id?: string;
    client_name?: string;
    client_phone?: string;
    service_id?: string | null;
    service_ids?: string[];
    starts_at: string;
    ends_at?: string;
    price_cents?: number;
    notes?: string;
  }>();

  if (!body.starts_at) {
    return c.json({ error: "Data e ora sono obbligatorie" }, 400);
  }

  const repo = withStudioScope(c.env.DB, studioId);
  let clientId = body.client_id;

  if (clientId) {
    const existingClient = await repo.getClient(clientId);
    if (!existingClient) {
      return c.json({ error: "Cliente non trovata" }, 404);
    }
  } else {
    if (!body.client_name?.trim() || body.client_name.trim().length > 120) {
      return c.json({ error: "Seleziona o inserisci il nome della cliente" }, 400);
    }
    const rawPhone = body.client_phone?.trim() || "";
    const phone = normalizePhoneE164(rawPhone);
    if (rawPhone && !isValidPhoneE164(phone)) {
      return c.json(
        { error: "Numero di telefono non valido (usa prefisso internazionale, es. +39 333...)" },
        400
      );
    }
    if (phone) {
      const existing = await c.env.DB.prepare(
        "SELECT id FROM clients WHERE studio_id = ? AND phone_e164 = ?"
      )
        .bind(studioId, phone)
        .first<{ id: string }>();
      if (existing) clientId = existing.id;
    }
    if (!clientId) {
      clientId = crypto.randomUUID();
      await c.env.DB.prepare(
        "INSERT INTO clients (id, studio_id, full_name, phone_e164) VALUES (?, ?, ?, ?)"
      )
        .bind(clientId, studioId, body.client_name.trim(), phone)
        .run();
    }
  }

  let resolvedServices: ServiceItem[] = [];
  try {
    resolvedServices = await resolveRequestedServices(repo, body.service_ids, body.service_id, false);
  } catch (err) {
    if (err instanceof StudioValidationError) {
      return c.json({ error: err.message }, 404);
    }
    throw err;
  }

  const bundle = computeServicesBundle(resolvedServices);
  const durationMin = bundle.totalDurationMinutes;
  const defaultPrice = resolvedServices.length > 0 ? bundle.totalPriceCents : 5000;
  const priceCents = Math.round(Number(body.price_cents ?? defaultPrice));
  const startDate = new Date(body.starts_at);
  if (Number.isNaN(startDate.getTime())) {
    return c.json({ error: "Data e ora di inizio non valide" }, 400);
  }
  const endDate = body.ends_at
    ? new Date(body.ends_at)
    : new Date(startDate.getTime() + durationMin * 60_000);
  if (Number.isNaN(endDate.getTime()) || endDate.getTime() <= startDate.getTime()) {
    return c.json({ error: "Intervallo orario non valido" }, 400);
  }
  if (!Number.isFinite(priceCents) || priceCents < 0 || priceCents > 10_000_000) {
    return c.json({ error: "Prezzo non valido" }, 400);
  }

  const id = crypto.randomUUID();
  const manageToken = generateToken(24);
  const serviceIdsJson =
    bundle.serviceIds.length > 0 ? JSON.stringify(bundle.serviceIds) : null;

  await c.env.DB.prepare(
    `INSERT INTO appointments (id, studio_id, client_id, service_id, service_ids_json, service_names_snapshot, starts_at, ends_at, price_cents, source, status, manage_token, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', 'booked', ?, ?)`
  )
    .bind(
      id,
      studioId,
      clientId,
      bundle.primaryServiceId,
      serviceIdsJson,
      bundle.displayName,
      startDate.toISOString(),
      endDate.toISOString(),
      priceCents,
      manageToken,
      body.notes?.trim().slice(0, 500) || null
    )
    .run();

  return c.json({ id, manage_token: manageToken }, 201);
});

app.put("/api/appointments/:id", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const id = c.req.param("id");
  const body = await c.req.json<{
    starts_at?: string;
    ends_at?: string;
    price_cents?: number;
    notes?: string | null;
    service_id?: string | null;
    service_ids?: string[];
  }>();

  const current = await c.env.DB.prepare(
    "SELECT * FROM appointments WHERE id = ? AND studio_id = ?"
  )
    .bind(id, studioId)
    .first<Record<string, unknown>>();
  if (!current) return c.json({ error: "Appuntamento non trovato" }, 404);

  const repo = withStudioScope(c.env.DB, studioId);
  let nextServiceId = (current.service_id as string | null) ?? null;
  let nextServiceIdsJson = (current.service_ids_json as string | null) ?? null;
  let nextServiceNamesSnapshot = (current.service_names_snapshot as string | null) ?? null;

  if (body.service_ids !== undefined || body.service_id !== undefined) {
    let resolvedServices: ServiceItem[] = [];
    try {
      resolvedServices = await resolveRequestedServices(
        repo,
        body.service_ids,
        body.service_id,
        false
      );
    } catch (err) {
      if (err instanceof StudioValidationError) {
        return c.json({ error: err.message }, 404);
      }
      throw err;
    }
    const bundle = computeServicesBundle(resolvedServices);
    nextServiceId = bundle.primaryServiceId;
    nextServiceIdsJson =
      bundle.serviceIds.length > 0 ? JSON.stringify(bundle.serviceIds) : null;
    nextServiceNamesSnapshot = bundle.displayName;
  }

  const nextStartsDate = new Date(String(body.starts_at ?? current.starts_at));
  const nextEndsDate = new Date(String(body.ends_at ?? current.ends_at));
  const nextPrice = Math.round(Number(body.price_cents ?? current.price_cents));
  if (
    Number.isNaN(nextStartsDate.getTime()) ||
    Number.isNaN(nextEndsDate.getTime()) ||
    nextEndsDate.getTime() <= nextStartsDate.getTime() ||
    !Number.isFinite(nextPrice) ||
    nextPrice < 0 ||
    nextPrice > 10_000_000
  ) {
    return c.json({ error: "Parametri appuntamento non validi" }, 400);
  }

  const nextStartsIso = nextStartsDate.toISOString();
  const nextEndsIso = nextEndsDate.toISOString();
  const startsChanged = nextStartsIso !== String(current.starts_at);
  const currentStatus = String(current.status);
  const movedIntoFuture =
    currentStatus === "completed" && nextEndsDate.getTime() > Date.now();
  const nextStatus = movedIntoFuture
    ? "booked"
    : startsChanged && currentStatus === "reminder_sent"
      ? "booked"
      : currentStatus;
  const nextReminderSentAt = startsChanged
    ? null
    : ((current.reminder_sent_at as string | null) ?? null);
  const nextNotes =
    body.notes !== undefined
      ? body.notes
        ? body.notes.trim().slice(0, 500) || null
        : null
      : ((current.notes as string | null) ?? null);

  if (startsChanged) {
    try {
      await c.env.DB.prepare(
        `UPDATE appointments
         SET service_id = ?, service_ids_json = ?, service_names_snapshot = ?,
             starts_at = ?, ends_at = ?, price_cents = ?, notes = ?,
             status = ?, reminder_sent_at = NULL, reminder_wamid = NULL
         WHERE id = ? AND studio_id = ?`
      )
        .bind(
          nextServiceId,
          nextServiceIdsJson,
          nextServiceNamesSnapshot,
          nextStartsIso,
          nextEndsIso,
          nextPrice,
          nextNotes,
          nextStatus,
          id,
          studioId
        )
        .run();
    } catch {
      await c.env.DB.prepare(
        `UPDATE appointments
         SET service_id = ?, service_ids_json = ?, service_names_snapshot = ?,
             starts_at = ?, ends_at = ?, price_cents = ?, notes = ?,
             status = ?, reminder_sent_at = NULL
         WHERE id = ? AND studio_id = ?`
      )
        .bind(
          nextServiceId,
          nextServiceIdsJson,
          nextServiceNamesSnapshot,
          nextStartsIso,
          nextEndsIso,
          nextPrice,
          nextNotes,
          nextStatus,
          id,
          studioId
        )
        .run();
    }
  } else {
    await c.env.DB.prepare(
      `UPDATE appointments
       SET service_id = ?, service_ids_json = ?, service_names_snapshot = ?,
           starts_at = ?, ends_at = ?, price_cents = ?, notes = ?,
           status = ?, reminder_sent_at = ?
       WHERE id = ? AND studio_id = ?`
    )
      .bind(
        nextServiceId,
        nextServiceIdsJson,
        nextServiceNamesSnapshot,
        nextStartsIso,
        nextEndsIso,
        nextPrice,
        nextNotes,
        nextStatus,
        nextReminderSentAt,
        id,
        studioId
      )
      .run();
  }

  if (movedIntoFuture) {
    await c.env.DB.prepare(
      "DELETE FROM finance_entries WHERE appointment_id = ? AND studio_id = ?"
    )
      .bind(id, studioId)
      .run();
  } else if (currentStatus === "completed") {
    if (nextPrice <= 0) {
      await c.env.DB.prepare(
        "DELETE FROM finance_entries WHERE appointment_id = ? AND studio_id = ?"
      )
        .bind(id, studioId)
        .run();
    } else {
      const studioRow = await repo.getStudio();
      const occurredOn = getLocalDateStr(
        nextStartsDate,
        studioRow?.timezone || "Europe/Rome"
      );
      await c.env.DB.prepare(
        `UPDATE finance_entries
         SET amount_cents = ?, occurred_on = ?
         WHERE appointment_id = ? AND studio_id = ?`
      )
        .bind(nextPrice, occurredOn, id, studioId)
        .run();
    }
  }

  return c.json({ ok: true });
});

app.delete("/api/appointments/:id", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(
    "SELECT id, client_id, status FROM appointments WHERE id = ? AND studio_id = ?"
  )
    .bind(id, studioId)
    .first<{ id: string; client_id: string; status: string }>();
  if (!existing) {
    return c.json({ error: "Appuntamento non trovato" }, 404);
  }

  await c.env.DB.prepare(
    "DELETE FROM finance_entries WHERE appointment_id = ? AND studio_id = ?"
  )
    .bind(id, studioId)
    .run();

  if (existing.status === "no_show") {
    await c.env.DB.prepare(
      "UPDATE clients SET no_show_count = MAX(0, no_show_count - 1) WHERE id = ? AND studio_id = ?"
    )
      .bind(existing.client_id, studioId)
      .run();
  }

  const res = await c.env.DB.prepare(
    "DELETE FROM appointments WHERE id = ? AND studio_id = ?"
  )
    .bind(id, studioId)
    .run();
  if ((res.meta?.changes ?? 0) === 0) {
    return c.json({ error: "Appuntamento non trovato" }, 404);
  }
  return c.json({ ok: true });
});

app.post("/api/appointments/:id/status", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const id = c.req.param("id");
  const body = await c.req.json<{ status: string }>();

  const valid = [
    "booked",
    "reminder_sent",
    "confirmed",
    "rescheduled",
    "cancelled_early",
    "no_show",
    "completed",
  ];
  if (!valid.includes(body.status)) {
    return c.json({ error: "Stato non valido" }, 400);
  }

  const appt = await c.env.DB.prepare(
    `SELECT a.id, a.client_id, a.price_cents, a.starts_at, a.status,
            COALESCE(a.service_names_snapshot, sv.name, 'Trattamento') AS service_label,
            c.full_name AS client_name,
            s.timezone AS studio_timezone
     FROM appointments a
     LEFT JOIN services sv ON sv.id = a.service_id AND sv.studio_id = a.studio_id
     LEFT JOIN clients c ON c.id = a.client_id AND c.studio_id = a.studio_id
     LEFT JOIN studios s ON s.id = a.studio_id
     WHERE a.id = ? AND a.studio_id = ?`
  )
    .bind(id, studioId)
    .first<{
      id: string;
      client_id: string;
      price_cents: number;
      starts_at: string;
      status: string;
      service_label: string | null;
      client_name: string | null;
      studio_timezone: string | null;
    }>();

  if (!appt) return c.json({ error: "Appuntamento non trovato" }, 404);

  const confirmedAt = body.status === "confirmed" ? new Date().toISOString() : null;
  await c.env.DB.prepare(
    "UPDATE appointments SET status = ?, confirmed_at = COALESCE(?, confirmed_at) WHERE id = ? AND studio_id = ?"
  )
    .bind(body.status, confirmedAt, id, studioId)
    .run();

  // Se completato per la prima volta, registra automaticamente l'entrata personale (DEC-004)
  if (body.status === "completed" && appt.status !== "completed" && appt.price_cents > 0) {
    const occurredOn = getLocalDateStr(
      new Date(appt.starts_at),
      appt.studio_timezone || "Europe/Rome"
    );
    const note = `${(appt.client_name || "Cliente").trim()} · ${(appt.service_label || "Trattamento").trim()} (automatico da agenda)`.slice(0, 400);
    await c.env.DB.prepare(
      `INSERT INTO finance_entries (id, studio_id, entry_type, amount_cents, category, appointment_id, occurred_on, note)
       SELECT ?, ?, 'income', ?, 'Trattamento', ?, ?, ?
       WHERE NOT EXISTS (
         SELECT 1 FROM finance_entries WHERE appointment_id = ? AND studio_id = ?
       )`
    )
      .bind(
        crypto.randomUUID(),
        studioId,
        appt.price_cents,
        id,
        occurredOn,
        note,
        id,
        studioId
      )
      .run();
  }

  // Se l'appuntamento viene riportato da completato a un altro stato (es. Undo o correzione), rimuovi l'eventuale entrata collegata
  if (appt.status === "completed" && body.status !== "completed") {
    await c.env.DB.prepare(
      "DELETE FROM finance_entries WHERE appointment_id = ? AND studio_id = ?"
    )
      .bind(id, studioId)
      .run();
  }

  // Aggiorna contatore no-show in modo coerente (evita doppi incrementi e supporta correzioni)
  if (body.status === "no_show" && appt.status !== "no_show") {
    await c.env.DB.prepare(
      "UPDATE clients SET no_show_count = no_show_count + 1 WHERE id = ? AND studio_id = ?"
    )
      .bind(appt.client_id, studioId)
      .run();
  } else if (body.status !== "no_show" && appt.status === "no_show") {
    await c.env.DB.prepare(
      "UPDATE clients SET no_show_count = MAX(0, no_show_count - 1) WHERE id = ? AND studio_id = ?"
    )
      .bind(appt.client_id, studioId)
      .run();
  }

  return c.json({ ok: true });
});

// ============================================================================
// FINANCE & PILOT KPI DASHBOARD (Non Fiscale - DEC-004)
// ============================================================================
app.get("/api/finance", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const periodYm = c.req.query("period") || currentPeriodYm();
  if (!/^\d{4}-\d{2}$/.test(periodYm)) {
    return c.json({ error: "Formato periodo non valido (atteso YYYY-MM)" }, 400);
  }

  await reconcileCompletedAppointments(c.env.DB, { studioId });

  const repo = withStudioScope(c.env.DB, studioId);

  const [studio, entries, appts, usage] = await Promise.all([
    repo.getStudio(),
    repo.listFinanceEntries(periodYm),
    c.env.DB.prepare(
      "SELECT status, price_cents, confirmed_at FROM appointments WHERE studio_id = ? AND starts_at LIKE ?"
    )
      .bind(studioId, `${periodYm}%`)
      .all<{ status: string; price_cents: number; confirmed_at: string | null }>(),
    c.env.DB.prepare(
      "SELECT wa_utility_sent FROM usage_ledger WHERE studio_id = ? AND period_ym = ?"
    )
      .bind(studioId, periodYm)
      .first<{ wa_utility_sent: number }>(),
  ]);

  let incomeCents = 0;
  let expenseCents = 0;
  for (const e of entries) {
    if (e.entry_type === "income") incomeCents += e.amount_cents;
    else expenseCents += e.amount_cents;
  }

  const rows = appts.results;
  const totalAppointments = rows.length;
  const confirmedCount = rows.filter(
    (r) =>
      r.status === "confirmed" ||
      (Boolean(r.confirmed_at) &&
        r.status !== "cancelled_early" &&
        r.status !== "rescheduled")
  ).length;
  const completedCount = rows.filter((r) => r.status === "completed").length;
  const cancelledEarlyCount = rows.filter((r) => r.status === "cancelled_early").length;
  const noShowCount = rows.filter((r) => r.status === "no_show").length;

  const concluded = completedCount + noShowCount;
  const noShowRatePct = concluded > 0 ? Math.round((noShowCount / concluded) * 100) : 0;
  const baselinePct = 30; // baseline reale di Sassuolo (LC-001)
  const avgTicket =
    totalAppointments > 0
      ? Math.round(rows.reduce((sum, r) => sum + Number(r.price_cents), 0) / totalAppointments)
      : 5000;
  const expectedNoShowsAtBaseline = Math.round((concluded * baselinePct) / 100);
  const savedSlots = Math.max(0, expectedNoShowsAtBaseline - noShowCount);

  return c.json({
    entries,
    metrics: {
      period_ym: periodYm,
      income_cents: incomeCents,
      expense_cents: expenseCents,
      net_cents: incomeCents - expenseCents,
      total_appointments: totalAppointments,
      confirmed_count: confirmedCount,
      completed_count: completedCount,
      cancelled_early_count: cancelledEarlyCount,
      no_show_count: noShowCount,
      no_show_rate_pct: noShowRatePct,
      baseline_no_show_rate_pct: baselinePct,
      estimated_saved_cents: savedSlots * avgTicket,
      wa_utility_sent: usage?.wa_utility_sent ?? 0,
      monthly_wa_reminder_cap: studio?.monthly_wa_reminder_cap ?? 100,
    },
  });
});

app.post("/api/finance", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const body = await c.req.json<{
    entry_type: "income" | "expense";
    amount_cents: number;
    category: string;
    occurred_on?: string;
    note?: string;
  }>();

  if (
    !["income", "expense"].includes(body.entry_type) ||
    !Number.isFinite(body.amount_cents) ||
    body.amount_cents <= 0 ||
    body.amount_cents > 10_000_000
  ) {
    return c.json({ error: "Importo e tipo sono obbligatori" }, 400);
  }
  if (body.occurred_on !== undefined && body.occurred_on !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(body.occurred_on)) {
    return c.json({ error: "Data movimento non valida (atteso YYYY-MM-DD)" }, 400);
  }

  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO finance_entries (id, studio_id, entry_type, amount_cents, category, occurred_on, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      studioId,
      body.entry_type,
      Math.round(body.amount_cents),
      (body.category?.trim() || "Altro").slice(0, 80),
      body.occurred_on || new Date().toISOString().slice(0, 10),
      body.note?.trim().slice(0, 400) || null
    )
    .run();

  return c.json({ id }, 201);
});

app.put("/api/finance/:id", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const id = c.req.param("id");
  const body = await c.req.json<{
    entry_type: "income" | "expense";
    amount_cents: number;
    category: string;
    occurred_on: string;
    note?: string | null;
  }>();

  if (
    !["income", "expense"].includes(body.entry_type) ||
    !Number.isFinite(body.amount_cents) ||
    body.amount_cents <= 0 ||
    body.amount_cents > 10_000_000
  ) {
    return c.json({ error: "Importo e tipo sono obbligatori" }, 400);
  }
  if (!body.occurred_on || !/^\d{4}-\d{2}-\d{2}$/.test(body.occurred_on)) {
    return c.json({ error: "Data movimento non valida (atteso YYYY-MM-DD)" }, 400);
  }

  const res = await c.env.DB.prepare(
    `UPDATE finance_entries
     SET entry_type = ?, amount_cents = ?, category = ?, occurred_on = ?, note = ?
     WHERE id = ? AND studio_id = ?`
  )
    .bind(
      body.entry_type,
      Math.round(body.amount_cents),
      (body.category?.trim() || "Altro").slice(0, 80),
      body.occurred_on,
      body.note?.trim().slice(0, 400) || null,
      id,
      studioId
    )
    .run();

  if ((res.meta?.changes ?? 0) === 0) {
    return c.json({ error: "Movimento non trovato" }, 404);
  }

  return c.json({ ok: true });
});

app.delete("/api/finance/:id", requireAuth, async (c) => {
  await c.env.DB.prepare("DELETE FROM finance_entries WHERE id = ? AND studio_id = ?")
    .bind(c.req.param("id"), c.get("studioId"))
    .run();
  return c.json({ ok: true });
});

// ============================================================================
// WEB PUSH PWA SUBSCRIPTIONS (DEC-010)
// ============================================================================
app.get("/api/push/vapid-key", requireAuth, (c) => {
  return c.json({ publicKey: c.env.VAPID_PUBLIC_KEY || null });
});

app.post("/api/push/subscribe", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const body = await c.req.json<{
    endpoint: string;
    keys: { p256dh: string; auth: string };
  }>();
  if (
    !body.endpoint ||
    !validateWebPushEndpoint(body.endpoint) ||
    !body.keys?.p256dh ||
    !body.keys?.auth ||
    body.keys.p256dh.length > 256 ||
    body.keys.auth.length > 128
  ) {
    return c.json({ error: "Sottoscrizione push non valida o dominio non consentito" }, 400);
  }

  const existingSub = await c.env.DB.prepare(
    "SELECT studio_id FROM push_subscriptions WHERE endpoint = ? LIMIT 1"
  )
    .bind(body.endpoint)
    .first<{ studio_id: string }>();
  if (existingSub && existingSub.studio_id !== studioId) {
    return c.json({ error: "Endpoint push già associato a un altro studio" }, 409);
  }

  await c.env.DB.prepare(
    `INSERT INTO push_subscriptions (id, studio_id, endpoint, p256dh, auth)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (endpoint) DO UPDATE
     SET p256dh = excluded.p256dh, auth = excluded.auth
     WHERE push_subscriptions.studio_id = excluded.studio_id`
  )
    .bind(crypto.randomUUID(), studioId, body.endpoint, body.keys.p256dh, body.keys.auth)
    .run();
  return c.json({ ok: true });
});

app.post("/api/push/test", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const pushLimit = await checkRateLimit(c.env.DB, {
    bucket: "push_test",
    identifier: studioId,
    maxRequests: 5,
    windowSeconds: 900,
  });
  if (!pushLimit.allowed) {
    c.header("Retry-After", String(pushLimit.retryAfterSec));
    return c.json({ error: "Troppe notifiche di test ravvicinate. Riprova tra poco." }, 429);
  }
  const res = await sendWebPushToStudio(c.env, studioId, {
    title: "Aesthetic-Book — Test Notifica",
    body: "Le notifiche push del tuo studio sono attive!",
    url: "/calendar",
  });
  return c.json(res);
});

// ============================================================================
// PUBLIC BOOKING & APPOINTMENT MANAGEMENT (Lato Cliente — Zero App, Zero Login)
// ============================================================================
app.get("/api/public/studio/:slug", async (c) => {
  const row = await c.env.DB.prepare("SELECT * FROM studios WHERE slug = ?")
    .bind(c.req.param("slug"))
    .first<Record<string, unknown>>();
  if (!row) return c.json({ error: "Studio non trovato" }, 404);

  const studio = mapStudioRow(row);
  const services = await withStudioScope(c.env.DB, studio.id).listServices(true);
  return c.json({
    studio: {
      name: studio.name,
      slug: studio.slug,
      category: studio.category,
      booking_rules: studio.booking_rules,
      opening_hours: studio.opening_hours,
    },
    services,
  });
});

app.get("/api/public/studio/:slug/slots", async (c) => {
  const slotsIpKey = await buildRateLimitClientKey(
    c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for")
  );
  const slotsLimit = await checkRateLimit(c.env.DB, {
    bucket: "public_slots",
    identifier: slotsIpKey,
    maxRequests: 60,
    windowSeconds: 900,
  });
  if (!slotsLimit.allowed) {
    c.header("Retry-After", String(slotsLimit.retryAfterSec));
    return c.json({ error: "Troppe richieste ravvicinate. Riprova tra poco." }, 429);
  }

  const dateStr = (c.req.query("date") || "").trim();
  const serviceId = (c.req.query("serviceId") || "").trim();
  const serviceIdsRaw = (c.req.query("serviceIds") || "").trim();
  const durationMinutesRaw = (c.req.query("durationMinutes") || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return c.json({ error: "Formato data non valido (YYYY-MM-DD)" }, 400);
  }
  const baseDay = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(baseDay.getTime())) {
    return c.json({ error: "Data non valida" }, 400);
  }

  const row = await c.env.DB.prepare("SELECT * FROM studios WHERE slug = ?")
    .bind(c.req.param("slug"))
    .first<Record<string, unknown>>();
  if (!row) return c.json({ error: "Studio non trovato" }, 404);

  const studio = mapStudioRow(row);
  const repo = withStudioScope(c.env.DB, studio.id);

  let targetDurationMinutes: number;
  const requestedIds = serviceIdsRaw
    ? serviceIdsRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : serviceId
      ? [serviceId]
      : [];

  if (requestedIds.length > 0) {
    let resolvedServices: ServiceItem[] = [];
    try {
      resolvedServices = await resolveRequestedServices(repo, requestedIds, null, true);
    } catch {
      return c.json({ error: "Servizio non trovato" }, 404);
    }
    targetDurationMinutes = computeServicesBundle(resolvedServices).totalDurationMinutes;
  } else if (durationMinutesRaw) {
    const parsedDur = Math.round(Number(durationMinutesRaw));
    if (!Number.isFinite(parsedDur) || parsedDur < 15 || parsedDur > 720) {
      return c.json({ error: "Durata non valida" }, 400);
    }
    targetDurationMinutes = parsedDur;
  } else {
    return c.json({ error: "Servizio non trovato" }, 404);
  }

  const dayStart = `${dateStr}T00:00:00.000Z`;
  const dayEnd = `${dateStr}T23:59:59.999Z`;
  // Allarghiamo la query di +/- 1 giorno per coprire timezone Europe/Rome
  const fromIso = new Date(new Date(dayStart).getTime() - 86400_000).toISOString();
  const toIso = new Date(new Date(dayEnd).getTime() + 86400_000).toISOString();
  const existing = await repo.listAppointments(fromIso, toIso);

  const closeHolidays = studio.booking_rules.close_italian_holidays ?? true;
  const closedDates = studio.booking_rules.closed_dates ?? [];
  const closures = studio.booking_rules.closures ?? [];
  const minAdvanceHours = studio.booking_rules.min_advance_hours ?? 48;
  const maxAdvanceDays = studio.booking_rules.max_advance_days ?? 30;
  const closure = getDayClosureInfo({
    dateStr,
    openingHours: studio.opening_hours,
    closeItalianHolidays: closeHolidays,
    closedDates,
    closures,
    maxAdvanceDays,
    timeZone: studio.timezone,
  });

  const slots = getAvailableSlots({
    dateStr,
    openingHours: studio.opening_hours,
    durationMinutes: targetDurationMinutes,
    pauseMinutes: studio.booking_rules.pause_minutes,
    existingAppointments: existing,
    lastBookingTime: studio.booking_rules.last_booking_time,
    minAdvanceHours,
    maxAdvanceDays,
    closeItalianHolidays: closeHolidays,
    closedDates,
    closures,
    timeZone: studio.timezone,
  });

  let closureLabel = closure.label;
  if (
    !closure.closed &&
    slots.length === 0 &&
    minAdvanceHours > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(dateStr) &&
    localDateTimeToUtc(dateStr, "23:59", studio.timezone).getTime() <
      Date.now() + minAdvanceHours * 3600_000
  ) {
    closureLabel = `È necessario prenotare con almeno ${minAdvanceHours} ore di anticipo.`;
  }

  return c.json({
    slots,
    closure_reason: closure.reason,
    closure_label: closureLabel,
  });
});

app.post("/api/public/studio/:slug/book", async (c) => {
  const rawIp = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for");
  const bookIpKey = await buildRateLimitClientKey(rawIp);
  const bookLimit = await checkRateLimit(c.env.DB, {
    bucket: "public_book",
    identifier: bookIpKey,
    maxRequests: 10,
    windowSeconds: 3600,
  });
  if (!bookLimit.allowed) {
    c.header("Retry-After", String(bookLimit.retryAfterSec));
    return c.json({ error: "Troppe richieste di prenotazione. Riprova più tardi." }, 429);
  }

  const row = await c.env.DB.prepare("SELECT * FROM studios WHERE slug = ?")
    .bind(c.req.param("slug"))
    .first<Record<string, unknown>>();
  if (!row) return c.json({ error: "Studio non trovato" }, 404);

  const studio = mapStudioRow(row);
  const repo = withStudioScope(c.env.DB, studio.id);

  const body = await c.req.json<{
    service_id?: string;
    service_ids?: string[];
    starts_at: string;
    full_name: string;
    phone: string;
    notes?: string;
    privacy_acknowledged?: boolean;
    gdpr_consent?: boolean;
    wa_reminder_consent?: boolean;
  }>();

  const hasServices =
    (Array.isArray(body.service_ids) && body.service_ids.length > 0) || Boolean(body.service_id);
  if (
    !body.full_name?.trim() ||
    body.full_name.trim().length > 120 ||
    !body.phone?.trim() ||
    !body.starts_at ||
    !hasServices
  ) {
    return c.json({ error: "Compila tutti i campi obbligatori" }, 400);
  }
  const privacyOk = Boolean(body.privacy_acknowledged ?? body.gdpr_consent);
  if (!privacyOk) {
    return c.json({ error: "Accetta l'informativa privacy per procedere" }, 400);
  }
  const waOptIn = Boolean(body.wa_reminder_consent);

  let resolvedServices: ServiceItem[] = [];
  try {
    resolvedServices = await resolveRequestedServices(repo, body.service_ids, body.service_id, true);
  } catch {
    return c.json({ error: "Servizio non disponibile" }, 404);
  }
  if (resolvedServices.length === 0) {
    return c.json({ error: "Servizio non disponibile" }, 404);
  }
  const bundle = computeServicesBundle(resolvedServices);

  const phoneE164 = normalizePhoneE164(body.phone);
  if (!phoneE164 || !/^\+\d{8,15}$/.test(phoneE164)) {
    return c.json({ error: "Numero di telefono non valido" }, 400);
  }

  const startDate = new Date(body.starts_at);
  if (Number.isNaN(startDate.getTime())) {
    return c.json({ error: "Data o orario non valido" }, 400);
  }
  const minAdvanceHours = studio.booking_rules.min_advance_hours ?? 48;
  if (minAdvanceHours > 0 && startDate.getTime() - Date.now() < minAdvanceHours * 3600_000) {
    return c.json(
      { error: `È necessario prenotare con almeno ${minAdvanceHours} ore di anticipo.` },
      400
    );
  }
  const maxDays = studio.booking_rules.max_advance_days ?? 30;
  const closures = studio.booking_rules.closures ?? [];
  const closedDates = studio.booking_rules.closed_dates ?? [];
  const closeHolidays = studio.booking_rules.close_italian_holidays ?? true;
  const reqDateStr = getLocalDateStr(startDate, studio.timezone);
  const closure = getDayClosureInfo({
    dateStr: reqDateStr,
    openingHours: studio.opening_hours,
    closeItalianHolidays: closeHolidays,
    closedDates,
    closures,
    maxAdvanceDays: maxDays,
    timeZone: studio.timezone,
  });
  if (closure.closed) {
    return c.json({ error: closure.label || "Lo studio è chiuso in questa giornata." }, 400);
  }
  const endDate = new Date(startDate.getTime() + bundle.totalDurationMinutes * 60_000);
  if (
    hasBlockedHalfDayOverlap(
      startDate.getTime(),
      endDate.getTime(),
      reqDateStr,
      closures,
      closedDates,
      studio.timezone
    )
  ) {
    return c.json({ error: "Lo studio è chiuso in questa fascia oraria." }, 400);
  }

  // Enforce opening hours, last_booking_time and conflict/double-booking check
  const rangeFromIso = new Date(startDate.getTime() - 36 * 3600_000).toISOString();
  const rangeToIso = new Date(startDate.getTime() + 48 * 3600_000).toISOString();
  const existingAppts = await repo.listAppointments(rangeFromIso, rangeToIso);
  const availableSlots = getAvailableSlots({
    dateStr: reqDateStr,
    openingHours: studio.opening_hours,
    durationMinutes: bundle.totalDurationMinutes,
    pauseMinutes: studio.booking_rules.pause_minutes,
    existingAppointments: existingAppts,
    lastBookingTime: studio.booking_rules.last_booking_time,
    minAdvanceHours,
    maxAdvanceDays: maxDays,
    closeItalianHolidays: closeHolidays,
    closedDates,
    closures,
    timeZone: studio.timezone,
  });
  const matchedSlot = availableSlots.find((s) => s.starts_at === startDate.toISOString());
  if (!matchedSlot) {
    return c.json({ error: "Lo slot selezionato non è più disponibile." }, 409);
  }

  const nowIso = new Date().toISOString();
  const retentionExpiry = computeClientRetentionExpiry();
  let clientId: string;
  const existingClient = await c.env.DB.prepare(
    "SELECT id, no_show_count, COALESCE(booking_blocked, 0) AS booking_blocked, wa_reminder_consent_at, COALESCE(wa_reminder_opt_out, 0) AS wa_reminder_opt_out FROM clients WHERE studio_id = ? AND phone_e164 = ?"
  )
    .bind(studio.id, phoneE164)
    .first<{
      id: string;
      no_show_count: number | null;
      booking_blocked: number;
      wa_reminder_consent_at?: string | null;
      wa_reminder_opt_out?: number;
    }>();

  let grantedConsentForExistingClient = false;
  if (existingClient) {
    const maxNoShows = studio.booking_rules.max_no_shows_before_block ?? 3;
    const isBlocked =
      Number(existingClient.booking_blocked ?? 0) === 1 ||
      (maxNoShows > 0 && Number(existingClient.no_show_count ?? 0) >= maxNoShows);
    if (isBlocked) {
      return c.json(
        {
          error:
            "Per prenotare un nuovo appuntamento ti chiediamo di chiamare o contattare direttamente lo studio.",
        },
        403
      );
    }
    clientId = existingClient.id;
    // Record WhatsApp opt-in for pre-existing (e.g. manually created) clients who have NOT opted out,
    // while preserving RISK-03 protection (never clear wa_reminder_opt_out=1 from an unauthenticated form).
    grantedConsentForExistingClient =
      waOptIn &&
      existingClient.wa_reminder_opt_out === 0 &&
      !existingClient.wa_reminder_consent_at;
    if (grantedConsentForExistingClient) {
      await c.env.DB.prepare(
        `UPDATE clients
         SET retention_expires_at = ?,
             wa_reminder_consent_at = CASE
               WHEN COALESCE(wa_reminder_opt_out, 0) = 0 AND wa_reminder_consent_at IS NULL THEN ?
               ELSE wa_reminder_consent_at
             END
         WHERE id = ? AND studio_id = ?`
      )
        .bind(retentionExpiry, nowIso, clientId, studio.id)
        .run();
    } else {
      await c.env.DB.prepare(
        `UPDATE clients
         SET retention_expires_at = ?
         WHERE id = ? AND studio_id = ?`
      )
        .bind(retentionExpiry, clientId, studio.id)
        .run();
    }
  } else {
    clientId = crypto.randomUUID();
    await c.env.DB.prepare(
      `INSERT INTO clients (
         id, studio_id, full_name, phone_e164,
         wa_reminder_consent_at, wa_reminder_opt_out, retention_expires_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        clientId,
        studio.id,
        body.full_name.trim(),
        phoneE164,
        waOptIn ? nowIso : null,
        waOptIn ? 0 : 1,
        retentionExpiry
      )
      .run();
  }

  const ua = c.req.header("user-agent");
  await recordConsentEvent(c.env.DB, {
    studioId: studio.id,
    subjectType: "client",
    subjectId: clientId,
    purpose: "booking_privacy_ack",
    granted: true,
    mechanism: "public_booking_form",
    ipAddress: rawIp,
    userAgent: ua,
    createdAt: nowIso,
  });
  if (!existingClient || grantedConsentForExistingClient) {
    await recordConsentEvent(c.env.DB, {
      studioId: studio.id,
      subjectType: "client",
      subjectId: clientId,
      purpose: "wa_reminders",
      granted: waOptIn,
      mechanism: "public_booking_form",
      ipAddress: rawIp,
      userAgent: ua,
      createdAt: nowIso,
    });
  }

  const appointmentId = crypto.randomUUID();
  const manageToken = generateToken(24);

  const insRes = await c.env.DB.prepare(
    `INSERT INTO appointments (id, studio_id, client_id, service_id, service_ids_json, service_names_snapshot, starts_at, ends_at, price_cents, source, status, manage_token, notes)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 'web_link', 'booked', ?, ?
     WHERE NOT EXISTS (
       SELECT 1 FROM appointments a2
       WHERE a2.studio_id = ?
         AND a2.status NOT IN ('cancelled_early', 'no_show', 'rescheduled')
         AND a2.starts_at < ?
         AND a2.ends_at > ?
     )`
  )
    .bind(
      appointmentId,
      studio.id,
      clientId,
      bundle.primaryServiceId,
      JSON.stringify(bundle.serviceIds),
      bundle.displayName,
      matchedSlot.starts_at,
      matchedSlot.ends_at,
      bundle.totalPriceCents,
      manageToken,
      body.notes?.trim().slice(0, 500) || null,
      studio.id,
      matchedSlot.ends_at,
      matchedSlot.starts_at
    )
    .run();

  if ((insRes.meta?.changes ?? 1) === 0) {
    return c.json({ error: "Lo slot selezionato non è più disponibile." }, 409);
  }

  return c.json({ id: appointmentId, manage_token: manageToken }, 201);
});

app.use("/api/public/manage/*", async (c, next) => {
  const method = c.req.method.toUpperCase();
  const ipKey = await buildRateLimitClientKey(
    c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for")
  );
  if (method === "GET") {
    const limit = await checkRateLimit(c.env.DB, {
      bucket: "public_manage_get",
      identifier: ipKey,
      maxRequests: 60,
      windowSeconds: 900,
    });
    if (!limit.allowed) {
      c.header("Retry-After", String(limit.retryAfterSec));
      return c.json({ error: "Troppe operazioni ravvicinate. Riprova tra poco." }, 429);
    }
  } else if (method === "POST") {
    const limit = await checkRateLimit(c.env.DB, {
      bucket: "public_manage",
      identifier: ipKey,
      maxRequests: 30,
      windowSeconds: 900,
    });
    if (!limit.allowed) {
      c.header("Retry-After", String(limit.retryAfterSec));
      return c.json({ error: "Troppe operazioni ravvicinate. Riprova tra poco." }, 429);
    }
  }
  return next();
});

app.get("/api/public/manage/:token", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT a.id, a.service_id, a.service_ids_json, a.service_names_snapshot, a.starts_at, a.ends_at, a.status, a.reminder_sent_at,
            c.full_name AS client_name, COALESCE(c.wa_reminder_opt_out, 0) AS wa_reminder_opt_out,
            s.name AS studio_name, s.slug AS studio_slug,
            s.booking_rules_json, s.opening_hours_json,
            s.address AS studio_address, s.address_notes AS studio_address_notes,
            COALESCE(a.service_names_snapshot, sv.name, 'Trattamento') AS service_name
     FROM appointments a
     JOIN clients c ON c.id = a.client_id AND c.studio_id = a.studio_id
     JOIN studios s ON s.id = a.studio_id
     LEFT JOIN services sv ON sv.id = a.service_id AND sv.studio_id = a.studio_id
     WHERE a.manage_token = ?`
  )
    .bind(c.req.param("token"))
    .first<Record<string, unknown>>();

  if (!row) return c.json({ error: "Appuntamento non trovato" }, 404);
  if (isManageTokenExpired((row.ends_at as string | null) || (row.starts_at as string | null))) {
    return c.json({ error: MANAGE_TOKEN_EXPIRED_MSG }, 410);
  }

  const isConfirmed = row.status === "confirmed";
  const hasStudioAddress = Boolean(row.studio_address);
  let parsedRules: Record<string, unknown> = {};
  try {
    if (typeof row.booking_rules_json === "string") {
      parsedRules = JSON.parse(row.booking_rules_json) as Record<string, unknown>;
    }
  } catch {
    parsedRules = {};
  }
  let parsedOpeningHours: Record<string, [string, string][]> | null = null;
  try {
    if (typeof row.opening_hours_json === "string") {
      parsedOpeningHours = JSON.parse(row.opening_hours_json) as Record<string, [string, string][]>;
    }
  } catch {
    parsedOpeningHours = null;
  }
  let parsedServiceIds: string[] = [];
  try {
    if (typeof row.service_ids_json === "string") {
      const rawIds = JSON.parse(row.service_ids_json);
      if (Array.isArray(rawIds)) {
        parsedServiceIds = rawIds.filter((x): x is string => typeof x === "string" && x.length > 0);
      }
    }
  } catch {
    parsedServiceIds = [];
  }
  if (parsedServiceIds.length === 0 && typeof row.service_id === "string" && row.service_id) {
    parsedServiceIds = [row.service_id];
  }
  const durationMinutes = Math.max(
    15,
    Math.round(
      (Date.parse(String(row.ends_at)) - Date.parse(String(row.starts_at))) / 60_000
    ) || 60
  );
  const cancelNoticeHours = Number(parsedRules.cancel_notice_hours ?? 24);
  const hoursUntilStart = (new Date(String(row.starts_at)).getTime() - Date.now()) / 3600_000;
  const canCancelOnline = cancelNoticeHours <= 0 || hoursUntilStart >= cancelNoticeHours;
  const canConfirmOnline =
    (row.status === "booked" || row.status === "reminder_sent") &&
    (row.status === "reminder_sent" ||
      Boolean(row.reminder_sent_at) ||
      hoursUntilStart <= CONFIRM_WINDOW_HOURS);
  return c.json({
    appointment: {
      id: String(row.id),
      studio_name: String(row.studio_name),
      studio_slug: String(row.studio_slug),
      studio_address: isConfirmed ? ((row.studio_address as string | null) ?? null) : null,
      studio_address_notes: isConfirmed
        ? ((row.studio_address_notes as string | null) ?? null)
        : null,
      has_studio_address: hasStudioAddress,
      opening_hours: parsedOpeningHours,
      closures: Array.isArray(parsedRules.closures) ? parsedRules.closures : [],
      closed_dates: Array.isArray(parsedRules.closed_dates) ? parsedRules.closed_dates : [],
      min_advance_hours: Number(parsedRules.min_advance_hours ?? 48),
      max_advance_days: Number(parsedRules.max_advance_days ?? 30),
      cancel_notice_hours: cancelNoticeHours,
      can_cancel_online: canCancelOnline,
      can_confirm_online: canConfirmOnline,
      confirm_window_hours: CONFIRM_WINDOW_HOURS,
      client_name: String(row.client_name),
      service_id: (row.service_id as string | null) ?? null,
      service_ids: parsedServiceIds,
      service_name: String(row.service_name),
      duration_minutes: durationMinutes,
      starts_at: String(row.starts_at),
      ends_at: String(row.ends_at),
      status: String(row.status),
      wa_reminder_opt_out: Number(row.wa_reminder_opt_out ?? 0) === 1,
    },
  });
});

app.post("/api/public/manage/:token/reminders", async (c) => {
  const body = await c.req.json<{ enabled?: boolean }>().catch(() => ({ enabled: false }));
  const enabled = Boolean(body.enabled);
  const appt = await c.env.DB.prepare(
    `SELECT a.studio_id, a.client_id, a.starts_at, a.ends_at
     FROM appointments a
     WHERE a.manage_token = ?`
  )
    .bind(c.req.param("token"))
    .first<{ studio_id: string; client_id: string; starts_at: string; ends_at: string }>();

  if (!appt) return c.json({ error: "Appuntamento non trovato" }, 404);
  if (isManageTokenExpired(appt.ends_at || appt.starts_at)) {
    return c.json({ error: MANAGE_TOKEN_EXPIRED_MSG }, 410);
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE clients
     SET wa_reminder_opt_out = ?,
         wa_reminder_consent_at = ?
     WHERE id = ? AND studio_id = ?`
  )
    .bind(enabled ? 0 : 1, enabled ? nowIso : null, appt.client_id, appt.studio_id)
    .run();

  await recordConsentEvent(c.env.DB, {
    studioId: appt.studio_id,
    subjectType: "client",
    subjectId: appt.client_id,
    purpose: "wa_reminders",
    granted: enabled,
    mechanism: "client_manage_link",
    ipAddress: c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for"),
    userAgent: c.req.header("user-agent"),
    createdAt: nowIso,
  });

  return c.json({ ok: true, wa_reminder_opt_out: !enabled });
});

app.post("/api/public/manage/:token/confirm", async (c) => {
  const token = c.req.param("token");
  const appt = await c.env.DB.prepare(
    `SELECT a.id, a.studio_id, a.status, a.starts_at, a.ends_at, a.reminder_sent_at
     FROM appointments a
     WHERE a.manage_token = ?`
  )
    .bind(token)
    .first<{
      id: string;
      studio_id: string;
      status: string;
      starts_at: string;
      ends_at: string;
      reminder_sent_at?: string | null;
    }>();

  if (!appt) return c.json({ error: "Appuntamento non trovato" }, 404);
  if (isManageTokenExpired(appt.ends_at || appt.starts_at)) {
    return c.json({ error: MANAGE_TOKEN_EXPIRED_MSG }, 410);
  }

  const hoursUntilStart = (new Date(appt.starts_at).getTime() - Date.now()) / 3600_000;
  const withinConfirmWindow =
    appt.status === "reminder_sent" ||
    Boolean(appt.reminder_sent_at) ||
    hoursUntilStart <= CONFIRM_WINDOW_HOURS;
  if (!withinConfirmWindow) {
    return c.json(
      {
        error: `Potrai confermare la tua presenza e visualizzare l'indirizzo nelle ${CONFIRM_WINDOW_HOURS} ore precedenti l'appuntamento o direttamente dal promemoria WhatsApp.`,
      },
      400
    );
  }

  const res = await c.env.DB.prepare(
    "UPDATE appointments SET status = 'confirmed', confirmed_at = ? WHERE id = ? AND studio_id = ? AND status IN ('booked', 'reminder_sent')"
  )
    .bind(new Date().toISOString(), appt.id, appt.studio_id)
    .run();
  if ((res.meta?.changes ?? 0) === 0) {
    return c.json({ error: "Appuntamento non confermabile" }, 400);
  }
  return c.json({ ok: true });
});

app.post("/api/public/manage/:token/reschedule", async (c) => {
  const body = await c.req.json<{ starts_at: string }>();
  if (!body.starts_at) return c.json({ error: "Nuovo orario obbligatorio" }, 400);

  const startDate = new Date(body.starts_at);
  if (Number.isNaN(startDate.getTime())) {
    return c.json({ error: "Data o orario non valido" }, 400);
  }

  const appt = await c.env.DB.prepare(
    `SELECT a.id, a.studio_id, a.service_id, a.starts_at, a.ends_at, a.status, s.timezone, s.opening_hours_json, s.booking_rules_json,
            COALESCE(sv.duration_minutes, 60) AS duration_minutes
     FROM appointments a
     JOIN studios s ON s.id = a.studio_id
     LEFT JOIN services sv ON sv.id = a.service_id AND sv.studio_id = a.studio_id
     WHERE a.manage_token = ?`
  )
    .bind(c.req.param("token"))
    .first<{
      id: string;
      studio_id: string;
      starts_at: string;
      ends_at: string;
      status: string;
      timezone: string;
      opening_hours_json: string | null;
      booking_rules_json: string | null;
      duration_minutes: number;
    }>();

  if (!appt) return c.json({ error: "Appuntamento non trovato" }, 404);
  if (isManageTokenExpired(appt.ends_at || appt.starts_at)) {
    return c.json({ error: MANAGE_TOKEN_EXPIRED_MSG }, 410);
  }
  if (!["booked", "reminder_sent", "confirmed"].includes(appt.status)) {
    return c.json({ error: "Questo appuntamento non può più essere spostato online" }, 400);
  }

  let minAdvanceHours = 48;
  let maxDays = 30;
  let pauseMinutes = 15;
  let lastBookingTime: string | null = null;
  let closeHolidays = true;
  let closedDates: string[] = [];
  let closures: StudioClosureEntry[] = [];
  let openingHours = DEFAULT_OPENING_HOURS;
  try {
    if (appt.booking_rules_json) {
      const parsed = JSON.parse(appt.booking_rules_json) as Record<string, unknown>;
      if (parsed.min_advance_hours != null) minAdvanceHours = Number(parsed.min_advance_hours);
      if (parsed.max_advance_days != null) maxDays = Number(parsed.max_advance_days);
      if (parsed.pause_minutes != null) pauseMinutes = Number(parsed.pause_minutes);
      if (typeof parsed.last_booking_time === "string") lastBookingTime = parsed.last_booking_time;
      if (parsed.close_italian_holidays !== undefined) {
        closeHolidays = Boolean(parsed.close_italian_holidays);
      }
      if (Array.isArray(parsed.closed_dates)) {
        closedDates = parsed.closed_dates.map(String);
      }
      if (Array.isArray(parsed.closures)) {
        closures = parsed.closures as StudioClosureEntry[];
      }
    }
    if (appt.opening_hours_json) {
      openingHours = JSON.parse(appt.opening_hours_json) as typeof DEFAULT_OPENING_HOURS;
    }
  } catch {
    maxDays = 30;
  }
  if (minAdvanceHours > 0 && startDate.getTime() - Date.now() < minAdvanceHours * 3600_000) {
    return c.json(
      { error: `È necessario spostare con almeno ${minAdvanceHours} ore di anticipo.` },
      400
    );
  }
  const tz = appt.timezone || "Europe/Rome";
  const reqDateStr = getLocalDateStr(startDate, tz);
  const closure = getDayClosureInfo({
    dateStr: reqDateStr,
    openingHours,
    closeItalianHolidays: closeHolidays,
    closedDates,
    closures,
    maxAdvanceDays: maxDays,
    timeZone: tz,
  });
  if (closure.closed) {
    return c.json({ error: closure.label || "Lo studio è chiuso in questa giornata." }, 400);
  }
  const actualDurationMinutes = Math.round(
    (Date.parse(appt.ends_at) - Date.parse(appt.starts_at)) / 60_000
  );
  const effectiveDurationMinutes =
    Number.isFinite(actualDurationMinutes) && actualDurationMinutes > 0
      ? actualDurationMinutes
      : appt.duration_minutes;

  const endDate = new Date(startDate.getTime() + effectiveDurationMinutes * 60_000);
  if (hasBlockedHalfDayOverlap(startDate.getTime(), endDate.getTime(), reqDateStr, closures, closedDates, tz)) {
    return c.json({ error: "Lo studio è chiuso in questa fascia oraria." }, 400);
  }

  const rangeFromIso = new Date(startDate.getTime() - 36 * 3600_000).toISOString();
  const rangeToIso = new Date(startDate.getTime() + 48 * 3600_000).toISOString();
  const { results: otherAppts } = await c.env.DB.prepare(
    `SELECT starts_at, ends_at, status FROM appointments
     WHERE studio_id = ? AND id != ? AND starts_at >= ? AND starts_at <= ?`
  )
    .bind(appt.studio_id, appt.id, rangeFromIso, rangeToIso)
    .all<{ starts_at: string; ends_at: string; status: string }>();

  const availableSlots = getAvailableSlots({
    dateStr: reqDateStr,
    openingHours,
    durationMinutes: effectiveDurationMinutes,
    pauseMinutes,
    existingAppointments: otherAppts,
    lastBookingTime,
    minAdvanceHours,
    maxAdvanceDays: maxDays,
    closeItalianHolidays: closeHolidays,
    closedDates,
    closures,
    timeZone: tz,
  });
  const matchedSlot = availableSlots.find((s) => s.starts_at === startDate.toISOString());
  if (!matchedSlot) {
    return c.json({ error: "Il nuovo orario selezionato non è disponibile." }, 409);
  }

  const updRes = await c.env.DB.prepare(
    `UPDATE appointments
     SET starts_at = ?, ends_at = ?, status = 'booked', reminder_sent_at = NULL, confirmed_at = NULL
     WHERE id = ? AND studio_id = ?
       AND NOT EXISTS (
         SELECT 1 FROM appointments a2
         WHERE a2.studio_id = ?
           AND a2.id != ?
           AND a2.status NOT IN ('cancelled_early', 'no_show', 'rescheduled')
           AND a2.starts_at < ?
           AND a2.ends_at > ?
       )`
  )
    .bind(
      matchedSlot.starts_at,
      matchedSlot.ends_at,
      appt.id,
      appt.studio_id,
      appt.studio_id,
      appt.id,
      matchedSlot.ends_at,
      matchedSlot.starts_at
    )
    .run();

  if ((updRes.meta?.changes ?? 1) === 0) {
    return c.json({ error: "Il nuovo orario selezionato non è disponibile." }, 409);
  }

  return c.json({ ok: true });
});

app.post("/api/public/manage/:token/cancel", async (c) => {
  const appt = await c.env.DB.prepare(
    `SELECT a.id, a.studio_id, a.starts_at, a.ends_at, a.status, c.full_name AS client_name,
            s.owner_alert_whatsapp, s.booking_rules_json
     FROM appointments a
     JOIN clients c ON c.id = a.client_id AND c.studio_id = a.studio_id
     JOIN studios s ON s.id = a.studio_id
     WHERE a.manage_token = ?`
  )
    .bind(c.req.param("token"))
    .first<{
      id: string;
      studio_id: string;
      starts_at: string;
      ends_at: string;
      status: string;
      client_name: string;
      owner_alert_whatsapp: string | null;
      booking_rules_json: string | null;
    }>();

  if (!appt) return c.json({ error: "Appuntamento non trovato" }, 404);
  if (isManageTokenExpired(appt.ends_at || appt.starts_at)) {
    return c.json({ error: MANAGE_TOKEN_EXPIRED_MSG }, 410);
  }
  if (!["booked", "reminder_sent", "confirmed"].includes(appt.status)) {
    return c.json({ error: "Appuntamento già annullato o non disdicibile" }, 400);
  }

  let cancelNoticeHours = 24;
  try {
    if (appt.booking_rules_json) {
      const parsed = JSON.parse(appt.booking_rules_json) as Record<string, unknown>;
      if (parsed.cancel_notice_hours != null) {
        cancelNoticeHours = Number(parsed.cancel_notice_hours);
      }
    }
  } catch {
    cancelNoticeHours = 24;
  }

  if (
    cancelNoticeHours > 0 &&
    new Date(appt.starts_at).getTime() - Date.now() < cancelNoticeHours * 3600_000
  ) {
    return c.json(
      {
        error: `Non è più possibile disdire online a meno di ${cancelNoticeHours} ore dall'appuntamento. Contatta direttamente lo studio.`,
      },
      400
    );
  }

  const cancelRes = await c.env.DB.prepare(
    `UPDATE appointments
     SET status = 'cancelled_early'
     WHERE id = ? AND studio_id = ? AND status IN ('booked', 'reminder_sent', 'confirmed')`
  )
    .bind(appt.id, appt.studio_id)
    .run();

  if ((cancelRes.meta?.changes ?? 0) === 0) {
    return c.json({ error: "Appuntamento già annullato o non disdicibile" }, 400);
  }

  await runInBackground(
    c,
    notifyStudioOwner(c.env, appt.studio_id, {
      title: "Disdetta anticipata ricevuta",
      body: `${appt.client_name} ha disdetto l'appuntamento del ${appt.starts_at.slice(0, 16).replace("T", " ")}. Lo slot è di nuovo libero!`,
      url: "/calendar",
      ownerWhatsapp: appt.owner_alert_whatsapp,
    })
  );

  return c.json({ ok: true });
});

// ============================================================================
// WHATSAPP CLOUD API WEBHOOK (Quick Reply Anti-Buca)
// ============================================================================
app.get("/api/webhooks/whatsapp", (c) => {
  const mode = c.req.query("hub.mode");
  const token = c.req.query("hub.verify_token") || "";
  const challenge = c.req.query("hub.challenge") || "";
  const expected = (c.env.WA_VERIFY_TOKEN || "").trim();
  if (!isSafeConfiguredSecret(expected)) {
    return c.text("Service Unavailable", 503);
  }
  if (mode === "subscribe" && challenge && constantTimeStringEqual(token, expected)) {
    return c.text(challenge, 200);
  }
  return c.text("Forbidden", 403);
});

app.post("/api/webhooks/whatsapp", async (c) => {
  const appSecret = (c.env.WA_APP_SECRET || "").trim();
  if (!isSafeConfiguredSecret(appSecret)) {
    return c.json({ error: "Webhook WhatsApp non configurato" }, 503);
  }
  const rawBody = await c.req.text();
  if (rawBody.length > 262_144) {
    return c.json({ error: "Payload troppo esteso" }, 413);
  }
  const signature = c.req.header("x-hub-signature-256");
  const validSig = await verifyMetaSignature(rawBody, signature, appSecret);
  if (!validSig) {
    return c.json({ error: "Firma webhook non valida" }, 401);
  }

  let payload: {
    entry?: Array<{
      changes?: Array<{
        value?: {
          messages?: Array<{
            id: string;
            from: string;
            type: string;
            context?: { id?: string };
            button?: { text?: string; payload?: string };
          }>;
        };
      }>;
    }>;
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return c.json({ error: "JSON non valido" }, 400);
  }

  const incomingMessages =
    payload.entry?.flatMap((e) => e.changes?.flatMap((ch) => ch.value?.messages || []) || []) || [];

  const processPromise = (async () => {
    const baseUrl = (c.env.APP_BASE_URL || new URL(c.req.url).origin).replace(/\/$/, "");

    for (const msg of incomingMessages) {
      if (msg.type !== "button") continue;
      if (!(await claimWebhookEvent(c.env.DB, "whatsapp", msg.id))) continue;
      const phoneE164 = normalizePhoneE164(msg.from);
      if (!phoneE164) continue;

      const buttonText = (msg.button?.payload || msg.button?.text || "").toLowerCase();

      type WhatsAppApptRow = {
        id: string;
        studio_id: string;
        manage_token: string;
        starts_at: string;
        client_name: string;
        studio_name: string;
        owner_alert_whatsapp: string | null;
        studio_address: string | null;
        studio_address_notes: string | null;
        booking_rules_json: string | null;
      };

      // Trova prima l'appuntamento legato al wamid del promemoria, con fallback su reminder_sent
      let appt: WhatsAppApptRow | null = null;
      let boundToDifferentStatus = false;
      if (msg.context?.id) {
        try {
          const wamidMatch = await c.env.DB.prepare(
            `SELECT a.id, a.studio_id, a.manage_token, a.starts_at, a.status,
                    c.full_name AS client_name, s.name AS studio_name, s.owner_alert_whatsapp,
                    s.address AS studio_address, s.address_notes AS studio_address_notes,
                    s.booking_rules_json
             FROM appointments a
             JOIN clients c ON c.id = a.client_id AND c.studio_id = a.studio_id
             JOIN studios s ON s.id = a.studio_id
             WHERE a.reminder_wamid = ? AND c.phone_e164 = ?
             LIMIT 1`
          )
            .bind(msg.context.id, phoneE164)
            .first<WhatsAppApptRow & { status?: string }>();
          if (wamidMatch) {
            if (wamidMatch.status && wamidMatch.status !== "reminder_sent") {
              boundToDifferentStatus = true;
            } else {
              appt = wamidMatch;
            }
          }
        } catch {
          // Tollera ambienti senza colonna reminder_wamid (pre-migrazione 0007)
        }
      }

      if (boundToDifferentStatus) continue;

      if (!appt) {
        appt = await c.env.DB.prepare(
          `SELECT a.id, a.studio_id, a.manage_token, a.starts_at,
                  c.full_name AS client_name, s.name AS studio_name, s.owner_alert_whatsapp,
                  s.address AS studio_address, s.address_notes AS studio_address_notes,
                  s.booking_rules_json
           FROM appointments a
           JOIN clients c ON c.id = a.client_id AND c.studio_id = a.studio_id
           JOIN studios s ON s.id = a.studio_id
           WHERE c.phone_e164 = ? AND a.status = 'reminder_sent'
           ORDER BY a.starts_at ASC
           LIMIT 1`
        )
          .bind(phoneE164)
          .first<WhatsAppApptRow>();
      }

      if (!appt) continue;

      if (buttonText.includes("conferm")) {
        const confRes = await c.env.DB.prepare(
          "UPDATE appointments SET status = 'confirmed', confirmed_at = ? WHERE id = ? AND studio_id = ? AND status = 'reminder_sent'"
        )
          .bind(new Date().toISOString(), appt.id, appt.studio_id)
          .run();
        if ((confRes.meta?.changes ?? 1) === 0) continue;
        const addressBlock = appt.studio_address
          ? `\n\n📍 Indirizzo: ${appt.studio_address}${appt.studio_address_notes ? `\nℹ️ Indicazioni: ${appt.studio_address_notes}` : ""}`
          : "";
        await sendFreeformWhatsAppText(
          c.env,
          phoneE164,
          `Perfetto ${appt.client_name}, appuntamento confermato da ${appt.studio_name}! Ti aspettiamo 😊${addressBlock}`
        );
      } else if (buttonText.includes("spost")) {
        await sendFreeformWhatsAppText(
          c.env,
          phoneE164,
          `Nessun problema ${appt.client_name}! Scegli un nuovo orario libero qui (senza scaricare nulla): ${baseUrl}/m/${appt.manage_token}`
        );
      } else if (buttonText.includes("disdic") || buttonText.includes("annull")) {
        let cancelNoticeHours = 24;
        try {
          if (appt.booking_rules_json) {
            const parsed = JSON.parse(appt.booking_rules_json) as Record<string, unknown>;
            if (parsed.cancel_notice_hours != null) {
              cancelNoticeHours = Number(parsed.cancel_notice_hours);
            }
          }
        } catch {
          cancelNoticeHours = 24;
        }
        if (
          cancelNoticeHours > 0 &&
          new Date(appt.starts_at).getTime() - Date.now() < cancelNoticeHours * 3600_000
        ) {
          await sendFreeformWhatsAppText(
            c.env,
            phoneE164,
            `Mancano meno di ${cancelNoticeHours} ore all'appuntamento, quindi non è più possibile disdire in automatico. Contatta direttamente ${appt.studio_name}!`
          );
          await notifyStudioOwner(c.env, appt.studio_id, {
            title: `Tentativo disdetta tardiva (<${cancelNoticeHours}h)`,
            body: `${appt.client_name} ha provato a disdire su WhatsApp a meno di ${cancelNoticeHours}h dall'appuntamento.`,
            url: "/calendar",
            ownerWhatsapp: appt.owner_alert_whatsapp,
          });
          continue;
        }
        const cancelWaRes = await c.env.DB.prepare(
          "UPDATE appointments SET status = 'cancelled_early' WHERE id = ? AND studio_id = ? AND status = 'reminder_sent'"
        )
          .bind(appt.id, appt.studio_id)
          .run();
        if ((cancelWaRes.meta?.changes ?? 1) === 0) continue;
        await sendFreeformWhatsAppText(
          c.env,
          phoneE164,
          `Appuntamento disdetto come richiesto. Grazie per aver avvisato in anticipo! 😊`
        );
        await notifyStudioOwner(c.env, appt.studio_id, {
          title: "Disdetta via WhatsApp",
          body: `${appt.client_name} ha disdetto tramite promemoria WhatsApp. Lo slot è tornato libero.`,
          url: "/calendar",
          ownerWhatsapp: appt.owner_alert_whatsapp,
        });
      }
    }
  })();

  await runInBackground(c, processPromise);

  return c.json({ ok: true }, 200);
});

// ============================================================================
// INBOX CONVERSAZIONI AI & SIMULATORE NINA (Protette)
// ============================================================================
app.get("/api/inbox", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const { results } = await c.env.DB.prepare(
    `SELECT c.*,
       cl.full_name AS client_name,
       (SELECT m.body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS last_message_body,
       (SELECT m.sender FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS last_message_sender,
       (SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS last_message_at
     FROM conversations c
     LEFT JOIN clients cl ON cl.id = c.client_id AND cl.studio_id = c.studio_id
     WHERE c.studio_id = ?
     ORDER BY c.ai_paused DESC, COALESCE(c.last_user_message_at, '') DESC`
  )
    .bind(studioId)
    .all<Record<string, unknown>>();

  return c.json({ conversations: results });
});

app.get("/api/inbox/:id", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const convId = c.req.param("id");
  const conv = await c.env.DB.prepare(
    `SELECT c.*, cl.full_name AS client_name
     FROM conversations c
     LEFT JOIN clients cl ON cl.id = c.client_id AND cl.studio_id = c.studio_id
     WHERE c.id = ? AND c.studio_id = ?
     LIMIT 1`
  )
    .bind(convId, studioId)
    .first<Record<string, unknown>>();

  if (!conv) {
    return c.json({ error: "Conversazione non trovata" }, 404);
  }

  const { results: messages } = await c.env.DB.prepare(
    `SELECT * FROM messages
     WHERE conversation_id = ?
     ORDER BY created_at ASC, rowid ASC`
  )
    .bind(convId)
    .all<Record<string, unknown>>();

  const within24h =
    conv.channel !== "instagram" ||
    isWithinInstagram24hWindow(conv.last_user_message_at as string | null);

  return c.json({ conversation: conv, messages, within24h });
});

app.post("/api/inbox/:id/toggle-ai", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const convId = c.req.param("id");
  const body = await c.req.json<{ paused: boolean }>();
  const paused = Boolean(body.paused);

  const existing = await c.env.DB.prepare(
    "SELECT id FROM conversations WHERE id = ? AND studio_id = ? LIMIT 1"
  )
    .bind(convId, studioId)
    .first<{ id: string }>();

  if (!existing) {
    return c.json({ error: "Conversazione non trovata" }, 404);
  }

  if (paused) {
    await c.env.DB.prepare(
      "UPDATE conversations SET ai_paused = 1, ai_paused_until = NULL WHERE id = ? AND studio_id = ?"
    )
      .bind(convId, studioId)
      .run();
  } else {
    await c.env.DB.prepare(
      "UPDATE conversations SET ai_paused = 0, ai_paused_until = NULL, escalation_reason = NULL WHERE id = ? AND studio_id = ?"
    )
      .bind(convId, studioId)
      .run();
  }

  return c.json({ ok: true, ai_paused: paused });
});

app.post("/api/inbox/:id/reply", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const convId = c.req.param("id");
  const body = await c.req.json<{ text: string }>();
  const text = body.text?.trim();
  if (!text) {
    return c.json({ error: "Il testo della risposta è obbligatorio" }, 400);
  }
  if (text.length > 1000) {
    return c.json({ error: "Il testo della risposta non può superare i 1000 caratteri" }, 400);
  }

  const conv = await c.env.DB.prepare(
    "SELECT * FROM conversations WHERE id = ? AND studio_id = ? LIMIT 1"
  )
    .bind(convId, studioId)
    .first<{
      id: string;
      channel: string;
      external_user_id: string;
      last_user_message_at: string | null;
    }>();

  if (!conv) {
    return c.json({ error: "Conversazione non trovata" }, 404);
  }

  const studio = await withStudioScope(c.env.DB, studioId).getStudio();
  if (!studio) {
    return c.json({ error: "Studio non trovato" }, 404);
  }

  if (conv.channel === "instagram") {
    if (!isWithinInstagram24hWindow(conv.last_user_message_at)) {
      return c.json(
        { error: "Finestra 24h Meta Instagram scaduta per questa conversazione" },
        403
      );
    }
    const igRes = await sendInstagramDm({
      accessToken: c.env.IG_ACCESS_TOKEN,
      igAccountId: studio.ig_account_id,
      recipientId: conv.external_user_id,
      text,
    });
    if (!igRes.ok) {
      return c.json({ error: igRes.error || "Errore invio Instagram DM" }, 502);
    }
  }

  await c.env.DB.prepare(
    "INSERT INTO messages (id, conversation_id, sender, body) VALUES (?, ?, 'owner', ?)"
  )
    .bind(crypto.randomUUID(), convId, text)
    .run();

  const pauseUntilIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  await c.env.DB.prepare(
    `UPDATE conversations
     SET ai_paused = 1, ai_paused_until = ?, escalation_reason = NULL
     WHERE id = ? AND studio_id = ?`
  )
    .bind(pauseUntilIso, convId, studioId)
    .run();

  return c.json({ ok: true, ai_paused_until: pauseUntilIso });
});

app.delete("/api/inbox/simulator", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const { results: simConvs } = await c.env.DB.prepare(
    "SELECT id FROM conversations WHERE studio_id = ? AND channel = 'web_sim'"
  )
    .bind(studioId)
    .all<{ id: string }>();

  for (const conv of simConvs) {
    await c.env.DB.prepare("DELETE FROM messages WHERE conversation_id = ?")
      .bind(conv.id)
      .run();
  }
  await c.env.DB.prepare(
    "DELETE FROM conversations WHERE studio_id = ? AND channel = 'web_sim'"
  )
    .bind(studioId)
    .run();

  return c.json({ ok: true, deletedCount: simConvs.length });
});

app.delete("/api/inbox/:id", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const convId = c.req.param("id");
  const existing = await c.env.DB.prepare(
    "SELECT id FROM conversations WHERE id = ? AND studio_id = ? LIMIT 1"
  )
    .bind(convId, studioId)
    .first<{ id: string }>();

  if (!existing) {
    return c.json({ error: "Conversazione non trovata" }, 404);
  }

  await c.env.DB.prepare("DELETE FROM messages WHERE conversation_id = ?")
    .bind(convId)
    .run();
  await c.env.DB.prepare("DELETE FROM conversations WHERE id = ? AND studio_id = ?")
    .bind(convId, studioId)
    .run();

  return c.json({ ok: true, deletedId: convId });
});

app.post("/api/inbox/simulate", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const simLimit = await checkRateLimit(c.env.DB, {
    bucket: "inbox_simulate",
    identifier: studioId,
    maxRequests: 20,
    windowSeconds: 600,
  });
  if (!simLimit.allowed) {
    c.header("Retry-After", String(simLimit.retryAfterSec));
    return c.json({ error: "Troppe simulazioni ravvicinate. Riprova tra poco." }, 429);
  }

  const body = await c.req.json<{ message: string; externalUserId?: string }>();
  const messageText = body.message?.trim();
  if (!messageText) {
    return c.json({ error: "Scrivi un messaggio da simulare" }, 400);
  }

  const studio = await withStudioScope(c.env.DB, studioId).getStudio();
  if (!studio) {
    return c.json({ error: "Studio non trovato" }, 404);
  }

  const result = await handleIncomingStudioMessage({
    env: c.env,
    studio,
    channel: "web_sim",
    externalUserId: body.externalUserId?.trim() || "sim-guest",
    messageText,
    senderDisplayName: "Simulatore Cliente",
    enforce24hWindow: false,
  });

  return c.json(result);
});

// ============================================================================
// INSTAGRAM MESSAGING WEBHOOK (Meta Verify + HMAC + 24h Window + IsEcho Pause)
// ============================================================================
app.get("/api/webhooks/instagram", (c) => {
  const mode = c.req.query("hub.mode");
  const token = c.req.query("hub.verify_token") || "";
  const challenge = c.req.query("hub.challenge") || "";
  const expectedToken = (c.env.IG_VERIFY_TOKEN || "").trim();
  if (!isSafeConfiguredSecret(expectedToken)) {
    return c.json({ error: "Service Unavailable" }, 503);
  }

  if (mode === "subscribe" && challenge && constantTimeStringEqual(token, expectedToken)) {
    return c.text(challenge, 200);
  }
  return c.json({ error: "Forbidden" }, 403);
});

app.post("/api/webhooks/instagram", async (c) => {
  const appSecret = (c.env.IG_APP_SECRET || "").trim();
  if (!isSafeConfiguredSecret(appSecret)) {
    return c.json({ error: "Webhook Instagram non configurato" }, 503);
  }
  const rawBody = await c.req.text();
  if (rawBody.length > 262_144) {
    return c.json({ error: "Payload troppo esteso" }, 413);
  }
  const valid = await verifyMetaSignature(
    rawBody,
    c.req.header("x-hub-signature-256"),
    appSecret
  );
  if (!valid) {
    return c.json({ error: "Invalid Meta signature" }, 401);
  }

  let payload: {
    object?: string;
    entry?: Array<{
      id?: string;
      messaging?: Array<{
        sender?: { id?: string };
        recipient?: { id?: string };
        timestamp?: number;
        message?: { mid?: string; text?: string; is_echo?: boolean };
      }>;
    }>;
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return c.json({ error: "Invalid JSON payload" }, 400);
  }

  for (const entry of payload.entry || []) {
    if (!entry.id) continue;
    const studioRow = await c.env.DB.prepare(
      "SELECT * FROM studios WHERE ig_account_id = ? LIMIT 1"
    )
      .bind(entry.id)
      .first<Record<string, unknown>>();

    if (!studioRow) continue;
    const studio = mapStudioRow(studioRow);

    for (const ev of entry.messaging || []) {
      const msgText = ev.message?.text?.trim();
      const mid = ev.message?.mid || null;
      if (mid && !(await claimWebhookEvent(c.env.DB, "instagram", mid))) {
        continue;
      }

      if (ev.message?.is_echo) {
        const customerId = ev.recipient?.id;
        if (!customerId) continue;
        const pauseUntilIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
        await runInBackground(
          c,
          (async () => {
            await c.env.DB.prepare(
              `UPDATE conversations
               SET ai_paused = 1, ai_paused_until = ?, escalation_reason = NULL
               WHERE studio_id = ? AND channel = 'instagram' AND external_user_id = ?`
            )
              .bind(pauseUntilIso, studio.id, customerId)
              .run();
          })()
        );
        continue;
      }

      const senderId = ev.sender?.id;
      if (!senderId || !msgText) continue;

      await runInBackground(
        c,
        (async () => {
          const res = await handleIncomingStudioMessage({
            env: c.env,
            studio,
            channel: "instagram",
            externalUserId: senderId,
            messageText: msgText,
            externalMessageId: mid,
            enforce24hWindow: true,
          });
          if (res.replied && res.replyText) {
            await sendInstagramDm({
              accessToken: c.env.IG_ACCESS_TOKEN,
              igAccountId: studio.ig_account_id || entry.id,
              recipientId: senderId,
              text: res.replyText,
            });
          }
        })()
      );
    }
  }

  return c.json({ ok: true });
});

const INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

interface InviteCodeRow {
  code: string;
  note: string | null;
  max_uses: number;
  used_count: number;
  active: number;
  expires_at: string | null;
  created_at: string;
}

type InviteCodeStatus = "valid" | "disabled" | "exhausted" | "expired";

function generateRandomInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  let part1 = "";
  let part2 = "";
  for (let i = 0; i < 4; i++) {
    part1 += INVITE_CODE_ALPHABET[bytes[i] % INVITE_CODE_ALPHABET.length];
    part2 += INVITE_CODE_ALPHABET[bytes[i + 4] % INVITE_CODE_ALPHABET.length];
  }
  return `AB-${part1}-${part2}`;
}

function computeInviteStatus(row: InviteCodeRow, nowIso: string): InviteCodeStatus {
  if (row.active !== 1) return "disabled";
  if (row.expires_at && row.expires_at <= nowIso) return "expired";
  if (row.used_count >= row.max_uses) return "exhausted";
  return "valid";
}

async function createUniqueInviteCode(
  db: D1Database,
  opts: { note: string | null; maxUses: number; expiresAt: string | null }
): Promise<InviteCodeRow> {
  const nowIso = new Date().toISOString();
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateRandomInviteCode();
    try {
      await db
        .prepare(
          `INSERT INTO invite_codes (code, note, max_uses, used_count, active, expires_at, created_at)
           VALUES (?, ?, ?, 0, 1, ?, ?)`
        )
        .bind(code, opts.note, opts.maxUses, opts.expiresAt, nowIso)
        .run();

      const created = await db
        .prepare(
          "SELECT code, note, max_uses, used_count, active, expires_at, created_at FROM invite_codes WHERE code = ? LIMIT 1"
        )
        .bind(code)
        .first<InviteCodeRow>();
      if (created) return created;
      return {
        code,
        note: opts.note,
        max_uses: opts.maxUses,
        used_count: 0,
        active: 1,
        expires_at: opts.expiresAt,
        created_at: nowIso,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/unique|primary key|constraint/i.test(msg)) {
        continue;
      }
      throw err;
    }
  }
  throw new Error("Impossibile generare un codice invito univoco");
}

// ============================================================================
// PLATFORM ADMIN (/api/admin/* — Autenticazione separata via PLATFORM_ADMIN_SECRET)
// ============================================================================
app.get("/api/admin/session", async (c) => {
  const secret = (c.env.PLATFORM_ADMIN_SECRET || "").trim();
  if (!isSafeConfiguredSecret(secret)) {
    return c.json({ authenticated: false, configured: false }, 503);
  }
  const token = getAdminSessionToken(c);
  const valid =
    (await verifyAdminSessionToken(token, secret)) &&
    !(await isAdminSessionRevoked(c.env.DB, token));
  if (!valid) {
    return c.json({ authenticated: false, configured: true }, 401);
  }
  return c.json({ authenticated: true, configured: true });
});

app.post("/api/admin/login", async (c) => {
  const configuredSecret = (c.env.PLATFORM_ADMIN_SECRET || "").trim();
  if (!isSafeConfiguredSecret(configuredSecret)) {
    return c.json(
      { error: "Accesso amministratore non configurato (imposta PLATFORM_ADMIN_SECRET)" },
      503
    );
  }
  const rawIp = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for");
  const ipKey = await buildRateLimitClientKey(rawIp);
  const adminLimit = await checkRateLimit(c.env.DB, {
    bucket: "admin_login",
    identifier: ipKey,
    maxRequests: 5,
    windowSeconds: 900,
  });
  if (!adminLimit.allowed) {
    c.header("Retry-After", String(adminLimit.retryAfterSec));
    return c.json({ error: "Troppi tentativi amministratore. Riprova più tardi." }, 429);
  }

  const body = await c.req.json<{ secret?: string }>().catch(() => ({ secret: "" }));
  const provided = (body.secret || "").trim();
  if (!provided || !constantTimeStringEqual(provided, configuredSecret)) {
    await logSecurityEvent(c.env.DB, {
      eventType: "admin_login_failed",
      ipAddress: rawIp,
    });
    return c.json({ error: "Chiave amministratore non valida" }, 401);
  }
  await logSecurityEvent(c.env.DB, {
    eventType: "admin_login_success",
    ipAddress: rawIp,
  });
  const token = await createAdminSessionToken(configuredSecret);
  setAdminSessionCookie(c, token);
  return c.json({ ok: true });
});

app.post("/api/admin/logout", async (c) => {
  await revokeAdminSessionToken(c.env.DB, getAdminSessionToken(c));
  clearAdminSessionCookie(c);
  return c.json({ ok: true });
});

app.get("/api/admin/invites", requirePlatformAdmin, async (c) => {
  const nowIso = new Date().toISOString();
  const { results } = await c.env.DB.prepare(
    `SELECT code, note, max_uses, used_count, active, expires_at, created_at
     FROM invite_codes
     ORDER BY created_at DESC`
  ).all<InviteCodeRow>();

  const invites = (results || []).map((row) => ({
    ...row,
    status: computeInviteStatus(row, nowIso),
  }));
  return c.json({ invites });
});

app.post("/api/admin/invites", requirePlatformAdmin, async (c) => {
  const body = await c.req.json<{
    note?: string;
    maxUses?: number;
    expiresAt?: string | null;
  }>();

  const rawMaxUses = body.maxUses === undefined ? 1 : Number(body.maxUses);
  if (!Number.isInteger(rawMaxUses) || rawMaxUses < 1 || rawMaxUses > 1000) {
    return c.json({ error: "Il numero massimo di usi deve essere un intero tra 1 e 1000" }, 400);
  }

  let expiresAt: string | null = null;
  const rawExpires = typeof body.expiresAt === "string" ? body.expiresAt.trim() : "";
  if (rawExpires) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawExpires)) {
      expiresAt = `${rawExpires}T23:59:59.000Z`;
    } else if (!Number.isNaN(Date.parse(rawExpires))) {
      expiresAt = new Date(rawExpires).toISOString();
    } else {
      return c.json({ error: "Data di scadenza non valida" }, 400);
    }
  }

  const note = (body.note || "").trim().slice(0, 160) || null;
  const created = await createUniqueInviteCode(c.env.DB, {
    note,
    maxUses: rawMaxUses,
    expiresAt,
  });

  return c.json(
    {
      invite: {
        ...created,
        status: computeInviteStatus(created, new Date().toISOString()),
      },
    },
    201
  );
});

app.patch("/api/admin/invites/:code", requirePlatformAdmin, async (c) => {
  const code = decodeURIComponent(c.req.param("code")).trim().toUpperCase();
  const body = await c.req.json<{ active?: boolean }>();
  if (typeof body.active !== "boolean") {
    return c.json({ error: "Specifica active (boolean)" }, 400);
  }

  const existing = await c.env.DB.prepare(
    "SELECT code FROM invite_codes WHERE code = ? LIMIT 1"
  )
    .bind(code)
    .first<{ code: string }>();
  if (!existing) {
    return c.json({ error: "Codice invito non trovato" }, 404);
  }

  await c.env.DB.prepare("UPDATE invite_codes SET active = ? WHERE code = ?")
    .bind(body.active ? 1 : 0, code)
    .run();

  const updated = await c.env.DB.prepare(
    "SELECT code, note, max_uses, used_count, active, expires_at, created_at FROM invite_codes WHERE code = ? LIMIT 1"
  )
    .bind(code)
    .first<InviteCodeRow>();

  if (!updated) {
    return c.json({ error: "Codice invito non trovato" }, 404);
  }

  return c.json({
    invite: {
      ...updated,
      status: computeInviteStatus(updated, new Date().toISOString()),
    },
  });
});

app.get("/api/admin/waitlist", requirePlatformAdmin, async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, email, studio_name, category, instagram_handle, whatsapp_phone, notes, status, created_at
     FROM waitlist_leads
     ORDER BY created_at DESC`
  ).all();

  return c.json({ leads: results || [] });
});

app.post("/api/admin/waitlist/:id/approve", requirePlatformAdmin, async (c) => {
  const leadId = c.req.param("id");
  const lead = await c.env.DB.prepare(
    "SELECT id, email, studio_name, status FROM waitlist_leads WHERE id = ? LIMIT 1"
  )
    .bind(leadId)
    .first<{ id: string; email: string; studio_name: string; status: string }>();

  if (!lead) {
    return c.json({ error: "Richiesta lista d'attesa non trovata" }, 404);
  }

  const note = `Waitlist: ${lead.studio_name} (${lead.email})`.slice(0, 160);
  const created = await createUniqueInviteCode(c.env.DB, {
    note,
    maxUses: 1,
    expiresAt: null,
  });

  await c.env.DB.prepare("UPDATE waitlist_leads SET status = 'invited' WHERE id = ?")
    .bind(leadId)
    .run();

  return c.json(
    {
      invite: {
        ...created,
        status: computeInviteStatus(created, new Date().toISOString()),
      },
      leadId,
      status: "invited",
    },
    201
  );
});

app.patch("/api/admin/waitlist/:id", requirePlatformAdmin, async (c) => {
  const leadId = c.req.param("id");
  const body = await c.req.json<{ status?: string }>();
  if (!body.status || !["pending", "invited", "archived"].includes(body.status)) {
    return c.json({ error: "Stato non valido (pending, invited, archived)" }, 400);
  }

  const existing = await c.env.DB.prepare(
    "SELECT id FROM waitlist_leads WHERE id = ? LIMIT 1"
  )
    .bind(leadId)
    .first<{ id: string }>();
  if (!existing) {
    return c.json({ error: "Richiesta lista d'attesa non trovata" }, 404);
  }

  await c.env.DB.prepare("UPDATE waitlist_leads SET status = ? WHERE id = ?")
    .bind(body.status, leadId)
    .run();

  return c.json({ ok: true, id: leadId, status: body.status });
});

app.delete("/api/admin/waitlist/:id", requirePlatformAdmin, async (c) => {
  const leadId = (c.req.param("id") || "").trim();
  if (!leadId || leadId.length > 80) {
    return c.json({ error: "ID richiesta non valido" }, 400);
  }

  const res = await c.env.DB.prepare("DELETE FROM waitlist_leads WHERE id = ?")
    .bind(leadId)
    .run();
  if ((res.meta?.changes ?? 0) === 0) {
    return c.json({ error: "Richiesta lista d'attesa non trovata" }, 404);
  }

  const rawIp = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || null;
  await logSecurityEvent(c.env.DB, {
    eventType: "admin_waitlist_deleted",
    ipAddress: rawIp,
  });

  return c.json({ ok: true, id: leadId });
});

app.get("/api/admin/studios", requirePlatformAdmin, async (c) => {
  const periodYm = currentPeriodYm();
  const { results } = await c.env.DB.prepare(
    `SELECT
       s.id,
       s.name,
       s.slug,
       s.category,
       s.plan_tier,
       s.monthly_wa_reminder_cap,
       s.invite_code_used,
       s.created_at,
       u.email AS owner_email,
       COALESCE(ul.wa_utility_sent, 0) AS wa_utility_sent,
       COALESCE(ul.ai_turns_count, 0) AS ai_turns_count
     FROM studios s
     JOIN users u ON u.id = s.owner_user_id
     LEFT JOIN usage_ledger ul ON ul.studio_id = s.id AND ul.period_ym = ?
     ORDER BY s.created_at DESC`
  )
    .bind(periodYm)
    .all();

  return c.json({
    studios: results || [],
    registrationMode: getRegistrationMode(c.env),
    hasMasterInviteCode: Boolean((c.env.BETA_INVITE_CODE || "").trim()),
    periodYm,
  });
});

// ============================================================================
// MANUAL CRON TRIGGERS (Protetti da CRON_SECRET per test/staging)
// ============================================================================
app.post("/api/cron/reminders", async (c) => {
  const expectedSecret = (c.env.CRON_SECRET || "").trim();
  if (!isSafeConfiguredSecret(expectedSecret)) {
    return c.json({ error: "Cron endpoint non configurato" }, 503);
  }
  const secret = c.req.header("x-cron-secret") || "";
  if (!constantTimeStringEqual(secret, expectedSecret)) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const summary = await runHourlyReminders(c.env);
  return c.json({ ok: true, summary });
});

app.post("/api/cron/retention", async (c) => {
  const expectedSecret = (c.env.CRON_SECRET || "").trim();
  if (!isSafeConfiguredSecret(expectedSecret)) {
    return c.json({ error: "Cron endpoint non configurato" }, 503);
  }
  const secret = c.req.header("x-cron-secret") || "";
  if (!constantTimeStringEqual(secret, expectedSecret)) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const summary = await runGdprRetentionCleanup(c.env);
  return c.json({ ok: true, summary });
});

export { app };

export default {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: AppBindings, ctx: ExecutionContext) {
    ctx.waitUntil(
      (async () => {
        const [reminders, retention, financeReconcile] = await Promise.all([
          runHourlyReminders(env),
          runGdprRetentionCleanup(env),
          reconcileCompletedAppointments(env.DB).catch((err) => {
            console.error(
              JSON.stringify({
                event: "finance_reconcile_failed",
                error: err instanceof Error ? err.message : "unknown_error",
              })
            );
            return null;
          }),
        ]);
        console.log(
          JSON.stringify({
            event: "cron_completed",
            cron: controller.cron,
            scheduledTime: new Date(controller.scheduledTime).toISOString(),
            reminders,
            retention,
            financeReconcile,
          })
        );
      })()
    );
  },
} satisfies ExportedHandler<AppBindings>;
