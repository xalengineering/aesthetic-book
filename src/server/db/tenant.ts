import type {
  AppointmentRecord,
  BookingRules,
  ClientRecord,
  FinanceEntry,
  OpeningHours,
  ServiceItem,
  Studio,
  TechnicalProfile,
} from "../../shared/types";
import { DEFAULT_BOOKING_RULES, DEFAULT_OPENING_HOURS } from "../../shared/types";
import { normalizePhoneE164 } from "../../shared/phone";
import { escapeSqlLike } from "../security";

export { normalizePhoneE164 };

export class StudioValidationError extends Error {
  readonly statusCode: 400 | 409;
  constructor(message: string, statusCode: 400 | 409 = 400) {
    super(message);
    this.name = "StudioValidationError";
    this.statusCode = statusCode;
  }
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapStudioRow(row: Record<string, unknown>): Studio {
  return {
    id: String(row.id),
    owner_user_id: String(row.owner_user_id),
    name: String(row.name),
    slug: String(row.slug),
    category: (row.category as Studio["category"]) || "lash",
    assistant_name: String(row.assistant_name || "Chiara"),
    timezone: String(row.timezone || "Europe/Rome"),
    opening_hours: safeParseJson<OpeningHours>(
      row.opening_hours_json as string,
      DEFAULT_OPENING_HOURS
    ),
    booking_rules: {
      ...DEFAULT_BOOKING_RULES,
      ...safeParseJson<Partial<BookingRules>>(row.booking_rules_json as string, {}),
    },
    owner_alert_whatsapp: (row.owner_alert_whatsapp as string) || null,
    ig_account_id: (row.ig_account_id as string) || null,
    address: (row.address as string) || null,
    address_notes: (row.address_notes as string) || null,
    plan_tier: (row.plan_tier as Studio["plan_tier"]) || "pilot",
    monthly_wa_reminder_cap: Number(row.monthly_wa_reminder_cap ?? 100),
    created_at: String(row.created_at),
  };
}

/**
 * Tenant-scoped repository: EVERY query forces `studio_id = studioId` so cross-tenant
 * data leaks are structurally impossible across D1 queries.
 */
export function withStudioScope(db: D1Database, studioId: string) {
  return {
    async getStudio(): Promise<Studio | null> {
      const row = await db
        .prepare("SELECT * FROM studios WHERE id = ?")
        .bind(studioId)
        .first<Record<string, unknown>>();
      return row ? mapStudioRow(row) : null;
    },

    async updateStudio(patch: {
      name?: string;
      category?: string;
      assistant_name?: string;
      opening_hours?: OpeningHours;
      booking_rules?: BookingRules;
      owner_alert_whatsapp?: string | null;
      ig_account_id?: string | null;
      address?: string | null;
      address_notes?: string | null;
    }): Promise<Studio | null> {
      const current = await this.getStudio();
      if (!current) return null;

      const nextName = patch.name !== undefined ? String(patch.name).trim() : current.name;
      if (!nextName || nextName.length > 120) {
        throw new StudioValidationError("Il nome dello studio deve avere tra 1 e 120 caratteri");
      }

      const nextCategory =
        patch.category !== undefined ? String(patch.category).trim() : current.category;
      if (!["lash", "nail", "aesthetics"].includes(nextCategory)) {
        throw new StudioValidationError("Categoria studio non valida");
      }

      const nextAssistant =
        patch.assistant_name !== undefined
          ? String(patch.assistant_name).trim()
          : current.assistant_name;
      if (!nextAssistant || nextAssistant.length > 40) {
        throw new StudioValidationError("Il nome dell'assistente deve avere tra 1 e 40 caratteri");
      }

      let nextIgAccountId = current.ig_account_id ?? null;
      if (patch.ig_account_id !== undefined) {
        const trimmedIg = patch.ig_account_id ? String(patch.ig_account_id).trim() : "";
        if (trimmedIg) {
          if (trimmedIg.length > 64 || !/^[A-Za-z0-9._-]+$/.test(trimmedIg)) {
            throw new StudioValidationError("ID account Instagram non valido");
          }
          const conflict = await db
            .prepare("SELECT id FROM studios WHERE ig_account_id = ? AND id != ? LIMIT 1")
            .bind(trimmedIg, studioId)
            .first<{ id: string }>();
          if (conflict) {
            throw new StudioValidationError(
              "Questo account Instagram è già collegato a un altro studio",
              409
            );
          }
          nextIgAccountId = trimmedIg;
        } else {
          nextIgAccountId = null;
        }
      }

      const nextAddress =
        patch.address !== undefined
          ? patch.address
            ? String(patch.address).trim().slice(0, 240)
            : null
          : (current.address ?? null);
      const nextAddressNotes =
        patch.address_notes !== undefined
          ? patch.address_notes
            ? String(patch.address_notes).trim().slice(0, 400)
            : null
          : (current.address_notes ?? null);

      const openingHoursJson = JSON.stringify(patch.opening_hours ?? current.opening_hours);
      const bookingRulesJson = JSON.stringify(patch.booking_rules ?? current.booking_rules);
      if (openingHoursJson.length > 16_384 || bookingRulesJson.length > 16_384) {
        throw new StudioValidationError("Configurazione orari o regole troppo estesa");
      }

      await db
        .prepare(
          `UPDATE studios
           SET name = ?, category = ?, assistant_name = ?,
               opening_hours_json = ?, booking_rules_json = ?, owner_alert_whatsapp = ?,
               ig_account_id = ?, address = ?, address_notes = ?
           WHERE id = ?`
        )
        .bind(
          nextName,
          nextCategory,
          nextAssistant,
          openingHoursJson,
          bookingRulesJson,
          patch.owner_alert_whatsapp !== undefined
            ? normalizePhoneE164(patch.owner_alert_whatsapp)
            : current.owner_alert_whatsapp,
          nextIgAccountId,
          nextAddress,
          nextAddressNotes,
          studioId
        )
        .run();
      return this.getStudio();
    },

    async listServices(onlyActive = false): Promise<ServiceItem[]> {
      const sql = onlyActive
        ? "SELECT * FROM services WHERE studio_id = ? AND active = 1 ORDER BY sort_order ASC, name ASC"
        : "SELECT * FROM services WHERE studio_id = ? ORDER BY sort_order ASC, name ASC";
      const { results } = await db.prepare(sql).bind(studioId).all<Record<string, unknown>>();
      return results.map((r) => ({
        id: String(r.id),
        studio_id: String(r.studio_id),
        name: String(r.name),
        description: (r.description as string) || null,
        price_cents: Number(r.price_cents),
        duration_minutes: Number(r.duration_minutes),
        addon_duration_minutes:
          r.addon_duration_minutes != null ? Number(r.addon_duration_minutes) : null,
        is_refill: Number(r.is_refill) === 1,
        refill_weeks_recommended:
          r.refill_weeks_recommended !== null ? Number(r.refill_weeks_recommended) : null,
        active: Number(r.active) === 1,
        sort_order: Number(r.sort_order),
      }));
    },

    async getService(serviceId: string): Promise<ServiceItem | null> {
      const r = await db
        .prepare("SELECT * FROM services WHERE id = ? AND studio_id = ?")
        .bind(serviceId, studioId)
        .first<Record<string, unknown>>();
      if (!r) return null;
      return {
        id: String(r.id),
        studio_id: String(r.studio_id),
        name: String(r.name),
        description: (r.description as string) || null,
        price_cents: Number(r.price_cents),
        duration_minutes: Number(r.duration_minutes),
        addon_duration_minutes:
          r.addon_duration_minutes != null ? Number(r.addon_duration_minutes) : null,
        is_refill: Number(r.is_refill) === 1,
        refill_weeks_recommended:
          r.refill_weeks_recommended !== null ? Number(r.refill_weeks_recommended) : null,
        active: Number(r.active) === 1,
        sort_order: Number(r.sort_order),
      };
    },

    async listClients(search?: string): Promise<ClientRecord[]> {
      const trimmedSearch = search?.trim().slice(0, 100);
      const query = trimmedSearch
        ? `SELECT c.*,
             (SELECT MAX(a.starts_at) FROM appointments a WHERE a.client_id = c.id AND a.studio_id = c.studio_id AND a.status = 'completed') AS last_appointment_at
           FROM clients c
           WHERE c.studio_id = ? AND (c.full_name LIKE ? ESCAPE '\\' OR c.phone_e164 LIKE ? ESCAPE '\\' OR c.ig_username LIKE ? ESCAPE '\\')
           ORDER BY c.full_name ASC`
        : `SELECT c.*,
             (SELECT MAX(a.starts_at) FROM appointments a WHERE a.client_id = c.id AND a.studio_id = c.studio_id AND a.status = 'completed') AS last_appointment_at
           FROM clients c
           WHERE c.studio_id = ?
           ORDER BY c.full_name ASC`;

      const likePattern = trimmedSearch ? `%${escapeSqlLike(trimmedSearch)}%` : "";
      const stmt = trimmedSearch
        ? db.prepare(query).bind(studioId, likePattern, likePattern, likePattern)
        : db.prepare(query).bind(studioId);

      const { results } = await stmt.all<Record<string, unknown>>();
      return results.map((r) => {
        const lastAt = (r.last_appointment_at as string) || null;
        let refillDate: string | null = null;
        if (lastAt) {
          const d = new Date(lastAt);
          d.setDate(d.getDate() + 21); // default 3 settimane
          refillDate = d.toISOString().slice(0, 10);
        }
        return {
          id: String(r.id),
          studio_id: String(r.studio_id),
          full_name: String(r.full_name),
          phone_e164: (r.phone_e164 as string) || null,
          ig_username: (r.ig_username as string) || null,
          notes: (r.notes as string) || null,
          allergies: null, // Data minimization: exclude Art. 9 sensitive text from list projections
          has_allergies: Boolean(r.allergies),
          technical_profile: safeParseJson<TechnicalProfile>(
            r.technical_profile_json as string,
            {}
          ),
          gdpr_health_consent_at: (r.gdpr_health_consent_at as string) || null,
          photo_consent_at: (r.photo_consent_at as string) || null,
          wa_reminder_consent_at: (r.wa_reminder_consent_at as string) || null,
          wa_reminder_opt_out: Number(r.wa_reminder_opt_out ?? 0) === 1,
          processing_restricted: Number(r.processing_restricted ?? 0) === 1,
          retention_expires_at: (r.retention_expires_at as string) || null,
          no_show_count: Number(r.no_show_count ?? 0),
          booking_blocked: Number(r.booking_blocked ?? 0) === 1,
          created_at: String(r.created_at),
          last_appointment_at: lastAt,
          recommended_refill_date: refillDate,
        };
      });
    },

    async getClient(clientId: string): Promise<ClientRecord | null> {
      const r = await db
        .prepare("SELECT * FROM clients WHERE id = ? AND studio_id = ?")
        .bind(clientId, studioId)
        .first<Record<string, unknown>>();
      if (!r) return null;
      return {
        id: String(r.id),
        studio_id: String(r.studio_id),
        full_name: String(r.full_name),
        phone_e164: (r.phone_e164 as string) || null,
        ig_username: (r.ig_username as string) || null,
        notes: (r.notes as string) || null,
        allergies: (r.allergies as string) || null,
        has_allergies: Boolean(r.allergies),
        technical_profile: safeParseJson<TechnicalProfile>(
          r.technical_profile_json as string,
          {}
        ),
        gdpr_health_consent_at: (r.gdpr_health_consent_at as string) || null,
        photo_consent_at: (r.photo_consent_at as string) || null,
        wa_reminder_consent_at: (r.wa_reminder_consent_at as string) || null,
        wa_reminder_opt_out: Number(r.wa_reminder_opt_out ?? 0) === 1,
        processing_restricted: Number(r.processing_restricted ?? 0) === 1,
        retention_expires_at: (r.retention_expires_at as string) || null,
        no_show_count: Number(r.no_show_count ?? 0),
        booking_blocked: Number(r.booking_blocked ?? 0) === 1,
        created_at: String(r.created_at),
      };
    },

    async listAppointments(fromIso?: string, toIso?: string): Promise<AppointmentRecord[]> {
      let sql = `SELECT a.*, c.full_name AS client_name, c.phone_e164 AS client_phone,
                        CASE WHEN TRIM(COALESCE(c.allergies, '')) != '' THEN 1 ELSE 0 END AS client_has_allergies,
                        COALESCE(a.service_names_snapshot, s.name) AS resolved_service_name,
                        s.name AS service_name
                 FROM appointments a
                 LEFT JOIN clients c ON c.id = a.client_id AND c.studio_id = a.studio_id
                 LEFT JOIN services s ON s.id = a.service_id AND s.studio_id = a.studio_id
                 WHERE a.studio_id = ?`;
      const params: unknown[] = [studioId];
      if (fromIso) {
        sql += " AND a.starts_at >= ?";
        params.push(fromIso);
      }
      if (toIso) {
        sql += " AND a.starts_at <= ?";
        params.push(toIso);
      }
      sql += " ORDER BY a.starts_at ASC";
      const { results } = await db
        .prepare(sql)
        .bind(...params)
        .all<Record<string, unknown>>();
      return results.map((r) => {
        const parsedServiceIds = safeParseJson<unknown[]>(
          r.service_ids_json as string | null | undefined,
          []
        )
          .filter((id): id is string => typeof id === "string" && id.length > 0);
        const primaryId = (r.service_id as string) || null;
        return {
          id: String(r.id),
          studio_id: String(r.studio_id),
          client_id: String(r.client_id),
          client_name: (r.client_name as string) || "Cliente",
          client_phone: (r.client_phone as string) || null,
          client_has_allergies: Number(r.client_has_allergies ?? 0) === 1,
          service_id: primaryId,
          service_ids:
            parsedServiceIds.length > 0 ? parsedServiceIds : primaryId ? [primaryId] : [],
          service_name:
            (r.resolved_service_name as string) || (r.service_name as string) || null,
          starts_at: String(r.starts_at),
          ends_at: String(r.ends_at),
          price_cents: Number(r.price_cents),
          source: r.source as AppointmentRecord["source"],
          status: r.status as AppointmentRecord["status"],
          reminder_sent_at: (r.reminder_sent_at as string) || null,
          confirmed_at: (r.confirmed_at as string) || null,
          manage_token: String(r.manage_token),
          notes: (r.notes as string) || null,
          created_at: String(r.created_at),
        };
      });
    },

    async listFinanceEntries(periodYm?: string): Promise<FinanceEntry[]> {
      const sql = periodYm
        ? "SELECT * FROM finance_entries WHERE studio_id = ? AND occurred_on LIKE ? ORDER BY occurred_on DESC, created_at DESC"
        : "SELECT * FROM finance_entries WHERE studio_id = ? ORDER BY occurred_on DESC, created_at DESC LIMIT 100";
      const stmt = periodYm
        ? db.prepare(sql).bind(studioId, `${periodYm}%`)
        : db.prepare(sql).bind(studioId);
      const { results } = await stmt.all<Record<string, unknown>>();
      return results.map((r) => ({
        id: String(r.id),
        studio_id: String(r.studio_id),
        entry_type: r.entry_type as "income" | "expense",
        amount_cents: Number(r.amount_cents),
        category: String(r.category),
        appointment_id: (r.appointment_id as string) || null,
        occurred_on: String(r.occurred_on),
        note: (r.note as string) || null,
      }));
    },
  };
}
