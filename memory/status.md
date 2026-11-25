# Stato del Progetto — Aesthetic-Book

**Fase corrente:** `Pilota Sassuolo — Milestone 0, 1 e 2 LIVE (con Simulatore AI "Nina" + Webhook IG pronti) → Meta Business Verification & P.IVA`  
**Ultimo aggiornamento:** `2026-11-25`  
**URL Live (Cloudflare `cloudflare.carded208@passinbox.com`):** `https://aesthetic-book.aesthetic-book.workers.dev`  
**In attesa di (*Waiting on*):**
1. Completamento ultimi dettagli studio pilota `Lashesmakerkia_sassuolo` (`owner_alert_whatsapp`, `Ultimo orario prenotabile = 18:00`, attivazione **Notifiche Push PWA** da *Studio*, test live di **Nina** nel tab **Inbox → Prova Nina**).
2. Apertura Partita IVA + Custom Domain (`DEC-011`) + **Meta Business Verification** + segreti (`GEMINI_API_KEY`, `WA_*`, `IG_*`) per abilitare l'invio reale su WhatsApp Cloud API e Instagram Messaging API.

---

## Cosa è stato fatto finora
- **Milestone 0 & Milestone 1 completate e migrate 100% su account Cloudflare dedicato (`cloudflare.carded208@passinbox.com`, profilo `aesthetic-book`):**
  - Database D1 europeo: `aesthetic-book-db` (`a4d30e82-1cb3-4450-a5c0-f64e316ef8f7`, `eu`) migrato con `0001_initial.sql`.
  - Bucket R2 europeo per foto GDPR: `aesthetic-book-photos` (`eu`) collegato al binding `env.PHOTOS`.
  - Worker + Static Assets PWA deployati (`https://aesthetic-book.aesthetic-book.workers.dev`, Cron Trigger `0 * * * *` attivo).
  - Implementati e verificati: Auth multi-tenant (`studio_id`), Calendario Giorno/Settimana/Mese, Schede tecniche modulari (Lash/Nail/Estetica) + foto private R2, Dashboard Entrate/Uscite personali & KPI Pilota Anti-Buca, Link pubblici senza login (`/b/:slug` e `/m/:token`), Cron Anti-Buca WhatsApp con cap 100/mese, Webhook Quick Reply WhatsApp, Web Push PWA VAPID.
- **Milestone 2 implementata e deployata in parallelo (Assistente AI "Nina" + Instagram Messaging + Inbox PWA):**
  - Integrato SDK `@google/genai` (Gemini 2.5 Flash + 4 tool D1 reali + opzione `AI_GATEWAY_BASE_URL` Cloudflare AI Gateway + fallback deterministico trasparente senza `GEMINI_API_KEY`).
  - Guardrail sanitario/reclami pre-LLM (`DEC-007`) integrato nell'agente con pausa AI immediata + notifica Web Push / WhatsApp alla titolare.
  - Webhook Meta Instagram (`GET/POST /api/webhooks/instagram`) con verifica firma HMAC, regola finestra 24h (`DEC-003`), idempotenza `external_message_id` e auto-pausa 2h su `is_echo` manuale.
  - Nuova pagina **Inbox PWA** (`/inbox`) con lista chat, badge escalation, takeover manuale `Riprendi/Pausa AI` e tab **Prova Nina (Simulatore)** collegato al vero listino di Sassuolo (`tsc --noEmit` 0 errori, Vitest `15/15` passati).

---

## Prossime 3 Azioni Immediate
1. **Far testare subito alla sorella `/inbox` → "Prova Nina" e completare `/settings`:** verificare `Ultimo orario prenotabile = 18:00`, attivare **Notifiche Push PWA** e fare un test del simulatore DM con i suoi 6 prezzi reali.
2. **Aggiungere `GEMINI_API_KEY` (opzionale per AI conversazionale completa) in `.dev.vars` + deploy:** in assenza della chiave, il simulatore risponde comunque in modalità deterministica leggendo D1.
3. **Appena pronta la P.IVA:** registrare Custom Domain dedicato (`DEC-011`) e avviare *Meta Business Verification* per configurare `WA_*` e `IG_*`.

---

## Mappa Rapida del Repository
- [`AGENTS.md`](../AGENTS.md) — Regole di lettura e aggiornamento memoria.
- [`.agents/startup-context.md`](../.agents/startup-context.md) — Stato fattuale sintetico del progetto.
- [`cloudflare.config.ts`](../cloudflare.config.ts) — Configurazione Worker, D1, Static Assets e Cron Trigger.
- [`docs/01-analisi-idea-e-mercato.md`](../docs/01-analisi-idea-e-mercato.md) — Analisi strategica e di mercato.
- [`docs/04-piano-outreach-e-pilota.md`](../docs/04-piano-outreach-e-pilota.md) — Playbook Pilota → Outreach IG in 2 battute.
- [`docs/05-email-conferma-pilota.md`](../docs/05-email-conferma-pilota.md) — Bozza email #3 alla sorella.
- [`docs/06-guida-prerequisiti-business.pdf`](../docs/06-guida-prerequisiti-business.pdf) — Guida A4 B&N stampabile sui prerequisiti business (P.IVA, e-SIM, Meta, Stripe, GDPR/AI Act, scheda commercialista).
- [`memory/decisions.md`](./decisions.md) — Registro decisioni (`DEC-001`..`DEC-010`).
- [`memory/assumptions-and-experiments.md`](./assumptions-and-experiments.md) — Assunzioni, Test Card e Learning Card.
- [`memory/changelog.md`](./changelog.md) — Log cronologico.
