import type { AppBindings } from "./env";
import {
  PRIVACY_POLICY_VERSION,
  type ConsentPurpose,
  type ConsentRecord,
} from "../shared/types";

/**
 * Mask the last octet of IPv4 or the last 80 bits of IPv6 before hashing/logging.
 */
export function anonymizeIp(rawIp: string | null | undefined): string {
  if (!rawIp) return "unknown";
  const first = rawIp.split(",")[0]?.trim() || "";
  if (!first) return "unknown";

  if (first.includes(".") && !first.includes(":")) {
    const parts = first.split(".");
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.0`;
    }
  }

  if (first.includes(":")) {
    const groups = first.split(":");
    const prefix = groups.slice(0, 3).map((g) => g || "0");
    while (prefix.length < 3) prefix.push("0");
    return `${prefix.join(":")}::`;
  }

  return "unknown";
}

/**
 * Compute a one-way SHA-256 hex digest of an anonymized IP address.
 */
export async function hashAnonymizedIp(rawIp: string | null | undefined): Promise<string | null> {
  const masked = anonymizeIp(rawIp);
  if (masked === "unknown") return null;
  const bytes = new TextEncoder().encode(masked);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Compute default retention expiration timestamp (24 months from last activity).
 */
export function computeClientRetentionExpiry(
  fromDate = new Date(),
  months = 24
): string {
  const expiry = new Date(fromDate.getTime());
  expiry.setUTCMonth(expiry.getUTCMonth() + months);
  return expiry.toISOString();
}

/**
 * Append an immutable consent event to `consent_records`.
 */
export async function recordConsentEvent(
  db: D1Database,
  params: {
    studioId: string;
    subjectType: "client" | "studio_user";
    subjectId: string;
    purpose: ConsentPurpose;
    granted: boolean;
    mechanism: string;
    ipAddress?: string | null;
    userAgent?: string | null;
    policyVersion?: string;
    createdAt?: string;
  }
): Promise<void> {
  const ipHash = await hashAnonymizedIp(params.ipAddress);
  const ua = params.userAgent ? params.userAgent.slice(0, 300) : null;
  const createdAt = params.createdAt || new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO consent_records (
         id, studio_id, subject_type, subject_id, purpose, granted,
         policy_version, mechanism, ip_hash, user_agent, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      crypto.randomUUID(),
      params.studioId,
      params.subjectType,
      params.subjectId,
      params.purpose,
      params.granted ? 1 : 0,
      params.policyVersion || PRIVACY_POLICY_VERSION,
      params.mechanism,
      ipHash,
      ua,
      createdAt
    )
    .run();
}

export async function listClientConsentRecords(
  db: D1Database,
  studioId: string,
  clientId: string
): Promise<ConsentRecord[]> {
  const { results } = await db
    .prepare(
      `SELECT id, studio_id, subject_type, subject_id, purpose, granted, policy_version, mechanism, created_at
       FROM consent_records
       WHERE studio_id = ? AND subject_type = 'client' AND subject_id = ?
       ORDER BY created_at DESC
       LIMIT 20`
    )
    .bind(studioId, clientId)
    .all<Record<string, unknown>>();

  return results.map((r) => ({
    id: String(r.id),
    studio_id: String(r.studio_id),
    subject_type: r.subject_type as "client" | "studio_user",
    subject_id: String(r.subject_id),
    purpose: r.purpose as ConsentPurpose,
    granted: Number(r.granted) === 1,
    policy_version: String(r.policy_version),
    mechanism: String(r.mechanism),
    created_at: String(r.created_at),
  }));
}

/**
 * Right to Erasure (Art. 17 GDPR) for a client across R2 and D1 stores.
 */
export async function eraseClientData(
  env: AppBindings,
  studioId: string,
  clientId: string
): Promise<{ deletedPhotos: number; deletedClient: boolean }> {
  const { results: photoRows } = await env.DB.prepare(
    "SELECT r2_key FROM client_photos WHERE studio_id = ? AND client_id = ?"
  )
    .bind(studioId, clientId)
    .all<{ r2_key: string | null }>();

  let deletedPhotos = 0;
  if (env.PHOTOS) {
    for (const row of photoRows) {
      if (row.r2_key) {
        await env.PHOTOS.delete(row.r2_key);
        deletedPhotos++;
      }
    }
  }

  const { results: convRows } = await env.DB.prepare(
    "SELECT id FROM conversations WHERE studio_id = ? AND client_id = ?"
  )
    .bind(studioId, clientId)
    .all<{ id: string }>();

  for (const conv of convRows) {
    await env.DB.prepare("DELETE FROM messages WHERE conversation_id = ?")
      .bind(conv.id)
      .run();
  }

  await env.DB.prepare(
    "DELETE FROM conversations WHERE studio_id = ? AND client_id = ?"
  )
    .bind(studioId, clientId)
    .run();

  await env.DB.prepare(
    `UPDATE finance_entries
     SET appointment_id = NULL
     WHERE studio_id = ?
       AND appointment_id IN (SELECT id FROM appointments WHERE studio_id = ? AND client_id = ?)`
  )
    .bind(studioId, studioId, clientId)
    .run();

  await env.DB.prepare(
    "DELETE FROM client_photos WHERE studio_id = ? AND client_id = ?"
  )
    .bind(studioId, clientId)
    .run();

  await env.DB.prepare(
    "DELETE FROM appointments WHERE studio_id = ? AND client_id = ?"
  )
    .bind(studioId, clientId)
    .run();

  await env.DB.prepare(
    "DELETE FROM consent_records WHERE studio_id = ? AND subject_type = 'client' AND subject_id = ?"
  )
    .bind(studioId, clientId)
    .run();

  const clientDel = await env.DB.prepare(
    "DELETE FROM clients WHERE id = ? AND studio_id = ?"
  )
    .bind(clientId, studioId)
    .run();

  return {
    deletedPhotos,
    deletedClient: (clientDel.meta?.changes ?? 0) > 0,
  };
}

/**
 * Right of Access (Art. 15) & Portability (Art. 20) structured JSON export for a client.
 */
export async function exportClientData(
  db: D1Database,
  studioId: string,
  clientId: string
): Promise<Record<string, unknown> | null> {
  const client = await db
    .prepare("SELECT * FROM clients WHERE id = ? AND studio_id = ?")
    .bind(clientId, studioId)
    .first<Record<string, unknown>>();

  if (!client) return null;

  const [appointmentsRes, photosRes, conversationsRes, consents] = await Promise.all([
    db
      .prepare(
        `SELECT a.id, a.service_id, s.name AS service_name, a.starts_at, a.ends_at,
                a.price_cents, a.source, a.status, a.confirmed_at, a.notes, a.created_at
         FROM appointments a
         LEFT JOIN services s ON s.id = a.service_id AND s.studio_id = a.studio_id
         WHERE a.studio_id = ? AND a.client_id = ?
         ORDER BY a.starts_at DESC`
      )
      .bind(studioId, clientId)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT id, label, mime_type, created_at
         FROM client_photos
         WHERE studio_id = ? AND client_id = ?
         ORDER BY created_at DESC`
      )
      .bind(studioId, clientId)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT id, channel, ai_paused, escalation_reason, last_user_message_at
         FROM conversations
         WHERE studio_id = ? AND client_id = ?`
      )
      .bind(studioId, clientId)
      .all<Record<string, unknown>>(),
    listClientConsentRecords(db, studioId, clientId),
  ]);

  const messages: Record<string, unknown>[] = [];
  for (const conv of conversationsRes.results) {
    const convMessages = await db
      .prepare(
        `SELECT id, conversation_id, sender, body, flagged_category, created_at
         FROM messages
         WHERE conversation_id = ?
         ORDER BY created_at ASC, rowid ASC`
      )
      .bind(String(conv.id))
      .all<Record<string, unknown>>();
    messages.push(...convMessages.results);
  }

  let technicalProfile: Record<string, unknown> = {};
  try {
    if (typeof client.technical_profile_json === "string") {
      technicalProfile = JSON.parse(client.technical_profile_json) as Record<string, unknown>;
    }
  } catch {
    technicalProfile = {};
  }

  return {
    schema: "aesthetic-book.gdpr-export.v1",
    exportedAt: new Date().toISOString(),
    policyVersion: PRIVACY_POLICY_VERSION,
    subject: {
      id: client.id,
      full_name: client.full_name,
      phone_e164: client.phone_e164,
      ig_username: client.ig_username,
      notes: client.notes,
      allergies: client.allergies,
      technical_profile: technicalProfile,
      gdpr_health_consent_at: client.gdpr_health_consent_at,
      photo_consent_at: client.photo_consent_at,
      wa_reminder_consent_at: client.wa_reminder_consent_at,
      wa_reminder_opt_out: Number(client.wa_reminder_opt_out ?? 0) === 1,
      processing_restricted: Number(client.processing_restricted ?? 0) === 1,
      retention_expires_at: client.retention_expires_at,
      no_show_count: client.no_show_count,
      created_at: client.created_at,
    },
    appointments: appointmentsRes.results,
    photos: photosRes.results,
    conversations: conversationsRes.results,
    messages,
    consents,
  };
}

/**
 * Right to Erasure (Art. 17) for a studio owner account and all tenant data.
 */
export async function eraseStudioAccount(
  env: AppBindings,
  userId: string,
  studioId: string
): Promise<{ deletedPhotos: number }> {
  const { results: photoRows } = await env.DB.prepare(
    "SELECT r2_key FROM client_photos WHERE studio_id = ?"
  )
    .bind(studioId)
    .all<{ r2_key: string | null }>();

  let deletedPhotos = 0;
  if (env.PHOTOS) {
    for (const row of photoRows) {
      if (row.r2_key) {
        await env.PHOTOS.delete(row.r2_key);
        deletedPhotos++;
      }
    }
  }

  await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(userId).run();
  return { deletedPhotos };
}

/**
 * Right of Access / Portability (Art. 15/20) for studio owner account (excludes credentials & secrets).
 */
export async function exportStudioAccount(
  db: D1Database,
  userId: string,
  studioId: string
): Promise<Record<string, unknown> | null> {
  const [user, studio, services, clients, appointments, financeEntries, consents] =
    await Promise.all([
      db
        .prepare(
          "SELECT id, email, privacy_policy_version, privacy_accepted_at, created_at FROM users WHERE id = ?"
        )
        .bind(userId)
        .first<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT id, name, slug, category, assistant_name, timezone, opening_hours_json,
                  booking_rules_json, owner_alert_whatsapp, ig_account_id, address, address_notes,
                  plan_tier, monthly_wa_reminder_cap, created_at
           FROM studios WHERE id = ?`
        )
        .bind(studioId)
        .first<Record<string, unknown>>(),
      db
        .prepare("SELECT * FROM services WHERE studio_id = ? ORDER BY sort_order ASC")
        .bind(studioId)
        .all<Record<string, unknown>>(),
      db
        .prepare("SELECT * FROM clients WHERE studio_id = ? ORDER BY created_at ASC")
        .bind(studioId)
        .all<Record<string, unknown>>(),
      db
        .prepare("SELECT * FROM appointments WHERE studio_id = ? ORDER BY starts_at DESC")
        .bind(studioId)
        .all<Record<string, unknown>>(),
      db
        .prepare("SELECT * FROM finance_entries WHERE studio_id = ? ORDER BY occurred_on DESC")
        .bind(studioId)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT id, subject_type, subject_id, purpose, granted, policy_version, mechanism, created_at
           FROM consent_records WHERE studio_id = ? ORDER BY created_at DESC`
        )
        .bind(studioId)
        .all<Record<string, unknown>>(),
    ]);

  if (!user || !studio) return null;

  return {
    schema: "aesthetic-book.studio-export.v1",
    exportedAt: new Date().toISOString(),
    policyVersion: PRIVACY_POLICY_VERSION,
    account: user,
    studio,
    services: services.results,
    clients: clients.results,
    appointments: appointments.results,
    financeEntries: financeEntries.results,
    consentRecords: consents.results,
  };
}
