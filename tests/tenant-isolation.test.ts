import { describe, it, expect } from "vitest";
import { withStudioScope } from "../src/server/db/tenant";

describe("Multi-Tenant Isolation (withStudioScope)", () => {
  it("forza sempre studio_id come parametro in tutte le query sensibili", async () => {
    const capturedQueries: Array<{ sql: string; args: unknown[] }> = [];

    const mockDb = {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            capturedQueries.push({ sql, args });
            return {
              async first() {
                return null;
              },
              async all() {
                return { results: [] };
              },
              async run() {
                return { meta: { changes: 0 } };
              },
            };
          },
        };
      },
    } as unknown as D1Database;

    const repoA = withStudioScope(mockDb, "studio-A");
    await repoA.listServices();
    await repoA.getService("service-from-B");
    await repoA.listClients();
    await repoA.getClient("client-from-B");
    await repoA.listAppointments();
    await repoA.listFinanceEntries("2026-12");

    expect(capturedQueries.length).toBe(6);
    for (const q of capturedQueries) {
      expect(q.sql.toLowerCase()).toContain("studio_id = ?");
      expect(q.args).toContain("studio-A");
    }
  });
});
