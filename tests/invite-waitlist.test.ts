import { describe, it, expect } from "vitest";
import { app } from "../src/server/index";
import type { AppBindings } from "../src/server/env";
import { DEFAULT_BOOKING_RULES, DEFAULT_OPENING_HOURS } from "../src/shared/types";

interface InviteRow {
  code: string;
  max_uses: number;
  used_count: number;
  active: number;
  expires_at: string | null;
}

interface WaitlistRow {
  id: string;
  email: string;
  studio_name: string;
  category: string;
  instagram_handle: string | null;
  whatsapp_phone: string | null;
  notes: string | null;
}

function createMockDb(options?: {
  invites?: InviteRow[];
  existingUserEmails?: string[];
  waitlist?: WaitlistRow[];
}) {
  const invites = new Map<string, InviteRow>(
    (options?.invites || []).map((i) => [i.code.toUpperCase(), { ...i }])
  );
  const existingUsers = new Set(
    (options?.existingUserEmails || []).map((e) => e.toLowerCase())
  );
  const waitlist = new Map<string, WaitlistRow>(
    (options?.waitlist || []).map((w) => [w.email.toLowerCase(), { ...w }])
  );
  const insertedStudios: Array<{ id: string; inviteCodeUsed: string | null }> = [];
  let createdStudioRow: Record<string, unknown> | null = null;

  const makeStmt = (sql: string, args: unknown[] = []) => ({
    bind(...boundArgs: unknown[]) {
      return makeStmt(sql, boundArgs);
    },
    async first<T = Record<string, unknown>>() {
      if (sql.includes("FROM invite_codes WHERE UPPER(code) = ?")) {
        const key = String(args[0] || "").toUpperCase();
        return (invites.get(key) ?? null) as T | null;
      }
      if (sql.includes("SELECT id FROM users WHERE email = ?")) {
        const email = String(args[0] || "").toLowerCase();
        return (existingUsers.has(email) ? { id: "existing-user" } : null) as T | null;
      }
      if (sql.includes("SELECT id FROM studios WHERE slug = ?")) {
        return null;
      }
      if (sql.includes("FROM studios WHERE id = ?")) {
        return createdStudioRow as T | null;
      }
      if (sql.includes("SELECT id FROM waitlist_leads WHERE email = ?")) {
        const email = String(args[0] || "").toLowerCase();
        const found = waitlist.get(email);
        return (found ? { id: found.id } : null) as T | null;
      }
      return null;
    },
    async all<T = Record<string, unknown>>() {
      return { results: [] as T[] };
    },
    async run() {
      if (sql.includes("UPDATE invite_codes")) {
        const code = String(args[0] || "").toUpperCase();
        const nowIso = String(args[1] || "");
        const row = invites.get(code);
        if (
          row &&
          row.active === 1 &&
          row.used_count < row.max_uses &&
          (!row.expires_at || row.expires_at > nowIso)
        ) {
          row.used_count += 1;
          return { meta: { changes: 1 } };
        }
        return { meta: { changes: 0 } };
      }
      if (sql.includes("INSERT INTO users")) {
        existingUsers.add(String(args[1] || "").toLowerCase());
        return { meta: { changes: 1 } };
      }
      if (sql.includes("INSERT INTO studios")) {
        const id = String(args[0]);
        const inviteCodeUsed = (args[8] as string | null) ?? null;
        insertedStudios.push({ id, inviteCodeUsed });
        createdStudioRow = {
          id,
          owner_user_id: String(args[1]),
          name: String(args[2]),
          slug: String(args[3]),
          category: String(args[4]),
          assistant_name: "Chiara",
          timezone: "Europe/Rome",
          opening_hours_json: JSON.stringify(DEFAULT_OPENING_HOURS),
          booking_rules_json: JSON.stringify(DEFAULT_BOOKING_RULES),
          ig_account_id: null,
          owner_alert_whatsapp: args[7] ?? null,
          address_text: null,
          plan_tier: "pilot",
          monthly_wa_reminder_cap: 100,
          created_at: new Date().toISOString(),
        };
        return { meta: { changes: 1 } };
      }
      if (sql.includes("INSERT INTO waitlist_leads")) {
        const row: WaitlistRow = {
          id: String(args[0]),
          email: String(args[1]),
          studio_name: String(args[2]),
          category: String(args[3]),
          instagram_handle: (args[4] as string | null) ?? null,
          whatsapp_phone: (args[5] as string | null) ?? null,
          notes: (args[6] as string | null) ?? null,
        };
        waitlist.set(row.email.toLowerCase(), row);
        return { meta: { changes: 1 } };
      }
      return { meta: { changes: 1 } };
    },
  });

  const db = {
    prepare(sql: string) {
      return makeStmt(sql);
    },
    async batch(statements: Array<ReturnType<typeof makeStmt>>) {
      const results = [];
      for (const stmt of statements) {
        results.push(await stmt.run());
      }
      return results;
    },
  } as unknown as D1Database;

  return { db, invites, waitlist, insertedStudios };
}

function registerRequest(payload: Record<string, unknown>, env: AppBindings) {
  return app.request(
    "http://localhost/api/auth/register",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    env
  );
}

describe("Invite-Only Registration & Waitlist", () => {
  it("restituisce invite_only di default e open quando configurato", async () => {
    const defaultRes = await app.request(
      "http://localhost/api/auth/registration-config",
      {},
      {} as AppBindings
    );
    expect(defaultRes.status).toBe(200);
    expect(await defaultRes.json()).toEqual({ mode: "invite_only" });

    const openRes = await app.request(
      "http://localhost/api/auth/registration-config",
      {},
      { REGISTRATION_MODE: "open" } as AppBindings
    );
    expect(openRes.status).toBe(200);
    expect(await openRes.json()).toEqual({ mode: "open" });
  });

  it("blocca la registrazione (403) senza codice invito o con codice errato/esaurito/scaduto/inattivo", async () => {
    const { db } = createMockDb({
      invites: [
        { code: "EXHAUSTED-01", max_uses: 1, used_count: 1, active: 1, expires_at: null },
        {
          code: "EXPIRED-01",
          max_uses: 5,
          used_count: 0,
          active: 1,
          expires_at: "2020-01-01T00:00:00.000Z",
        },
        { code: "INACTIVE-01", max_uses: 5, used_count: 0, active: 0, expires_at: null },
      ],
    });
    const env = { DB: db, BETA_INVITE_CODE: "MASTER-SECRET" } as AppBindings;
    const basePayload = {
      email: "lash@example.com",
      password: "VeryStrongPassword123!",
      studioName: "Studio Sassuolo",
      privacy_accepted: true,
    };

    const missing = await registerRequest(basePayload, env);
    expect(missing.status).toBe(403);

    const wrong = await registerRequest({ ...basePayload, inviteCode: "WRONG-CODE" }, env);
    expect(wrong.status).toBe(403);

    const exhausted = await registerRequest({ ...basePayload, inviteCode: "EXHAUSTED-01" }, env);
    expect(exhausted.status).toBe(403);

    const expired = await registerRequest({ ...basePayload, inviteCode: "EXPIRED-01" }, env);
    expect(expired.status).toBe(403);

    const inactive = await registerRequest({ ...basePayload, inviteCode: "INACTIVE-01" }, env);
    expect(inactive.status).toBe(403);
  });

  it("consente registrazione con BETA_INVITE_CODE case-insensitive", async () => {
    const { db, insertedStudios } = createMockDb();
    const env = { DB: db, BETA_INVITE_CODE: "LASH-BETA-2026" } as AppBindings;

    const res = await registerRequest(
      {
        email: "chiara@example.com",
        password: "VeryStrongPassword123!",
        studioName: "Lash Studio Chiara",
        privacy_accepted: true,
        inviteCode: "  lash-beta-2026 ",
      },
      env
    );

    expect(res.status).toBe(201);
    expect(insertedStudios[0]?.inviteCodeUsed).toBe("LASH-BETA-2026");
  });

  it("consente registrazione con codice D1 e incrementa used_count (non lo consuma se email duplicata)", async () => {
    const { db, invites, insertedStudios } = createMockDb({
      invites: [{ code: "SASSUOLO-01", max_uses: 1, used_count: 0, active: 1, expires_at: null }],
      existingUserEmails: ["gia-registrata@example.com"],
    });
    const env = { DB: db } as AppBindings;

    const dupRes = await registerRequest(
      {
        email: "gia-registrata@example.com",
        password: "VeryStrongPassword123!",
        studioName: "Studio Dup",
        privacy_accepted: true,
        inviteCode: "sassuolo-01",
      },
      env
    );
    expect(dupRes.status).toBe(409);
    expect(invites.get("SASSUOLO-01")?.used_count).toBe(0);

    const okRes = await registerRequest(
      {
        email: "nuova@example.com",
        password: "VeryStrongPassword123!",
        studioName: "Studio Nuova",
        privacy_accepted: true,
        inviteCode: "sassuolo-01",
      },
      env
    );
    expect(okRes.status).toBe(201);
    expect(invites.get("SASSUOLO-01")?.used_count).toBe(1);
    expect(insertedStudios[0]?.inviteCodeUsed).toBe("SASSUOLO-01");

    const secondUseRes = await registerRequest(
      {
        email: "altra@example.com",
        password: "VeryStrongPassword123!",
        studioName: "Studio Altra",
        privacy_accepted: true,
        inviteCode: "SASSUOLO-01",
      },
      env
    );
    expect(secondUseRes.status).toBe(403);
  });

  it("consente registrazione senza codice quando REGISTRATION_MODE=open", async () => {
    const { db, insertedStudios } = createMockDb();
    const env = { DB: db, REGISTRATION_MODE: "open" } as AppBindings;

    const res = await registerRequest(
      {
        email: "open@example.com",
        password: "VeryStrongPassword123!",
        studioName: "Studio Open",
        privacy_accepted: true,
      },
      env
    );

    expect(res.status).toBe(201);
    expect(insertedStudios[0]?.inviteCodeUsed).toBeNull();
  });

  it("valida, registra e gestisce in modo idempotente le richieste su /api/waitlist", async () => {
    const { db, waitlist } = createMockDb();
    const env = { DB: db } as AppBindings;

    const badPrivacy = await app.request(
      "http://localhost/api/waitlist",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "lead@example.com",
          studioName: "Studio Nail",
          privacy_accepted: false,
        }),
      },
      env
    );
    expect(badPrivacy.status).toBe(400);

    const badEmail = await app.request(
      "http://localhost/api/waitlist",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "not-an-email",
          studioName: "Studio Nail",
          privacy_accepted: true,
        }),
      },
      env
    );
    expect(badEmail.status).toBe(400);

    const created = await app.request(
      "http://localhost/api/waitlist",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "Lead@Example.com",
          studioName: "Studio Nail Modena",
          category: "nail",
          instagramHandle: "@studionail.mo",
          whatsappPhone: "3331234567",
          privacy_accepted: true,
        }),
      },
      env
    );
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ ok: true, alreadyRegistered: false });
    expect(waitlist.get("lead@example.com")?.instagram_handle).toBe("studionail.mo");

    const duplicate = await app.request(
      "http://localhost/api/waitlist",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "lead@example.com",
          studioName: "Studio Nail Modena",
          privacy_accepted: true,
        }),
      },
      env
    );
    expect(duplicate.status).toBe(200);
    expect(await duplicate.json()).toMatchObject({ ok: true, alreadyRegistered: true });
  });
});
