import { describe, it, expect } from "vitest";
import { verifyMetaSignature } from "../src/server/whatsapp/client";
import { reserveWhatsAppUtilityQuota } from "../src/server/cron/reminders";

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

/** Minimal in-memory mock D1 for testing usage_ledger cap enforcement */
function createMockUsageDb(initialSent = 0): D1Database {
  const counts = new Map<string, number>();
  return {
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          return {
            async run() {
              if (sql.includes("INSERT INTO usage_ledger")) {
                const key = `${args[1]}:${args[2]}`;
                if (!counts.has(key)) counts.set(key, initialSent);
                return { meta: { changes: 1 } };
              }
              if (sql.includes("UPDATE usage_ledger")) {
                const key = `${args[0]}:${args[1]}`;
                const cap = Number(args[2]);
                const cur = counts.get(key) ?? 0;
                if (cur < cap) {
                  counts.set(key, cur + 1);
                  return { meta: { changes: 1 } };
                }
                return { meta: { changes: 0 } };
              }
              return { meta: { changes: 0 } };
            },
          };
        },
      };
    },
  } as unknown as D1Database;
}

describe("Webhook Signature HMAC & Usage Cap Engine (DEC-008)", () => {
  it("accetta firma X-Hub-Signature-256 valida e rifiuta firme invalide", async () => {
    const body = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
    const secret = "test_meta_app_secret";
    const validHeader = await signPayload(body, secret);

    expect(await verifyMetaSignature(body, validHeader, secret)).toBe(true);
    expect(await verifyMetaSignature(body, "sha256=deadbeef", secret)).toBe(false);
    expect(await verifyMetaSignature(body, undefined, secret)).toBe(false);
    // Fail-closed: rifiuta sempre se il secret non è configurato
    expect(await verifyMetaSignature(body, validHeader, undefined)).toBe(false);
    expect(await verifyMetaSignature(body, validHeader, "")).toBe(false);
  });

  it("blocca gli invii WhatsApp al raggiungimento del cap mensile di 100", async () => {
    const db = createMockUsageDb(99);
    const allowed100 = await reserveWhatsAppUtilityQuota(db, "studio-1", 100);
    const allowed101 = await reserveWhatsAppUtilityQuota(db, "studio-1", 100);

    expect(allowed100).toBe(true);
    expect(allowed101).toBe(false);
  });
});
