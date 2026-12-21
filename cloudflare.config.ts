import { bindings, defineConfig, triggers } from "cf/config";

export default defineConfig({
  worker: {
    name: "aesthetic-book",
    compatibilityDate: "2026-11-25",
    entrypoint: "./src/server/index.ts",
    workersDev: false,
    domains: ["aesthetic-book.com", "www.aesthetic-book.com"],
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    triggers: [triggers.scheduled({ schedule: "0 * * * *" })],
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
    env: {
      DB: bindings.d1({
        id: "a4d30e82-1cb3-4450-a5c0-f64e316ef8f7",
        name: "aesthetic-book-db",
      }),
      PHOTOS: bindings.r2({
        name: "aesthetic-book-photos",
        jurisdiction: "eu",
      }),
    },
  },
});
