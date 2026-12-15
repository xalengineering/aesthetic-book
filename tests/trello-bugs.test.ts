import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { generateContentMock } = vi.hoisted(() => ({
  generateContentMock: vi.fn(),
}));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = {
      generateContent: generateContentMock,
    };
  },
  ThinkingLevel: { MINIMAL: "MINIMAL" },
  createPartFromFunctionResponse: (
    id: string,
    name: string,
    response: Record<string, unknown>
  ) => ({
    functionResponse: { id, name, response },
  }),
}));

import { app } from "../src/server/index";
import { createSession } from "../src/server/auth";
import { handleIncomingStudioMessage } from "../src/server/ai/agent";
import {
  isValidPhoneE164,
  normalizePhoneE164,
  splitPhoneE164,
} from "../src/shared/phone";
import { computeServicesBundle, formatDurationLabel } from "../src/shared/services";
import {
  DEFAULT_BOOKING_RULES,
  DEFAULT_OPENING_HOURS,
  type Studio,
} from "../src/shared/types";
import type { AppBindings } from "../src/server/env";

interface MockClient {
  id: string;
  studio_id: string;
  full_name: string;
  phone_e164: string | null;
  ig_scoped_user_id: string | null;
  ig_username: string | null;
  notes: string | null;
  allergies: string | null;
  technical_profile_json: string;
  gdpr_health_consent_at: string | null;
  photo_consent_at: string | null;
  wa_reminder_consent_at: string | null;
  wa_reminder_opt_out: number;
  processing_restricted: number;
  retention_expires_at: string | null;
  no_show_count: number;
  booking_blocked: number;
  created_at: string;
}

interface MockService {
  id: string;
  studio_id: string;
  name: string;
  description: string | null;
  price_cents: number;
  duration_minutes: number;
  addon_duration_minutes: number | null;
  is_refill: number;
  refill_weeks_recommended: number | null;
  active: number;
  sort_order: number;
}

interface MockAppointment {
  id: string;
  studio_id: string;
  client_id: string;
  service_id: string | null;
  service_ids_json: string | null;
  service_names_snapshot: string | null;
  starts_at: string;
  ends_at: string;
  price_cents: number;
  source: string;
  status: string;
  reminder_sent_at: string | null;
  reminder_wamid: string | null;
  confirmed_at: string | null;
  manage_token: string;
  notes: string | null;
  created_at: string;
}

function createTrelloBugsMockDb() {
  const studios = new Map<string, Record<string, unknown>>([
    [
      "studio-1",
      {
        id: "studio-1",
        owner_user_id: "user-1",
        name: "Studio Sassuolo",
        slug: "studio-sassuolo",
        category: "lash",
        assistant_name: "Nina",
        timezone: "Europe/Rome",
        opening_hours_json: JSON.stringify({
          "1": [["09:00", "19:00"]],
          "2": [["09:00", "19:00"]],
          "3": [["09:00", "19:00"]],
          "4": [["09:00", "19:00"]],
          "5": [["09:00", "19:00"]],
          "6": [],
          "0": [],
        }),
        booking_rules_json: JSON.stringify({
          ...DEFAULT_BOOKING_RULES,
          min_advance_hours: 1,
          max_advance_days: 60,
          pause_minutes: 15,
          close_italian_holidays: false,
        }),
        owner_alert_whatsapp: "+393330001111",
        ig_account_id: null,
        address: "Via Emilia 1, Sassuolo",
        address_notes: null,
        plan_tier: "pilot",
        monthly_wa_reminder_cap: 100,
        created_at: "2026-12-01T10:00:00.000Z",
      },
    ],
    [
      "studio-2",
      {
        id: "studio-2",
        owner_user_id: "user-2",
        name: "Altro Studio",
        slug: "altro-studio",
        category: "lash",
        assistant_name: "Chiara",
        timezone: "Europe/Rome",
        opening_hours_json: JSON.stringify(DEFAULT_OPENING_HOURS),
        booking_rules_json: JSON.stringify(DEFAULT_BOOKING_RULES),
        owner_alert_whatsapp: null,
        ig_account_id: null,
        address: null,
        address_notes: null,
        plan_tier: "pilot",
        monthly_wa_reminder_cap: 100,
        created_at: "2026-12-01T10:00:00.000Z",
      },
    ],
  ]);

  const sessions = new Map<string, { id: string; user_id: string; studio_id: string; expires_at: string }>();
  const clients: MockClient[] = [];
  const services: MockService[] = [
    {
      id: "srv-ext",
      studio_id: "studio-1",
      name: "Extension Ciglia",
      description: "Primo impianto",
      price_cents: 6000,
      duration_minutes: 120,
      addon_duration_minutes: null,
      is_refill: 0,
      refill_weeks_recommended: 3,
      active: 1,
      sort_order: 1,
    },
    {
      id: "srv-lam",
      studio_id: "studio-1",
      name: "Laminazione Ciglia",
      description: "Curvatura naturale",
      price_cents: 4500,
      duration_minutes: 60,
      addon_duration_minutes: 30,
      is_refill: 0,
      refill_weeks_recommended: 6,
      active: 1,
      sort_order: 2,
    },
  ];
  const appointments: MockAppointment[] = [];
  const conversations: Array<Record<string, unknown>> = [];
  const messages: Array<Record<string, unknown>> = [];
  const rateLimits = new Map<string, { count: number; window_reset_at: number }>();

  const db = {
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          return {
            async first<T = Record<string, unknown>>() {
              if (sql.includes("FROM sessions") && sql.includes("WHERE id = ?")) {
                const s = sessions.get(String(args[0]));
                return (s ?? null) as T | null;
              }
              if (sql.includes("FROM studios WHERE id = ?")) {
                return (studios.get(String(args[0])) ?? null) as T | null;
              }
              if (sql.includes("FROM studios WHERE slug = ?")) {
                for (const st of studios.values()) {
                  if (st.slug === args[0]) return st as T;
                }
                return null;
              }
              if (sql.includes("FROM services WHERE id = ? AND studio_id = ?")) {
                const svc = services.find((s) => s.id === args[0] && s.studio_id === args[1]);
                return (svc ?? null) as T | null;
              }
              if (sql.includes("FROM clients WHERE studio_id = ? AND phone_e164 = ? AND id != ?")) {
                const c = clients.find(
                  (x) => x.studio_id === args[0] && x.phone_e164 === args[1] && x.id !== args[2]
                );
                return (c ?? null) as T | null;
              }
              if (sql.includes("FROM clients WHERE studio_id = ? AND phone_e164 = ?")) {
                const c = clients.find((x) => x.studio_id === args[0] && x.phone_e164 === args[1]);
                return (c ?? null) as T | null;
              }
              if (sql.includes("FROM clients WHERE id = ? AND studio_id = ?")) {
                const c = clients.find((x) => x.id === args[0] && x.studio_id === args[1]);
                return (c ?? null) as T | null;
              }
              if (sql.includes("FROM appointments WHERE id = ? AND studio_id = ?")) {
                const a = appointments.find((x) => x.id === args[0] && x.studio_id === args[1]);
                return (a ?? null) as T | null;
              }
              if (sql.includes("FROM appointments a") && sql.includes("WHERE a.manage_token = ?")) {
                const a = appointments.find((x) => x.manage_token === args[0]);
                if (!a) return null;
                const cl = clients.find((c) => c.id === a.client_id);
                const st = studios.get(a.studio_id);
                const sv = services.find((s) => s.id === a.service_id);
                return {
                  id: a.id,
                  service_id: a.service_id,
                  service_ids_json: a.service_ids_json,
                  service_names_snapshot: a.service_names_snapshot,
                  starts_at: a.starts_at,
                  ends_at: a.ends_at,
                  status: a.status,
                  client_name: cl?.full_name ?? "Cliente",
                  wa_reminder_opt_out: cl?.wa_reminder_opt_out ?? 0,
                  studio_name: st?.name ?? "Studio",
                  studio_slug: st?.slug ?? "studio",
                  booking_rules_json: st?.booking_rules_json ?? "{}",
                  studio_address: st?.address ?? null,
                  studio_address_notes: st?.address_notes ?? null,
                  service_name: a.service_names_snapshot || sv?.name || "Trattamento",
                } as T;
              }
              if (sql.includes("FROM conversations") && sql.includes("external_user_id = ?")) {
                const conv = conversations.find(
                  (c) =>
                    c.studio_id === args[0] &&
                    c.channel === args[1] &&
                    c.external_user_id === args[2]
                );
                return (conv ?? null) as T | null;
              }
              if (sql.includes("COUNT(*)") && sql.includes("FROM messages")) {
                const cnt = messages.filter(
                  (m) => m.conversation_id === args[0] && m.sender === "ai"
                ).length;
                return { cnt } as T;
              }
              if (sql.includes("INSERT INTO rate_limits") && sql.includes("RETURNING count")) {
                const key = String(args[0]);
                const resetAt = Number(args[1]);
                const nowSec = Number(args[2]);
                const prev = rateLimits.get(key);
                const nextCount = !prev || prev.window_reset_at <= nowSec ? 1 : prev.count + 1;
                const nextReset = !prev || prev.window_reset_at <= nowSec ? resetAt : prev.window_reset_at;
                rateLimits.set(key, { count: nextCount, window_reset_at: nextReset });
                return { count: nextCount } as T;
              }
              return null;
            },
            async all<T = Record<string, unknown>>() {
              if (sql.includes("FROM services WHERE studio_id = ?")) {
                return {
                  results: services.filter(
                    (s) => s.studio_id === args[0] && (!sql.includes("active = 1") || s.active === 1)
                  ) as T[],
                };
              }
              if (sql.includes("FROM clients c")) {
                return {
                  results: clients
                    .filter((c) => c.studio_id === args[0])
                    .map((c) => ({ ...c, last_appointment_at: null })) as T[],
                };
              }
              if (sql.includes("FROM appointments a") && sql.includes("WHERE a.studio_id = ?")) {
                const studioId = String(args[0]);
                const fromIso = args[1] ? String(args[1]) : null;
                const toIso = args[2] ? String(args[2]) : null;
                const rows = appointments
                  .filter(
                    (a) =>
                      a.studio_id === studioId &&
                      (!fromIso || a.starts_at >= fromIso) &&
                      (!toIso || a.starts_at <= toIso)
                  )
                  .map((a) => {
                    const cl = clients.find((c) => c.id === a.client_id);
                    const sv = services.find((s) => s.id === a.service_id);
                    return {
                      ...a,
                      client_name: cl?.full_name ?? "Cliente",
                      client_phone: cl?.phone_e164 ?? null,
                      resolved_service_name: a.service_names_snapshot || sv?.name || null,
                      service_name: sv?.name || null,
                    };
                  });
                return { results: rows as T[] };
              }
              if (sql.includes("FROM appointments") && sql.includes("WHERE studio_id = ?")) {
                const studioId = String(args[0]);
                return {
                  results: appointments.filter((a) => a.studio_id === studioId) as T[],
                };
              }
              if (sql.includes("FROM messages")) {
                return {
                  results: messages.filter((m) => m.conversation_id === args[0]) as T[],
                };
              }
              return { results: [] as T[] };
            },
            async run() {
              if (sql.includes("INSERT INTO sessions")) {
                sessions.set(String(args[0]), {
                  id: String(args[0]),
                  user_id: String(args[1]),
                  studio_id: String(args[2]),
                  expires_at: String(args[3]),
                });
                return { meta: { changes: 1 } };
              }
              if (sql.includes("INSERT INTO clients")) {
                const hasOptOut = sql.includes("wa_reminder_opt_out");
                const isQuick = !sql.includes("technical_profile_json") && !hasOptOut;
                clients.push({
                  id: String(args[0]),
                  studio_id: String(args[1]),
                  full_name: String(args[2]),
                  phone_e164: (args[3] as string) || null,
                  ig_scoped_user_id: hasOptOut && args.length === 7 ? (args[4] as string) || null : null,
                  ig_username: isQuick || hasOptOut ? null : (args[4] as string) || null,
                  notes: null,
                  allergies: null,
                  technical_profile_json: "{}",
                  gdpr_health_consent_at: null,
                  photo_consent_at: null,
                  wa_reminder_consent_at: null,
                  wa_reminder_opt_out: 0,
                  processing_restricted: 0,
                  retention_expires_at: null,
                  no_show_count: 0,
                  booking_blocked: 0,
                  created_at: new Date().toISOString(),
                });
                return { meta: { changes: 1 } };
              }
              if (sql.includes("UPDATE clients") && sql.includes("SET full_name = ?")) {
                const id = String(args[14]);
                const studioId = String(args[15]);
                const c = clients.find((x) => x.id === id && x.studio_id === studioId);
                if (c) {
                  c.full_name = String(args[0]);
                  c.phone_e164 = (args[1] as string) || null;
                  c.ig_username = (args[2] as string) || null;
                  c.notes = (args[3] as string) || null;
                  c.allergies = (args[4] as string) || null;
                  c.technical_profile_json = String(args[5]);
                }
                return { meta: { changes: c ? 1 : 0 } };
              }
              if (sql.includes("INSERT INTO appointments") && sql.includes("WHERE NOT EXISTS")) {
                const studioId = String(args[1]);
                const startsAt = String(args[6]);
                const endsAt = String(args[7]);
                const conflict = appointments.some(
                  (a) =>
                    a.studio_id === studioId &&
                    !["cancelled_early", "no_show", "rescheduled"].includes(a.status) &&
                    a.starts_at < endsAt &&
                    a.ends_at > startsAt
                );
                if (conflict) return { meta: { changes: 0 } };
                appointments.push({
                  id: String(args[0]),
                  studio_id: studioId,
                  client_id: String(args[2]),
                  service_id: (args[3] as string) || null,
                  service_ids_json: (args[4] as string) || null,
                  service_names_snapshot: (args[5] as string) || null,
                  starts_at: startsAt,
                  ends_at: endsAt,
                  price_cents: Number(args[8]),
                  source: "web_link",
                  status: "booked",
                  reminder_sent_at: null,
                  reminder_wamid: null,
                  confirmed_at: null,
                  manage_token: String(args[9]),
                  notes: (args[10] as string) || null,
                  created_at: new Date().toISOString(),
                });
                return { meta: { changes: 1 } };
              }
              if (sql.includes("INSERT INTO appointments")) {
                appointments.push({
                  id: String(args[0]),
                  studio_id: String(args[1]),
                  client_id: String(args[2]),
                  service_id: (args[3] as string) || null,
                  service_ids_json: (args[4] as string) || null,
                  service_names_snapshot: (args[5] as string) || null,
                  starts_at: String(args[6]),
                  ends_at: String(args[7]),
                  price_cents: Number(args[8]),
                  source: "manual",
                  status: "booked",
                  reminder_sent_at: null,
                  reminder_wamid: null,
                  confirmed_at: null,
                  manage_token: String(args[9]),
                  notes: (args[10] as string) || null,
                  created_at: new Date().toISOString(),
                });
                return { meta: { changes: 1 } };
              }
              if (sql.includes("UPDATE appointments") && sql.includes("SET service_id = ?")) {
                const hasReminderParam = sql.includes("reminder_sent_at = ?");
                const id = String(args[hasReminderParam ? 9 : 8]);
                const studioId = String(args[hasReminderParam ? 10 : 9]);
                const a = appointments.find((x) => x.id === id && x.studio_id === studioId);
                if (a) {
                  a.service_id = (args[0] as string) || null;
                  a.service_ids_json = (args[1] as string) || null;
                  a.service_names_snapshot = (args[2] as string) || null;
                  a.starts_at = String(args[3]);
                  a.ends_at = String(args[4]);
                  a.price_cents = Number(args[5]);
                  a.notes = (args[6] as string) || null;
                  a.status = String(args[7]);
                  if (hasReminderParam) {
                    a.reminder_sent_at = (args[8] as string) || null;
                  } else {
                    a.reminder_sent_at = null;
                    a.reminder_wamid = null;
                  }
                }
                return { meta: { changes: a ? 1 : 0 } };
              }
              if (sql.includes("DELETE FROM appointments WHERE id = ? AND studio_id = ?")) {
                const idx = appointments.findIndex(
                  (a) => a.id === args[0] && a.studio_id === args[1]
                );
                if (idx >= 0) {
                  appointments.splice(idx, 1);
                  return { meta: { changes: 1 } };
                }
                return { meta: { changes: 0 } };
              }
              if (sql.includes("UPDATE services")) {
                const id = String(args[8]);
                const studioId = String(args[9]);
                const s = services.find((x) => x.id === id && x.studio_id === studioId);
                if (s) {
                  s.name = String(args[0]);
                  s.description = (args[1] as string) || null;
                  s.price_cents = Number(args[2]);
                  s.duration_minutes = Number(args[3]);
                  s.addon_duration_minutes = args[4] != null ? Number(args[4]) : null;
                  s.is_refill = Number(args[5]);
                }
                return { meta: { changes: s ? 1 : 0 } };
              }
              if (sql.includes("INSERT INTO conversations")) {
                conversations.push({
                  id: String(args[0]),
                  studio_id: String(args[1]),
                  client_id: null,
                  channel: String(args[2]),
                  external_user_id: String(args[3]),
                  ai_paused: 0,
                  last_user_message_at: String(args[4]),
                });
                return { meta: { changes: 1 } };
              }
              if (sql.includes("INSERT INTO messages")) {
                messages.push({
                  id: String(args[0]),
                  conversation_id: String(args[1]),
                  sender: String(args[2]),
                  body: String(args[3]),
                });
                return { meta: { changes: 1 } };
              }
              return { meta: { changes: 1 } };
            },
          };
        },
      };
    },
  } as unknown as D1Database;

  return { db, clients, services, appointments };
}

describe("Trello Bugs Regression Suite", () => {
  beforeEach(() => {
    generateContentMock.mockReset();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("Bug 3: normalizza E.164 con prefisso Paese (+39 default per mobili e fissi) e valida/scompone correttamente", () => {
    expect(normalizePhoneE164("333 123 4567")).toBe("+393331234567");
    expect(normalizePhoneE164("0536 801234")).toBe("+390536801234");
    expect(normalizePhoneE164("0039 3331234567")).toBe("+393331234567");
    expect(normalizePhoneE164("393331234567")).toBe("+393331234567");
    expect(normalizePhoneE164("+41 79 123 45 67")).toBe("+41791234567");
    expect(normalizePhoneE164("791234567", "+41")).toBe("+41791234567");
    expect(normalizePhoneE164("   ")).toBeNull();

    expect(isValidPhoneE164("+393331234567")).toBe(true);
    expect(isValidPhoneE164("+390536801234")).toBe(true);
    expect(isValidPhoneE164("+39123")).toBe(false);

    expect(splitPhoneE164("+41791234567")).toEqual({
      countryCode: "+41",
      nationalNumber: "791234567",
    });
    expect(splitPhoneE164("+393331234567")).toEqual({
      countryCode: "+39",
      nationalNumber: "3331234567",
    });
  });

  it("Bug 4: calcola durata e prezzo multi-trattamento usando addon_duration_minutes (Extension 120 + Laminazione 60/30 = 150 min)", () => {
    const ext = {
      id: "srv-ext",
      name: "Extension Ciglia",
      duration_minutes: 120,
      addon_duration_minutes: null,
      price_cents: 6000,
    };
    const lam = {
      id: "srv-lam",
      name: "Laminazione Ciglia",
      duration_minutes: 60,
      addon_duration_minutes: 30,
      price_cents: 4500,
    };

    const single = computeServicesBundle([lam]);
    expect(single.totalDurationMinutes).toBe(60);
    expect(single.totalPriceCents).toBe(4500);

    const combo = computeServicesBundle([ext, lam]);
    expect(combo.primaryServiceId).toBe("srv-ext");
    expect(combo.serviceIds).toEqual(["srv-ext", "srv-lam"]);
    expect(combo.totalDurationMinutes).toBe(150);
    expect(combo.totalPriceCents).toBe(10500);
    expect(combo.displayName).toBe("Extension Ciglia + Laminazione Ciglia");
    expect(formatDurationLabel(150)).toBe("2h 30");

    // Fallback to full duration when addon_duration_minutes is not set
    const noAddon = computeServicesBundle([
      ext,
      { ...lam, addon_duration_minutes: null },
    ]);
    expect(noAddon.totalDurationMinutes).toBe(180);
  });

  it("Bug 2 & 3: permette modifica anagrafica cliente, blocca numeri invalidi (400) e duplicati (409 con nome cliente)", async () => {
    const { db } = createTrelloBugsMockDb();
    const env = { DB: db } as AppBindings;
    const session = await createSession(db, "user-1", "studio-1");
    const cookie = `ab_session=${session.token}`;
    const headers = {
      "Content-Type": "application/json",
      Cookie: cookie,
      Origin: "http://localhost",
    };

    // Create client 1 without phone
    const c1Res = await app.request(
      "/api/clients",
      {
        method: "POST",
        headers,
        body: JSON.stringify({ full_name: "Giulia Rossi" }),
      },
      env
    );
    expect(c1Res.status).toBe(201);
    const { client: c1 } = (await c1Res.json()) as { client: { id: string } };

    // Add phone + update IG and name on existing client without deleting
    const upd1 = await app.request(
      `/api/clients/${c1.id}`,
      {
        method: "PUT",
        headers,
        body: JSON.stringify({
          full_name: "Giulia Rossi Bianchi",
          phone_e164: "333 1112233",
          ig_username: "@giulia.rb",
        }),
      },
      env
    );
    expect(upd1.status).toBe(200);
    const upd1Body = (await upd1.json()) as {
      client: { full_name: string; phone_e164: string; ig_username: string };
    };
    expect(upd1Body.client.full_name).toBe("Giulia Rossi Bianchi");
    expect(upd1Body.client.phone_e164).toBe("+393331112233");
    expect(upd1Body.client.ig_username).toBe("giulia.rb");

    // Invalid phone -> 400
    const badPhone = await app.request(
      "/api/clients",
      {
        method: "POST",
        headers,
        body: JSON.stringify({ full_name: "Marta", phone_e164: "123" }),
      },
      env
    );
    expect(badPhone.status).toBe(400);

    // Duplicate phone -> 409 naming Giulia Rossi Bianchi
    const dupRes = await app.request(
      "/api/clients",
      {
        method: "POST",
        headers,
        body: JSON.stringify({ full_name: "Anna Verdi", phone_e164: "+39 333 111 2233" }),
      },
      env
    );
    expect(dupRes.status).toBe(409);
    const dupBody = (await dupRes.json()) as { error: string };
    expect(dupBody.error).toContain("Giulia Rossi Bianchi");
  });

  it("Bug 1: sposta appuntamento resettando reminder_sent_at ed elimina appuntamento con isolamento tenant", async () => {
    const { db, appointments } = createTrelloBugsMockDb();
    const env = { DB: db } as AppBindings;
    const s1 = await createSession(db, "user-1", "studio-1");
    const s2 = await createSession(db, "user-2", "studio-2");
    const h1 = {
      "Content-Type": "application/json",
      Cookie: `ab_session=${s1.token}`,
      Origin: "http://localhost",
    };
    const h2 = {
      "Content-Type": "application/json",
      Cookie: `ab_session=${s2.token}`,
      Origin: "http://localhost",
    };

    const createRes = await app.request(
      "/api/appointments",
      {
        method: "POST",
        headers: h1,
        body: JSON.stringify({
          client_name: "Chiara Test",
          client_phone: "3334445566",
          service_ids: ["srv-ext", "srv-lam"],
          starts_at: "2026-12-20T09:00:00.000Z",
        }),
      },
      env
    );
    expect(createRes.status).toBe(201);
    const { id: apptId } = (await createRes.json()) as { id: string };
    expect(appointments[0].service_names_snapshot).toBe("Extension Ciglia + Laminazione Ciglia");
    expect(appointments[0].price_cents).toBe(10500);
    // 150 minutes duration
    expect(
      (Date.parse(appointments[0].ends_at) - Date.parse(appointments[0].starts_at)) / 60_000
    ).toBe(150);

    // Simulate reminder already sent
    appointments[0].status = "reminder_sent";
    appointments[0].reminder_sent_at = "2026-12-19T08:00:00.000Z";

    // Move appointment to new time
    const moveRes = await app.request(
      `/api/appointments/${apptId}`,
      {
        method: "PUT",
        headers: h1,
        body: JSON.stringify({
          starts_at: "2026-12-21T10:00:00.000Z",
          ends_at: "2026-12-21T12:30:00.000Z",
          service_ids: ["srv-ext", "srv-lam"],
          price_cents: 10500,
          notes: "Spostato su richiesta cliente",
        }),
      },
      env
    );
    expect(moveRes.status).toBe(200);
    expect(appointments[0].status).toBe("booked");
    expect(appointments[0].reminder_sent_at).toBeNull();
    expect(appointments[0].starts_at).toBe("2026-12-21T10:00:00.000Z");

    // Cross-tenant delete blocked with 404
    const crossDel = await app.request(
      `/api/appointments/${apptId}`,
      { method: "DELETE", headers: h2 },
      env
    );
    expect(crossDel.status).toBe(404);
    expect(appointments.length).toBe(1);

    // Owner delete succeeds
    const ownerDel = await app.request(
      `/api/appointments/${apptId}`,
      { method: "DELETE", headers: h1 },
      env
    );
    expect(ownerDel.status).toBe(200);
    expect(appointments.length).toBe(0);
  });

  it("Bug 4 (Booking pubblico & Manage): filtra slot su 150 min e salva trattamenti multipli", async () => {
    const { db, appointments } = createTrelloBugsMockDb();
    const env = { DB: db } as AppBindings;

    // 2026-12-21 is Monday (09:00 - 19:00 Europe/Rome)
    const slotsRes = await app.request(
      "/api/public/studio/studio-sassuolo/slots?date=2026-12-21&serviceIds=srv-ext,srv-lam",
      {},
      env
    );
    expect(slotsRes.status).toBe(200);
    const slotsBody = (await slotsRes.json()) as {
      slots: Array<{ starts_at: string; ends_at: string; label_local: string }>;
    };
    const labels = slotsBody.slots.map((s) => s.label_local);
    // Closing is 19:00, duration 150 min -> last valid start is 16:30 (ends 19:00)
    expect(labels).toContain("16:30");
    expect(labels).not.toContain("17:00");

    const chosen = slotsBody.slots.find((s) => s.label_local === "16:30")!;
    const bookRes = await app.request(
      "/api/public/studio/studio-sassuolo/book",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost" },
        body: JSON.stringify({
          service_ids: ["srv-ext", "srv-lam"],
          starts_at: chosen.starts_at,
          full_name: "Elena Multi",
          phone: "3339998877",
          privacy_acknowledged: true,
          wa_reminder_consent: true,
        }),
      },
      env
    );
    expect(bookRes.status).toBe(201);
    const { manage_token } = (await bookRes.json()) as { manage_token: string };
    expect(appointments[0].service_names_snapshot).toBe("Extension Ciglia + Laminazione Ciglia");

    const manageRes = await app.request(`/api/public/manage/${manage_token}`, {}, env);
    expect(manageRes.status).toBe(200);
    const manageBody = (await manageRes.json()) as {
      appointment: { service_name: string; service_ids: string[]; duration_minutes: number };
    };
    expect(manageBody.appointment.service_name).toBe("Extension Ciglia + Laminazione Ciglia");
    expect(manageBody.appointment.service_ids).toEqual(["srv-ext", "srv-lam"]);
    expect(manageBody.appointment.duration_minutes).toBe(150);
  });

  it("Bug 4 (Nina AI): supporta service_names multipli nei tool get_available_slots e book_appointment", async () => {
    const { db, appointments } = createTrelloBugsMockDb();
    const studio: Studio = {
      id: "studio-1",
      owner_user_id: "user-1",
      name: "Studio Sassuolo",
      slug: "studio-sassuolo",
      category: "lash",
      assistant_name: "Nina",
      timezone: "Europe/Rome",
      opening_hours: {
        "1": [["09:00", "19:00"]],
        "2": [["09:00", "19:00"]],
        "3": [["09:00", "19:00"]],
        "4": [["09:00", "19:00"]],
        "5": [["09:00", "19:00"]],
        "6": [],
        "0": [],
      },
      booking_rules: {
        ...DEFAULT_BOOKING_RULES,
        min_advance_hours: 1,
        max_advance_days: 60,
        pause_minutes: 15,
        close_italian_holidays: false,
      },
      owner_alert_whatsapp: null,
      plan_tier: "pilot",
      monthly_wa_reminder_cap: 100,
      created_at: "2026-12-01T10:00:00.000Z",
    };

    generateContentMock
      .mockResolvedValueOnce({
        functionCalls: [
          {
            id: "fc-1",
            name: "get_available_slots",
            args: {
              date: "2026-12-21",
              service_names: ["Extension Ciglia", "Laminazione Ciglia"],
            },
          },
        ],
        candidates: [{ content: { role: "model", parts: [{ text: "" }] } }],
      })
      .mockResolvedValueOnce({
        functionCalls: [
          {
            id: "fc-2",
            name: "book_appointment",
            args: {
              service_names: ["Extension Ciglia", "Laminazione Ciglia"],
              starts_at_iso: "2026-12-21T09:00:00+01:00",
              client_name: "Laura Neri",
              client_phone: "3337776655",
            },
          },
        ],
        candidates: [{ content: { role: "model", parts: [{ text: "" }] } }],
      })
      .mockResolvedValueOnce({
        text: "Perfetto Laura! Ho prenotato Extension Ciglia + Laminazione Ciglia (2h 30).",
      });

    const result = await handleIncomingStudioMessage({
      env: { DB: db, GEMINI_API_KEY: "test-key" } as AppBindings,
      studio,
      channel: "web_sim",
      externalUserId: "sim-multi-1",
      messageText: "Vorrei fare extension ciglia + laminazione lunedì 21 dicembre alle 9, sono Laura Neri 3337776655",
    });

    expect(result.replied).toBe(true);
    expect(result.bookingCreated?.serviceName).toBe("Extension Ciglia + Laminazione Ciglia");
    expect(appointments.length).toBe(1);
    expect(
      (Date.parse(appointments[0].ends_at) - Date.parse(appointments[0].starts_at)) / 60_000
    ).toBe(150);
    expect(appointments[0].price_cents).toBe(10500);
  });
});
