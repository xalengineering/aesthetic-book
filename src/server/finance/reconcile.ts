import { getLocalDateStr } from "../scheduling/slots";

export interface ReconcileFinanceSummary {
  completedAppointments: number;
  createdFinanceEntries: number;
}

interface PendingPastAppointmentRow {
  id: string;
  studio_id: string;
  starts_at: string;
  ends_at: string;
  price_cents: number;
  service_label: string | null;
  client_name: string | null;
  studio_timezone: string | null;
  existing_finance_id: string | null;
}

/**
 * Reconciles past non-cancelled appointments whose `ends_at` has elapsed:
 * transitions them atomically to `completed` (preserving `confirmed_at`) and
 * idempotently logs a personal income entry in `finance_entries` (DEC-004).
 */
export async function reconcileCompletedAppointments(
  db: D1Database,
  options?: { studioId?: string; now?: Date }
): Promise<ReconcileFinanceSummary> {
  const now = options?.now ?? new Date();
  const nowIso = now.toISOString();
  const studioFilter = options?.studioId ? "AND a.studio_id = ?" : "";

  const stmt = db.prepare(
    `SELECT
       a.id,
       a.studio_id,
       a.starts_at,
       a.ends_at,
       a.price_cents,
       COALESCE(a.service_names_snapshot, sv.name, 'Trattamento') AS service_label,
       c.full_name AS client_name,
       s.timezone AS studio_timezone,
       fe.id AS existing_finance_id
     FROM appointments a
     LEFT JOIN services sv ON sv.id = a.service_id AND sv.studio_id = a.studio_id
     LEFT JOIN clients c ON c.id = a.client_id AND c.studio_id = a.studio_id
     LEFT JOIN studios s ON s.id = a.studio_id
     LEFT JOIN finance_entries fe ON fe.appointment_id = a.id AND fe.studio_id = a.studio_id
     WHERE a.status IN ('booked', 'reminder_sent', 'confirmed')
       AND a.ends_at <= ?
       ${studioFilter}
     ORDER BY a.ends_at ASC`
  );

  const boundStmt = options?.studioId
    ? stmt.bind(nowIso, options.studioId)
    : stmt.bind(nowIso);

  const { results } = await boundStmt.all<PendingPastAppointmentRow>();

  let completedAppointments = 0;
  let createdFinanceEntries = 0;

  for (const row of results) {
    const updateRes = await db
      .prepare(
        `UPDATE appointments
         SET status = 'completed'
         WHERE id = ? AND studio_id = ? AND status IN ('booked', 'reminder_sent', 'confirmed')`
      )
      .bind(row.id, row.studio_id)
      .run();

    if ((updateRes.meta?.changes ?? 0) === 0) {
      continue;
    }

    completedAppointments += 1;

    const priceCents = Math.round(Number(row.price_cents) || 0);
    if (row.existing_finance_id || priceCents <= 0) {
      continue;
    }

    const timeZone = row.studio_timezone || "Europe/Rome";
    const occurredOn = getLocalDateStr(new Date(row.starts_at), timeZone);
    const clientLabel = (row.client_name || "Cliente").trim();
    const serviceLabel = (row.service_label || "Trattamento").trim();
    const note = `${clientLabel} · ${serviceLabel} (automatico da agenda)`.slice(0, 400);

    const insertRes = await db
      .prepare(
        `INSERT INTO finance_entries (
           id, studio_id, appointment_id, entry_type, amount_cents, category, occurred_on, note
         )
         SELECT ?, ?, ?, 'income', ?, 'Trattamento', ?, ?
         WHERE NOT EXISTS (
           SELECT 1 FROM finance_entries WHERE studio_id = ? AND appointment_id = ?
         )`
      )
      .bind(
        crypto.randomUUID(),
        row.studio_id,
        row.id,
        priceCents,
        occurredOn,
        note,
        row.studio_id,
        row.id
      )
      .run();

    if ((insertRes.meta?.changes ?? 0) > 0) {
      createdFinanceEntries += 1;
    }
  }

  return { completedAppointments, createdFinanceEntries };
}
