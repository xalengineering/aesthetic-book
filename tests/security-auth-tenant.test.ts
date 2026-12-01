import { describe, it, expect } from "vitest";
import { app } from "../src/server/index";
import { createSession, hashPassword, hashSessionToken, verifyPassword } from "../src/server/auth";
import type { AppBindings } from "../src/server/env";
import { DEFAULT_BOOKING_RULES, DEFAULT_OPENING_HOURS } from "../src/shared/types";

function createSecurityMockDb() {
  const sessions = new Map<string, { user_id: string; studio_id: string; expires_at: string }>();
  const rateLimits = new Map<string, { count: number; window_reset_at: number }>();
  const auditEvents: Array<{ studioId: string | null; eventType: string; meta: string }> = [];
  const studios = new Map<string, Record<string, unknown>>([
    [
      "studio-A",
      {
        id: "studio-A",
        owner_user_id: "user-A",
        name: "Studio Alpha",
        slug: "studio-alpha",
        category: "lash",
        assistant_name: "Nina",
        timezone: "Europe/Rome",
        opening_hours_json: JSON.stringify(DEFAULT_OPENING_HOURS),
        booking_rules_json: JSON.stringify(DEFAULT_BOOKING_RULES),
        ig_account_id: "17841400001",
        owner_alert_whatsapp: null,
        plan_tier: "pilot",
        monthly_wa_reminder_cap: 100,
        created_at: "2026-11-26T10:00:00.000Z",
      },
    ],
    [
      "studio-B",
      {
        id: "studio-B",
        owner_user_id: "user-B",
        name: "Studio Beta",
        slug: "studio-beta",
        category: "nail",
        assistant_name: "Chiara",
        timezone: "Europe/Rome",
        opening_hours_json: JSON.stringify(DEFAULT_OPENING_HOURS),
        booking_rules_json: JSON.stringify(DEFAULT_BOOKING_RULES),
        ig_account_id: "17841400002",
        owner_alert_whatsapp: null,
        plan_tier: "pilot",
        monthly_wa_reminder_cap: 100,
        created_at: "2026-11-26T10:00:00.000Z",
      },
    ],
  ]);

  const clients = new Map<string, { id: string; studio_id: string; full_name: string }>([
    ["client-A1", { id: "client-A1", studio_id: "studio-A", full_name: "Cliente Alpha" }],
    ["client-B1", { id: "client-B1", studio_id: "studio-B", full_name: "Cliente Segreta Beta" }],
  ]);

  const makeStmt = (sql: string, args: unknown[] = []) => ({
    bind(...bound: unknown[]) {
      return makeStmt(sql, bound);
    },
    async first<T = Record<string, unknown>>() {
      if (sql.includes("FROM sessions WHERE id = ?")) {
        return (sessions.get(String(args[0])) ?? null) as T | null;
      }
      if (sql.includes("FROM rate_limits WHERE key = ?")) {
        return (rateLimits.get(String(args[0])) ?? null) as T | null;
      }
      if (sql.includes("FROM studios WHERE id = ?")) {
        return (studios.get(String(args[0])) ?? null) as T | null;
      }
      if (sql.includes("FROM studios WHERE ig_account_id = ? AND id != ?")) {
        const igId = String(args[0]);
        const currentStudioId = String(args[1]);
        for (const s of studios.values()) {
          if (s.ig_account_id === igId && s.id !== currentStudioId) {
            return { id: s.id } as T;
          }
        }
        return null;
      }
      if (sql.includes("FROM clients WHERE id = ? AND studio_id = ?")) {
        const c = clients.get(String(args[0]));
        if (c && c.studio_id === String(args[1])) {
          return {
            ...c,
            phone_e164: "+393331112222",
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
            booking_blocked: 0,
            created_at: "2026-11-26T10:00:00.000Z",
          } as unknown as T;
        }
        return null;
      }
      if (sql.includes("SELECT id, password_hash FROM users WHERE email = ?")) {
        return null;
      }
      return null;
    },
    async all<T = Record<string, unknown>>() {
      return { results: [] as T[] };
    },
    async run() {
      if (sql.includes("INSERT INTO sessions")) {
        sessions.set(String(args[0]), {
          user_id: String(args[1]),
          studio_id: String(args[2]),
          expires_at: String(args[3]),
        });
        return { meta: { changes: 1 } };
      }
      if (sql.includes("DELETE FROM sessions WHERE id = ?")) {
        const deleted = sessions.delete(String(args[0]));
        return { meta: { changes: deleted ? 1 : 0 } };
      }
      if (sql.includes("DELETE FROM sessions WHERE user_id = ?")) {
        let count = 0;
        for (const [k, v] of sessions.entries()) {
          if (v.user_id === String(args[0])) {
            sessions.delete(k);
            count++;
          }
        }
        return { meta: { changes: count } };
      }
      if (sql.includes("INSERT INTO rate_limits")) {
        rateLimits.set(String(args[0]), {
          count: 1,
          window_reset_at: Number(args[1]),
        });
        return { meta: { changes: 1 } };
      }
      if (sql.includes("UPDATE rate_limits SET count = count + 1")) {
        const entry = rateLimits.get(String(args[0]));
        if (entry) entry.count += 1;
        return { meta: { changes: entry ? 1 : 0 } };
      }
      if (sql.includes("INSERT INTO security_audit_logs")) {
        auditEvents.push({
          studioId: (args[1] as string | null) ?? null,
          eventType: String(args[2]),
          meta: String(args[4]),
        });
        return { meta: { changes: 1 } };
      }
      if (sql.includes("UPDATE studios")) {
        const id = String(args[9]);
        const s = studios.get(id);
        if (s) {
          s.name = args[0];
          s.category = args[1];
          s.assistant_name = args[2];
          s.ig_account_id = args[6];
        }
        return { meta: { changes: 1 } };
      }
      return { meta: { changes: 1 } };
    },
  });

  const db = {
    prepare(sql: string) {
      return makeStmt(sql);
    },
  } as unknown as D1Database;

  return { db, sessions, rateLimits, auditEvents };
}

describe("Cybersecurity Suite — Auth, Sessions, Fail-Closed & Multi-Tenant IDOR", () => {
  it("SEC-01 & SEC-02: blocca in fail-closed (503/401) cron e webhook Meta senza segreti o con firma errata", async () => {
    const { db } = createSecurityMockDb();
    const unconfiguredEnv = { DB: db } as AppBindings;

    const cronNoSecret = await app.request(
      "http://localhost/api/cron/reminders",
      { method: "POST" },
      unconfiguredEnv
    );
    expect(cronNoSecret.status).toBe(503);

    const retentionNoSecret = await app.request(
      "http://localhost/api/cron/retention",
      { method: "POST" },
      unconfiguredEnv
    );
    expect(retentionNoSecret.status).toBe(503);

    const waPostNoSecret = await app.request(
      "http://localhost/api/webhooks/whatsapp",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entry: [] }),
      },
      unconfiguredEnv
    );
    expect(waPostNoSecret.status).toBe(503);

    const waGetFallbackRemoved = await app.request(
      "http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=aesthetic-book-verify-token&hub.challenge=123",
      {},
      unconfiguredEnv
    );
    expect(waGetFallbackRemoved.status).toBe(503);

    const igPostNoSecret = await app.request(
      "http://localhost/api/webhooks/instagram",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ object: "instagram", entry: [] }),
      },
      unconfiguredEnv
    );
    expect(igPostNoSecret.status).toBe(503);

    const cronBadSecret = await app.request(
      "http://localhost/api/cron/reminders",
      { method: "POST", headers: { "x-cron-secret": "wrong" } },
      { DB: db, CRON_SECRET: "real-cron-secret-xyz" } as AppBindings
    );
    expect(cronBadSecret.status).toBe(401);
  });

  it("SEC-10: salva in D1 solo SHA-256(token), usa __Host-ab_session su HTTPS e supporta logout-all", async () => {
    const { db, sessions } = createSecurityMockDb();
    const created = await createSession(db, "user-A", "studio-A");

    expect(created.token).toHaveLength(48);
    expect(created.tokenHash).toHaveLength(64);
    expect(created.tokenHash).toBe(await hashSessionToken(created.token));
    expect(sessions.has(created.token)).toBe(false);
    expect(sessions.has(created.tokenHash)).toBe(true);

    const meRes = await app.request(
      "https://aesthetic-book.com/api/auth/me",
      { headers: { Cookie: `__Host-ab_session=${created.token}` } },
      { DB: db } as AppBindings
    );
    expect(meRes.status).toBe(200);
    expect(meRes.headers.get("Strict-Transport-Security")).toContain("max-age=31536000");
    expect(meRes.headers.get("Cache-Control")).toBe("no-store");

    const logoutAllRes = await app.request(
      "https://aesthetic-book.com/api/auth/logout-all",
      {
        method: "POST",
        headers: {
          Cookie: `__Host-ab_session=${created.token}`,
          Origin: "https://aesthetic-book.com",
        },
      },
      { DB: db } as AppBindings
    );
    expect(logoutAllRes.status).toBe(200);
    expect(sessions.size).toBe(0);
  });

  it("SEC-10: verifyPassword rifiuta hash corrotti o con iterazioni fuori range", async () => {
    const validHash = await hashPassword("SuperSecretPassword123!");
    expect(await verifyPassword("SuperSecretPassword123!", validHash)).toBe(true);
    expect(await verifyPassword("WrongPassword123!", validHash)).toBe(false);
    expect(await verifyPassword("x", "pbkdf2_sha256$10$00112233445566778899aabbccddeeff$" + "a".repeat(64))).toBe(
      false
    );
    expect(await verifyPassword("x", "pbkdf2_sha256$100000$zzzz$abcd")).toBe(false);
  });

  it("SEC-03 & SEC-04: blocca IDOR cross-tenant su client_id in POST /api/appointments e hijack di ig_account_id", async () => {
    const { db } = createSecurityMockDb();
    const sessionA = await createSession(db, "user-A", "studio-A");
    const env = { DB: db } as AppBindings;

    // Studio A prova a creare un appuntamento legandolo a client-B1 (di Studio B)
    const idorAttempt = await app.request(
      "http://localhost/api/appointments",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `ab_session=${sessionA.token}`,
        },
        body: JSON.stringify({
          client_id: "client-B1",
          starts_at: "2026-12-03T10:00:00.000Z",
        }),
      },
      env
    );
    expect(idorAttempt.status).toBe(404);

    // Studio A prova a registrare l'ig_account_id appartenente a Studio B
    const igHijackAttempt = await app.request(
      "http://localhost/api/studio",
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: `ab_session=${sessionA.token}`,
        },
        body: JSON.stringify({
          ig_account_id: "17841400002",
        }),
      },
      env
    );
    expect(igHijackAttempt.status).toBe(409);
  });

  it("SEC-07: blocca attacchi CSRF cross-site / Origin malevola e Content-Type form-urlencoded", async () => {
    const { db } = createSecurityMockDb();
    const sessionA = await createSession(db, "user-A", "studio-A");
    const env = { DB: db, APP_BASE_URL: "https://aesthetic-book.com" } as AppBindings;

    const crossSiteFetch = await app.request(
      "https://aesthetic-book.com/api/studio",
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: `__Host-ab_session=${sessionA.token}`,
          "Sec-Fetch-Site": "cross-site",
        },
        body: JSON.stringify({ name: "Hacked" }),
      },
      env
    );
    expect(crossSiteFetch.status).toBe(403);

    const evilOrigin = await app.request(
      "https://aesthetic-book.com/api/studio",
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: `__Host-ab_session=${sessionA.token}`,
          Origin: "https://evil-attacker.example",
        },
        body: JSON.stringify({ name: "Hacked" }),
      },
      env
    );
    expect(evilOrigin.status).toBe(403);

    const formCsrf = await app.request(
      "https://aesthetic-book.com/api/auth/logout",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Cookie: `__Host-ab_session=${sessionA.token}`,
          Origin: "https://aesthetic-book.com",
        },
        body: "a=1",
      },
      env
    );
    expect(formCsrf.status).toBe(415);
  });

  it("SEC-08: applica rate limiting su login studio e login admin registrando eventi di audit", async () => {
    const { db, auditEvents } = createSecurityMockDb();
    const env = { DB: db, PLATFORM_ADMIN_SECRET: "top-secret-admin-key" } as AppBindings;

    // 5 tentativi admin login falliti -> 401, il 6° dallo stesso IP -> 429
    for (let i = 0; i < 5; i++) {
      const r = await app.request(
        "http://localhost/api/admin/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "203.0.113.50",
          },
          body: JSON.stringify({ secret: "wrong" }),
        },
        env
      );
      expect(r.status).toBe(401);
    }

    const throttledAdmin = await app.request(
      "http://localhost/api/admin/login",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "203.0.113.50",
        },
        body: JSON.stringify({ secret: "top-secret-admin-key" }),
      },
      env
    );
    expect(throttledAdmin.status).toBe(429);
    expect(throttledAdmin.headers.get("Retry-After")).toBeTruthy();
    expect(auditEvents.some((e) => e.eventType === "admin_login_failed")).toBe(true);

    // 8 tentativi login sulla stessa email -> il 9° -> 429
    for (let i = 0; i < 8; i++) {
      const r = await app.request(
        "http://localhost/api/auth/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": `198.51.100.${i + 1}`,
          },
          body: JSON.stringify({ email: "target@example.com", password: "wrong" }),
        },
        env
      );
      expect(r.status).toBe(401);
    }

    const throttledEmailLogin = await app.request(
      "http://localhost/api/auth/login",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "198.51.100.200",
        },
        body: JSON.stringify({ email: "target@example.com", password: "wrong" }),
      },
      env
    );
    expect(throttledEmailLogin.status).toBe(429);
  });
});
