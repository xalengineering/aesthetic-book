# Stato del Progetto — Aesthetic-Book

**Fase corrente:** `Pilota Sassuolo — Milestone 0, 1 e 2 LIVE + Compliance GDPR v2.0 + Admin Invite-Only & Cybersecurity Hardening (pronto per review diff & deploy)`  
**Ultimo aggiornamento:** `2026-12-01`  
**URL Live (Dominio dedicato `aesthetic-book.com`):** `https://aesthetic-book.com` (`workersDev: false` configurato localmente per il prossimo deploy)  
**In attesa di (*Waiting on*):**
1. **Revisione diff locale + migrazione D1 (`0005` + `0006`) e deploy Cloudflare** (incluso setup di `PLATFORM_ADMIN_SECRET` e ri-login one-shot sui dispositivi già collegati per il passaggio a sessioni `SHA-256` / `__Host-ab_session`).
2. Completamento ultimi dettagli studio pilota `Lashesmakerkia_sassuolo` (`owner_alert_whatsapp`, `Ultimo orario prenotabile = 18:00`, attivazione **Notifiche Push PWA** da *Studio*, test live di **Nina** nel tab **Inbox → Prova Nina**).
3. Apertura Partita IVA + **Meta Business Verification** + segreti (`GEMINI_API_KEY`, `WA_*`, `IG_*`) per abilitare l'invio reale su WhatsApp Cloud API e Instagram Messaging API.

---

## Cosa è stato fatto finora
- **Milestone 0 & Milestone 1 completate su account Cloudflare dedicato (`cloudflare.carded208@passinbox.com`, profilo `aesthetic-book`):**
  - Database D1 europeo `aesthetic-book-db` (`a4d30e82-1cb3-4450-a5c0-f64e316ef8f7`, `eu`) + Bucket R2 europeo `aesthetic-book-photos` (`eu`).
  - Auth multi-tenant (`studio_id`), Calendario Giorno/Settimana/Mese, Schede tecniche modulari + foto private R2, Dashboard Entrate/Uscite & KPI Pilota Anti-Buca, Link pubblici (`/b/:slug` e `/m/:token`), Cron Anti-Buca WhatsApp con cap 100/mese, Web Push PWA VAPID.
- **Milestone 2 (Assistente AI "Nina" + Instagram Messaging + Inbox PWA) + Invite-Only & Console Admin (`/admin`):**
  - Agente AI "Nina" (`@google/genai`) + Guardrail sanitario/reclami pre-LLM (`DEC-007`) + Webhook Instagram 24h + Inbox PWA & Simulatore.
  - Registrazione **Invite-Only** con lista d'attesa pubblica (`/api/waitlist`) e console **Platform Admin** (`/admin`, `/api/admin/*`) per generare codici invito e approvare lead.
- **Cybersecurity Audit & Hardening completo (2026-11-27 — 12/12 finding chiusi) + Aggiornamenti Inbox/Booking/Calendar (2026-11-30 / 2026-12-01 — 51/51 test Vitest verdi):**
  - Fail-closed su `/api/cron/*` e `/api/webhooks/*`, hashing `SHA-256` dei token sessione in D1 + cookie `__Host-`, CSRF (`Sec-Fetch-Site`/`Origin`/`Content-Type`), rate limiting su D1 (`rate_limits`) e audit log (`security_audit_logs`, `0006_security_hardening.sql`).
  - Validazione binaria magic bytes + CSP sandbox sulle foto clienti, allowlist anti-SSRF su Web Push, vincolo `UNIQUE` cross-tenant su `ig_account_id`, blocco double-booking/servizi inattivi/spam disdette, `public/_headers` con CSP per la SPA statica, `workersDev: false` e hardening OWASP ASI Top 10 su Nina (anti-offuscamento guardrail, blocco prompt injection, output URL sanitizer, circuit breaker mensile).
  - Eliminazione singola conversazione (`DELETE /api/inbox/:id`) e pulizia simulatore (`DELETE /api/inbox/simulator`) in Inbox + miglioramenti responsive mobile, link rapido `Invia WhatsApp` (`wa.me`) in `CalendarPage.tsx`, regole `min_advance_hours`/`max_advance_days`, `closure_label` e consensi GDPR separati in `PublicBookingPage.tsx`.

---

## Prossime 3 Azioni Immediate
1. **Rivedere il diff locale e lanciare migrazioni + deploy:** eseguire `npm run db:migrate:remote` (applica `0005` e `0006`), impostare `PLATFORM_ADMIN_SECRET` e lanciare `npm run deploy`.
2. **Far rifare il login alla sorella su `https://aesthetic-book.com` e testare `/inbox` → "Prova Nina":** verificare `Ultimo orario prenotabile = 18:00` e attivare **Notifiche Push PWA**.
3. **Appena pronta la P.IVA:** completare *Meta Business Verification* per configurare `WA_APP_SECRET`, `WA_VERIFY_TOKEN`, `IG_APP_SECRET`, `IG_VERIFY_TOKEN` e `GEMINI_API_KEY`.

---

## Mappa Rapida del Repository
- [`AGENTS.md`](../AGENTS.md) — Regole di lettura e aggiornamento memoria.
- [`.agents/startup-context.md`](../.agents/startup-context.md) — Stato fattuale sintetico del progetto.
- [`cloudflare.config.ts`](../cloudflare.config.ts) — Configurazione Worker, D1, R2, Static Assets, Custom Domains e Cron Trigger.
- [`docs/01-analisi-idea-e-mercato.md`](../docs/01-analisi-idea-e-mercato.md) — Analisi strategica e di mercato.
- [`docs/06-guida-prerequisiti-business.pdf`](../docs/06-guida-prerequisiti-business.pdf) — Guida A4 B&N stampabile sui prerequisiti business.
- [`docs/07-gdpr-ropa-e-compliance.md`](../docs/07-gdpr-ropa-e-compliance.md) — Registro RoPA, DPIA e compliance GDPR.
- [`docs/08-cybersecurity-audit-report.md`](../docs/08-cybersecurity-audit-report.md) — Report completo Cybersecurity Audit (STRIDE, OWASP Top 10, OWASP ASI Top 10).
- [`memory/decisions.md`](./decisions.md) — Registro decisioni (`DEC-001`..`DEC-011`).
- [`memory/assumptions-and-experiments.md`](./assumptions-and-experiments.md) — Assunzioni, Test Card e Learning Card.
- [`memory/changelog.md`](./changelog.md) — Log cronologico.
