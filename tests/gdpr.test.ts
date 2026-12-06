import { describe, it, expect, vi } from "vitest";
import { app } from "../src/server/index";
import type { AppBindings } from "../src/server/env";
import { anonymizeIp, hashAnonymizedIp } from "../src/server/gdpr";
import { runGdprRetentionCleanup } from "../src/server/cron/retention";
import { DEFAULT_BOOKING_RULES, DEFAULT_OPENING_HOURS } from "../src/shared/types";

describe("GDPR Engineering & Privacy Compliance", () => {
  it("anonimizza IPv4 (ultimo ottetto) e IPv6 (ultimi 80 bit) e calcola hash coerente", async () => {
    expect(anonymizeIp("192.168.1.42")).toBe("192.168.1.0");
    expect(anonymizeIp("10.0.0.5, 192.168.1.1")).toBe("10.0.0.0");
    expect(anonymizeIp("2001:db8:85a3:1234:5678:8a2e:370:7334")).toBe("2001:db8:85a3::");
    expect(anonymizeIp(null)).toBe("unknown");

    const h1 = await hashAnonymizedIp("192.168.1.42");
    const h2 = await hashAnonymizedIp("192.168.1.99");
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
  });

  it("imposta gli header di sicurezza GDPR Art. 32 sulle risposte HTTP", async () => {
    const res = await app.request("http://localhost/api/health", {}, {} as AppBindings);
    expect(res.status).toBe(200);
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
  });

  it("rifiuta registrazione studio con password < 12 caratteri o senza accettazione Privacy Policy", async () => {
    const env = { DB: {} as D1Database } as AppBindings;

    const shortPwd = await app.request(
      "http://localhost/api/auth/register",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "studio@example.com",
          password: "short123",
          studioName: "Studio Test",
          privacy_accepted: true,
        }),
      },
      env
    );
    expect(shortPwd.status).toBe(400);

    const noPrivacy = await app.request(
      "http://localhost/api/auth/register",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "studio@example.com",
          password: "VeryStrongPassword123!",
          studioName: "Studio Test",
          privacy_accepted: false,
        }),
      },
      env
    );
    expect(noPrivacy.status).toBe(400);
  });

  it("separa i consensi nella prenotazione pubblica e NON attiva mai gdpr_health_consent_at", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-26T10:00:00.000Z"));
    try {
      const executed: Array<{ sql: string; args: unknown[] }> = [];
    const studioRow = {
      id: "studio-1",
      owner_user_id: "user-1",
      name: "Studio Test",
      slug: "studio-test",
      category: "lash",
      assistant_name: "Nina",
      timezone: "Europe/Rome",
      opening_hours_json: JSON.stringify(DEFAULT_OPENING_HOURS),
      booking_rules_json: JSON.stringify(DEFAULT_BOOKING_RULES),
      owner_alert_whatsapp: null,
      plan_tier: "pilot",
      monthly_wa_reminder_cap: 100,
      created_at: "2026-11-26T10:00:00.000Z",
    };

    const db = {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            executed.push({ sql, args });
            return {
              async first<T = Record<string, unknown>>() {
                if (sql.includes("FROM studios WHERE slug = ?")) {
                  return studioRow as T;
                }
                if (sql.includes("FROM services WHERE id = ?")) {
                  return {
                    id: "srv-1",
                    studio_id: "studio-1",
                    name: "Laminazione",
                    description: null,
                    price_cents: 5000,
                    duration_minutes: 60,
                    is_refill: 0,
                    refill_weeks_recommended: null,
                    active: 1,
                    sort_order: 1,
                  } as T;
                }
                return null;
              },
              async all<T = Record<string, unknown>>() {
                return { results: [] as T[] };
              },
              async run() {
                return { meta: { changes: 1 } };
              },
            };
          },
        };
      },
    } as unknown as D1Database;

    // 2026-12-01 is Tuesday (open 09:00-19:00)
    const res = await app.request(
      "http://localhost/api/public/studio/studio-test/book",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "93.40.12.88",
        },
        body: JSON.stringify({
          service_id: "srv-1",
          starts_at: "2026-12-01T09:00:00.000Z",
          full_name: "Giulia Rossi",
          phone: "3331234567",
          privacy_acknowledged: true,
          wa_reminder_consent: false,
        }),
      },
      { DB: db } as AppBindings
    );

    expect(res.status).toBe(201);

    const clientInsert = executed.find((q) => q.sql.includes("INSERT INTO clients"));
    expect(clientInsert).toBeDefined();
    expect(clientInsert!.sql).not.toContain("gdpr_health_consent_at");
    // wa_reminder_consent_at = null, wa_reminder_opt_out = 1
    expect(clientInsert!.args[4]).toBeNull();
    expect(clientInsert!.args[5]).toBe(1);

    const consentInserts = executed.filter((q) => q.sql.includes("INSERT INTO consent_records"));
    expect(consentInserts).toHaveLength(2);
    expect(consentInserts[0].args[4]).toBe("booking_privacy_ack");
    expect(consentInserts[0].args[5]).toBe(1);
    expect(consentInserts[1].args[4]).toBe("wa_reminders");
    expect(consentInserts[1].args[5]).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("impedisce di salvare allergie Art. 9 senza consenso esplicito su PUT /api/clients/:id", async () => {
    const db = {
      prepare(sql: string) {
        return {
          bind(..._args: unknown[]) {
            return {
              async first<T = Record<string, unknown>>() {
                if (sql.includes("FROM sessions")) {
                  return {
                    user_id: "user-1",
                    studio_id: "studio-1",
                    expires_at: "2099-01-01T00:00:00.000Z",
                  } as T;
                }
                if (sql.includes("FROM clients WHERE id = ? AND studio_id = ?")) {
                  return {
                    id: "client-1",
                    studio_id: "studio-1",
                    full_name: "Giulia",
                    phone_e164: "+393331234567",
                    ig_username: null,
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
                    created_at: "2026-11-26T10:00:00.000Z",
                  } as T;
                }
                return null;
              },
            };
          },
        };
      },
    } as unknown as D1Database;

    const res = await app.request(
      "http://localhost/api/clients/client-1",
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: "ab_session=valid-token",
        },
        body: JSON.stringify({
          allergies: "Allergia al lattice",
          gdpr_health_consent: false,
        }),
      },
      { DB: db } as AppBindings
    );

    expect(res.status).toBe(400);
  });

  it("minimizza il payload di /api/public/manage/:token senza esporre JSON interni dello studio", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T10:00:00.000Z"));
    try {
      const db = {
        prepare() {
          return {
            bind() {
              return {
                async first<T = Record<string, unknown>>() {
                  return {
                    id: "appt-1",
                    service_id: "srv-1",
                    starts_at: "2026-12-01T10:00:00.000Z",
                    ends_at: "2026-12-01T11:15:00.000Z",
                    status: "booked",
                    client_name: "Giulia",
                    wa_reminder_opt_out: 1,
                    studio_name: "Studio Test",
                    studio_slug: "studio-test",
                    booking_rules_json: JSON.stringify({ max_advance_days: 45 }),
                    studio_address: "Via Roma 1",
                    studio_address_notes: "Citofono 2",
                    service_name: "Laminazione",
                  } as T;
                },
              };
            },
          };
        },
      } as unknown as D1Database;

      const res = await app.request(
        "http://localhost/api/public/manage/tok-abc",
        {},
        { DB: db } as AppBindings
      );
      expect(res.status).toBe(200);
      const json = (await res.json()) as { appointment: Record<string, unknown> };
      expect(json.appointment.opening_hours_json).toBeUndefined();
      expect(json.appointment.booking_rules_json).toBeUndefined();
      expect(json.appointment.manage_token).toBeUndefined();
      expect(json.appointment.wa_reminder_opt_out).toBe(true);
      expect(json.appointment.max_advance_days).toBe(45);
    } finally {
      vi.useRealTimers();
    }
  });

  it("esegue la pulizia retention GDPR cancellando record scaduti e foto R2", async () => {
    const deletedR2Keys: string[] = [];
    const deletedClients: unknown[] = [];

    const db = {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            return {
              async all<T = Record<string, unknown>>() {
                if (sql.includes("FROM clients") && sql.includes("retention_expires_at")) {
                  return { results: [{ id: "old-client-1", studio_id: "studio-1" }] as T[] };
                }
                if (sql.includes("FROM client_photos")) {
                  return { results: [{ r2_key: "studio-1/old-client-1/photo-1" }] as T[] };
                }
                if (sql.includes("FROM conversations")) {
                  return { results: [{ id: "conv-1" }] as T[] };
                }
                return { results: [] as T[] };
              },
              async run() {
                if (sql.includes("DELETE FROM clients")) {
                  deletedClients.push(args[0]);
                }
                return { meta: { changes: 1 } };
              },
            };
          },
        };
      },
    } as unknown as D1Database;

    const photos = {
      async delete(key: string) {
        deletedR2Keys.push(key);
      },
    } as unknown as R2Bucket;

    const summary = await runGdprRetentionCleanup({ DB: db, PHOTOS: photos } as AppBindings);
    expect(summary.expiredClientsErased).toBe(1);
    expect(summary.r2PhotosDeleted).toBe(1);
    expect(deletedR2Keys).toEqual(["studio-1/old-client-1/photo-1"]);
    expect(deletedClients).toEqual(["old-client-1"]);
  });
});
