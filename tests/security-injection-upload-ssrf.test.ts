import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { app } from "../src/server/index";
import { createSession } from "../src/server/auth";
import { validatePhotoUpload, validateWebPushEndpoint } from "../src/server/security";
import type { AppBindings } from "../src/server/env";
import { DEFAULT_BOOKING_RULES, DEFAULT_OPENING_HOURS } from "../src/shared/types";

// Minimal valid 1x1 PNG base64
const VALID_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const VALID_PNG_DATA_URL = `data:image/png;base64,${VALID_PNG_BASE64}`;

describe("Cybersecurity Suite — XSS Photo Upload, Web Push SSRF, Headers & Business Logic", () => {
  it("SEC-05: rifiuta upload SVG/HTML/magic-bytes falsi e serve foto con CSP sandbox + nosniff", async () => {
    const svgXss = `data:image/svg+xml;base64,${btoa('<svg onload="alert(1)"></svg>')}`;
    expect(validatePhotoUpload(svgXss, "image/svg+xml").ok).toBe(false);
    expect(validatePhotoUpload(VALID_PNG_DATA_URL, "text/html").ok).toBe(false);

    const fakePng = `data:image/png;base64,${btoa("<html><script>alert(1)</script></html>")}`;
    expect(validatePhotoUpload(fakePng, "image/png").ok).toBe(false);

    const validCheck = validatePhotoUpload(VALID_PNG_DATA_URL, "image/png");
    expect(validCheck.ok).toBe(true);

    const storedPhotos = new Map<string, { mime_type: string; data_url: string }>();
    const sessions = new Map<string, { user_id: string; studio_id: string; expires_at: string }>();

    const db = {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            return {
              async first<T = Record<string, unknown>>() {
                if (sql.includes("FROM sessions WHERE id = ?")) {
                  return (sessions.get(String(args[0])) ?? null) as T | null;
                }
                if (sql.includes("FROM clients WHERE id = ? AND studio_id = ?")) {
                  return {
                    id: "client-1",
                    studio_id: "studio-1",
                    full_name: "Giulia",
                    photo_consent_at: "2026-11-26T10:00:00.000Z",
                    technical_profile_json: "{}",
                  } as unknown as T;
                }
                if (sql.includes("FROM client_photos WHERE id = ?")) {
                  return (storedPhotos.get(String(args[0])) ?? null) as T | null;
                }
                return null;
              },
              async run() {
                if (sql.includes("INSERT INTO sessions")) {
                  sessions.set(String(args[0]), {
                    user_id: String(args[1]),
                    studio_id: String(args[2]),
                    expires_at: String(args[3]),
                  });
                }
                if (sql.includes("INSERT INTO client_photos")) {
                  storedPhotos.set(String(args[0]), {
                    mime_type: String(args[4]),
                    data_url: String(args[5]),
                  });
                }
                return { meta: { changes: 1 } };
              },
            };
          },
        };
      },
    } as unknown as D1Database;

    const session = await createSession(db, "user-1", "studio-1");
    const env = { DB: db } as AppBindings;

    const blockedSvgRes = await app.request(
      "http://localhost/api/clients/client-1/photos",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `ab_session=${session.token}`,
        },
        body: JSON.stringify({ data_url: svgXss, mime_type: "image/svg+xml" }),
      },
      env
    );
    expect(blockedSvgRes.status).toBe(400);

    const okUploadRes = await app.request(
      "http://localhost/api/clients/client-1/photos",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `ab_session=${session.token}`,
        },
        body: JSON.stringify({ data_url: VALID_PNG_DATA_URL, mime_type: "image/png" }),
      },
      env
    );
    expect(okUploadRes.status).toBe(201);
    const { photo } = (await okUploadRes.json()) as { photo: { id: string; url: string } };

    const getPhotoRes = await app.request(
      `http://localhost${photo.url}`,
      { headers: { Cookie: `ab_session=${session.token}` } },
      env
    );
    expect(getPhotoRes.status).toBe(200);
    expect(getPhotoRes.headers.get("Content-Type")).toBe("image/png");
    expect(getPhotoRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(getPhotoRes.headers.get("Content-Security-Policy")).toBe("default-src 'none'; sandbox");
    expect(getPhotoRes.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("SEC-06: blocca SSRF e cross-tenant takeover su /api/push/subscribe", async () => {
    expect(validateWebPushEndpoint("http://fcm.googleapis.com/fcm/send/123")).toBe(false);
    expect(validateWebPushEndpoint("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(validateWebPushEndpoint("https://127.0.0.1:8080/hook")).toBe(false);
    expect(validateWebPushEndpoint("https://localhost/hook")).toBe(false);
    expect(validateWebPushEndpoint("https://evil.example.com/push")).toBe(false);
    expect(validateWebPushEndpoint("https://fcm.googleapis.com/fcm/send/valid-token")).toBe(true);
    expect(validateWebPushEndpoint("https://web.push.apple.com/Q123")).toBe(true);
    expect(validateWebPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(
      true
    );

    const sessions = new Map<string, { user_id: string; studio_id: string; expires_at: string }>();
    const subs = new Map<string, string>([
      ["https://fcm.googleapis.com/fcm/send/tenant-b-sub", "studio-B"],
    ]);

    const db = {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            return {
              async first<T = Record<string, unknown>>() {
                if (sql.includes("FROM sessions WHERE id = ?")) {
                  return (sessions.get(String(args[0])) ?? null) as T | null;
                }
                if (sql.includes("SELECT studio_id FROM push_subscriptions WHERE endpoint = ?")) {
                  const owner = subs.get(String(args[0]));
                  return (owner ? { studio_id: owner } : null) as T | null;
                }
                return null;
              },
              async run() {
                if (sql.includes("INSERT INTO sessions")) {
                  sessions.set(String(args[0]), {
                    user_id: String(args[1]),
                    studio_id: String(args[2]),
                    expires_at: String(args[3]),
                  });
                }
                return { meta: { changes: 1 } };
              },
            };
          },
        };
      },
    } as unknown as D1Database;

    const sessionA = await createSession(db, "user-A", "studio-A");
    const env = { DB: db } as AppBindings;

    const ssrfRes = await app.request(
      "http://localhost/api/push/subscribe",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `ab_session=${sessionA.token}`,
        },
        body: JSON.stringify({
          endpoint: "https://evil.attacker.io/collect-vapid-jwt",
          keys: { p256dh: "key1", auth: "auth1" },
        }),
      },
      env
    );
    expect(ssrfRes.status).toBe(400);

    const hijackRes = await app.request(
      "http://localhost/api/push/subscribe",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `ab_session=${sessionA.token}`,
        },
        body: JSON.stringify({
          endpoint: "https://fcm.googleapis.com/fcm/send/tenant-b-sub",
          keys: { p256dh: "key1", auth: "auth1" },
        }),
      },
      env
    );
    expect(hijackRes.status).toBe(409);
  });

  it("SEC-08 & SEC-11: impedisce double-booking/fuori-orario, servizi inattivi, spam disdette e parametri malformati", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-26T10:00:00.000Z"));
    try {
      let apptStatus = "booked";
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

    const sessions = new Map<string, { user_id: string; studio_id: string; expires_at: string }>();

    const db = {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            return {
              async first<T = Record<string, unknown>>() {
                if (sql.includes("FROM sessions WHERE id = ?")) {
                  return (sessions.get(String(args[0])) ?? null) as T | null;
                }
                if (sql.includes("FROM studios WHERE slug = ?")) {
                  return studioRow as unknown as T;
                }
                if (sql.includes("FROM services WHERE id = ?")) {
                  if (args[0] === "srv-inactive") {
                    return {
                      id: "srv-inactive",
                      studio_id: "studio-1",
                      name: "Vecchio Trattamento",
                      price_cents: 4000,
                      duration_minutes: 60,
                      is_refill: 0,
                      refill_weeks_recommended: null,
                      active: 0,
                      sort_order: 2,
                    } as unknown as T;
                  }
                  return {
                    id: "srv-1",
                    studio_id: "studio-1",
                    name: "Laminazione",
                    price_cents: 5000,
                    duration_minutes: 60,
                    is_refill: 0,
                    refill_weeks_recommended: null,
                    active: 1,
                    sort_order: 1,
                  } as unknown as T;
                }
                if (sql.includes("WHERE a.manage_token = ?")) {
                  return {
                    id: "appt-1",
                    studio_id: "studio-1",
                    starts_at: "2026-12-03T10:00:00.000Z",
                    status: apptStatus,
                    client_name: "Giulia",
                    owner_alert_whatsapp: null,
                    booking_rules_json: JSON.stringify({ cancel_notice_hours: 24 }),
                  } as unknown as T;
                }
                return null;
              },
              async all<T = Record<string, unknown>>() {
                if (sql.includes("FROM appointments a")) {
                  // Slot 2026-12-01T09:00:00.000Z (10:00 Rome) già occupato!
                  return {
                    results: [
                      {
                        id: "existing-appt",
                        studio_id: "studio-1",
                        client_id: "c1",
                        starts_at: "2026-12-01T09:00:00.000Z",
                        ends_at: "2026-12-01T10:00:00.000Z",
                        price_cents: 5000,
                        source: "manual",
                        status: "booked",
                        manage_token: "tok",
                        created_at: "2026-11-26T10:00:00.000Z",
                      },
                    ] as unknown as T[],
                  };
                }
                return { results: [] as T[] };
              },
              async run() {
                if (sql.includes("INSERT INTO sessions")) {
                  sessions.set(String(args[0]), {
                    user_id: String(args[1]),
                    studio_id: String(args[2]),
                    expires_at: String(args[3]),
                  });
                }
                if (sql.includes("SET status = 'cancelled_early'")) {
                  if (apptStatus === "cancelled_early") {
                    return { meta: { changes: 0 } };
                  }
                  apptStatus = "cancelled_early";
                  return { meta: { changes: 1 } };
                }
                return { meta: { changes: 1 } };
              },
            };
          },
        };
      },
    } as unknown as D1Database;

    const session = await createSession(db, "user-1", "studio-1");
    const env = { DB: db } as AppBindings;

    // 1. Tentativo double-booking su slot occupato -> 409
    const doubleBookRes = await app.request(
      "http://localhost/api/public/studio/studio-test/book",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_id: "srv-1",
          starts_at: "2026-12-01T09:00:00.000Z",
          full_name: "Anna Verdi",
          phone: "3339876543",
          privacy_acknowledged: true,
        }),
      },
      env
    );
    expect(doubleBookRes.status).toBe(409);

    // 2. Tentativo prenotazione alle 03:00 di notte (fuori orario) -> 409
    const nightBookRes = await app.request(
      "http://localhost/api/public/studio/studio-test/book",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_id: "srv-1",
          starts_at: "2026-12-01T02:00:00.000Z",
          full_name: "Anna Verdi",
          phone: "3339876543",
          privacy_acknowledged: true,
        }),
      },
      env
    );
    expect(nightBookRes.status).toBe(409);

    // 3. Tentativo prenotazione servizio disattivato -> 404
    const inactiveSrvRes = await app.request(
      "http://localhost/api/public/studio/studio-test/book",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_id: "srv-inactive",
          starts_at: "2026-12-01T13:00:00.000Z",
          full_name: "Anna Verdi",
          phone: "3339876543",
          privacy_acknowledged: true,
        }),
      },
      env
    );
    expect(inactiveSrvRes.status).toBe(404);

    // 4. Doppia chiamata a cancel: la prima -> 200, la seconda -> 400 (niente spam notifiche)
    const cancel1 = await app.request(
      "http://localhost/api/public/manage/tok-abc/cancel",
      { method: "POST" },
      env
    );
    expect(cancel1.status).toBe(200);

    const cancel2 = await app.request(
      "http://localhost/api/public/manage/tok-abc/cancel",
      { method: "POST" },
      env
    );
    expect(cancel2.status).toBe(400);

    // 5. Wildcard injection su /api/finance?period=% e date malformata su /slots -> 400
    const badFinance = await app.request(
      "http://localhost/api/finance?period=%25",
      { headers: { Cookie: `ab_session=${session.token}` } },
      env
    );
    expect(badFinance.status).toBe(400);

    const badSlotsDate = await app.request(
      "http://localhost/api/public/studio/studio-test/slots?date=not-a-date&serviceId=srv-1",
      {},
      env
    );
    expect(badSlotsDate.status).toBe(400);
    } finally {
      vi.useRealTimers();
    }
  });

  it("SEC-07 & SEC-12: verifica presenza di public/_headers con CSP rigorosa e workersDev=false", () => {
    const headersFile = readFileSync(join(process.cwd(), "public", "_headers"), "utf8");
    expect(headersFile).toContain("Content-Security-Policy:");
    expect(headersFile).toContain("script-src 'self'");
    expect(headersFile).not.toContain("unsafe-eval");
    expect(headersFile).toContain("frame-ancestors 'none'");
    expect(headersFile).toContain("X-Content-Type-Options: nosniff");
    expect(headersFile).toContain("Strict-Transport-Security:");

    const cfConfig = readFileSync(join(process.cwd(), "cloudflare.config.ts"), "utf8");
    expect(cfConfig).toContain("workersDev: false");
  });
});
