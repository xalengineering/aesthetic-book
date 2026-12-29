# Stato del Progetto — Aesthetic-Book

**Fase corrente:** `Landing Page "Soft Beauty" + Sub-Brand "Aesthetic Planner" + Hardening SEC-LP-01..06 + Fix Automatico /finance PRONTI IN LOCALE (in attesa di git push per auto-deploy su https://aesthetic-book.com)`  
**Ultimo aggiornamento:** `2026-12-29`  
**URL Live (Dominio dedicato `aesthetic-book.com`):** `https://aesthetic-book.com` (`workersDev: false`, auto-deploy da GitHub `main` tramite Cloudflare Workers Builds)  
**In attesa di (*Waiting on*):**
1. Conferma utente per `git push` su `main` (attiva auto-deploy Cloudflare Workers Builds su `https://aesthetic-book.com` e riconciliazione automatica dei 26 appuntamenti passati di dicembre su `/finance`).
2. Configurazione alias `info@aesthetic-book.com` su **Cloudflare Email Routing** + verifica email `wiixale@gmail.com` su Meta Developers per abilitare **Live Mode** su `aesthetic_messaggi` (`1858340451862424`) e invio richiesta Display Name **`Aesthetic Planner`**.
3. Completamento ultimi dettagli studio pilota `Lashesmakerkia_sassuolo` (`owner_alert_whatsapp`, **Notifiche Push PWA**, test live **Nina** + configurazione/App Review Instagram `IG_*`).

---

## Cosa è stato fatto finora
- **Milestone 0, 1, 2 & Compliance / Security (LIVE su `https://aesthetic-book.com`):**
  - Piattaforma multi-tenant su D1 EU (`aesthetic-book-db`) + R2 EU (`aesthetic-book-photos`), Auth `SHA-256`/`__Host-ab_session`, Calendario multi-trattamento (`0008`), Schede tecniche GDPR Art. 9, Cron WhatsApp (`0 * * * *`, cap 100/mese), Nina AI (`@google/genai`), Cybersecurity Wave 1 & 2, Restyling "Soft Beauty" ([`DESIGN.md`](../DESIGN.md)).
  - Meta Business Portfolio **`Aesthetic-Book` (`1405483724788231`)** verificato (`compliant`), dominio `aesthetic-book.com` verificato, Meta App **`aesthetic_messaggi` (`1858340451862424`)** ora sotto proprietà Admin `wiixale@gmail.com`, e-SIM `+393534369059` (`WA_PHONE_NUMBER_ID: 1415722298300563`) live.
- **2026-12-29 — Landing Page "Soft Beauty", Sub-Brand "Aesthetic Planner", Hardening `SEC-LP-01..06` & Fix Bug `/finance` (in locale, pronti al push):**
  - Creata [`LandingPage.tsx`](../src/client/pages/LandingPage.tsx) su `/` con sub-brand esplicito **`Aesthetic Planner`**, 5 pilastri rivisti da Trello *Commerciale*, anteprima chat WhatsApp in codice, FAQ, form `#lista-attesa` (`POST /api/waitlist`) e footer `info@aesthetic-book.com`; aggiornato [`index.html`](../index.html).
  - Aggiornati [`App.tsx`](../src/client/App.tsx) (`/` pubblico + `/login` + `ab_session_hint` zero-PII `SEC-LP-05`), [`AuthPage.tsx`](../src/client/pages/AuthPage.tsx) (scrubbing `?invite=` `SEC-LP-04`), [`AdminPage.tsx`](../src/client/pages/AdminPage.tsx) (`/login?invite=` + bottone *Elimina* Art. 17), [`PrivacyPolicyPage.tsx`](../src/client/pages/PrivacyPolicyPage.tsx) e [`docs/07-gdpr-ropa-e-compliance.md`](../docs/07-gdpr-ropa-e-compliance.md).
  - Hardening backend in [`src/server/index.ts`](../src/server/index.ts) e [`src/server/cron/retention.ts`](../src/server/cron/retention.ts): honeypot `website_url`, doppio rate limit IP + email SHA-256, validazione IG/E.164, `ON CONFLICT DO NOTHING` + `200 OK` uniforme anti-enumerazione, `DELETE /api/admin/waitlist/:id`, retention 365 giorni su `waitlist_leads`.
  - Risolto bug Trello *"Automatizzare le entrate delle clienti"* (card chiusa): [`src/server/finance/reconcile.ts`](../src/server/finance/reconcile.ts) auto-completa gli appuntamenti passati e registra le entrate in `GET /api/finance` e cron orario; sincronizzate modifiche/disdette/`no_show`/eliminazioni, preservato `confirmed_count` e aggiunto badge *Da agenda* in [`FinancePage.tsx`](../src/client/pages/FinancePage.tsx).
  - **Verifiche locali verdi:** `npm run typecheck` (0 errori), `npm test` (**72/72 test verdi su 16/16 file**, incluse `tests/invite-waitlist.test.ts` e `tests/finance-reconcile.test.ts`), `npm audit --audit-level=moderate`, `cf build` e `cf deploy --prebuilt --no-provision --dry-run --profile aesthetic-book`.

---

## Prossime 3 Azioni Immediate
1. **Push su `main` e verifica post-deploy:** verificare `/` su `https://aesthetic-book.com` (0 errori console/CSP, form `#lista-attesa`) e `/finance` (riconciliazione dei 26 appuntamenti passati di dicembre).
2. **Completare setup Email & Meta Live Mode:** configurare `info@aesthetic-book.com` su Cloudflare Email Routing, verificare `wiixale@gmail.com` su Meta per attivare Live Mode su `aesthetic_messaggi` e richiedere Display Name **`Aesthetic Planner`**.
3. **Completare setup Instagram & studio pilota:** far rifare il login alla sorella, attivare Notifiche Push PWA, configurare `IG_*` + `/api/webhooks/instagram` e inviare App Review Instagram.

---

## Mappa Rapida del Repository
- [`AGENTS.md`](../AGENTS.md) · [`DESIGN.md`](../DESIGN.md) · [`cloudflare.config.ts`](../cloudflare.config.ts)
- [`docs/07-gdpr-ropa-e-compliance.md`](../docs/07-gdpr-ropa-e-compliance.md) · [`docs/08-cybersecurity-audit-report.md`](../docs/08-cybersecurity-audit-report.md)
- [`memory/decisions.md`](./decisions.md) · [`memory/assumptions-and-experiments.md`](./assumptions-and-experiments.md) · [`memory/changelog.md`](./changelog.md)
