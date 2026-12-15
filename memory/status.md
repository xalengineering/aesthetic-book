# Stato del Progetto — Aesthetic-Book

**Fase corrente:** `Pilota Sassuolo — Milestone 0, 1 e 2 LIVE + Compliance GDPR v2.0 + Cybersecurity Hardening Wave 1 & Wave 2 DEPLOYATO su https://aesthetic-book.com + Restyling "Soft Beauty" & DESIGN.md completati in locale`  
**Ultimo aggiornamento:** `2026-12-15`  
**URL Live (Dominio dedicato `aesthetic-book.com`):** `https://aesthetic-book.com` (`workersDev: false` configurato localmente per il prossimo deploy)  
**In attesa di (*Waiting on*):**
1. Ri-login one-shot della sorella su `https://aesthetic-book.com` (per il passaggio a sessioni `SHA-256` / `__Host-ab_session`) e verifica accesso admin (`/admin`) con il nuovo `PLATFORM_ADMIN_SECRET`.
2. Completamento ultimi dettagli studio pilota `Lashesmakerkia_sassuolo` (`owner_alert_whatsapp`, `Ultimo orario prenotabile = 18:00`, attivazione **Notifiche Push PWA** da *Studio*, test live di **Nina** nel tab **Inbox → Prova Nina**).
3. Collegamento su WhatsApp Business Platform + OTP dell'e-SIM dedicata già attivata (`+393534369059`, Meta Business Portfolio `1405483724788231` inizializzato da Chiara e Gino), **Meta Business Verification** (con P.IVA/Visura e verifica dominio `aesthetic-book.com`), approvazione dei 2 template `UTILITY` e configurazione dei segreti reali su Cloudflare (`WA_ACCESS_TOKEN`, `WA_PHONE_NUMBER_ID`, `WA_APP_SECRET`, rotazione di `WA_VERIFY_TOKEN` rispetto al placeholder bloccato `aesthetic-book-verify-token`, `IG_ACCESS_TOKEN`, `IG_APP_SECRET`, `IG_VERIFY_TOKEN`, `GEMINI_API_KEY`).

---

## Cosa è stato fatto finora
- **Milestone 0 & Milestone 1 completate su account Cloudflare dedicato (`cloudflare.carded208@passinbox.com`, profilo `aesthetic-book`):**
  - Database D1 europeo `aesthetic-book-db` (`a4d30e82-1cb3-4450-a5c0-f64e316ef8f7`, `eu`) + Bucket R2 europeo `aesthetic-book-photos` (`eu`).
  - Auth multi-tenant (`studio_id`), Calendario Giorno/Settimana/Mese, Schede tecniche modulari + foto private R2, Dashboard Entrate/Uscite & KPI Pilota Anti-Buca, Link pubblici (`/b/:slug` e `/m/:token`), Cron Anti-Buca WhatsApp con cap 100/mese, Web Push PWA VAPID.
- **Milestone 2 (Assistente AI "Nina" + Instagram Messaging + Inbox PWA) + Invite-Only & Console Admin (`/admin`):**
  - Agente AI "Nina" (`@google/genai`) + Guardrail sanitario/reclami pre-LLM (`DEC-007`) + Webhook Instagram 24h + Inbox PWA & Simulatore.
  - Registrazione **Invite-Only** con lista d'attesa pubblica (`/api/waitlist`) e console **Platform Admin** (`/admin`, `/api/admin/*`) per generare codici invito e approvare lead.
- **Cybersecurity Audit & Hardening Wave 1 (2026-11-27 — 12/12 finding `SEC-01`..`SEC-12`) + Wave 2 & Differential Review (2026-12-06 — 9/9 rischi `RISK-01`..`RISK-09`):**
  - Installate le skill `security-audit` e `differential-review` e abilitato il plugin SonarQube; applicata localmente `migrations/0007_wave2_security_hardening.sql` (`reminder_wamid`, `admin_session_revocations`, `webhook_dedup`).
  - Chiusi i 9 rischi Wave 2: anti-flood WhatsApp/reply su chat `ai_paused` + rate-limit `owner_wa_alert`, isolamento 2-turn prompt injection (`flagged_category IS NULL`) + rate limit `ai_sender` + max 1 booking/turno + sanitizer URL scheme-less, dedup webhook WhatsApp/IG + binding `reminder_wamid` senza fallback cross-studio + protezione `wa_reminder_opt_out` + filtro consenso & rimborso quota cron, rate limiter atomico `RETURNING` e guardia atomica overlap `WHERE NOT EXISTS`, revoca sessioni admin (`SameSite=Strict`) + blocco segreti placeholder (`503`), `bodyLimit` 64KB/256KB/600KB + CSRF `X-Requested-With: AestheticBook` su cookie HTTPS, TTL 3 giorni `/m/:token` (`410`), blocco `\` in `public/sw.js`, mascheramento errori Graph API IG e immagine CI `node:22-bookworm`.
  - Aggiunta suite `tests/security-wave2.test.ts` (7 test) → **58/58 test Vitest verdi (13/13 file)**, `tsc --noEmit` 0 errori, `vite build` verde, `npm audit --audit-level=moderate` 0 vulnerabilità.
  - **Deploy & Migrazione Remota (2026-12-06):** applicate migrazioni D1 remote (`0007_wave2_security_hardening.sql`), ruotati segreti su Cloudflare (`CRON_SECRET`, `PLATFORM_ADMIN_SECRET`) e deployato Worker + PWA su `https://aesthetic-book.com` (Version ID `1fe72b72-be76-46f3-928f-12b1b2585a90`, verificati `/api/health` 200 e header CSP/HSTS/nosniff/DENY).
- **Setup Meta Business & e-SIM WhatsApp Centrale (2026-12-07):** inizializzato da Chiara e Gino il Meta Business Portfolio (`business_id: 1405483724788231`) e attivata l'e-SIM dedicata "vergine" per WhatsApp Cloud API (`DEC-010`) sul numero **`+393534369059`** (promemoria ricarica minima €5 ogni 11 mesi, prima scadenza ~`2027-11-07`).
- **Restyling "Soft Beauty", Audit Visuale & `DESIGN.md` (2026-12-08 .. 2026-12-15):** completato in locale il restyling di tutte le pagine (`AuthPage`, `PublicBookingPage`, `ManageAppointmentPage`, `CalendarPage`, `ClientsPage`, `FinancePage`, `InboxPage`, `SettingsPage`, `AdminPage`, `PrivacyPolicyPage`), `AppShell` e UI primitives (`src/client/components/ui/`), con font self-hosted (`Inter Variable` + `Playfair Display Variable`), asset brand ottimizzati (`public/brand/`), audit e fix di contrasto/hover/centratura icone/emoji e creazione della guida semantica [`DESIGN.md`](../DESIGN.md). Verifiche verdi: `tsc --noEmit` (0 errori), `58/58` test Vitest (`13/13` file), `vite build` verde (da deployare quando confermato).

---

## Prossime 3 Azioni Immediate
1. **Far rifare il login alla sorella su `https://aesthetic-book.com` e verificare `/admin`:** testare il nuovo `PLATFORM_ADMIN_SECRET` e verificare `/inbox` → "Prova Nina".
2. **Completare setup studio pilota in app:** verificare `Ultimo orario prenotabile = 18:00`, impostare `owner_alert_whatsapp` e attivare **Notifiche Push PWA**.
3. **Completare setup WhatsApp Cloud API & Meta Verification:** ottenere accesso Admin al Portfolio (`1405483724788231`), collegare `+393534369059` tramite *Crea un nuovo account WhatsApp* (WhatsApp Business Platform) + OTP, verificare il dominio `aesthetic-book.com` e completare *Meta Business Verification*, creare i 2 template `UTILITY`, ruotare `WA_VERIFY_TOKEN` e configurare i segreti reali su Cloudflare (`WA_ACCESS_TOKEN`, `WA_PHONE_NUMBER_ID`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN`, `IG_ACCESS_TOKEN`, `IG_APP_SECRET`, `IG_VERIFY_TOKEN`, `GEMINI_API_KEY`).

---

## Mappa Rapida del Repository
- [`AGENTS.md`](../AGENTS.md) — Regole di lettura e aggiornamento memoria.
- [`DESIGN.md`](../DESIGN.md) — Sistema di design semantico "Soft Beauty" per future schermate e modifiche UI.
- [`.agents/startup-context.md`](../.agents/startup-context.md) — Stato fattuale sintetico del progetto.
- [`cloudflare.config.ts`](../cloudflare.config.ts) — Configurazione Worker, D1, R2, Static Assets, Custom Domains e Cron Trigger.
- [`docs/01-analisi-idea-e-mercato.md`](../docs/01-analisi-idea-e-mercato.md) — Analisi strategica e di mercato.
- [`docs/06-guida-prerequisiti-business.pdf`](../docs/06-guida-prerequisiti-business.pdf) — Guida A4 B&N stampabile sui prerequisiti business.
- [`docs/07-gdpr-ropa-e-compliance.md`](../docs/07-gdpr-ropa-e-compliance.md) — Registro RoPA, DPIA e compliance GDPR.
- [`docs/08-cybersecurity-audit-report.md`](../docs/08-cybersecurity-audit-report.md) — Report completo Cybersecurity Audit (STRIDE, OWASP Top 10, OWASP ASI Top 10).
- [`memory/decisions.md`](./decisions.md) — Registro decisioni (`DEC-001`..`DEC-011`).
- [`memory/assumptions-and-experiments.md`](./assumptions-and-experiments.md) — Assunzioni, Test Card e Learning Card.
- [`memory/changelog.md`](./changelog.md) — Log cronologico.
