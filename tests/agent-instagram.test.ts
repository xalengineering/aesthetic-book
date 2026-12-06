import { describe, it, expect, vi } from "vitest";
import { handleIncomingStudioMessage } from "../src/server/ai/agent";
import { isWithinInstagram24hWindow } from "../src/server/instagram/client";
import { app } from "../src/server/index";
import type { AppBindings } from "../src/server/env";
import {
  DEFAULT_BOOKING_RULES,
  DEFAULT_OPENING_HOURS,
  type Studio,
} from "../src/shared/types";

interface StoredConversation {
  id: string;
  studio_id: string;
  client_id: string | null;
  channel: string;
  external_user_id: string;
  ai_paused: number;
  ai_paused_until: string | null;
  escalation_reason: string | null;
  last_user_message_at: string;
}

interface StoredMessage {
  id: string;
  conversation_id: string;
  sender: string;
  body: string;
  external_message_id: string | null;
  flagged_category: string | null;
}

function createInMemoryAgentDb(studio: Studio) {
  const conversations: StoredConversation[] = [];
  const messages: StoredMessage[] = [];
  const services = [
    {
      id: "srv-lam",
      studio_id: studio.id,
      name: "Laminazione Ciglia",
      description: "Lash lift con cheratina",
      price_cents: 5000,
      duration_minutes: 75,
      is_refill: 0,
      refill_weeks_recommended: null,
      active: 1,
      sort_order: 1,
    },
  ];

  const db = {
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          return {
            async first<T = Record<string, unknown>>() {
              if (sql.includes("COUNT(*)") && sql.includes("FROM messages") && sql.includes("sender = 'ai'")) {
                const cnt = messages.filter(
                  (m) => m.conversation_id === args[0] && m.sender === "ai"
                ).length;
                return { cnt } as T;
              }
              if (sql.includes("FROM messages m") && sql.includes("external_message_id")) {
                const msg = messages.find((m) => m.external_message_id === args[1]);
                return (msg ? { conversation_id: msg.conversation_id } : null) as T | null;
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
              return null;
            },
            async all<T = Record<string, unknown>>() {
              if (sql.includes("FROM services")) {
                return { results: services.filter((s) => s.studio_id === args[0]) as T[] };
              }
              if (sql.includes("FROM appointments")) {
                return { results: [] as T[] };
              }
              if (sql.includes("FROM messages")) {
                const list = messages.filter((m) => m.conversation_id === args[0]);
                return { results: list as T[] };
              }
              return { results: [] as T[] };
            },
            async run() {
              if (sql.includes("INSERT INTO conversations")) {
                conversations.push({
                  id: String(args[0]),
                  studio_id: String(args[1]),
                  client_id: null,
                  channel: String(args[2]),
                  external_user_id: String(args[3]),
                  ai_paused: 0,
                  ai_paused_until: null,
                  escalation_reason: null,
                  last_user_message_at: String(args[4]),
                });
                return { meta: { changes: 1 } };
              }
              if (sql.includes("UPDATE conversations SET last_user_message_at")) {
                const conv = conversations.find((c) => c.id === args[1]);
                if (conv) conv.last_user_message_at = String(args[0]);
                return { meta: { changes: conv ? 1 : 0 } };
              }
              if (sql.includes("UPDATE conversations") && sql.includes("ai_paused = 1")) {
                const conv = conversations.find((c) => c.id === args[1] && c.studio_id === args[2]);
                if (conv) {
                  conv.ai_paused = 1;
                  conv.ai_paused_until = null;
                  conv.escalation_reason = String(args[0]);
                }
                return { meta: { changes: conv ? 1 : 0 } };
              }
              if (sql.includes("INSERT INTO messages")) {
                messages.push({
                  id: String(args[0]),
                  conversation_id: String(args[1]),
                  sender: String(args[2]),
                  body: String(args[3]),
                  external_message_id: (args[4] as string | null) ?? null,
                  flagged_category: (args[5] as string | null) ?? null,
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

  return { db, conversations, messages };
}

const TEST_STUDIO: Studio = {
  id: "studio-pilot-1",
  owner_user_id: "owner-1",
  name: "Lashesmakerkia_sassuolo",
  slug: "lashesmakerkia-sassuolo",
  category: "lash",
  assistant_name: "Nina",
  timezone: "Europe/Rome",
  opening_hours: DEFAULT_OPENING_HOURS,
  booking_rules: DEFAULT_BOOKING_RULES,
  owner_alert_whatsapp: null,
  ig_account_id: "178414000000123",
  plan_tier: "pilot",
  monthly_wa_reminder_cap: 100,
  created_at: "2026-11-25T10:00:00.000Z",
};

async function signPayload(body: string, secret: string): Promise<string> {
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

describe("Agente AI Nina & Instagram Messaging (Milestone 2)", () => {
  it("attiva il guardrail medico pre-LLM, mette in pausa l'AI e salva escalation", async () => {
    const { db, conversations, messages } = createInMemoryAgentDb(TEST_STUDIO);
    const env = { DB: db } as AppBindings;

    const result = await handleIncomingStudioMessage({
      env,
      studio: TEST_STUDIO,
      channel: "web_sim",
      externalUserId: "sim-user-1",
      messageText: "Aiuto, mi bruciano gli occhi e sono tutti rossi",
    });

    expect(result.escalated).toBe(true);
    expect(result.aiPaused).toBe(true);
    expect(result.replied).toBe(true);
    expect(result.replyText).toContain("Lashesmakerkia_sassuolo");
    expect(conversations[0]?.ai_paused).toBe(1);
    expect(conversations[0]?.escalation_reason).toContain("medical");
    expect(messages.some((m) => m.sender === "system")).toBe(true);
  });

  it("risponde con identità trasparente Nina e prezzi reali in fallback senza GEMINI_API_KEY", async () => {
    const { db } = createInMemoryAgentDb(TEST_STUDIO);
    const env = {
      DB: db,
      APP_BASE_URL: "https://aesthetic-book.aesthetic-book.workers.dev",
    } as AppBindings;

    const result = await handleIncomingStudioMessage({
      env,
      studio: TEST_STUDIO,
      channel: "web_sim",
      externalUserId: "sim-user-2",
      messageText: "Ciao! Quanto costa la laminazione ciglia?",
    });

    expect(result.escalated).toBe(false);
    expect(result.usedFallback).toBe(true);
    expect(result.replied).toBe(true);
    expect(result.replyText).toContain("Ciao! Sono Nina, l'assistente digitale di Lashesmakerkia_sassuolo.");
    expect(result.replyText).toContain("€50");
    expect(result.replyText).toContain("/b/lashesmakerkia-sassuolo");

    const secondResult = await handleIncomingStudioMessage({
      env,
      studio: TEST_STUDIO,
      channel: "web_sim",
      externalUserId: "sim-user-2",
      messageText: "Avete posto libero domani?",
    });

    expect(secondResult.replied).toBe(true);
    expect(secondResult.usedFallback).toBe(true);
    expect(secondResult.replyText).not.toContain("Ciao! Sono Nina");
    expect(secondResult.replyText).toContain("/b/lashesmakerkia-sassuolo");
  });

  it("applica correttamente la finestra di 24h Meta Instagram", () => {
    const now = Date.parse("2026-11-25T15:00:00.000Z");
    const within = new Date(now - (23 * 60 + 59) * 60_000).toISOString();
    const expired = new Date(now - (24 * 60 + 1) * 60_000).toISOString();

    expect(isWithinInstagram24hWindow(within, now)).toBe(true);
    expect(isWithinInstagram24hWindow(expired, now)).toBe(false);
    expect(isWithinInstagram24hWindow(null, now)).toBe(false);
  });

  it("verifica hub.challenge e firma HMAC X-Hub-Signature-256 sul webhook Instagram", async () => {
    const { db } = createInMemoryAgentDb(TEST_STUDIO);
    const env = {
      DB: db,
      IG_VERIFY_TOKEN: "verify-ig-123",
      IG_APP_SECRET: "ig-secret-xyz",
    } as AppBindings;

    const verifyOk = await app.request(
      "http://localhost/api/webhooks/instagram?hub.mode=subscribe&hub.verify_token=verify-ig-123&hub.challenge=987654",
      {},
      env
    );
    expect(verifyOk.status).toBe(200);
    expect(await verifyOk.text()).toBe("987654");

    const verifyBad = await app.request(
      "http://localhost/api/webhooks/instagram?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=987654",
      {},
      env
    );
    expect(verifyBad.status).toBe(403);

    const payload = JSON.stringify({ object: "instagram", entry: [] });
    const badPost = await app.request(
      "http://localhost/api/webhooks/instagram",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hub-signature-256": "sha256=invalid",
        },
        body: payload,
      },
      env
    );
    expect(badPost.status).toBe(401);

    const sig = await signPayload(payload, "ig-secret-xyz");
    const goodPost = await app.request(
      "http://localhost/api/webhooks/instagram",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hub-signature-256": sig,
        },
        body: payload,
      },
      env
    );
    expect(goodPost.status).toBe(200);
  });

  it("rivela l'indirizzo dello studio su /api/public/manage/:token solo dopo conferma", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T10:00:00.000Z"));
    try {
      let currentStatus = "booked";
      const db = {
        prepare() {
          return {
            bind() {
              return {
                async first<T = Record<string, unknown>>() {
                  return {
                    id: "appt-1",
                    studio_id: "studio-1",
                    client_id: "client-1",
                    service_id: "srv-1",
                    starts_at: "2026-12-01T10:00:00.000Z",
                    ends_at: "2026-12-01T11:15:00.000Z",
                    status: currentStatus,
                    manage_token: "tok-123",
                    client_name: "Giulia",
                    studio_name: "Lashesmakerkia_sassuolo",
                    studio_slug: "lashesmakerkia-sassuolo",
                    timezone: "Europe/Rome",
                    opening_hours_json: "{}",
                    booking_rules_json: "{}",
                    studio_address: "Via Emilia 12, Sassuolo (MO)",
                    studio_address_notes: "Scala B, citofono Rossi",
                    service_name: "Laminazione Ciglia",
                    duration_minutes: 75,
                  } as T;
                },
              };
            },
          };
        },
      } as unknown as D1Database;

      const env = { DB: db } as AppBindings;

      const beforeConfirm = await app.request("http://localhost/api/public/manage/tok-123", {}, env);
      expect(beforeConfirm.status).toBe(200);
      const beforeJson = (await beforeConfirm.json()) as {
        appointment: {
          studio_address: string | null;
          studio_address_notes: string | null;
          has_studio_address: boolean;
        };
      };
      expect(beforeJson.appointment.studio_address).toBeNull();
      expect(beforeJson.appointment.studio_address_notes).toBeNull();
      expect(beforeJson.appointment.has_studio_address).toBe(true);

      currentStatus = "confirmed";
      const afterConfirm = await app.request("http://localhost/api/public/manage/tok-123", {}, env);
      expect(afterConfirm.status).toBe(200);
      const afterJson = (await afterConfirm.json()) as {
        appointment: {
          studio_address: string | null;
          studio_address_notes: string | null;
          has_studio_address: boolean;
        };
      };
      expect(afterJson.appointment.studio_address).toBe("Via Emilia 12, Sassuolo (MO)");
      expect(afterJson.appointment.studio_address_notes).toBe("Scala B, citofono Rossi");
      expect(afterJson.appointment.has_studio_address).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
