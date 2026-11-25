# Changelog — Aesthetic-Book

Registro cronologico inverso dei progressi, delle analisi e degli aggiornamenti alla memoria del progetto.

---

## 2026-11-25 — Guida PDF Prerequisiti Business per l'Avvio Commerciale

- **Creata guida operativa stampabile in formato A4 bianco/nero ad alto contrasto** in [`docs/06-guida-prerequisiti-business.pdf`](../docs/06-guida-prerequisiti-business.pdf) (sorgente HTML in [`docs/06-guida-prerequisiti-business.html`](../docs/06-guida-prerequisiti-business.html), 9 pagine):
  - Definita via `/grill-me` la struttura dedicata alla sorella con box affiancati **"Cosa fai tu"** vs **"Cosa faccio io (lato tecnico)"**.
  - Confronto completo **P.IVA esistente del compagno (+ trasferimento futuro)** vs **nuova P.IVA propria al lancio**, inclusi i 4 attriti tecnici/fiscali del trasferimento (Stripe non trasferibile, nuova Meta Business Verification, migrazione e-SIM WhatsApp Cloud API, cessione asset).
  - Coperti tutti i prerequisiti: validazione a costo zero pre-P.IVA, dominio dedicato (`DEC-011`) + Cloudflare Email Routing, e-SIM WhatsApp centrale "vergine" (`DEC-010`), Meta Business Verification & Instagram App Review (`DEC-003`), Stripe Billing €15,90/mese & €159/anno + fatturazione elettronica SDI + unit economics + reverse charge fatture estere, Privacy/Cookie/ToS/DPA + GDPR Art. 9 + EU AI Act Art. 50 (`DEC-007`), budget reale, break-even e **scheda stampabile per il commercialista** (8 domande con spazi appunti + checklist pre-vendita).

## 2026-11-25 — Milestone 2 Live: Agente AI "Nina", Webhook Instagram & Inbox PWA + Simulatore

- **Implementata in parallelo la Milestone 2 (pronta prima ancora della P.IVA/Meta Business Verification):**
  - Integrato `@google/genai` (`GoogleGenAI`, Gemini 2.5 Flash) in `src/server/ai/agent.ts` con Function Calling D1 (`list_services`, `get_available_slots`, `book_appointment`, `escalate_to_human`), supporto `AI_GATEWAY_BASE_URL` Cloudflare AI Gateway e fallback deterministico trasparente quando `GEMINI_API_KEY` non è impostata.
  - Applicato Guardrail sanitario pre-LLM (`DEC-007`) su tutte le chat in entrata (pausa AI automatica + risposta neutra + notifica Push/WhatsApp alla titolare).
  - Creato `src/server/instagram/client.ts` e aggiunti `GET/POST /api/webhooks/instagram` in `src/server/index.ts` (verifica `hub.verify_token`, firma HMAC `X-Hub-Signature-256`, finestra 24h Meta `DEC-003`, idempotenza `external_message_id`, auto-pausa 2h su `is_echo`).
  - Aggiunti endpoint `/api/inbox*` e nuova pagina PWA `src/client/pages/InboxPage.tsx` (`/inbox`) con **Chat & Escalation** (takeover 1-tap `Riprendi AI / Metti in pausa AI`, risposta manuale, badge rosso escalation in navbar) e tab **Prova Nina (Simulatore)** connesso ai dati reali dello studio, più campo `Instagram Business Account ID` in `SettingsPage.tsx`.
  - Aggiunti test in `tests/agent-instagram.test.ts` (15/15 test Vitest passati, `tsc --noEmit` 0 errori, `vite build` e deploy Cloudflare eseguiti).

## 2026-11-25 — Analisi Pricing €15,90 (`DEC-008`) & Aggiornamento Canale (`LC-002`)

- **Input ricevuto:** Risposta della sorella all'email #2: accordo su tutto, assenza di una rete calda di colleghe a cui chiedere feedback, proposta di un piano unico da **€15,90/mese** invece di due piani (€9,90 + Pro).
- **Analisi svolta:**
  - Verificata la sostenibilità del piano unico **€15,90/mese**: regge con margine lordo ~73–78% (€9,50–€12,40/cliente/mese) a 3 condizioni: cap 80–100 promemoria WhatsApp *Utility*/mese (no SMS, no Marketing), COGS < €3,80/cliente/mese, acquisizione 100% organica (no paid ads B2B).
  - Sessione `/grill-me` sul piano di outreach: deciso di eseguire **prima il pilota sullo studio di Sassuolo (`TC-002`)** per avere credibilità reale, **poi** inviare 25–30 DM in 2 battute dal profilo IG della sorella a lashmaker/onicotecniche di altre città (zero concorrenza locale, zero tono da venditrice). Salvato playbook in `docs/04-piano-outreach-e-pilota.md`.
- **Onboarding Studio Sorella + Regola `last_booking_time` + Chiavi VAPID Web Push:**
  - Verificato in D1 l'onboarding autonomo dello studio pilota `Lashesmakerkia_sassuolo` (`slug: lashesmakerkia-sassuolo`, assistente rinominata `Nina`, orari Lun–Ven 09:00–20:00, pausa 60 min, tutti e 6 i trattamenti del listino inseriti).
  - Aggiunto campo opzionale `last_booking_time` ("Ultimo orario prenotabile", es. `18:00`) in `BookingRules`, `slots.ts`, API pubblica `/slots`, `SettingsPage.tsx` e `tests/slots.test.ts` (11/11 test Vitest passati).
  - Generate chiavi VAPID P-256 + `CRON_SECRET` in `.dev.vars` (git-ignored), aggiunta conversione `Uint8Array` lato client per iOS/Chrome e deployati i segreti su Cloudflare (`--secrets-file .dev.vars`).
- **Sweep MCP `context7` & Studio Vuoto con Servizi Opzionali:**
  - Aggiunta in `AGENTS.md` la regola obbligatoria di consultazione del server MCP `context7` prima di modificare o revisionare codice.
  - Eseguito sweep `context7` su Hono, React Router v7 e Cloudflare Workers/R2: migrati gli import da `react-router-dom` a `react-router`, aggiunti `writeHttpMetadata`/`httpEtag` per R2, cleanup sessione D1 su `/api/auth/logout` con `deleteCookie` `secure`/`sameSite`, helper `runInBackground` sicuro su `c.executionCtx` e `satisfies ExportedHandler<AppBindings>`.
  - Rimossi i prezzi starter precompilati dalla registrazione: i nuovi studi partono vuoti con pulsante opzionale **"Carica servizi di esempio"** in *Studio → Listino* (e limite pausa alzato a 120 min).
- **Dati operativi studio Sassuolo & Sync Codeberg:**
  - Ricevuti orari e regole della sorella: Lun–Ven, primo appuntamento 09:00, ultimo max 18:00, durata media 90–120 min, margine/pausa 60 min tra appuntamenti, account IG già Business. Inviato link live per test PWA (attesa feedback + foto listino).
  - Aggiunta `DEC-011` (Custom Domain dedicato per eliminare blocchi ISP su `*.workers.dev`).
- **Separazione completa account Cloudflare & attivazione R2 (`aesthetic-book`):**
  - Creato profilo `cf` dedicato `aesthetic-book` su `cloudflare.carded208@passinbox.com` (`94ab37d065a5a574486ab48316d0e9de`) con subdomain `aesthetic-book.workers.dev`.
  - Creati in giurisdizione `eu` il D1 `aesthetic-book-db` (`a4d30e82-1cb3-4450-a5c0-f64e316ef8f7`) e il bucket R2 `aesthetic-book-photos`, aggiornati `cloudflare.config.ts` e `package.json`, migrato D1 e deployato su `https://aesthetic-book.aesthetic-book.workers.dev`.
  - Eliminati il vecchio Worker e il vecchio DB D1 dall'account `xalengineering@proton.me` lasciando intatta `diabetes-llm-wiki-frontend`.
- **Implementazione Milestone 0 & Milestone 1 (100% Cloudflare):**
  - Creato database D1 europeo `aesthetic-book-db` (`9dacf101-33b1-4b3c-ae59-38dafc076d80`) e applicata migrazione `migrations/0001_initial.sql`.
  - Costruita l'intera app PWA + API Hono + Cron Trigger (`0 * * * *`) con `cloudflare.config.ts`, auth PBKDF2 Web Crypto, isolamento multi-tenant `withStudioScope`, motore slot `Europe/Rome`, schede tecniche modulari + foto GDPR, grafico entrate/uscite & KPI Pilota, link pubblici `/b/:slug` e `/m/:token`, webhook/cron WhatsApp `UTILITY` con cap 100/mese, Web Push VAPID e Safety Guardrail sanitario (`DEC-007`).
  - Superati `tsc --noEmit`, 10/10 test Vitest, build Vite 8 + `@cloudflare/vite-plugin` v2 e deploy live su `https://aesthetic-book.diabetes-llm-wiki-frontend.workers.dev`.
  - Salvata `docs/05-email-conferma-pilota.md` e promosse `DEC-008`, `DEC-009`, `DEC-010`.

---

## 2026-11-23 — Analisi Risposte Sorella (`LC-001`) & Ricalibrazione Value Proposition

- **Input ricevuto:** Risposte complete della sorella alle 13 domande email + nota aggiuntiva (estensione a lashmaker, onicotecniche e centri estetici; dubbio su app lato cliente vs solo professionista). Repo sincronizzato su Codeberg.
- **Scoperte chiave (`LC-001`):**
  - Il vero dolore primario è il **~30% di no-show il giorno stesso** (ticket medio €50) + richieste prezzi su **Instagram DM dopo le 20:00 e nel weekend** (~1/giorno a Sassuolo, solo testo, zero vocali). I refill tornano già quasi tutti.
  - Confermate PWA iniziale (`DEC-002`), grafico personale entrate/uscite non fiscale (`DEC-004`), scheda tecnica verticale, regole configurabili e disponibilità al 100% della sorella a metterci la faccia.
  - **Red flag Viabilità:** WTP dichiarata max **€9,90/mese** (margini troppo stretti con WhatsApp API + LLM).
  - **Red flag Compliance:** richiesta di AI che si finge persona reale ("Chiara") + lamentele reali su rossore occhi post-colla → aggiunta `DEC-007` (trasparenza AI morbida per EU AI Act Art. 50 + escalation obbligatoria sintomi fisici).
- **Aggiornamenti memoria:** Compilata `LC-001`, aggiornate assunzioni `A1`–`A5` e Test Card `TC-001`..`TC-003` in `memory/assumptions-and-experiments.md`; aggiornate `DEC-001`..`DEC-007` in `memory/decisions.md`; rimossi i principali `TBD` in `.agents/startup-context.md`; aggiornato `memory/status.md`.

---

## 2026-11-22 — Avvio Discovery & Setup Repo Memory System

- **Input ricevuto:** Documento originale `APP PER ESTETISTA.pdf` (Google Drive) con 13 requisiti funzionali per `Aesthetic-Book`, più contesto territoriale (estetista ciglia a Sassuolo, obiettivo introito parallelo).
- **Analisi svolta:**
  - Applicato framework *Testing Business Ideas* (rischi di Desiderabilità, Fattibilità, Viabilità) + *Market Opportunity Analysis* (benchmark concorrenti Italia 2025–2026, dati centri estetici Italia/Modena/Sassuolo, stima bottom-up TAM/SAM/SOM e unit economics Meta/LLM).
  - Individuato il nucleo differenziante (Segretaria AI su chat + Motore Refill a 3 settimane + escalation contestazioni) rispetto alle parti commodity/ad alto attrito (app nativa, fiscalità/"fatturato", agenda generica).
  - Rilevati vincoli critici Meta: finestra rigida di 24h su Instagram Messaging API e costi per messaggio WhatsApp Business API Italia.
- **File creati nel repository:**
  - `AGENTS.md` (regole di avvio sessione e manutenzione memoria)
  - `.agents/startup-context.md` (contesto startup canonico per le skill)
  - `docs/01-analisi-idea-e-mercato.md` (documento strategico completo)
  - `docs/02-email-domande-sorella.md` (bozza email pronta da inviare alla sorella)
  - `memory/status.md`, `memory/decisions.md`, `memory/assumptions-and-experiments.md`, `memory/changelog.md`
- **Stato finale:** Fase `Discovery` attiva. In attesa dell'invio dell'email alla sorella e delle sue risposte reali.
