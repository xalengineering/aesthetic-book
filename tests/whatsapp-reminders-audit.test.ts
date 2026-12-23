import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { app } from "../src/server/index";
import {
  isWithinReminderSendHours,
  REMINDER_MAX_HOURS_AHEAD,
  REMINDER_MIN_HOURS_AHEAD,
  runHourlyReminders,
} from "../src/server/cron/reminders";
import {
  DEFAULT_BOOKING_RULES,
  DEFAULT_OPENING_HOURS,
} from "../src/shared/types";
import type { AppBindings } from "../src/server/env";

async function signMetaPayload(body: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  const hex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `sha256=${hex}`;
}

describe("WhatsApp Reminders Audit & Public Booking Confirmation Window", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-21T10:15:00.000Z"));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("invia il reminder 5h..30h sia agli appuntamenti 'booked' sia a quelli già pre-'confirmed' (reminder_sent_at IS NULL) e abilita il Quick Reply Confermo", async () => {
    expect(REMINDER_MIN_HOURS_AHEAD).toBe(5);
    expect(REMINDER_MAX_HOURS_AHEAD).toBe(30);

    const appointments = new Map<
      string,
      {
        id: string;
        studio_id: string;
        client_id: string;
        starts_at: string;
        ends_at: string;
        source: string;
        status: string;
        reminder_sent_at: string | null;
        reminder_wamid: string | null;
        confirmed_at: string | null;
        manage_token: string;
        service_names_snapshot: string;
      }
    >([
      [
        "appt-preconfirmed",
        {
          id: "appt-preconfirmed",
          studio_id: "studio-1",
          client_id: "client-1",
          starts_at: "2026-12-21T17:00:00.000Z", // +6h45m ahead (inside 6h..30h)
          ends_at: "2026-12-21T17:20:00.000Z",
          source: "web_link",
          status: "confirmed",
          reminder_sent_at: null,
          reminder_wamid: null,
          confirmed_at: "2026-12-16T22:32:44.881Z",
          manage_token: "tok-preconfirmed",
          service_names_snapshot: "Rimozione lavoro non mio",
        },
      ],
      [
        "appt-booked-28h",
        {
          id: "appt-booked-28h",
          studio_id: "studio-1",
          client_id: "client-2",
          starts_at: "2026-12-22T14:15:00.000Z", // +28h ahead
          ends_at: "2026-12-22T15:45:00.000Z",
          source: "web_link",
          status: "booked",
          reminder_sent_at: null,
          reminder_wamid: null,
          confirmed_at: null,
          manage_token: "tok-booked",
          service_names_snapshot: "Extension ciglia naturali",
        },
      ],
    ]);

    const clients = new Map([
      [
        "client-1",
        {
          id: "client-1",
          studio_id: "studio-1",
          full_name: "Filippo Capizzi",
          phone_e164: "+393701026332",
          wa_reminder_consent_at: "2026-12-16T22:20:05.183Z",
          wa_reminder_opt_out: 0,
          processing_restricted: 0,
        },
      ],
      [
        "client-2",
        {
          id: "client-2",
          studio_id: "studio-1",
          full_name: "Giulia Bianchi",
          phone_e164: "+393334445566",
          wa_reminder_consent_at: "2026-12-19T10:00:00.000Z",
          wa_reminder_opt_out: 0,
          processing_restricted: 0,
        },
      ],
    ]);

    const webhookDedup = new Set<string>();
    let capturedSql = "";
    let wamidSeq = 0;

    const fetchMock = vi.fn(async () => {
      wamidSeq += 1;
      return new Response(
        JSON.stringify({ messages: [{ id: `wamid.rem.${wamidSeq}` }] }),
        { status: 200 }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const db = {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            return {
              async first<T = Record<string, unknown>>() {
                if (sql.includes("WHERE a.reminder_wamid = ? AND c.phone_e164 = ?")) {
                  for (const a of appointments.values()) {
                    const cl = clients.get(a.client_id);
                    if (cl && a.reminder_wamid === args[0] && cl.phone_e164 === args[1]) {
                      return {
                        id: a.id,
                        studio_id: a.studio_id,
                        manage_token: a.manage_token,
                        starts_at: a.starts_at,
                        status: a.status,
                        client_name: cl.full_name,
                        studio_name: "Lashesmakerkia_sassuolo",
                        owner_alert_whatsapp: "+393406490773",
                        studio_address: "Via Roma 10, Sassuolo",
                        studio_address_notes: "Citofono Studio",
                        booking_rules_json: "{}",
                      } as unknown as T;
                    }
                  }
                  return null;
                }
                return null;
              },
              async all<T = Record<string, unknown>>() {
                if (sql.includes("FROM appointments a") && sql.includes("a.reminder_sent_at IS NULL")) {
                  capturedSql = sql;
                  const winStart = String(args[0]);
                  const winEnd = String(args[1]);
                  const rows = [];
                  for (const a of appointments.values()) {
                    const cl = clients.get(a.client_id);
                    if (!cl) continue;
                    const statusOk = a.status === "booked" || a.status === "confirmed";
                    if (
                      statusOk &&
                      a.reminder_sent_at === null &&
                      cl.wa_reminder_opt_out === 0 &&
                      cl.processing_restricted === 0 &&
                      (cl.wa_reminder_consent_at !== null || a.source === "manual") &&
                      a.starts_at >= winStart &&
                      a.starts_at <= winEnd
                    ) {
                      rows.push({
                        appointment_id: a.id,
                        studio_id: a.studio_id,
                        starts_at: a.starts_at,
                        client_name: cl.full_name,
                        phone_e164: cl.phone_e164,
                        studio_name: "Lashesmakerkia_sassuolo",
                        timezone: "Europe/Rome",
                        monthly_wa_reminder_cap: 100,
                        service_name: a.service_names_snapshot,
                      });
                    }
                  }
                  return { results: rows as unknown as T[] };
                }
                return { results: [] as T[] };
              },
              async run() {
                if (sql.includes("UPDATE appointments SET status = 'reminder_sent'")) {
                  const appt = appointments.get(String(args[2]));
                  if (appt) {
                    appt.status = "reminder_sent";
                    appt.reminder_sent_at = String(args[0]);
                    appt.reminder_wamid = args[1] ? String(args[1]) : null;
                  }
                  return { meta: { changes: 1 } };
                }
                if (sql.includes("INSERT OR IGNORE INTO webhook_dedup")) {
                  const key = String(args[0]);
                  if (webhookDedup.has(key)) return { meta: { changes: 0 } };
                  webhookDedup.add(key);
                  return { meta: { changes: 1 } };
                }
                if (sql.includes("UPDATE appointments SET status = 'confirmed'")) {
                  const appt = appointments.get(String(args[1]));
                  if (appt && appt.status === "reminder_sent") {
                    appt.status = "confirmed";
                    appt.confirmed_at = String(args[0]);
                    return { meta: { changes: 1 } };
                  }
                  return { meta: { changes: 0 } };
                }
                return { meta: { changes: 1 } };
              },
            };
          },
        };
      },
    } as unknown as D1Database;

    const waSecret = "wa-secret-audit-2026";
    const env: AppBindings = {
      DB: db,
      WA_ACCESS_TOKEN: "wa-live-token",
      WA_PHONE_NUMBER_ID: "1415722298300563",
      WA_APP_SECRET: waSecret,
      WA_REMINDER_TEMPLATE_NAME: "promemoria_appuntamento_it",
    };

    const summary1 = await runHourlyReminders(env, new Date("2026-12-21T10:15:00.000Z"));
    expect(capturedSql).toContain("a.status IN ('booked', 'confirmed')");
    expect(summary1).toEqual({
      scanned: 2,
      sent: 2,
      skippedCap: 0,
      skippedNoPhone: 0,
      skippedQuietHours: 0,
      failed: 0,
    });
    expect(appointments.get("appt-preconfirmed")?.status).toBe("reminder_sent");
    expect(appointments.get("appt-preconfirmed")?.reminder_wamid).toBe("wamid.rem.1");

    // Una seconda esecuzione oraria non invia duplicati perché reminder_sent_at è valorizzato
    const summary2 = await runHourlyReminders(env, new Date("2026-12-21T11:00:00.000Z"));
    expect(summary2.scanned).toBe(0);
    expect(summary2.sent).toBe(0);

    // Click sul Quick Reply "Confermo" su WhatsApp riconferma l'appuntamento e invia l'indirizzo
    const webhookPayload = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    id: "wamid.click.1",
                    from: "393701026332",
                    type: "button",
                    context: { id: "wamid.rem.1" },
                    button: { text: "Confermo", payload: "Confermo" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const sig = await signMetaPayload(webhookPayload, waSecret);
    const webhookRes = await app.request(
      "http://localhost/api/webhooks/whatsapp",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hub-signature-256": sig,
        },
        body: webhookPayload,
      },
      env
    );
    expect(webhookRes.status).toBe(200);
    expect(appointments.get("appt-preconfirmed")?.status).toBe("confirmed");
    expect(fetchMock).toHaveBeenCalledTimes(3); // 2 reminder templates + 1 freeform confirmation with address
  });

  it("salva wa_reminder_consent_at su cliente esistente creata manualmente (opt_out=0) senza sovrascrivere chi ha fatto opt-out (opt_out=1)", async () => {
    const clients = new Map([
      [
        "manual-client",
        {
          id: "manual-client",
          studio_id: "studio-1",
          full_name: "Clara",
          phone_e164: "+393891470213",
          wa_reminder_consent_at: null as string | null,
          wa_reminder_opt_out: 0,
          no_show_count: 0,
          booking_blocked: 0,
        },
      ],
      [
        "opted-out-client",
        {
          id: "opted-out-client",
          studio_id: "studio-1",
          full_name: "Anna",
          phone_e164: "+393331112222",
          wa_reminder_consent_at: null as string | null,
          wa_reminder_opt_out: 1,
          no_show_count: 0,
          booking_blocked: 0,
        },
      ],
    ]);
    const consentEvents: Array<{ subjectId: string; purpose: string; granted: number }> = [];
    const rateLimits = new Map<string, { count: number; window_reset_at: number }>();

    const db = {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            return {
              async first<T = Record<string, unknown>>() {
                if (sql.includes("INSERT INTO rate_limits") && sql.includes("RETURNING")) {
                  const key = String(args[0]);
                  const nextReset = Number(args[1]);
                  const nowSec = Number(args[2]);
                  const cur = rateLimits.get(key);
                  if (!cur || cur.window_reset_at <= nowSec) {
                    const row = { count: 1, window_reset_at: nextReset };
                    rateLimits.set(key, row);
                    return row as unknown as T;
                  }
                  cur.count += 1;
                  return cur as unknown as T;
                }
                if (sql.includes("FROM studios WHERE slug = ?")) {
                  return {
                    id: "studio-1",
                    owner_user_id: "user-1",
                    name: "Lashesmakerkia_sassuolo",
                    slug: "lashesmakerkia-sassuolo",
                    category: "lash",
                    assistant_name: "Nina",
                    timezone: "Europe/Rome",
                    opening_hours_json: JSON.stringify(DEFAULT_OPENING_HOURS),
                    booking_rules_json: JSON.stringify({
                      ...DEFAULT_BOOKING_RULES,
                      min_advance_hours: 48,
                      close_italian_holidays: false,
                    }),
                    plan_tier: "pilot",
                    monthly_wa_reminder_cap: 100,
                    created_at: "2026-11-25T10:00:00.000Z",
                  } as unknown as T;
                }
                if (sql.includes("FROM services WHERE id = ?")) {
                  return {
                    id: "srv-1",
                    studio_id: "studio-1",
                    name: "Extension ciglia naturali",
                    description: null,
                    price_cents: 5000,
                    duration_minutes: 60,
                    addon_duration_minutes: null,
                    is_refill: 0,
                    refill_weeks_recommended: null,
                    active: 1,
                    sort_order: 1,
                  } as unknown as T;
                }
                if (sql.includes("FROM clients WHERE studio_id = ? AND phone_e164 = ?")) {
                  for (const cl of clients.values()) {
                    if (cl.studio_id === args[0] && cl.phone_e164 === args[1]) {
                      return { ...cl } as unknown as T;
                    }
                  }
                  return null;
                }
                return null;
              },
              async all<T = Record<string, unknown>>() {
                return { results: [] as T[] };
              },
              async run() {
                if (sql.includes("UPDATE clients") && sql.includes("wa_reminder_consent_at = CASE")) {
                  const consentIso = String(args[1]);
                  const id = String(args[2]);
                  const cl = clients.get(id);
                  if (cl && cl.wa_reminder_opt_out === 0 && cl.wa_reminder_consent_at === null) {
                    cl.wa_reminder_consent_at = consentIso;
                  }
                  return { meta: { changes: 1 } };
                }
                if (sql.includes("INSERT INTO consent_records")) {
                  consentEvents.push({
                    subjectId: String(args[3]),
                    purpose: String(args[4]),
                    granted: Number(args[5]),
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

    const env = { DB: db } as AppBindings;

    // 1. Cliente manuale esistente (opt_out=0, consent=null) spunta consenso su /b/:slug -> consent salvato!
    const resManual = await app.request(
      "http://localhost/api/public/studio/lashesmakerkia-sassuolo/book",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_id: "srv-1",
          starts_at: "2026-12-23T13:00:00.000Z", // Mercoledì 14:00 Europe/Rome (>48h)
          full_name: "Clara",
          phone: "+393891470213",
          privacy_acknowledged: true,
          wa_reminder_consent: true,
        }),
      },
      env
    );
    expect(resManual.status).toBe(201);
    expect(clients.get("manual-client")?.wa_reminder_consent_at).toBe("2026-12-21T10:15:00.000Z");
    expect(
      consentEvents.some(
        (e) => e.subjectId === "manual-client" && e.purpose === "wa_reminders" && e.granted === 1
      )
    ).toBe(true);

    // 2. Cliente che aveva fatto opt-out (opt_out=1) -> opt_out rimane 1 e consent rimane null (RISK-03)
    const resOptedOut = await app.request(
      "http://localhost/api/public/studio/lashesmakerkia-sassuolo/book",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_id: "srv-1",
          starts_at: "2026-12-23T15:00:00.000Z",
          full_name: "Anna",
          phone: "+393331112222",
          privacy_acknowledged: true,
          wa_reminder_consent: true,
        }),
      },
      env
    );
    expect(resOptedOut.status).toBe(201);
    expect(clients.get("opted-out-client")?.wa_reminder_opt_out).toBe(1);
    expect(clients.get("opted-out-client")?.wa_reminder_consent_at).toBeNull();
  });

  it("blocca la conferma anticipata su /api/public/manage/:token/confirm oltre le 36h e la sblocca entro 36h o dopo reminder_sent", async () => {
    let startsAt = "2026-12-25T17:00:00.000Z"; // > 100h ahead
    let status = "booked";
    let reminderSentAt: string | null = null;
    const rateLimits = new Map<string, { count: number; window_reset_at: number }>();

    const db = {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            return {
              async first<T = Record<string, unknown>>() {
                if (sql.includes("INSERT INTO rate_limits") && sql.includes("RETURNING")) {
                  const key = String(args[0]);
                  const nextReset = Number(args[1]);
                  const nowSec = Number(args[2]);
                  const cur = rateLimits.get(key);
                  if (!cur || cur.window_reset_at <= nowSec) {
                    const row = { count: 1, window_reset_at: nextReset };
                    rateLimits.set(key, row);
                    return row as unknown as T;
                  }
                  cur.count += 1;
                  return cur as unknown as T;
                }
                if (sql.includes("WHERE a.manage_token = ?")) {
                  return {
                    id: "appt-win",
                    studio_id: "studio-1",
                    service_id: "srv-1",
                    starts_at: startsAt,
                    ends_at: "2026-12-25T18:00:00.000Z",
                    status,
                    reminder_sent_at: reminderSentAt,
                    client_name: "Filippo",
                    wa_reminder_opt_out: 0,
                    studio_name: "Lashesmakerkia_sassuolo",
                    studio_slug: "lashesmakerkia-sassuolo",
                    booking_rules_json: "{}",
                    studio_address: "Via Segreta 1, Sassuolo",
                    studio_address_notes: "Scala A",
                    service_name: "Rimozione",
                  } as unknown as T;
                }
                return null;
              },
              async run() {
                if (sql.includes("UPDATE appointments SET status = 'confirmed'")) {
                  status = "confirmed";
                  return { meta: { changes: 1 } };
                }
                return { meta: { changes: 1 } };
              },
            };
          },
        };
      },
    } as unknown as D1Database;

    const env = { DB: db } as AppBindings;

    // 1. Subito dopo aver prenotato (>36h prima): can_confirm_online = false e POST /confirm -> 400
    const getEarly = await app.request("http://localhost/api/public/manage/tok-win", {}, env);
    expect(getEarly.status).toBe(200);
    const earlyJson = (await getEarly.json()) as {
      appointment: { can_confirm_online: boolean; studio_address: string | null };
    };
    expect(earlyJson.appointment.can_confirm_online).toBe(false);
    expect(earlyJson.appointment.studio_address).toBeNull();

    const postEarly = await app.request(
      "http://localhost/api/public/manage/tok-win/confirm",
      { method: "POST" },
      env
    );
    expect(postEarly.status).toBe(400);
    expect(status).toBe("booked");

    // 2. Entro 36h dall'appuntamento (+24h): can_confirm_online = true e POST /confirm -> 200 + sblocco indirizzo
    startsAt = "2026-12-22T10:15:00.000Z";
    const getWithinWindow = await app.request("http://localhost/api/public/manage/tok-win", {}, env);
    const withinJson = (await getWithinWindow.json()) as {
      appointment: { can_confirm_online: boolean };
    };
    expect(withinJson.appointment.can_confirm_online).toBe(true);

    const postOk = await app.request(
      "http://localhost/api/public/manage/tok-win/confirm",
      { method: "POST" },
      env
    );
    expect(postOk.status).toBe(200);
    expect(status).toBe("confirmed");

    const getConfirmed = await app.request("http://localhost/api/public/manage/tok-win", {}, env);
    const confirmedJson = (await getConfirmed.json()) as {
      appointment: { studio_address: string | null };
    };
    expect(confirmedJson.appointment.studio_address).toBe("Via Segreta 1, Sassuolo");
  });

  it("isWithinReminderSendHours rispetta la finestra 09:00–20:00 (CET/CEST) e fa fallback su Europe/Rome", () => {
    // Inverno CET (UTC+1)
    expect(isWithinReminderSendHours(new Date("2026-12-21T02:00:00.000Z"), "Europe/Rome")).toBe(false); // 03:00 CET
    expect(isWithinReminderSendHours(new Date("2026-12-21T07:59:00.000Z"), "Europe/Rome")).toBe(false); // 08:59 CET
    expect(isWithinReminderSendHours(new Date("2026-12-21T08:00:00.000Z"), "Europe/Rome")).toBe(true); // 09:00 CET
    expect(isWithinReminderSendHours(new Date("2026-12-21T18:59:00.000Z"), "Europe/Rome")).toBe(true); // 19:59 CET
    expect(isWithinReminderSendHours(new Date("2026-12-21T19:00:00.000Z"), "Europe/Rome")).toBe(false); // 20:00 CET

    // Estate CEST (UTC+2)
    expect(isWithinReminderSendHours(new Date("2026-07-15T06:59:00.000Z"), "Europe/Rome")).toBe(false); // 08:59 CEST
    expect(isWithinReminderSendHours(new Date("2026-07-15T07:00:00.000Z"), "Europe/Rome")).toBe(true); // 09:00 CEST
    expect(isWithinReminderSendHours(new Date("2026-07-15T18:00:00.000Z"), "Europe/Rome")).toBe(false); // 20:00 CEST

    // Timezone invalido -> fallback silenzioso a Europe/Rome
    expect(isWithinReminderSendHours(new Date("2026-12-21T08:00:00.000Z"), "Invalid/Timezone")).toBe(true);
    expect(isWithinReminderSendHours(new Date("2026-12-21T02:00:00.000Z"), "Invalid/Timezone")).toBe(false);
  });

  it("runHourlyReminders rimanda l'invio durante le quiet hours senza consumare quota e lo invia alle 09:00 locali", async () => {
    const appt = {
      id: "appt-morning",
      studio_id: "studio-1",
      starts_at: "2026-12-22T08:00:00.000Z", // 09:00 CET
      status: "booked",
      reminder_sent_at: null as string | null,
      reminder_wamid: null as string | null,
    };
    let quotaTouched = false;

    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({ messages: [{ id: "wamid.morning.1" }] }),
        { status: 200 }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const db = {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            return {
              async all<T = Record<string, unknown>>() {
                if (sql.includes("FROM appointments a") && sql.includes("a.reminder_sent_at IS NULL")) {
                  const winStart = String(args[0]);
                  const winEnd = String(args[1]);
                  if (
                    appt.reminder_sent_at === null &&
                    appt.starts_at >= winStart &&
                    appt.starts_at <= winEnd
                  ) {
                    return {
                      results: [
                        {
                          appointment_id: appt.id,
                          studio_id: appt.studio_id,
                          starts_at: appt.starts_at,
                          client_name: "Elena Rossi",
                          phone_e164: "+393331234567",
                          studio_name: "Lashesmakerkia_sassuolo",
                          timezone: "Europe/Rome",
                          monthly_wa_reminder_cap: 100,
                          service_name: "Extension ciglia naturali",
                        },
                      ] as unknown as T[],
                    };
                  }
                }
                return { results: [] as T[] };
              },
              async run() {
                if (sql.includes("usage_ledger")) {
                  quotaTouched = true;
                }
                if (sql.includes("UPDATE appointments SET status = 'reminder_sent'")) {
                  appt.status = "reminder_sent";
                  appt.reminder_sent_at = String(args[0]);
                  appt.reminder_wamid = args[1] ? String(args[1]) : null;
                }
                return { meta: { changes: 1 } };
              },
            };
          },
        };
      },
    } as unknown as D1Database;

    const env: AppBindings = {
      DB: db,
      WA_ACCESS_TOKEN: "wa-live-token",
      WA_PHONE_NUMBER_ID: "1415722298300563",
      WA_REMINDER_TEMPLATE_NAME: "promemoria_appuntamento_it",
    };

    // 1. Tick delle 03:00 CET (30h prima): saltato per quiet hours, nessuna chiamata Meta o uso quota
    const nightSummary = await runHourlyReminders(env, new Date("2026-12-21T02:00:00.000Z"));
    expect(nightSummary).toEqual({
      scanned: 1,
      sent: 0,
      skippedCap: 0,
      skippedNoPhone: 0,
      skippedQuietHours: 1,
      failed: 0,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(quotaTouched).toBe(false);
    expect(appt.status).toBe("booked");
    expect(appt.reminder_sent_at).toBeNull();

    // 2. Tick delle 09:00 CET (24h prima): inviato normalmente
    const morningSummary = await runHourlyReminders(env, new Date("2026-12-21T08:00:00.000Z"));
    expect(morningSummary).toEqual({
      scanned: 1,
      sent: 1,
      skippedCap: 0,
      skippedNoPhone: 0,
      skippedQuietHours: 0,
      failed: 0,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(quotaTouched).toBe(true);
    expect(appt.status).toBe("reminder_sent");
    expect(appt.reminder_wamid).toBe("wamid.morning.1");
  });
});
