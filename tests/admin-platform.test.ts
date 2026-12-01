import { describe, it, expect } from "vitest";
import { app } from "../src/server/index";
import type { AppBindings } from "../src/server/env";

interface InviteRow {
  code: string;
  note: string | null;
  max_uses: number;
  used_count: number;
  active: number;
  expires_at: string | null;
  created_at: string;
}

interface WaitlistRow {
  id: string;
  email: string;
  studio_name: string;
  category: string;
  instagram_handle: string | null;
  whatsapp_phone: string | null;
  notes: string | null;
  status: "pending" | "invited" | "archived";
  created_at: string;
}

function createAdminMockDb(options?: {
  invites?: InviteRow[];
  waitlist?: WaitlistRow[];
  simulateFirstInsertCollision?: boolean;
}) {
  const invites = new Map<string, InviteRow>(
    (options?.invites || []).map((i) => [i.code.toUpperCase(), { ...i }])
  );
  const waitlist = new Map<string, WaitlistRow>(
    (options?.waitlist || []).map((w) => [w.id, { ...w }])
  );
  let remainingCollisions = options?.simulateFirstInsertCollision ? 1 : 0;
  let insertAttempts = 0;

  const makeStmt = (sql: string, args: unknown[] = []) => ({
    bind(...boundArgs: unknown[]) {
      return makeStmt(sql, boundArgs);
    },
    async first<T = Record<string, unknown>>() {
      if (sql.includes("FROM invite_codes WHERE code = ?")) {
        const key = String(args[0] || "").toUpperCase();
        return (invites.get(key) ?? null) as T | null;
      }
      if (sql.includes("FROM waitlist_leads WHERE id = ?")) {
        const id = String(args[0] || "");
        return (waitlist.get(id) ?? null) as T | null;
      }
      return null;
    },
    async all<T = Record<string, unknown>>() {
      if (sql.includes("FROM invite_codes")) {
        return { results: Array.from(invites.values()) as unknown as T[] };
      }
      if (sql.includes("FROM waitlist_leads")) {
        return { results: Array.from(waitlist.values()) as unknown as T[] };
      }
      if (sql.includes("FROM studios s")) {
        return {
          results: [
            {
              id: "studio-1",
              name: "Lashesmakerkia Sassuolo",
              slug: "lashesmakerkia-sassuolo",
              category: "lash",
              plan_tier: "pilot",
              monthly_wa_reminder_cap: 100,
              invite_code_used: "AB-TEST-1234",
              created_at: "2026-11-26T10:00:00.000Z",
              owner_email: "chiara@example.com",
              wa_utility_sent: 12,
              ai_turns_count: 8,
            },
          ] as unknown as T[],
        };
      }
      return { results: [] as T[] };
    },
    async run() {
      if (sql.includes("INSERT INTO invite_codes")) {
        insertAttempts += 1;
        if (remainingCollisions > 0) {
          remainingCollisions -= 1;
          throw new Error("UNIQUE constraint failed: invite_codes.code");
        }
        const code = String(args[0]).toUpperCase();
        if (invites.has(code)) {
          throw new Error("UNIQUE constraint failed: invite_codes.code");
        }
        invites.set(code, {
          code,
          note: (args[1] as string | null) ?? null,
          max_uses: Number(args[2]),
          used_count: 0,
          active: 1,
          expires_at: (args[3] as string | null) ?? null,
          created_at: String(args[4]),
        });
        return { meta: { changes: 1 } };
      }
      if (sql.includes("UPDATE invite_codes SET active = ? WHERE code = ?")) {
        const active = Number(args[0]);
        const code = String(args[1]).toUpperCase();
        const row = invites.get(code);
        if (!row) return { meta: { changes: 0 } };
        row.active = active;
        return { meta: { changes: 1 } };
      }
      if (sql.includes("UPDATE waitlist_leads SET status = 'invited' WHERE id = ?")) {
        const id = String(args[0]);
        const lead = waitlist.get(id);
        if (!lead) return { meta: { changes: 0 } };
        lead.status = "invited";
        return { meta: { changes: 1 } };
      }
      if (sql.includes("UPDATE waitlist_leads SET status = ? WHERE id = ?")) {
        const status = args[0] as WaitlistRow["status"];
        const id = String(args[1]);
        const lead = waitlist.get(id);
        if (!lead) return { meta: { changes: 0 } };
        lead.status = status;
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

  return { db, invites, waitlist, getInsertAttempts: () => insertAttempts };
}

function extractCookie(setCookieHeader: string | null): string {
  if (!setCookieHeader) return "";
  return setCookieHeader.split(";")[0] || "";
}

describe("Platform Admin Console (/api/admin/*)", () => {
  it("restituisce 503 se PLATFORM_ADMIN_SECRET non è configurato, 401 se errato, 200 con cookie valido", async () => {
    const { db } = createAdminMockDb();

    const unconfigured = await app.request(
      "http://localhost/api/admin/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: "anything" }),
      },
      { DB: db } as AppBindings
    );
    expect(unconfigured.status).toBe(503);

    const env = { DB: db, PLATFORM_ADMIN_SECRET: "super-admin-secret-2026" } as AppBindings;

    const wrong = await app.request(
      "http://localhost/api/admin/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: "wrong-secret" }),
      },
      env
    );
    expect(wrong.status).toBe(401);

    const noCookieInvites = await app.request("http://localhost/api/admin/invites", {}, env);
    expect(noCookieInvites.status).toBe(401);

    const loginRes = await app.request(
      "http://localhost/api/admin/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: "super-admin-secret-2026" }),
      },
      env
    );
    expect(loginRes.status).toBe(200);
    const cookie = extractCookie(loginRes.headers.get("set-cookie"));
    expect(cookie).toContain("ab_admin_session=");

    const sessionRes = await app.request(
      "http://localhost/api/admin/session",
      { headers: { Cookie: cookie } },
      env
    );
    expect(sessionRes.status).toBe(200);
    expect(await sessionRes.json()).toEqual({ authenticated: true, configured: true });
  });

  it("genera codici random univoci ritentando su collisione UNIQUE e calcola tutti gli stati", async () => {
    const { db, getInsertAttempts } = createAdminMockDb({
      simulateFirstInsertCollision: true,
      invites: [
        {
          code: "AB-VALI-D001",
          note: "Valido",
          max_uses: 3,
          used_count: 1,
          active: 1,
          expires_at: "2099-12-31T23:59:59.000Z",
          created_at: "2026-11-27T10:00:00.000Z",
        },
        {
          code: "AB-EXHA-0002",
          note: "Esaurito",
          max_uses: 1,
          used_count: 1,
          active: 1,
          expires_at: null,
          created_at: "2026-11-27T09:00:00.000Z",
        },
        {
          code: "AB-EXPI-0003",
          note: "Scaduto",
          max_uses: 2,
          used_count: 0,
          active: 1,
          expires_at: "2020-01-01T00:00:00.000Z",
          created_at: "2026-11-27T08:00:00.000Z",
        },
        {
          code: "AB-DISA-0004",
          note: "Disattivato",
          max_uses: 2,
          used_count: 0,
          active: 0,
          expires_at: null,
          created_at: "2026-11-27T07:00:00.000Z",
        },
      ],
    });
    const env = { DB: db, PLATFORM_ADMIN_SECRET: "admin-key" } as AppBindings;

    const loginRes = await app.request(
      "http://localhost/api/admin/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: "admin-key" }),
      },
      env
    );
    const cookie = extractCookie(loginRes.headers.get("set-cookie"));

    const createRes = await app.request(
      "http://localhost/api/admin/invites",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify({ note: "Elena Bologna", maxUses: 2, expiresAt: "2027-01-15" }),
      },
      env
    );
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as {
      invite: { code: string; status: string; max_uses: number; expires_at: string };
    };
    expect(createdBody.invite.code).toMatch(/^AB-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(createdBody.invite.status).toBe("valid");
    expect(createdBody.invite.max_uses).toBe(2);
    expect(createdBody.invite.expires_at).toBe("2027-01-15T23:59:59.000Z");
    expect(getInsertAttempts()).toBe(2);

    const listRes = await app.request(
      "http://localhost/api/admin/invites",
      { headers: { Cookie: cookie } },
      env
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      invites: Array<{ code: string; status: string }>;
    };
    const byCode = new Map(listBody.invites.map((i) => [i.code, i.status]));
    expect(byCode.get("AB-VALI-D001")).toBe("valid");
    expect(byCode.get("AB-EXHA-0002")).toBe("exhausted");
    expect(byCode.get("AB-EXPI-0003")).toBe("expired");
    expect(byCode.get("AB-DISA-0004")).toBe("disabled");

    const disableRes = await app.request(
      `http://localhost/api/admin/invites/${createdBody.invite.code}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify({ active: false }),
      },
      env
    );
    expect(disableRes.status).toBe(200);
    expect(((await disableRes.json()) as { invite: { status: string } }).invite.status).toBe(
      "disabled"
    );
  });

  it("approva lead waitlist generando codice random e legge studi con metriche", async () => {
    const { db, waitlist, invites } = createAdminMockDb({
      waitlist: [
        {
          id: "lead-1",
          email: "elena@example.com",
          studio_name: "Elena Lash",
          category: "lash",
          instagram_handle: "elena.lash",
          whatsapp_phone: "+393331234567",
          notes: null,
          status: "pending",
          created_at: "2026-11-27T11:00:00.000Z",
        },
      ],
    });
    const env = {
      DB: db,
      PLATFORM_ADMIN_SECRET: "admin-key",
      BETA_INVITE_CODE: "MASTER",
    } as AppBindings;

    const loginRes = await app.request(
      "http://localhost/api/admin/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: "admin-key" }),
      },
      env
    );
    const cookie = extractCookie(loginRes.headers.get("set-cookie"));

    const approveRes = await app.request(
      "http://localhost/api/admin/waitlist/lead-1/approve",
      { method: "POST", headers: { Cookie: cookie } },
      env
    );
    expect(approveRes.status).toBe(201);
    const approveBody = (await approveRes.json()) as {
      invite: { code: string; max_uses: number; note: string };
      status: string;
    };
    expect(approveBody.status).toBe("invited");
    expect(approveBody.invite.code).toMatch(/^AB-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(approveBody.invite.max_uses).toBe(1);
    expect(approveBody.invite.note).toContain("Elena Lash");
    expect(waitlist.get("lead-1")?.status).toBe("invited");
    expect(invites.has(approveBody.invite.code)).toBe(true);

    const studiosRes = await app.request(
      "http://localhost/api/admin/studios",
      { headers: { Cookie: cookie } },
      env
    );
    expect(studiosRes.status).toBe(200);
    const studiosBody = (await studiosRes.json()) as {
      studios: Array<{ name: string; wa_utility_sent: number }>;
      registrationMode: string;
      hasMasterInviteCode: boolean;
    };
    expect(studiosBody.registrationMode).toBe("invite_only");
    expect(studiosBody.hasMasterInviteCode).toBe(true);
    expect(studiosBody.studios[0]?.name).toBe("Lashesmakerkia Sassuolo");
    expect(studiosBody.studios[0]?.wa_utility_sent).toBe(12);
  });
});
