import { describe, it, expect } from "vitest";
import { app } from "../src/server/index";
import { hashSessionToken } from "../src/server/auth";
import type { AppBindings } from "../src/server/env";

interface ConvRow {
  id: string;
  studio_id: string;
  channel: string;
}

interface MsgRow {
  id: string;
  conversation_id: string;
  body: string;
}

async function createInboxDeleteDb() {
  const tokenA = "tok-studio-a-secret";
  const tokenHashA = await hashSessionToken(tokenA);
  const sessions = new Map<string, { user_id: string; studio_id: string; expires_at: string }>([
    [
      tokenHashA,
      {
        user_id: "user-A",
        studio_id: "studio-A",
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      },
    ],
  ]);

  const conversations: ConvRow[] = [
    { id: "conv-a-ig", studio_id: "studio-A", channel: "instagram" },
    { id: "conv-a-sim-1", studio_id: "studio-A", channel: "web_sim" },
    { id: "conv-a-sim-2", studio_id: "studio-A", channel: "web_sim" },
    { id: "conv-b-ig", studio_id: "studio-B", channel: "instagram" },
    { id: "conv-b-sim", studio_id: "studio-B", channel: "web_sim" },
  ];

  const messages: MsgRow[] = [
    { id: "m1", conversation_id: "conv-a-ig", body: "Ciao IG" },
    { id: "m2", conversation_id: "conv-a-sim-1", body: "Sim 1" },
    { id: "m3", conversation_id: "conv-a-sim-2", body: "Sim 2" },
    { id: "m4", conversation_id: "conv-b-ig", body: "Ciao B" },
    { id: "m5", conversation_id: "conv-b-sim", body: "Sim B" },
  ];

  const makeStmt = (sql: string, args: unknown[] = []) => ({
    bind(...bound: unknown[]) {
      return makeStmt(sql, bound);
    },
    async first<T = Record<string, unknown>>() {
      if (sql.includes("FROM sessions")) {
        const s = sessions.get(String(args[0]));
        if (!s) return null;
        return {
          id: "sess-a",
          user_id: s.user_id,
          studio_id: s.studio_id,
          expires_at: s.expires_at,
          email: "a@studio.it",
        } as T;
      }
      if (sql.includes("SELECT id FROM conversations WHERE id = ? AND studio_id = ?")) {
        const found = conversations.find(
          (c) => c.id === args[0] && c.studio_id === args[1]
        );
        return (found ? { id: found.id } : null) as T | null;
      }
      return null;
    },
    async all<T = Record<string, unknown>>() {
      if (sql.includes("SELECT id FROM conversations WHERE studio_id = ? AND channel = 'web_sim'")) {
        return {
          results: conversations
            .filter((c) => c.studio_id === args[0] && c.channel === "web_sim")
            .map((c) => ({ id: c.id })) as T[],
        };
      }
      return { results: [] as T[] };
    },
    async run() {
      if (sql.startsWith("DELETE FROM messages WHERE conversation_id = ?")) {
        const targetConvId = String(args[0]);
        for (let i = messages.length - 1; i >= 0; i--) {
          if (messages[i].conversation_id === targetConvId) messages.splice(i, 1);
        }
      } else if (sql.startsWith("DELETE FROM conversations WHERE id = ? AND studio_id = ?")) {
        const [id, studioId] = args;
        for (let i = conversations.length - 1; i >= 0; i--) {
          if (conversations[i].id === id && conversations[i].studio_id === studioId) {
            conversations.splice(i, 1);
          }
        }
      } else if (
        sql.startsWith("DELETE FROM conversations WHERE studio_id = ? AND channel = 'web_sim'")
      ) {
        const studioId = String(args[0]);
        for (let i = conversations.length - 1; i >= 0; i--) {
          if (conversations[i].studio_id === studioId && conversations[i].channel === "web_sim") {
            conversations.splice(i, 1);
          }
        }
      }
      return { meta: { changes: 1 } };
    },
  });

  const db = {
    prepare(sql: string) {
      return makeStmt(sql);
    },
  } as unknown as D1Database;

  return { db, tokenA, conversations, messages };
}

describe("Inbox Delete & Simulator Cleanup", () => {
  it("elimina una singola conversazione e i suoi messaggi solo per lo studio proprietario", async () => {
    const { db, tokenA, conversations, messages } = await createInboxDeleteDb();

    // Tentativo cross-tenant su studio-B -> 404
    const crossRes = await app.request(
      "http://localhost/api/inbox/conv-b-ig",
      {
        method: "DELETE",
        headers: { Cookie: `ab_session=${tokenA}` },
      },
      { DB: db } as AppBindings
    );
    expect(crossRes.status).toBe(404);
    expect(conversations.some((c) => c.id === "conv-b-ig")).toBe(true);

    // Eliminazione legittima su studio-A -> 200
    const okRes = await app.request(
      "http://localhost/api/inbox/conv-a-ig",
      {
        method: "DELETE",
        headers: { Cookie: `ab_session=${tokenA}` },
      },
      { DB: db } as AppBindings
    );
    expect(okRes.status).toBe(200);
    expect(conversations.some((c) => c.id === "conv-a-ig")).toBe(false);
    expect(messages.some((m) => m.conversation_id === "conv-a-ig")).toBe(false);
  });

  it("pulisce tutte le chat web_sim dello studio senza toccare Instagram né altri tenant", async () => {
    const { db, tokenA, conversations, messages } = await createInboxDeleteDb();

    const res = await app.request(
      "http://localhost/api/inbox/simulator",
      {
        method: "DELETE",
        headers: { Cookie: `ab_session=${tokenA}` },
      },
      { DB: db } as AppBindings
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; deletedCount: number };
    expect(body.deletedCount).toBe(2);

    // Rimangono conv-a-ig, conv-b-ig e conv-b-sim
    expect(conversations.map((c) => c.id)).toEqual(["conv-a-ig", "conv-b-ig", "conv-b-sim"]);
    expect(messages.map((m) => m.conversation_id)).toEqual(["conv-a-ig", "conv-b-ig", "conv-b-sim"]);
  });
});
