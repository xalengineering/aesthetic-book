import type { AppBindings } from "../env";
import { formatLocalDateItalian, formatLocalTime } from "../scheduling/slots";
import { sendAppointmentReminderTemplate } from "../whatsapp/client";

export interface ReminderRunSummary {
  scanned: number;
  sent: number;
  skippedCap: number;
  skippedNoPhone: number;
  skippedQuietHours: number;
  failed: number;
}

export function currentPeriodYm(now = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Check & increment monthly WhatsApp UTILITY usage cap (DEC-008: default 100/month per studio).
 * Returns true if allowed (and incremented), false if monthly cap reached.
 */
export async function reserveWhatsAppUtilityQuota(
  db: D1Database,
  studioId: string,
  monthlyCap: number,
  now = new Date()
): Promise<boolean> {
  const periodYm = currentPeriodYm(now);
  await db
    .prepare(
      `INSERT INTO usage_ledger (id, studio_id, period_ym, wa_utility_sent, ai_turns_count)
       VALUES (?, ?, ?, 0, 0)
       ON CONFLICT (studio_id, period_ym) DO NOTHING`
    )
    .bind(crypto.randomUUID(), studioId, periodYm)
    .run();

  const updated = await db
    .prepare(
      `UPDATE usage_ledger
       SET wa_utility_sent = wa_utility_sent + 1
       WHERE studio_id = ? AND period_ym = ? AND wa_utility_sent < ?`
    )
    .bind(studioId, periodYm, monthlyCap)
    .run();

  return (updated.meta?.changes ?? 0) > 0;
}

/**
 * Refund one monthly WhatsApp UTILITY quota slot when delivery fails.
 */
export async function refundWhatsAppUtilityQuota(
  db: D1Database,
  studioId: string,
  now = new Date()
): Promise<void> {
  const periodYm = currentPeriodYm(now);
  await db
    .prepare(
      `UPDATE usage_ledger
       SET wa_utility_sent = MAX(0, wa_utility_sent - 1)
       WHERE studio_id = ? AND period_ym = ? AND wa_utility_sent > 0`
    )
    .bind(studioId, periodYm)
    .run();
}

// 5h lower bound ensures any appointment >= 6h ahead is caught by at least one hourly cron tick (0 * * * * + jitter)
export const REMINDER_MIN_HOURS_AHEAD = 5;
export const REMINDER_MAX_HOURS_AHEAD = 30;
export const REMINDER_SEND_START_HOUR = 9;
export const REMINDER_SEND_END_HOUR = 20;

const DEFAULT_REMINDER_TIMEZONE = "Europe/Rome";

/**
 * Returns the 0..23 local hour for `date` in `timeZone`, falling back to Europe/Rome
 * if `timeZone` is empty or invalid.
 */
export function getLocalHour(date: Date, timeZone: string): number {
  const tz = (timeZone || "").trim() || DEFAULT_REMINDER_TIMEZONE;
  try {
    const formatted = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(date);
    return Number(formatted) % 24;
  } catch {
    const formatted = new Intl.DateTimeFormat("en-GB", {
      timeZone: DEFAULT_REMINDER_TIMEZONE,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(date);
    return Number(formatted) % 24;
  }
}

/**
 * Returns true when `date` falls inside the studio's daytime send window (09:00–19:59 local time).
 */
export function isWithinReminderSendHours(date: Date, timeZone: string): boolean {
  const hour = getLocalHour(date, timeZone);
  return hour >= REMINDER_SEND_START_HOUR && hour < REMINDER_SEND_END_HOUR;
}

/**
 * Hourly anti-no-show job: finds active appointments ('booked' or pre-'confirmed')
 * starting in 5h..30h that have not received a reminder yet, enforces quiet hours
 * (09:00–20:00 studio local time) and the monthly studio cap, and dispatches
 * WhatsApp UTILITY templates.
 */
export async function runHourlyReminders(
  env: AppBindings,
  now = new Date()
): Promise<ReminderRunSummary> {
  const windowStart = new Date(now.getTime() + REMINDER_MIN_HOURS_AHEAD * 3600_000).toISOString();
  const windowEnd = new Date(now.getTime() + REMINDER_MAX_HOURS_AHEAD * 3600_000).toISOString();

  const { results } = await env.DB.prepare(
    `SELECT a.id AS appointment_id, a.studio_id, a.starts_at,
            c.full_name AS client_name, c.phone_e164,
            s.name AS studio_name, s.timezone, s.monthly_wa_reminder_cap,
            COALESCE(a.service_names_snapshot, sv.name, 'Trattamento') AS service_name
     FROM appointments a
     JOIN clients c ON c.id = a.client_id AND c.studio_id = a.studio_id
     JOIN studios s ON s.id = a.studio_id
     LEFT JOIN services sv ON sv.id = a.service_id AND sv.studio_id = a.studio_id
     WHERE a.status IN ('booked', 'confirmed')
       AND a.reminder_sent_at IS NULL
       AND COALESCE(c.wa_reminder_opt_out, 0) = 0
       AND COALESCE(c.processing_restricted, 0) = 0
       AND (c.wa_reminder_consent_at IS NOT NULL OR a.source = 'manual')
       AND a.starts_at >= ?
       AND a.starts_at <= ?
     ORDER BY a.starts_at ASC
     LIMIT 100`
  )
    .bind(windowStart, windowEnd)
    .all<{
      appointment_id: string;
      studio_id: string;
      starts_at: string;
      client_name: string;
      phone_e164: string | null;
      studio_name: string;
      timezone: string;
      monthly_wa_reminder_cap: number;
      service_name: string;
    }>();

  const summary: ReminderRunSummary = {
    scanned: results.length,
    sent: 0,
    skippedCap: 0,
    skippedNoPhone: 0,
    skippedQuietHours: 0,
    failed: 0,
  };

  for (const row of results) {
    if (!row.phone_e164) {
      summary.skippedNoPhone++;
      continue;
    }

    const studioTz = row.timezone || DEFAULT_REMINDER_TIMEZONE;
    if (!isWithinReminderSendHours(now, studioTz)) {
      summary.skippedQuietHours++;
      continue;
    }

    const allowed = await reserveWhatsAppUtilityQuota(
      env.DB,
      row.studio_id,
      row.monthly_wa_reminder_cap ?? 100,
      now
    );

    if (!allowed) {
      summary.skippedCap++;
      continue;
    }

    const startDate = new Date(row.starts_at);
    const sendRes = await sendAppointmentReminderTemplate(env, {
      toPhoneE164: row.phone_e164,
      clientName: row.client_name,
      studioName: row.studio_name,
      serviceName: row.service_name,
      dateLabel: formatLocalDateItalian(startDate, row.timezone || "Europe/Rome"),
      timeLabel: formatLocalTime(startDate, row.timezone || "Europe/Rome"),
    });

    if (sendRes.ok) {
      try {
        await env.DB.prepare(
          "UPDATE appointments SET status = 'reminder_sent', reminder_sent_at = ?, reminder_wamid = ? WHERE id = ? AND studio_id = ?"
        )
          .bind(now.toISOString(), sendRes.messageId ?? null, row.appointment_id, row.studio_id)
          .run();
      } catch {
        await env.DB.prepare(
          "UPDATE appointments SET status = 'reminder_sent', reminder_sent_at = ? WHERE id = ? AND studio_id = ?"
        )
          .bind(now.toISOString(), row.appointment_id, row.studio_id)
          .run();
      }
      summary.sent++;
    } else {
      await refundWhatsAppUtilityQuota(env.DB, row.studio_id, now);
      summary.failed++;
    }
  }

  return summary;
}
