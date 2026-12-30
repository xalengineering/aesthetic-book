import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { app } from "../src/server/index";
import { createSession } from "../src/server/auth";
import { reconcileCompletedAppointments } from "../src/server/finance/reconcile";
import {
  DEFAULT_BOOKING_RULES,
  DEFAULT_OPENING_HOURS,
} from "../src/shared/types";
import type { AppBindings } from "../src/server/env";

interface StudioRow {
  id: string;
  owner_user_id: string;
  name: string;
  slug: string;
  category: string;
  assistant_name: string;
  timezone: string;
  opening_hours_json: string;
  booking_rules_json: string;
  ig_account_id: string | null;
  owner_alert_whatsapp: string | null;
  address_text: string | null;
  plan_tier: string;
  monthly_wa_reminder_cap: number;
  created_at: string;
}

interface ClientRow {
  id: string;
  studio_id: string;
  full_name: string;
  no_show_count: number;
}

interface ServiceRow {
  id: string;
  studio_id: string;
  name: string;
  price_cents: number;
  duration_minutes: number;
  active: number;
}

interface AppointmentRow {
  id: string;
  studio_id: string;
  client_id: string;
  service_id: string | null;
  service_ids_json: string | null;
  service_names_snapshot: string | null;
  starts_at: string;
  ends_at: string;
  price_cents: number;
  status: string;
  notes: string | null;
  reminder_sent_at: string | null;
  reminder_wamid: string | null;
  confirmed_at: string | null;
}

interface FinanceEntryRow {
  id: string;
  studio_id: string;
  appointment_id: string | null;
  entry_type: "income" | "expense";
  amount_cents: number;
  category: string;
  occurred_on: string;
  note: string | null;
}

function createFinanceMockDb(seed?: {
  studios?: StudioRow[];
  clients?: ClientRow[];
  services?: ServiceRow[];
  appointments?: AppointmentRow[];
  financeEntries?: FinanceEntryRow[];
}) {
  const studios = new Map<string, StudioRow>((seed?.studios || []).map((s) => [s.id, { ...s }]));
  const clients = new Map<string, ClientRow>((seed?.clients || []).map((c) => [c.id, { ...c }]));
  const services = new Map<string, ServiceRow>((seed?.services || []).map((sv) => [sv.id, { ...sv }]));
  const appointments = new Map<string, AppointmentRow>(
    (seed?.appointments || []).map((a) => [a.id, { ...a }])
  );
  const financeEntries = new Map<string, FinanceEntryRow>(
    (seed?.financeEntries || []).map((f) => [f.id, { ...f }])
  );
  const sessions = new Map<string, { id: string; user_id: string; studio_id: string; expires_at: string }>();

  const makeStmt = (sql: string, args: unknown[] = []) => ({
    bind(...boundArgs: unknown[]) {
      return makeStmt(sql, boundArgs);
    },
    async first<T = Record<string, unknown>>() {
      if (sql.includes("FROM sessions WHERE id = ?")) {
        const tokenHash = String(args[0]);
        const sess = sessions.get(tokenHash);
        if (!sess) return null;
        return {
          studio_id: sess.studio_id,
          user_id: sess.user_id,
          expires_at: sess.expires_at,
        } as T;
      }
      if (sql.includes("FROM studios WHERE id = ?")) {
        return (studios.get(String(args[0])) ?? null) as T | null;
      }
      if (sql.includes("SELECT * FROM appointments WHERE id = ? AND studio_id = ?")) {
        const a = appointments.get(String(args[0]));
        if (!a || a.studio_id !== String(args[1])) return null;
        return { ...a } as T;
      }
      if (sql.includes("SELECT id, client_id, status FROM appointments WHERE id = ? AND studio_id = ?")) {
        const a = appointments.get(String(args[0]));
        if (!a || a.studio_id !== String(args[1])) return null;
        return { id: a.id, client_id: a.client_id, status: a.status } as T;
      }
      if (sql.includes("FROM appointments a") && sql.includes("WHERE a.id = ? AND a.studio_id = ?")) {
        const a = appointments.get(String(args[0]));
        if (!a || a.studio_id !== String(args[1])) return null;
        const c = clients.get(a.client_id);
        const sv = a.service_id ? services.get(a.service_id) : undefined;
        const st = studios.get(a.studio_id);
        return {
          id: a.id,
          client_id: a.client_id,
          price_cents: a.price_cents,
          starts_at: a.starts_at,
          status: a.status,
          service_label: a.service_names_snapshot ?? sv?.name ?? "Trattamento",
          client_name: c?.full_name ?? "Cliente",
          studio_timezone: st?.timezone ?? "Europe/Rome",
        } as T;
      }
      if (sql.includes("SELECT wa_utility_sent FROM usage_ledger")) {
        return { wa_utility_sent: 4 } as T;
      }
      return null;
    },
    async all<T = Record<string, unknown>>() {
      if (sql.includes("FROM appointments a") && sql.includes("WHERE a.status IN ('booked', 'reminder_sent', 'confirmed')")) {
        const nowIso = String(args[0]);
        const studioFilter = args.length > 1 ? String(args[1]) : null;
        const rows = Array.from(appointments.values())
          .filter(
            (a) =>
              ["booked", "reminder_sent", "confirmed"].includes(a.status) &&
              a.ends_at <= nowIso &&
              (!studioFilter || a.studio_id === studioFilter)
          )
          .sort((a, b) => a.ends_at.localeCompare(b.ends_at))
          .map((a) => {
            const c = clients.get(a.client_id);
            const sv = a.service_id ? services.get(a.service_id) : undefined;
            const st = studios.get(a.studio_id);
            const existingFinance = Array.from(financeEntries.values()).find(
              (f) => f.appointment_id === a.id && f.studio_id === a.studio_id
            );
            return {
              id: a.id,
              studio_id: a.studio_id,
              starts_at: a.starts_at,
              ends_at: a.ends_at,
              price_cents: a.price_cents,
              service_label: a.service_names_snapshot ?? sv?.name ?? "Trattamento",
              client_name: c?.full_name ?? "Cliente",
              studio_timezone: st?.timezone ?? "Europe/Rome",
              existing_finance_id: existingFinance?.id ?? null,
            };
          });
        return { results: rows as T[] };
      }
      if (sql.includes("FROM finance_entries") && sql.includes("WHERE studio_id = ?")) {
        const studioId = String(args[0]);
        const periodPrefix = args[1] ? String(args[1]).replace(/%$/, "") : "";
        const rows = Array.from(financeEntries.values())
          .filter(
            (f) => f.studio_id === studioId && (!periodPrefix || f.occurred_on.startsWith(periodPrefix))
          )
          .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
        return { results: rows as T[] };
      }
      if (sql.includes("SELECT status, price_cents, confirmed_at FROM appointments")) {
        const studioId = String(args[0]);
        const prefix = String(args[1]).replace(/%$/, "");
        const rows = Array.from(appointments.values())
          .filter((a) => a.studio_id === studioId && a.starts_at.startsWith(prefix))
          .map((a) => ({
            status: a.status,
            price_cents: a.price_cents,
            confirmed_at: a.confirmed_at,
          }));
        return { results: rows as T[] };
      }
      return { results: [] as T[] };
    },
    async run() {
      if (sql.includes("INSERT INTO sessions")) {
        const id = String(args[0]);
        sessions.set(id, {
          id,
          user_id: String(args[1]),
          studio_id: String(args[2]),
          expires_at: String(args[3]),
        });
        return { meta: { changes: 1 } };
      }
      if (sql.includes("UPDATE appointments") && sql.includes("SET status = 'completed'")) {
        const id = String(args[0]);
        const studioId = String(args[1]);
        const a = appointments.get(id);
        if (
          a &&
          a.studio_id === studioId &&
          ["booked", "reminder_sent", "confirmed"].includes(a.status)
        ) {
          a.status = "completed";
          return { meta: { changes: 1 } };
        }
        return { meta: { changes: 0 } };
      }
      if (sql.includes("UPDATE appointments SET status = ?, confirmed_at = COALESCE(?, confirmed_at)")) {
        const nextStatus = String(args[0]);
        const confirmedAt = args[1] as string | null;
        const id = String(args[2]);
        const studioId = String(args[3]);
        const a = appointments.get(id);
        if (!a || a.studio_id !== studioId) return { meta: { changes: 0 } };
        a.status = nextStatus;
        if (confirmedAt && !a.confirmed_at) a.confirmed_at = confirmedAt;
        return { meta: { changes: 1 } };
      }
      if (sql.includes("UPDATE appointments") && sql.includes("SET service_id = ?")) {
        const a = appointments.get(String(args[args.length - 2]));
        if (!a || a.studio_id !== String(args[args.length - 1])) {
          return { meta: { changes: 0 } };
        }
        a.service_id = (args[0] as string | null) ?? null;
        a.service_ids_json = (args[1] as string | null) ?? null;
        a.service_names_snapshot = (args[2] as string | null) ?? null;
        a.starts_at = String(args[3]);
        a.ends_at = String(args[4]);
        a.price_cents = Number(args[5]);
        a.notes = (args[6] as string | null) ?? null;
        a.status = String(args[7]);
        return { meta: { changes: 1 } };
      }
      if (sql.includes("INSERT INTO finance_entries")) {
        if (sql.includes("SELECT ?, ?, ?, 'income'") && sql.includes("WHERE NOT EXISTS")) {
          const studioId = String(args[1]);
          const apptId = String(args[2]);
          const exists = Array.from(financeEntries.values()).some(
            (f) => f.studio_id === studioId && f.appointment_id === apptId
          );
          if (exists) return { meta: { changes: 0 } };
          const row: FinanceEntryRow = {
            id: String(args[0]),
            studio_id: studioId,
            appointment_id: apptId,
            entry_type: "income",
            amount_cents: Number(args[3]),
            category: "Trattamento",
            occurred_on: String(args[4]),
            note: (args[5] as string | null) ?? null,
          };
          financeEntries.set(row.id, row);
          return { meta: { changes: 1 } };
        }
        if (sql.includes("WHERE NOT EXISTS") && sql.includes("appointment_id")) {
          const studioId = String(args[1]);
          const apptId = String(args[3]);
          const exists = Array.from(financeEntries.values()).some(
            (f) => f.studio_id === studioId && f.appointment_id === apptId
          );
          if (exists) return { meta: { changes: 0 } };
          const row: FinanceEntryRow = {
            id: String(args[0]),
            studio_id: studioId,
            appointment_id: apptId,
            entry_type: "income",
            amount_cents: Number(args[2]),
            category: "Trattamento",
            occurred_on: String(args[4]),
            note: (args[5] as string | null) ?? null,
          };
          financeEntries.set(row.id, row);
          return { meta: { changes: 1 } };
        }
      }
      if (sql.includes("UPDATE finance_entries") && sql.includes("SET entry_type = ?, amount_cents = ?")) {
        const entryType = args[0] as "income" | "expense";
        const amount = Number(args[1]);
        const category = String(args[2]);
        const occurredOn = String(args[3]);
        const note = (args[4] as string | null) ?? null;
        const id = String(args[5]);
        const studioId = String(args[6]);
        let changes = 0;
        const f = financeEntries.get(id);
        if (f && f.studio_id === studioId) {
          f.entry_type = entryType;
          f.amount_cents = amount;
          f.category = category;
          f.occurred_on = occurredOn;
          f.note = note;
          changes = 1;
        }
        return { meta: { changes } };
      }
      if (sql.includes("UPDATE finance_entries") && sql.includes("SET amount_cents = ?, occurred_on = ?")) {
        const amount = Number(args[0]);
        const occurredOn = String(args[1]);
        const apptId = String(args[2]);
        const studioId = String(args[3]);
        let changes = 0;
        for (const f of financeEntries.values()) {
          if (f.appointment_id === apptId && f.studio_id === studioId) {
            f.amount_cents = amount;
            f.occurred_on = occurredOn;
            changes += 1;
          }
        }
        return { meta: { changes } };
      }
      if (sql.includes("DELETE FROM finance_entries WHERE appointment_id = ? AND studio_id = ?")) {
        const apptId = String(args[0]);
        const studioId = String(args[1]);
        let changes = 0;
        for (const [k, f] of financeEntries.entries()) {
          if (f.appointment_id === apptId && f.studio_id === studioId) {
            financeEntries.delete(k);
            changes += 1;
          }
        }
        return { meta: { changes } };
      }
      if (sql.includes("DELETE FROM finance_entries WHERE id = ? AND studio_id = ?")) {
        const id = String(args[0]);
        const studioId = String(args[1]);
        const existing = financeEntries.get(id);
        if (existing && existing.studio_id === studioId) {
          financeEntries.delete(id);
          return { meta: { changes: 1 } };
        }
        return { meta: { changes: 0 } };
      }
      if (sql.includes("DELETE FROM appointments WHERE id = ? AND studio_id = ?")) {
        const id = String(args[0]);
        const studioId = String(args[1]);
        const existing = appointments.get(id);
        if (existing && existing.studio_id === studioId) {
          appointments.delete(id);
          return { meta: { changes: 1 } };
        }
        return { meta: { changes: 0 } };
      }
      if (sql.includes("UPDATE clients SET no_show_count = no_show_count + 1")) {
        const c = clients.get(String(args[0]));
        if (c && c.studio_id === String(args[1])) {
          c.no_show_count += 1;
          return { meta: { changes: 1 } };
        }
        return { meta: { changes: 0 } };
      }
      if (sql.includes("UPDATE clients SET no_show_count = MAX(0, no_show_count - 1)")) {
        const c = clients.get(String(args[0]));
        if (c && c.studio_id === String(args[1])) {
          c.no_show_count = Math.max(0, c.no_show_count - 1);
          return { meta: { changes: 1 } };
        }
        return { meta: { changes: 0 } };
      }
      return { meta: { changes: 1 } };
    },
  });

  const db = {
    prepare(sql: string) {
      return makeStmt(sql);
    },
  } as unknown as D1Database;

  return { db, studios, clients, services, appointments, financeEntries };
}

function makeStudio(id: string, slug: string): StudioRow {
  return {
    id,
    owner_user_id: `user-${id}`,
    name: `Studio ${id}`,
    slug,
    category: "lash",
    assistant_name: "Nina",
    timezone: "Europe/Rome",
    opening_hours_json: JSON.stringify(DEFAULT_OPENING_HOURS),
    booking_rules_json: JSON.stringify(DEFAULT_BOOKING_RULES),
    ig_account_id: null,
    owner_alert_whatsapp: null,
    address_text: null,
    plan_tier: "pilot",
    monthly_wa_reminder_cap: 100,
    created_at: "2026-12-01T09:00:00.000Z",
  };
}

describe("Finance Auto-Reconciliation & KPI", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-20T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("riconcilia automaticamente gli appuntamenti passati, preserva confirmed_count ed è idempotente", async () => {
    const mock = createFinanceMockDb({
      studios: [makeStudio("studio-a", "studio-a"), makeStudio("studio-b", "studio-b")],
      clients: [
        { id: "c-1", studio_id: "studio-a", full_name: "Giulia Rossi", no_show_count: 0 },
        { id: "c-b", studio_id: "studio-b", full_name: "Marta Bianchi", no_show_count: 0 },
      ],
      services: [
        {
          id: "sv-1",
          studio_id: "studio-a",
          name: "Refill Volume",
          price_cents: 6500,
          duration_minutes: 90,
          active: 1,
        },
      ],
      appointments: [
        {
          id: "appt-booked-past",
          studio_id: "studio-a",
          client_id: "c-1",
          service_id: "sv-1",
          service_ids_json: null,
          service_names_snapshot: "Refill Volume",
          starts_at: "2026-12-10T09:00:00.000Z",
          ends_at: "2026-12-10T10:30:00.000Z",
          price_cents: 6500,
          status: "booked",
          notes: null,
          reminder_sent_at: null,
          reminder_wamid: null,
          confirmed_at: null,
        },
        {
          id: "appt-confirmed-past",
          studio_id: "studio-a",
          client_id: "c-1",
          service_id: "sv-1",
          service_ids_json: null,
          service_names_snapshot: "Laminazione",
          starts_at: "2026-12-15T14:00:00.000Z",
          ends_at: "2026-12-15T15:00:00.000Z",
          price_cents: 5000,
          status: "confirmed",
          notes: null,
          reminder_sent_at: "2026-12-14T14:00:00.000Z",
          reminder_wamid: "wamid-1",
          confirmed_at: "2026-12-14T14:15:00.000Z",
        },
        {
          id: "appt-reminder-past",
          studio_id: "studio-a",
          client_id: "c-1",
          service_id: "sv-1",
          service_ids_json: null,
          service_names_snapshot: "One to One",
          starts_at: "2026-12-18T10:00:00.000Z",
          ends_at: "2026-12-18T11:30:00.000Z",
          price_cents: 7000,
          status: "reminder_sent",
          notes: null,
          reminder_sent_at: "2026-12-17T10:00:00.000Z",
          reminder_wamid: "wamid-2",
          confirmed_at: null,
        },
        {
          id: "appt-future",
          studio_id: "studio-a",
          client_id: "c-1",
          service_id: "sv-1",
          service_ids_json: null,
          service_names_snapshot: "Refill Futuro",
          starts_at: "2026-12-25T10:00:00.000Z",
          ends_at: "2026-12-25T11:30:00.000Z",
          price_cents: 6500,
          status: "confirmed",
          notes: null,
          reminder_sent_at: null,
          reminder_wamid: null,
          confirmed_at: "2026-12-19T10:00:00.000Z",
        },
        {
          id: "appt-cancelled",
          studio_id: "studio-a",
          client_id: "c-1",
          service_id: "sv-1",
          service_ids_json: null,
          service_names_snapshot: "Disdetto",
          starts_at: "2026-12-12T10:00:00.000Z",
          ends_at: "2026-12-12T11:00:00.000Z",
          price_cents: 6000,
          status: "cancelled_early",
          notes: null,
          reminder_sent_at: null,
          reminder_wamid: null,
          confirmed_at: null,
        },
        {
          id: "appt-other-studio-past",
          studio_id: "studio-b",
          client_id: "c-b",
          service_id: null,
          service_ids_json: null,
          service_names_snapshot: "Altro Studio",
          starts_at: "2026-12-11T10:00:00.000Z",
          ends_at: "2026-12-11T11:00:00.000Z",
          price_cents: 9900,
          status: "booked",
          notes: null,
          reminder_sent_at: null,
          reminder_wamid: null,
          confirmed_at: null,
        },
      ],
    });

    const env = { DB: mock.db } as AppBindings;
    const { token: tokenA } = await createSession(mock.db, "user-studio-a", "studio-a");

    const res1 = await app.request(
      "http://localhost/api/finance?period=2026-12",
      { headers: { Cookie: `ab_session=${tokenA}` } },
      env
    );
    expect(res1.status).toBe(200);
    const body1 = (await res1.json()) as {
      entries: FinanceEntryRow[];
      metrics: Record<string, number>;
    };

    // 3 appuntamenti passati di studio-a auto-completati e contabilizzati; studio-b intatto
    expect(body1.entries).toHaveLength(3);
    expect(body1.metrics.income_cents).toBe(18500);
    expect(body1.metrics.completed_count).toBe(3);
    expect(body1.metrics.confirmed_count).toBe(2); // 1 passato con confirmed_at + 1 futuro confirmed
    expect(mock.appointments.get("appt-future")?.status).toBe("confirmed");
    expect(mock.appointments.get("appt-other-studio-past")?.status).toBe("booked");

    // Idempotenza: una seconda chiamata non duplica le entrate
    const res2 = await app.request(
      "http://localhost/api/finance?period=2026-12",
      { headers: { Cookie: `ab_session=${tokenA}` } },
      env
    );
    expect(res2.status).toBe(200);
    const body2 = (await res2.json()) as { entries: FinanceEntryRow[] };
    expect(body2.entries).toHaveLength(3);

    // Se l'operatrice elimina una voce automatica, non viene rigenerata
    const entryToDelete = body2.entries[0].id;
    await app.request(
      `http://localhost/api/finance/${entryToDelete}`,
      { method: "DELETE", headers: { Cookie: `ab_session=${tokenA}` } },
      env
    );
    await reconcileCompletedAppointments(mock.db, { studioId: "studio-a" });
    expect(mock.financeEntries.size).toBe(2);
  });

  it("sincronizza finance_entries e no_show_count su cambio stato, modifica ed eliminazione appuntamento", async () => {
    const mock = createFinanceMockDb({
      studios: [makeStudio("studio-a", "studio-a")],
      clients: [
        { id: "c-1", studio_id: "studio-a", full_name: "Giulia Rossi", no_show_count: 0 },
      ],
      services: [
        {
          id: "sv-1",
          studio_id: "studio-a",
          name: "Refill",
          price_cents: 6000,
          duration_minutes: 60,
          active: 1,
        },
      ],
      appointments: [
        {
          id: "appt-1",
          studio_id: "studio-a",
          client_id: "c-1",
          service_id: "sv-1",
          service_ids_json: null,
          service_names_snapshot: "Refill",
          starts_at: "2026-12-10T09:00:00.000Z",
          ends_at: "2026-12-10T10:00:00.000Z",
          price_cents: 6000,
          status: "completed",
          notes: null,
          reminder_sent_at: null,
          reminder_wamid: null,
          confirmed_at: null,
        },
      ],
      financeEntries: [
        {
          id: "fe-1",
          studio_id: "studio-a",
          appointment_id: "appt-1",
          entry_type: "income",
          amount_cents: 6000,
          category: "Trattamento",
          occurred_on: "2026-12-10",
          note: "Giulia Rossi · Refill",
        },
      ],
    });

    const env = { DB: mock.db } as AppBindings;
    const { token } = await createSession(mock.db, "user-studio-a", "studio-a");

    // 1. Modifica prezzo su appuntamento completato -> aggiorna finance_entries
    const putRes = await app.request(
      "http://localhost/api/appointments/appt-1",
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: `ab_session=${token}`,
        },
        body: JSON.stringify({ price_cents: 7500 }),
      },
      env
    );
    expect(putRes.status).toBe(200);
    expect(mock.financeEntries.get("fe-1")?.amount_cents).toBe(7500);

    // 2. Passaggio a no_show -> rimuove entrata e incrementa no_show_count
    const noShowRes = await app.request(
      "http://localhost/api/appointments/appt-1/status",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `ab_session=${token}`,
        },
        body: JSON.stringify({ status: "no_show" }),
      },
      env
    );
    expect(noShowRes.status).toBe(200);
    expect(mock.financeEntries.size).toBe(0);
    expect(mock.clients.get("c-1")?.no_show_count).toBe(1);

    // 3. Correzione da no_show a completed -> decrementa no_show_count e ricrea entrata
    const restoreRes = await app.request(
      "http://localhost/api/appointments/appt-1/status",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `ab_session=${token}`,
        },
        body: JSON.stringify({ status: "completed" }),
      },
      env
    );
    expect(restoreRes.status).toBe(200);
    expect(mock.clients.get("c-1")?.no_show_count).toBe(0);
    expect(mock.financeEntries.size).toBe(1);

    // 4. Eliminazione appuntamento -> elimina anche la riga collegata in finance_entries
    const delRes = await app.request(
      "http://localhost/api/appointments/appt-1",
      {
        method: "DELETE",
        headers: { Cookie: `ab_session=${token}` },
      },
      env
    );
    expect(delRes.status).toBe(200);
    expect(mock.financeEntries.size).toBe(0);
  });

  it("rimuove l'entrata collegata quando si annulla completed tornando a confirmed", async () => {
    const mock = createFinanceMockDb({
      studios: [
        {
          id: "studio-1",
          owner_user_id: "user-1",
          name: "Lash Studio",
          slug: "lash-studio",
          category: "lash",
          assistant_name: "Nina",
          timezone: "Europe/Rome",
          opening_hours_json: JSON.stringify(DEFAULT_OPENING_HOURS),
          booking_rules_json: JSON.stringify(DEFAULT_BOOKING_RULES),
          ig_account_id: null,
          owner_alert_whatsapp: null,
          address_text: null,
          plan_tier: "pilot",
          monthly_wa_reminder_cap: 100,
          created_at: new Date().toISOString(),
        },
      ],
      clients: [
        { id: "c-1", studio_id: "studio-1", full_name: "Giulia", no_show_count: 0 },
      ],
      appointments: [
        {
          id: "appt-undo",
          studio_id: "studio-1",
          client_id: "c-1",
          service_id: null,
          service_ids_json: null,
          service_names_snapshot: "Laminazione",
          starts_at: "2026-07-10T09:00:00.000Z",
          ends_at: "2026-07-10T10:00:00.000Z",
          price_cents: 5000,
          status: "completed",
          notes: null,
          reminder_sent_at: null,
          reminder_wamid: null,
          confirmed_at: "2026-07-09T09:00:00.000Z",
        },
      ],
      financeEntries: [
        {
          id: "fe-undo",
          studio_id: "studio-1",
          appointment_id: "appt-undo",
          entry_type: "income",
          amount_cents: 5000,
          category: "Trattamento",
          occurred_on: "2026-07-10",
          note: "Giulia · Laminazione (automatico da agenda)",
        },
      ],
    });

    const env = { DB: mock.db } as unknown as AppBindings;
    const { token } = await createSession(mock.db, "user-1", "studio-1");

    const undoRes = await app.request(
      "http://localhost/api/appointments/appt-undo/status",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `ab_session=${token}`,
        },
        body: JSON.stringify({ status: "confirmed" }),
      },
      env
    );
    expect(undoRes.status).toBe(200);
    expect(mock.financeEntries.size).toBe(0);
  });

  it("PUT /api/finance/:id aggiorna un movimento rispettando lo scope studio_id", async () => {
    const mock = createFinanceMockDb({
      studios: [
        {
          id: "studio-1",
          owner_user_id: "user-1",
          name: "Lash Studio",
          slug: "lash-studio",
          category: "lash",
          assistant_name: "Nina",
          timezone: "Europe/Rome",
          opening_hours_json: JSON.stringify(DEFAULT_OPENING_HOURS),
          booking_rules_json: JSON.stringify(DEFAULT_BOOKING_RULES),
          ig_account_id: null,
          owner_alert_whatsapp: null,
          address_text: null,
          plan_tier: "pilot",
          monthly_wa_reminder_cap: 100,
          created_at: new Date().toISOString(),
        },
      ],
      financeEntries: [
        {
          id: "fe-edit-1",
          studio_id: "studio-1",
          appointment_id: null,
          entry_type: "expense",
          amount_cents: 3500,
          category: "Materiali / Colle",
          occurred_on: "2026-07-10",
          note: "Colla",
        },
      ],
    });

    const env = { DB: mock.db } as unknown as AppBindings;
    const { token } = await createSession(mock.db, "user-1", "studio-1");

    const updateRes = await app.request(
      "http://localhost/api/finance/fe-edit-1",
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: `ab_session=${token}`,
        },
        body: JSON.stringify({
          entry_type: "expense",
          amount_cents: 4200,
          category: "Affitto",
          occurred_on: "2026-07-11",
          note: "Aggiornato",
        }),
      },
      env
    );
    expect(updateRes.status).toBe(200);
    expect(mock.financeEntries.get("fe-edit-1")?.amount_cents).toBe(4200);
    expect(mock.financeEntries.get("fe-edit-1")?.category).toBe("Affitto");

    const { token: otherToken } = await createSession(mock.db, "user-2", "studio-2");
    const forbiddenRes = await app.request(
      "http://localhost/api/finance/fe-edit-1",
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: `ab_session=${otherToken}`,
        },
        body: JSON.stringify({
          entry_type: "expense",
          amount_cents: 1000,
          category: "Test",
          occurred_on: "2026-07-11",
        }),
      },
      env
    );
    expect(forbiddenRes.status).toBe(404);
  });
});
