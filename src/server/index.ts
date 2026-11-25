import { Hono, type Context } from "hono";
import type { AppBindings, AppVariables } from "./env";
import {
  clearSessionCookie,
  createSession,
  generateToken,
  getSessionToken,
  hashPassword,
  requireAuth,
  setSessionCookie,
  verifyPassword,
} from "./auth";
import { mapStudioRow, normalizePhoneE164, withStudioScope } from "./db/tenant";
import { getAvailableSlots } from "./scheduling/slots";
import { currentPeriodYm, runHourlyReminders } from "./cron/reminders";
import { sendFreeformWhatsAppText, verifyMetaSignature } from "./whatsapp/client";
import { notifyStudioOwner, sendWebPushToStudio } from "./notifications/webpush";
import { handleIncomingStudioMessage } from "./ai/agent";
import { isWithinInstagram24hWindow, sendInstagramDm } from "./instagram/client";
import { DEFAULT_BOOKING_RULES, DEFAULT_OPENING_HOURS } from "../shared/types";

const app = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>();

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

// ============================================================================
// HEALTH
// ============================================================================
app.get("/api/health", (c) =>
  c.json({ ok: true, service: "aesthetic-book", timestamp: new Date().toISOString() })
);

// ============================================================================
// AUTH (Registrazione, Login, Logout, Me)
// ============================================================================
app.post("/api/auth/register", async (c) => {
  const body = await c.req.json<{
    email?: string;
    password?: string;
    studioName?: string;
    category?: string;
    ownerWhatsapp?: string;
  }>();

  const email = (body.email || "").trim().toLowerCase();
  const password = body.password || "";
  const studioName = (body.studioName || "").trim();

  if (!email || !email.includes("@")) {
    return c.json({ error: "Inserisci un'email valida" }, 400);
  }
  if (password.length < 6) {
    return c.json({ error: "La password deve avere almeno 6 caratteri" }, 400);
  }
  if (!studioName) {
    return c.json({ error: "Inserisci il nome del tuo studio" }, 400);
  }

  const existing = await c.env.DB.prepare("SELECT id FROM users WHERE email = ?")
    .bind(email)
    .first();
  if (existing) {
    return c.json({ error: "Esiste già un account con questa email" }, 409);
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
    c.env.DB.prepare("INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)").bind(
      userId,
      email,
      passwordHash
    ),
    c.env.DB.prepare(
      `INSERT INTO studios (id, owner_user_id, name, slug, category, opening_hours_json, booking_rules_json, owner_alert_whatsapp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      studioId,
      userId,
      studioName,
      finalSlug,
      category,
      JSON.stringify(DEFAULT_OPENING_HOURS),
      JSON.stringify(DEFAULT_BOOKING_RULES),
      normalizePhoneE164(body.ownerWhatsapp)
    ),
  ]);

  const session = await createSession(c.env.DB, userId, studioId);
  setSessionCookie(c, session.token);

  const studio = await withStudioScope(c.env.DB, studioId).getStudio();
  return c.json({ studio }, 201);
});

app.post("/api/auth/login", async (c) => {
  const body = await c.req.json<{ email?: string; password?: string }>();
  const email = (body.email || "").trim().toLowerCase();
  const password = body.password || "";

  const user = await c.env.DB.prepare(
    "SELECT id, password_hash FROM users WHERE email = ?"
  )
    .bind(email)
    .first<{ id: string; password_hash: string }>();

  if (!user || !(await verifyPassword(password, user.password_hash))) {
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
    await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(token).run();
  }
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
  const studio = await withStudioScope(c.env.DB, c.get("studioId")).updateStudio(body);
  return c.json({ studio });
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
    is_refill?: boolean;
    refill_weeks_recommended?: number | null;
  }>();

  if (!body.name?.trim() || body.duration_minutes <= 0) {
    return c.json({ error: "Nome e durata sono obbligatori" }, 400);
  }

  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO services (id, studio_id, name, description, price_cents, duration_minutes, is_refill, refill_weeks_recommended)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      studioId,
      body.name.trim(),
      body.description?.trim() || null,
      Math.max(0, Math.round(body.price_cents)),
      Math.round(body.duration_minutes),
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
    is_refill?: boolean;
    refill_weeks_recommended?: number | null;
    active?: boolean;
  }>();

  const existing = await withStudioScope(c.env.DB, studioId).getService(id);
  if (!existing) return c.json({ error: "Servizio non trovato" }, 404);

  await c.env.DB.prepare(
    `UPDATE services
     SET name = ?, description = ?, price_cents = ?, duration_minutes = ?,
         is_refill = ?, refill_weeks_recommended = ?, active = ?
     WHERE id = ? AND studio_id = ?`
  )
    .bind(
      body.name?.trim() ?? existing.name,
      body.description !== undefined ? body.description : existing.description,
      body.price_cents !== undefined ? Math.round(body.price_cents) : existing.price_cents,
      body.duration_minutes !== undefined
        ? Math.round(body.duration_minutes)
        : existing.duration_minutes,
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

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO clients (
       id, studio_id, full_name, phone_e164, ig_username, notes, allergies,
       technical_profile_json, gdpr_health_consent_at, photo_consent_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      studioId,
      body.full_name.trim(),
      normalizePhoneE164(body.phone_e164),
      body.ig_username?.trim().replace(/^@/, "") || null,
      body.notes?.trim() || null,
      body.allergies?.trim() || null,
      JSON.stringify(body.technical_profile || {}),
      body.gdpr_health_consent ? now : null,
      body.photo_consent ? now : null
    )
    .run();

  const client = await withStudioScope(c.env.DB, studioId).getClient(id);
  return c.json({ client }, 201);
});

app.get("/api/clients/:id", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const id = c.req.param("id");
  const repo = withStudioScope(c.env.DB, studioId);
  const client = await repo.getClient(id);
  if (!client) return c.json({ error: "Cliente non trovata" }, 404);

  const { results: history } = await c.env.DB.prepare(
    `SELECT a.*, s.name AS service_name
     FROM appointments a
     LEFT JOIN services s ON s.id = a.service_id AND s.studio_id = a.studio_id
     WHERE a.studio_id = ? AND a.client_id = ?
     ORDER BY a.starts_at DESC`
  )
    .bind(studioId, id)
    .all();

  const { results: photoRows } = await c.env.DB.prepare(
    `SELECT id, client_id, label, mime_type, created_at
     FROM client_photos
     WHERE studio_id = ? AND client_id = ?
     ORDER BY created_at DESC`
  )
    .bind(studioId, id)
    .all<{ id: string; client_id: string; label: string; mime_type: string; created_at: string }>();

  const photos = photoRows.map((p) => ({
    ...p,
    url: `/api/clients/${id}/photos/${p.id}`,
  }));

  return c.json({ client, history, photos });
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
  }>();

  const now = new Date().toISOString();
  const healthConsentAt =
    body.gdpr_health_consent === undefined
      ? existing.gdpr_health_consent_at
      : body.gdpr_health_consent
        ? existing.gdpr_health_consent_at || now
        : null;

  const photoConsentAt =
    body.photo_consent === undefined
      ? existing.photo_consent_at
      : body.photo_consent
        ? existing.photo_consent_at || now
        : null;

  await c.env.DB.prepare(
    `UPDATE clients
     SET full_name = ?, phone_e164 = ?, ig_username = ?, notes = ?, allergies = ?,
         technical_profile_json = ?, gdpr_health_consent_at = ?, photo_consent_at = ?
     WHERE id = ? AND studio_id = ?`
  )
    .bind(
      body.full_name?.trim() ?? existing.full_name,
      body.phone_e164 !== undefined ? normalizePhoneE164(body.phone_e164) : existing.phone_e164,
      body.ig_username !== undefined
        ? body.ig_username?.trim().replace(/^@/, "") || null
        : existing.ig_username,
      body.notes !== undefined ? body.notes : existing.notes,
      body.allergies !== undefined ? body.allergies : existing.allergies,
      JSON.stringify(body.technical_profile ?? existing.technical_profile),
      healthConsentAt,
      photoConsentAt,
      id,
      studioId
    )
    .run();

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
  if (!body.data_url || !body.data_url.startsWith("data:image/")) {
    return c.json({ error: "Immagine non valida" }, 400);
  }
  if (body.data_url.length > 500_000) {
    return c.json({ error: "Foto troppo grande (max ~350KB compressa)" }, 400);
  }

  const photoId = crypto.randomUUID();
  const mimeType = body.mime_type || "image/webp";

  if (c.env.PHOTOS) {
    const base64 = body.data_url.split(",")[1] || "";
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const r2Key = `${studioId}/${clientId}/${photoId}`;
    await c.env.PHOTOS.put(r2Key, bytes, { httpMetadata: { contentType: mimeType } });
    await c.env.DB.prepare(
      "INSERT INTO client_photos (id, studio_id, client_id, label, mime_type, r2_key) VALUES (?, ?, ?, ?, ?, ?)"
    )
      .bind(photoId, studioId, clientId, body.label || "Prima/Dopo", mimeType, r2Key)
      .run();
  } else {
    await c.env.DB.prepare(
      "INSERT INTO client_photos (id, studio_id, client_id, label, mime_type, data_url) VALUES (?, ?, ?, ?, ?, ?)"
    )
      .bind(photoId, studioId, clientId, body.label || "Prima/Dopo", mimeType, body.data_url)
      .run();
  }

  return c.json(
    {
      photo: {
        id: photoId,
        client_id: clientId,
        label: body.label || "Prima/Dopo",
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

  if (row.r2_key && c.env.PHOTOS) {
    const obj = await c.env.PHOTOS.get(row.r2_key);
    if (!obj) return c.json({ error: "File R2 mancante" }, 404);
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    if (!headers.has("Content-Type")) headers.set("Content-Type", row.mime_type);
    headers.set("etag", obj.httpEtag);
    headers.set("Cache-Control", "private, max-age=3600");
    return new Response(obj.body, { headers });
  }

  if (row.data_url) {
    const base64 = row.data_url.split(",")[1] || "";
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(bytes, {
      headers: { "Content-Type": row.mime_type, "Cache-Control": "private, max-age=3600" },
    });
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

app.post("/api/appointments", requireAuth, async (c) => {
  const studioId = c.get("studioId");
  const body = await c.req.json<{
    client_id?: string;
    client_name?: string;
    client_phone?: string;
    service_id?: string | null;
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

  if (!clientId) {
    if (!body.client_name?.trim()) {
      return c.json({ error: "Seleziona o inserisci il nome della cliente" }, 400);
    }
    const phone = normalizePhoneE164(body.client_phone);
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

  const service = body.service_id ? await repo.getService(body.service_id) : null;
  const durationMin = service?.duration_minutes ?? 60;
  const priceCents = body.price_cents ?? service?.price_cents ?? 5000;
  const startDate = new Date(body.starts_at);
  const endDate = body.ends_at
    ? new Date(body.ends_at)
    : new Date(startDate.getTime() + durationMin * 60_000);

  const id = crypto.randomUUID();
  const manageToken = generateToken(16);

  await c.env.DB.prepare(
    `INSERT INTO appointments (id, studio_id, client_id, service_id, starts_at, ends_at, price_cents, source, status, manage_token, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', 'booked', ?, ?)`
  )
    .bind(
      id,
      studioId,
      clientId,
      service?.id || null,
      startDate.toISOString(),
      endDate.toISOString(),
      priceCents,
      manageToken,
      body.notes?.trim() || null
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
  }>();

  const current = await c.env.DB.prepare(
    "SELECT * FROM appointments WHERE id = ? AND studio_id = ?"
  )
    .bind(id, studioId)
    .first<Record<string, unknown>>();
  if (!current) return c.json({ error: "Appuntamento non trovato" }, 404);

  await c.env.DB.prepare(
    `UPDATE appointments
     SET starts_at = ?, ends_at = ?, price_cents = ?, notes = ?
     WHERE id = ? AND studio_id = ?`
  )
    .bind(
      body.starts_at ?? current.starts_at,
      body.ends_at ?? current.ends_at,
      body.price_cents ?? current.price_cents,
      body.notes !== undefined ? body.notes : current.notes,
      id,
      studioId
    )
    .run();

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
    "SELECT id, client_id, price_cents, starts_at, status FROM appointments WHERE id = ? AND studio_id = ?"
  )
    .bind(id, studioId)
    .first<{
      id: string;
      client_id: string;
      price_cents: number;
      starts_at: string;
      status: string;
    }>();

  if (!appt) return c.json({ error: "Appuntamento non trovato" }, 404);

  const confirmedAt = body.status === "confirmed" ? new Date().toISOString() : null;
  await c.env.DB.prepare(
    "UPDATE appointments SET status = ?, confirmed_at = COALESCE(?, confirmed_at) WHERE id = ? AND studio_id = ?"
  )
    .bind(body.status, confirmedAt, id, studioId)
    .run();

  // Se completato per la prima volta, registra automaticamente l'entrata personale (DEC-004)
  if (body.status === "completed" && appt.status !== "completed") {
    const alreadyLogged = await c.env.DB.prepare(
      "SELECT id FROM finance_entries WHERE appointment_id = ? AND studio_id = ?"
    )
      .bind(id, studioId)
      .first();
    if (!alreadyLogged) {
      await c.env.DB.prepare(
        `INSERT INTO finance_entries (id, studio_id, entry_type, amount_cents, category, appointment_id, occurred_on, note)
         VALUES (?, ?, 'income', ?, 'Trattamento', ?, ?, 'Registrato da agenda')`
      )
        .bind(
          crypto.randomUUID(),
          studioId,
          appt.price_cents,
          id,
          appt.starts_at.slice(0, 10)
        )
        .run();
    }
  }

  // Se no_show per la prima volta, incrementa contatore buche della cliente
  if (body.status === "no_show" && appt.status !== "no_show") {
    await c.env.DB.prepare(
      "UPDATE clients SET no_show_count = no_show_count + 1 WHERE id = ? AND studio_id = ?"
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
  const repo = withStudioScope(c.env.DB, studioId);

  const [studio, entries, appts, usage] = await Promise.all([
    repo.getStudio(),
    repo.listFinanceEntries(periodYm),
    c.env.DB.prepare(
      "SELECT status, price_cents FROM appointments WHERE studio_id = ? AND starts_at LIKE ?"
    )
      .bind(studioId, `${periodYm}%`)
      .all<{ status: string; price_cents: number }>(),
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
  const confirmedCount = rows.filter((r) => r.status === "confirmed").length;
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

  if (!["income", "expense"].includes(body.entry_type) || !body.amount_cents || body.amount_cents <= 0) {
    return c.json({ error: "Importo e tipo sono obbligatori" }, 400);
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
      body.category?.trim() || "Altro",
      body.occurred_on || new Date().toISOString().slice(0, 10),
      body.note?.trim() || null
    )
    .run();

  return c.json({ id }, 201);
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
  if (!body.endpoint || !body.keys?.p256dh || !body.keys?.auth) {
    return c.json({ error: "Sottoscrizione push non valida" }, 400);
  }
  await c.env.DB.prepare(
    `INSERT INTO push_subscriptions (id, studio_id, endpoint, p256dh, auth)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (endpoint) DO UPDATE SET studio_id = excluded.studio_id, p256dh = excluded.p256dh, auth = excluded.auth`
  )
    .bind(crypto.randomUUID(), studioId, body.endpoint, body.keys.p256dh, body.keys.auth)
    .run();
  return c.json({ ok: true });
});

app.post("/api/push/test", requireAuth, async (c) => {
  const res = await sendWebPushToStudio(c.env, c.get("studioId"), {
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
  const dateStr = c.req.query("date") || "";
  const serviceId = c.req.query("serviceId") || "";
  const row = await c.env.DB.prepare("SELECT * FROM studios WHERE slug = ?")
    .bind(c.req.param("slug"))
    .first<Record<string, unknown>>();
  if (!row) return c.json({ error: "Studio non trovato" }, 404);

  const studio = mapStudioRow(row);
  const repo = withStudioScope(c.env.DB, studio.id);
  const service = await repo.getService(serviceId);
  if (!service) return c.json({ error: "Servizio non trovato" }, 404);

  const dayStart = `${dateStr}T00:00:00.000Z`;
  const dayEnd = `${dateStr}T23:59:59.999Z`;
  // Allarghiamo la query di +/- 1 giorno per coprire timezone Europe/Rome
  const fromIso = new Date(new Date(dayStart).getTime() - 86400_000).toISOString();
  const toIso = new Date(new Date(dayEnd).getTime() + 86400_000).toISOString();
  const existing = await repo.listAppointments(fromIso, toIso);

  const slots = getAvailableSlots({
    dateStr,
    openingHours: studio.opening_hours,
    durationMinutes: service.duration_minutes,
    pauseMinutes: studio.booking_rules.pause_minutes,
    existingAppointments: existing,
    lastBookingTime: studio.booking_rules.last_booking_time,
    timeZone: studio.timezone,
  });

  return c.json({ slots });
});

app.post("/api/public/studio/:slug/book", async (c) => {
  const row = await c.env.DB.prepare("SELECT * FROM studios WHERE slug = ?")
    .bind(c.req.param("slug"))
    .first<Record<string, unknown>>();
  if (!row) return c.json({ error: "Studio non trovato" }, 404);

  const studio = mapStudioRow(row);
  const repo = withStudioScope(c.env.DB, studio.id);

  const body = await c.req.json<{
    service_id: string;
    starts_at: string;
    full_name: string;
    phone: string;
    notes?: string;
    gdpr_consent: boolean;
  }>();

  if (!body.full_name?.trim() || !body.phone?.trim() || !body.starts_at || !body.service_id) {
    return c.json({ error: "Compila tutti i campi obbligatori" }, 400);
  }
  if (!body.gdpr_consent) {
    return c.json({ error: "Accetta il consenso privacy per procedere" }, 400);
  }

  const service = await repo.getService(body.service_id);
  if (!service) return c.json({ error: "Servizio non disponibile" }, 404);

  const phoneE164 = normalizePhoneE164(body.phone);
  if (!phoneE164) return c.json({ error: "Numero di telefono non valido" }, 400);

  let clientId: string;
  const existingClient = await c.env.DB.prepare(
    "SELECT id FROM clients WHERE studio_id = ? AND phone_e164 = ?"
  )
    .bind(studio.id, phoneE164)
    .first<{ id: string }>();

  if (existingClient) {
    clientId = existingClient.id;
  } else {
    clientId = crypto.randomUUID();
    await c.env.DB.prepare(
      "INSERT INTO clients (id, studio_id, full_name, phone_e164, gdpr_health_consent_at) VALUES (?, ?, ?, ?, ?)"
    )
      .bind(clientId, studio.id, body.full_name.trim(), phoneE164, new Date().toISOString())
      .run();
  }

  const startDate = new Date(body.starts_at);
  const endDate = new Date(startDate.getTime() + service.duration_minutes * 60_000);
  const appointmentId = crypto.randomUUID();
  const manageToken = generateToken(16);

  await c.env.DB.prepare(
    `INSERT INTO appointments (id, studio_id, client_id, service_id, starts_at, ends_at, price_cents, source, status, manage_token, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'web_link', 'booked', ?, ?)`
  )
    .bind(
      appointmentId,
      studio.id,
      clientId,
      service.id,
      startDate.toISOString(),
      endDate.toISOString(),
      service.price_cents,
      manageToken,
      body.notes?.trim() || null
    )
    .run();

  return c.json({ id: appointmentId, manage_token: manageToken }, 201);
});

app.get("/api/public/manage/:token", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT a.*, c.full_name AS client_name, s.name AS studio_name, s.slug AS studio_slug,
            s.timezone, s.opening_hours_json, s.booking_rules_json,
            COALESCE(sv.name, 'Trattamento') AS service_name,
            COALESCE(sv.duration_minutes, 60) AS duration_minutes
     FROM appointments a
     JOIN clients c ON c.id = a.client_id
     JOIN studios s ON s.id = a.studio_id
     LEFT JOIN services sv ON sv.id = a.service_id
     WHERE a.manage_token = ?`
  )
    .bind(c.req.param("token"))
    .first<Record<string, unknown>>();

  if (!row) return c.json({ error: "Appuntamento non trovato" }, 404);
  return c.json({ appointment: row });
});

app.post("/api/public/manage/:token/confirm", async (c) => {
  const res = await c.env.DB.prepare(
    "UPDATE appointments SET status = 'confirmed', confirmed_at = ? WHERE manage_token = ? AND status IN ('booked', 'reminder_sent')"
  )
    .bind(new Date().toISOString(), c.req.param("token"))
    .run();
  if ((res.meta?.changes ?? 0) === 0) {
    return c.json({ error: "Appuntamento non confermabile" }, 400);
  }
  return c.json({ ok: true });
});

app.post("/api/public/manage/:token/reschedule", async (c) => {
  const body = await c.req.json<{ starts_at: string }>();
  if (!body.starts_at) return c.json({ error: "Nuovo orario obbligatorio" }, 400);

  const appt = await c.env.DB.prepare(
    `SELECT a.id, a.studio_id, a.service_id, COALESCE(sv.duration_minutes, 60) AS duration_minutes
     FROM appointments a
     LEFT JOIN services sv ON sv.id = a.service_id
     WHERE a.manage_token = ?`
  )
    .bind(c.req.param("token"))
    .first<{ id: string; studio_id: string; duration_minutes: number }>();

  if (!appt) return c.json({ error: "Appuntamento non trovato" }, 404);

  const startDate = new Date(body.starts_at);
  const endDate = new Date(startDate.getTime() + appt.duration_minutes * 60_000);

  await c.env.DB.prepare(
    `UPDATE appointments
     SET starts_at = ?, ends_at = ?, status = 'booked', reminder_sent_at = NULL, confirmed_at = NULL
     WHERE id = ? AND studio_id = ?`
  )
    .bind(startDate.toISOString(), endDate.toISOString(), appt.id, appt.studio_id)
    .run();

  return c.json({ ok: true });
});

app.post("/api/public/manage/:token/cancel", async (c) => {
  const appt = await c.env.DB.prepare(
    `SELECT a.id, a.studio_id, a.starts_at, c.full_name AS client_name, s.owner_alert_whatsapp
     FROM appointments a
     JOIN clients c ON c.id = a.client_id
     JOIN studios s ON s.id = a.studio_id
     WHERE a.manage_token = ?`
  )
    .bind(c.req.param("token"))
    .first<{
      id: string;
      studio_id: string;
      starts_at: string;
      client_name: string;
      owner_alert_whatsapp: string | null;
    }>();

  if (!appt) return c.json({ error: "Appuntamento non trovato" }, 404);

  await c.env.DB.prepare(
    "UPDATE appointments SET status = 'cancelled_early' WHERE id = ? AND studio_id = ?"
  )
    .bind(appt.id, appt.studio_id)
    .run();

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
  const token = c.req.query("hub.verify_token");
  const challenge = c.req.query("hub.challenge");
  const expected = c.env.WA_VERIFY_TOKEN || "aesthetic-book-verify-token";
  if (mode === "subscribe" && token === expected && challenge) {
    return c.text(challenge, 200);
  }
  return c.text("Forbidden", 403);
});

app.post("/api/webhooks/whatsapp", async (c) => {
  const rawBody = await c.req.text();
  const signature = c.req.header("x-hub-signature-256");
  const validSig = await verifyMetaSignature(rawBody, signature, c.env.WA_APP_SECRET);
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
      const phoneE164 = normalizePhoneE164(msg.from);
      if (!phoneE164) continue;

      const buttonText = (msg.button?.payload || msg.button?.text || "").toLowerCase();

      // Trova il prossimo appuntamento con promemoria inviato per questo numero
      const appt = await c.env.DB.prepare(
        `SELECT a.id, a.studio_id, a.manage_token, a.starts_at,
                c.full_name AS client_name, s.name AS studio_name, s.owner_alert_whatsapp
         FROM appointments a
         JOIN clients c ON c.id = a.client_id AND c.studio_id = a.studio_id
         JOIN studios s ON s.id = a.studio_id
         WHERE c.phone_e164 = ? AND a.status IN ('booked', 'reminder_sent')
         ORDER BY a.starts_at ASC
         LIMIT 1`
      )
        .bind(phoneE164)
        .first<{
          id: string;
          studio_id: string;
          manage_token: string;
          starts_at: string;
          client_name: string;
          studio_name: string;
          owner_alert_whatsapp: string | null;
        }>();

      if (!appt) continue;

      if (buttonText.includes("conferm")) {
        await c.env.DB.prepare(
          "UPDATE appointments SET status = 'confirmed', confirmed_at = ? WHERE id = ? AND studio_id = ?"
        )
          .bind(new Date().toISOString(), appt.id, appt.studio_id)
          .run();
        await sendFreeformWhatsAppText(
          c.env,
          phoneE164,
          `Perfetto ${appt.client_name}, appuntamento confermato da ${appt.studio_name}! Ti aspettiamo 😊`
        );
      } else if (buttonText.includes("spost")) {
        await sendFreeformWhatsAppText(
          c.env,
          phoneE164,
          `Nessun problema ${appt.client_name}! Scegli un nuovo orario libero qui (senza scaricare nulla): ${baseUrl}/m/${appt.manage_token}`
        );
      } else if (buttonText.includes("disdic") || buttonText.includes("annull")) {
        await c.env.DB.prepare(
          "UPDATE appointments SET status = 'cancelled_early' WHERE id = ? AND studio_id = ?"
        )
          .bind(appt.id, appt.studio_id)
          .run();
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

app.post("/api/inbox/simulate", requireAuth, async (c) => {
  const studioId = c.get("studioId");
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
  const token = c.req.query("hub.verify_token");
  const challenge = c.req.query("hub.challenge") || "";
  const expectedToken = c.env.IG_VERIFY_TOKEN || c.env.WA_VERIFY_TOKEN;

  if (mode === "subscribe" && expectedToken && token === expectedToken) {
    return c.text(challenge, 200);
  }
  return c.json({ error: "Forbidden" }, 403);
});

app.post("/api/webhooks/instagram", async (c) => {
  const rawBody = await c.req.text();
  const appSecret = c.env.IG_APP_SECRET || c.env.WA_APP_SECRET;
  if (appSecret) {
    const valid = await verifyMetaSignature(
      rawBody,
      c.req.header("x-hub-signature-256"),
      appSecret
    );
    if (!valid) {
      return c.json({ error: "Invalid Meta signature" }, 401);
    }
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

// ============================================================================
// MANUAL CRON TRIGGER (Protetto da CRON_SECRET per test/staging)
// ============================================================================
app.post("/api/cron/reminders", async (c) => {
  const secret = c.req.header("x-cron-secret");
  if (c.env.CRON_SECRET && secret !== c.env.CRON_SECRET) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const summary = await runHourlyReminders(c.env);
  return c.json({ ok: true, summary });
});

export { app };

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: AppBindings, ctx: ExecutionContext) {
    ctx.waitUntil(runHourlyReminders(env));
  },
} satisfies ExportedHandler<AppBindings>;
