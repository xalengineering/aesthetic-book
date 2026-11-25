# Stato del Progetto — Aesthetic-Book

**Fase corrente:** `Pilota Sassuolo (Milestone 0 & 1 LIVE su Cloudflare dedicato) → Meta Business Verification & Milestone 2`  
**Ultimo aggiornamento:** `2026-11-25`  
**URL Live (Cloudflare `cloudflare.carded208@passinbox.com`):** `https://aesthetic-book.aesthetic-book.workers.dev`  
**In attesa di (*Waiting on*):**
1. Completamento ultimi dettagli studio pilota `Lashesmakerkia_sassuolo` (`owner_alert_whatsapp`, `Ultimo orario prenotabile = 18:00`, attivazione **Notifiche Push PWA** da *Studio* e 1ª prenotazione di test su `/b/lashesmakerkia-sassuolo`).
2. Custom Domain (`DEC-011`) + **Meta Business Verification** (con P.IVA) + segreti WhatsApp Cloud API (`WA_ACCESS_TOKEN`, `WA_PHONE_NUMBER_ID`, `WA_APP_SECRET`) per attivare i promemoria Anti-Buca reali e l'App Review di Instagram Messaging (Milestone 2).

---

## Cosa è stato fatto finora
- **Milestone 0 & Milestone 1 completate e migrate 100% su account Cloudflare dedicato (`cloudflare.carded208@passinbox.com`, profilo `aesthetic-book`):**
  - Database D1 europeo: `aesthetic-book-db` (`a4d30e82-1cb3-4450-a5c0-f64e316ef8f7`, `eu`) migrato con `0001_initial.sql`.
  - Bucket R2 europeo per foto GDPR: `aesthetic-book-photos` (`eu`) collegato al binding `env.PHOTOS`.
  - Worker + Static Assets PWA deployati (`https://aesthetic-book.aesthetic-book.workers.dev`, Cron Trigger `0 * * * *` attivo).
  - Rimosso il vecchio Worker e il vecchio DB dall'account `xalengineering@proton.me` (wiki diabete pulita e intatta).
  - Implementati e verificati: Auth multi-tenant (`studio_id`), Calendario Giorno/Settimana/Mese, Schede tecniche modulari (Lash/Nail/Estetica) + foto private R2, Dashboard Entrate/Uscite personali & KPI Pilota Anti-Buca, Link pubblici senza login (`/b/:slug` e `/m/:token`), Cron Anti-Buca WhatsApp con cap 100/mese, Webhook Quick Reply WhatsApp, Web Push PWA + Guardrail sanitario pre-LLM (`tsc --noEmit` 0 errori, Vitest `10/10` passati).

---

## Prossime 3 Azioni Immediate
1. **Far impostare alla sorella su `/settings`:** `Ultimo orario prenotabile = 18:00`, il suo WhatsApp per gli alert, cliccare **Attiva Notifiche Push PWA** e fare 1 prenotazione di test dal link `/b/lashesmakerkia-sassuolo`.
2. **Custom Domain + Meta Business Verification:** registrare un dominio dedicato (`DEC-011`, ~€8–10/anno su Cloudflare) e avviare la *Meta Business Verification* + configurazione WhatsApp Cloud API centrale (`WA_*` in `.dev.vars`).
3. **Implementare Milestone 2 (AI "Nina" 24/7 su Instagram DM):** webhook Instagram + Gemini 2.5 Flash + Inbox PWA con guardrail sanitario, pronto per andare live appena Meta approva l'App Review.

---

## Mappa Rapida del Repository
- [`AGENTS.md`](../AGENTS.md) — Regole di lettura e aggiornamento memoria.
- [`.agents/startup-context.md`](../.agents/startup-context.md) — Stato fattuale sintetico del progetto.
- [`cloudflare.config.ts`](../cloudflare.config.ts) — Configurazione Worker, D1, Static Assets e Cron Trigger.
- [`docs/01-analisi-idea-e-mercato.md`](../docs/01-analisi-idea-e-mercato.md) — Analisi strategica e di mercato.
- [`docs/04-piano-outreach-e-pilota.md`](../docs/04-piano-outreach-e-pilota.md) — Playbook Pilota → Outreach IG in 2 battute.
- [`docs/05-email-conferma-pilota.md`](../docs/05-email-conferma-pilota.md) — Bozza email #3 alla sorella.
- [`memory/decisions.md`](./decisions.md) — Registro decisioni (`DEC-001`..`DEC-010`).
- [`memory/assumptions-and-experiments.md`](./assumptions-and-experiments.md) — Assunzioni, Test Card e Learning Card.
- [`memory/changelog.md`](./changelog.md) — Log cronologico.
