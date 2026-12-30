# Changelog — Aesthetic-Book

Registro cronologico inverso dei progressi, delle analisi e degli aggiornamenti alla memoria del progetto.

---

## 2026-12-30 — Hardening UX/Accessibilità Piattaforma Completa (`impeccable critique` + 13 Fix Finali)

- **Shared, Server & Sicurezza Dati:**
  - [`src/shared/date.ts`](../src/shared/date.ts) & [`src/shared/clipboard.ts`](../src/shared/clipboard.ts): aggiunti `toLocalDateInput(..., "Europe/Rome")`, `buildAppointmentIcs`, `getUpcomingOpenDates` e `copyToClipboard` con fallback sicuro.
  - [`src/server/db/tenant.ts`](../src/server/db/tenant.ts) & [`src/server/index.ts`](../src/server/index.ts): esposto flag booleano GDPR-safe `client_has_allergies`, rimozione automatica di `finance_entries` su Undo da `completed`, nuovo endpoint multi-tenant `PUT /api/finance/:id`, e `opening_hours` / `closures` in `GET /api/public/manage/:token`.
- **Frontend & Accessibilità (`src/client`):**
  - [`CalendarPage.tsx`](../src/client/pages/CalendarPage.tsx): Undo 7s su *Completa*, stato modificabile, validazione date/telefoni in italiano, badge *Allergie* con link diretto cliente, popover *Altro*, anteprima giorno in Settimana/Mese, checklist iniziale e rimozione selettore stato duplicato.
  - [`ClientsPage.tsx`](../src/client/pages/ClientsPage.tsx) & [`SettingsPage.tsx`](../src/client/pages/SettingsPage.tsx): schede tecniche dedicate 4 campi per unghie ed estetica, feedback visibile su tutti i tab, caricamento foto vincolato al consenso salvato, stato caricamento dettaglio, debounce + `AbortController`, blocco doppio clic creazione e guardia modifiche non salvate (`beforeunload` + `ConfirmDialog`).
  - [`PublicBookingPage.tsx`](../src/client/pages/PublicBookingPage.tsx) & [`ManageAppointmentPage.tsx`](../src/client/pages/ManageAppointmentPage.tsx): chip rapidi prossimi giorni aperti, barra 3 step + scroll guidato, copia link e download `.ics`, validazione E.164 inline, slot mattina/pomeriggio e stati di caricamento.
  - [`AppShell.tsx`](../src/client/components/AppShell.tsx), [`Modal.tsx`](../src/client/components/ui/Modal.tsx), [`PhoneInput.tsx`](../src/client/components/ui/PhoneInput.tsx), [`AuthPage.tsx`](../src/client/pages/AuthPage.tsx), [`InboxPage.tsx`](../src/client/pages/InboxPage.tsx), [`FinancePage.tsx`](../src/client/pages/FinancePage.tsx), [`AdminPage.tsx`](../src/client/pages/AdminPage.tsx), [`LandingPage.tsx`](../src/client/pages/LandingPage.tsx) & [`PrivacyPolicyPage.tsx`](../src/client/pages/PrivacyPolicyPage.tsx): focus trap modale, conferma logout, fallback copia link IG, ripristino input simulatore Nina su errore, validazione inline login/registrazione, modifica/filtri movimenti e leggibilità `/privacy` a 0 finding.
- **Verifiche:** `npm run typecheck` (0 errori), `npm test` (**77/77 test verdi su 17/17 file**), `impeccable detect --json "src/client"` (`[]`), browser `/` e `/privacy` (`0` finding), `cf build` e `cf deploy --prebuilt --no-provision --dry-run --profile aesthetic-book`.

---

## 2026-12-30 — `PRODUCT.md`, Impeccable Critique & Polish `LandingPage.tsx`

- **Contesto Prodotto (`init`):** creati [`PRODUCT.md`](../PRODUCT.md) e [`.impeccable/config.json`](../.impeccable/config.json) (`buildPath: "comp"`) fissando la gerarchia `Aesthetic-Book` / `Aesthetic Planner` / `Nina`, target lancio, pricing `TBD` ed evidenze pilota reali senza testimonianze inventate.
- **Fix UX, Accessibilità & Hardening da Critique + Polish:**
  - [`src/client/pages/LandingPage.tsx`](../src/client/pages/LandingPage.tsx): header mobile compatto (zero troncamenti a 375px), skip link senza layout shift (`translate-y`), anteprima WhatsApp esplicitamente statica (`aria-hidden`/`pointer-events-none`), griglia pilastri `lg:grid-cols-6` (2+3), `<h2>` aggiunto su Specialità, chiarezza su *Beta gratuita senza carta* e stop di sicurezza *Nina* su sintomi/allergie, form con errori inline e focus sul primo campo invalido, bozza in `sessionStorage` + `/privacy` in nuova scheda, checkbox privacy `h-5 w-5` separata dal link, opzionali richiudibili, card di conferma post-invio (`role="status"`), honeypot neutrale `ab_hp_ref` (`autoComplete="new-password"`), padding allineato con header (`measure align`: 0 finding su 177 elementi) e zero card annidate.
  - [`src/client/components/ui/PhoneInput.tsx`](../src/client/components/ui/PhoneInput.tsx) & [`src/shared/phone.ts`](../src/shared/phone.ts): supporto `error` inline, `autoComplete="tel"`, mantenimento `+`/`00` e spazi durante la digitazione, euristica `39...` limitata a `+39`.
  - [`src/client/components/ui/Field.tsx`](../src/client/components/ui/Field.tsx), [`src/client/index.css`](../src/client/index.css) & [`src/server/index.ts`](../src/server/index.ts): contrasto placeholder `text-muted`, `scroll-padding-top: 5rem`, `text-wrap: balance/pretty`, `summary::-webkit-details-marker { display: none; }`, honeypot `ab_hp_ref` (con fallback legacy `website_url`).
- **Dipendenze & Tooling (`cf 1.4.0`, `hono 4.13.28`, `impeccable`):**
  - Aggiornata la CLI `cf` (globale PowerShell e `devDependency` in [`package.json`](../package.json)) da `1.1.0` a **`1.4.0`** e allineato `hono` a **`^4.13.28`** (`npm audit`: 0 vulnerabilità; `npm install --dry-run`: 0 warning `install-scripts`).
  - Tracciati nel repository `.agent/skills/impeccable/` e `.agents/hooks.json`.
- **Verifiche:** `npm run typecheck` (0 errori), `npm test` (**72/72 test verdi su 16/16 file**), `measure align` (0 finding su 177 elementi), `detect` (0 warning), `cf build` (`1.4.0`) e `cf deploy --prebuilt --no-provision --dry-run --profile aesthetic-book`.

---

## 2026-12-29 — Landing Page "Soft Beauty", Sub-Brand "Aesthetic Planner", Hardening `SEC-LP-01..06` & Fix Automatico `/finance`

- **Posizionamento & Landing Page Pubblica (`/`):**
  - Creata [`src/client/pages/LandingPage.tsx`](../src/client/pages/LandingPage.tsx) secondo [`DESIGN.md`](../DESIGN.md) (zero hex raw, zero emoji, solo token CSS e `lucide-react`), integrando esplicitamente il sub-brand **`Aesthetic Planner`** (*sistema di agenda e promemoria WhatsApp di Aesthetic-Book*) in Hero, anteprima chat WhatsApp in codice, sezione dedicata in 3 step, 5 pilastri (revisione Trello *Commerciale*), FAQ, form `#lista-attesa` e footer con `info@aesthetic-book.com`; aggiornati titolo e Open Graph in [`index.html`](../index.html).
  - Aggiornato [`src/client/App.tsx`](../src/client/App.tsx) con `/` pubblico, `/login` dedicato, redirect `/?invite=` → `/login?invite=` e hint booleano zero-PII `ab_session_hint` (`SEC-LP-05`) per evitare chiamate `/api/auth/me` a freddo dai visitatori.
- **Hardening Sicurezza & GDPR (`SEC-LP-01`..`SEC-LP-06`):**
  - [`src/server/index.ts`](../src/server/index.ts): `POST /api/waitlist` ora usa `INSERT ... ON CONFLICT(email) DO NOTHING` con risposta uniforme `200 OK` anti-enumerazione, honeypot cookie-free `website_url` (con `waitlist_honeypot_triggered` in audit log), doppio rate-limit IP + email SHA-256 e validazione rigorosa su email, handle IG, telefono E.164 e note; aggiunto `DELETE /api/admin/waitlist/:id` (GDPR Art. 17).
  - [`src/server/cron/retention.ts`](../src/server/cron/retention.ts): aggiunta pulizia automatica dopo 365 giorni per lead `pending`/`archived` in `waitlist_leads`.
  - Aggiornati [`AuthPage.tsx`](../src/client/pages/AuthPage.tsx) (scrubbing immediato di `?invite=` dalla URL), [`AdminPage.tsx`](../src/client/pages/AdminPage.tsx) (`/login?invite=` e bottone *Elimina* Art. 17), [`PrivacyPolicyPage.tsx`](../src/client/pages/PrivacyPolicyPage.tsx) e [`docs/07-gdpr-ropa-e-compliance.md`](../docs/07-gdpr-ropa-e-compliance.md).
- **Fix Bug Trello — Automatizzazione Entrate, Uscite e Ricalcolo KPI (`/finance`):**
  - Creato [`src/server/finance/reconcile.ts`](../src/server/finance/reconcile.ts) (`reconcileCompletedAppointments`) per chiudere automaticamente gli appuntamenti passati (`ends_at <= now`) e contabilizzarli idempotentemente in `finance_entries` nella data locale dello studio.
  - Collegata la riconciliazione a `GET /api/finance` e al cron orario `scheduled` in [`src/server/index.ts`](../src/server/index.ts), sincronizzati `PUT`/`DELETE`/cambio stato su `finance_entries` e `no_show_count`, preservato `confirmed_count` dopo il completamento e aggiornata [`FinancePage.tsx`](../src/client/pages/FinancePage.tsx) (mese coerente e badge *Da agenda*). Chiusa la card Trello *Automatizzare le entrate delle clienti*.
- **Verifiche:** `npm run typecheck` (0 errori), `npm test` (**72/72 test verdi su 16/16 file** incluse [`tests/invite-waitlist.test.ts`](../tests/invite-waitlist.test.ts) e [`tests/finance-reconcile.test.ts`](../tests/finance-reconcile.test.ts)), `npm audit --audit-level=moderate`, `cf build` e `cf deploy --prebuilt --no-provision --dry-run --profile aesthetic-book`.

---

## 2026-12-21 — Audit & Fix Promemoria WhatsApp (`/b/:slug` → `/m/:token`), Finestra Conferma 36h & Ripristino Cloudflare Workers Builds

- **Diagnosi forense su D1 & Telemetria Cloudflare:**
  - Accertato che il Cron Trigger `0 * * * *` girava regolarmente ogni ora (`outcome: ok`, 0 errori) con tutti i 13 segreti `WA_*`/`GEMINI_API_KEY` configurati, ma la schermata post-prenotazione di [`PublicBookingPage.tsx`](../src/client/pages/PublicBookingPage.tsx) (*"In attesa di conferma"* → *"Conferma ora o gestisci appuntamento"*) spingeva il 100% dei clienti a cliccare *"Confermo la mia presenza"* su `/m/:token` pochi secondi dopo la prenotazione (`confirmed_at` 3,4s dopo `created_at` sull'appuntamento `ff676690-0f14-4511-bd5e-1d241c659359`), portando `status` a `'confirmed'` ed escludendo l'appuntamento dalla query `WHERE a.status = 'booked'` di `runHourlyReminders()`.
  - Rilevati inoltre: mancato salvataggio di `wa_reminder_consent_at` per clienti già esistenti in anagrafica (`wa_reminder_opt_out = 0`, es. inserite manualmente) che prenotano da `/b/:slug`; finestra cron rigida `26h..30h`; assenza di log di riepilogo in `scheduled()`; fallimento dei deploy automatici su **Cloudflare Workers Builds** dopo la modifica segreti da Dashboard del `16/12` (conflitto remoto senza `--force`).
- **Fix applicati e verificati:**
  - [`src/server/cron/reminders.ts`](../src/server/cron/reminders.ts): inclusi gli appuntamenti `a.status IN ('booked', 'confirmed')` con `a.reminder_sent_at IS NULL` e ampliata la finestra a `5h..30h` (`REMINDER_MIN_HOURS_AHEAD = 5`, `REMINDER_MAX_HOURS_AHEAD = 30`) per garantire la copertura di qualsiasi appuntamento `>= 6h` sul tick orario `0 * * * *`.
  - [`src/server/index.ts`](../src/server/index.ts): salvataggio condizionale di `wa_reminder_consent_at` + `recordConsentEvent` su `existingClient` con `wa_reminder_opt_out = 0` (preservando la protezione `RISK-03` su `wa_reminder_opt_out = 1`), introduzione della finestra `CONFIRM_WINDOW_HOURS = 36` su `GET /api/public/manage/:token` (`can_confirm_online`) e `POST /api/public/manage/:token/confirm`, e logging JSON strutturato (`cron_completed`) in `scheduled()`.
  - [`src/client/pages/PublicBookingPage.tsx`](../src/client/pages/PublicBookingPage.tsx) e [`src/client/pages/ManageAppointmentPage.tsx`](../src/client/pages/ManageAppointmentPage.tsx): nuova schermata *"Prenotazione registrata / Posto riservato!"* conforme a [`DESIGN.md`](../DESIGN.md) e abilitazione del bottone *"Confermo la mia presenza"* (con sblocco indirizzo studio) solo entro 36h dall'appuntamento o dopo l'invio del reminder.
  - [`cloudflare.config.ts`](../cloudflare.config.ts) & [`package.json`](../package.json) & **Cloudflare Workers Builds**: abilitato `observability.traces.enabled = true` e aggiunto `--force` a `cf deploy --prebuilt --no-provision` sia nello script `deploy` sia nella configurazione remota di Workers Builds (`1f75d261f2dd4e6f96407b79015ad6bc`).
  - Aggiunta suite [`tests/whatsapp-reminders-audit.test.ts`](../tests/whatsapp-reminders-audit.test.ts) → **67/67 test Vitest verdi su 15/15 file**, `tsc --noEmit` 0 errori, `cf build` verde, `npm audit --audit-level=moderate` 0 vulnerabilità.

---

## 2026-12-16 — Meta Business Verification Approvata, Dominio Verificato & Creazione App `aesthetic_messaggi`

- **Verifica aziendale & asset Meta Portfolio (`1405483724788231`):**
  - Ottenuta la **Meta Business Verification** su `Aesthetic-Book` (`business_verification_passes: true`, `overall_status: compliant`, 0 violazioni).
  - Verificato il dominio `aesthetic-book.com` (promossa `DEC-011` a `DECISA` in [`memory/decisions.md`](./decisions.md)) e collegato il profilo Instagram `Lashesmakerkia_sassuolo` al Business Portfolio (senza Pagina Facebook al momento).
- **Creazione e ispezione Meta App `aesthetic_messaggi` (`1858340451862424`):**
  - Configurati i 2 casi d'uso: `WHATSAPP_BUSINESS_MESSAGING` e `INSTAGRAM_BUSINESS` (stato attuale: `dev_mode`, `open_violation_count: 0`, `contact_email_verified: false`, 0 webhook sottoscritti); completate `privacy_policy_url`, `base_domains` e `app_icon_url`.
  - Collegata la e-SIM `+393534369059` su WhatsApp Business Cloud API (`WA_PHONE_NUMBER_ID: 1415722298300563`), preparati i template, generati i token, caricati i segreti WhatsApp su Cloudflare, attivato/verificato il webhook `whatsapp_business_account` (`messages`, `enabled: true`; live `GET` `403`, `POST` unsigned `401`, `devtools_webhook_test` accodato) e **verificato il primo invio WhatsApp reale dal vivo in produzione** (template `alert_titolare_escalation_it` consegnato al numero della sorella su disdetta di test da `/m/:token`). Aggiornata `contact_email` dell'app a `dev@aesthetic-book.com` via Cloudflare Email Routing. Restano verifica Live di `promemoria_appuntamento_it` + click Quick Reply, blocco Instagram (`IG_*`, `/api/webhooks/instagram`, App Review) e `GEMINI_API_KEY`.
- Aggiornati [`memory/status.md`](./status.md), [`memory/decisions.md`](./decisions.md), [`.agents/startup-context.md`](../.agents/startup-context.md) e [`memory/changelog.md`](./changelog.md).

---

## 2026-12-15 — Finalizzazione Fix 4 Bug Trello (`0008`), Rifinitura `DESIGN.md`, Allineamento CI/CD & Deploy Live

- **Rifinitura `DESIGN.md` e test deterministici sui fix Trello:**
  - Sostituite le emoji bandiera in [`src/shared/phone.ts`](../src/shared/phone.ts) e [`src/client/components/ui/PhoneInput.tsx`](../src/client/components/ui/PhoneInput.tsx) con codici ISO a 2 lettere (`IT`, `CH`, ecc.), eliminando rendering rotti su Windows e rispettando la regola zero-emoji di [`DESIGN.md`](../DESIGN.md).
  - Sostituiti i caratteri `'✓'` con `<Check />` (`lucide-react`) in [`CalendarPage.tsx`](../src/client/pages/CalendarPage.tsx) e [`PublicBookingPage.tsx`](../src/client/pages/PublicBookingPage.tsx); aggiunto `hover:bg-primary-strong transition` sul pulsante *Salva* della modifica inline servizi in [`SettingsPage.tsx`](../src/client/pages/SettingsPage.tsx).
  - Fissato `vi.useFakeTimers` (`2026-12-15T10:00:00.000Z`) in [`tests/trello-bugs.test.ts`](../tests/trello-bugs.test.ts) per mantenere deterministica la suite anche nei run schedulati futuri.
- **Allineamento workflow, hook e Cloudflare Workers Builds:**
  - Aggiornato [`.github/workflows/ci-security.yaml`](../.github/workflows/ci-security.yaml) con validazione reale delle migrazioni D1 (`npx cf d1 migrations apply ... --local`), `npx cf build` e `npx cf deploy --prebuilt --no-provision --dry-run`.
  - Allineati [`.githooks/pre-push`](../.githooks/pre-push) (`--audit-level=moderate`) e lo script `"deploy"` in [`package.json`](../package.json) a `cf build` + `d1 migrations apply` + `cf deploy --prebuilt --no-provision`.
  - Configurate esclusioni `path_excludes` su Cloudflare Workers Builds (`docs/*`, `memory/*`, `.agents/*`, `.github/*`, `design-system/*`, `visuals/*`, `fonti/*`, `*.md`) e rimossa la cartella residua `.forgejo/`.
- **Pubblicazione e sincronizzazione:** commit, push su `origin/main`, verifica verde su GitHub CI e Cloudflare Workers Builds (migrazione remota `0008_multi_service_and_addons.sql` + deploy su `https://aesthetic-book.com`), sync mirror Codeberg e aggiornamento delle 4 schede Trello su https://trello.com/b/uuIeU8og/aesthetic-book.

---

## 2026-12-15 — Migrazione CI/CD & Deploy Cloudflare su GitHub Actions (Codeberg Mirror Passivo)

- **Migrazione workflow da `.forgejo/workflows/` a `.github/` (commit `5bdad4908c721918268cb3dcdc43bfd4524da9be`) & passaggio a Cloudflare Workers Builds (`8ae1e8ead427cad755645a097b823d4178f36fa3`):**
  - Portati [`.github/workflows/ci-security.yaml`](../.github/workflows/ci-security.yaml) (`typecheck`, Vitest, `vite build`, `cf deploy --prebuilt --dry-run`, `npm audit --audit-level=moderate`) e sostituito Renovate con [`.github/dependabot.yml`](../.github/dependabot.yml) (`npm` + `github-actions`, schedulazione settimanale); aggiornata l'esclusione in [`.githooks/pre-commit`](../.githooks/pre-commit).
  - Collegato il Worker `aesthetic-book` (`1f75d261f2dd4e6f96407b79015ad6bc`) direttamente a GitHub (`xalengineering/aesthetic-book`, branch `main`) tramite **Cloudflare Workers Builds** (`npm run typecheck && npx cf build` → `npx cf d1 migrations apply a4d30e82-1cb3-4450-a5c0-f64e316ef8f7 && npx cf deploy --prebuilt --no-provision`, cache abilitata, preview disabilitate) e rimosso `.github/workflows/deploy.yaml` (`8ae1e8e`) per evitare doppi deploy.
- **Codeberg reso mirror passivo:**
  - Rimossi `.forgejo/workflows/ci-security.yaml`, `.forgejo/workflows/deploy.yaml`, `.forgejo/workflows/renovate.yaml` e `renovate.json`.
  - Aggiunta la guardia `if: github.server_url == 'https://github.com'` su tutti i job in `.github/workflows/*.yaml` per impedire qualsiasi esecuzione lato Codeberg/Forgejo.
- **Verifiche remote:**
  - `CI & Security Audit` (`#49642873082` su `8ae1e8e`): **verde** (15s).
  - `Backup to Codeberg` (`#49633119467` su `5bdad49`): **verde** (10s, `origin/main` ↔ `codeberg/main` allineati).
  - **Cloudflare Workers Builds** (`36f30263-427b-4dd9-baac-3a408d8eb984` su `8ae1e8e`): **success** → live deployment `9186751d-d56f-434a-96f5-a74959e726a4` (Version ID `8d3463eb-af5e-45c3-b601-431b640893b8`, `2026-12-15T20:44:48Z`, restyling Soft Beauty live su `https://aesthetic-book.com`).

---

## 2026-12-15 — Fix GitHub Action `Backup to Codeberg` (`backup-codeberg.yaml`)

- **Causa radice:** la deploy key `CODEBERG_SSH_KEY` (generata su Windows con `ssh-keygen -N ""`) risultava cifrata (`aes256-ctr`/`bcrypt`) con passphrase letterale `""` invece che vuota, causando il fallimento di `ssh-keygen -y` sul runner Ubuntu.
- **Fix applicato in [`.github/workflows/backup-codeberg.yaml`](../.github/workflows/backup-codeberg.yaml):**
  - Validazione non interattiva con `ssh-keygen -y -P ""` e rimozione automatica dell'eventuale passphrase letterale `""` (`ssh-keygen -p -P '""' -N ""`), oltre a controllo esplicito su `CODEBERG_SSH_KEY` vuoto.
  - Hardening configurazione SSH (`BatchMode yes`, `UserKnownHostsFile ~/.ssh/known_hosts`, `chmod 600` su `known_hosts` e `config`) e `--initial-branch=main` su `git init --bare`.
  - Aggiunto trigger `on.push` limitato a `main` e al path `.github/workflows/backup-codeberg.yaml` per auto-verificare modifiche al workflow senza impattare la schedulazione giornaliera.
- **Verifica remota:** run GitHub Actions `#49629368529` completata con successo (9s, commit `2aa4317a075e74d7fd9fc12e951acfde84211c22`) e sync completo `origin/main` ↔ `codeberg/main` (`2e5d733..2aa4317`).

---

## 2026-12-15 — Risoluzione 4 Bug Trello ("Bug da correggere"): Calendario, Anagrafica Clienti, Telefono E.164 & Multi-Trattamento

- **Migrazione & Moduli condivisi:**
  - Creata [`migrations/0008_multi_service_and_addons.sql`](../migrations/0008_multi_service_and_addons.sql) con `services.addon_duration_minutes`, `appointments.service_ids_json` e `appointments.service_names_snapshot`.
  - Creato [`src/shared/phone.ts`](../src/shared/phone.ts) (`COUNTRY_CALLING_CODES`, `normalizePhoneE164`, `isValidPhoneE164`, `splitPhoneE164`) con supporto per prefisso Paese di default `+39` (mobili e fissi) e auto-rilevamento prefissi `+` / `00`.
  - Creato [`src/shared/services.ts`](../src/shared/services.ts) (`computeServicesBundle`, `formatDurationLabel`) per calcolare durata combinata (trattamento principale + `addon_duration_minutes ?? duration_minutes` degli altri), prezzo totale ed etichetta combinata.
- **Backend (`src/server/`):**
  - [`src/server/index.ts`](../src/server/index.ts): aggiunto `DELETE /api/appointments/:id` (tenant-scoped), esteso `PUT /api/appointments/:id` con modifica servizi/durata e reset `reminder_sent_at`/`reminder_wamid` su cambio orario, validazione `full_name` e `phone_e164` su `POST/PUT /api/clients` con errore `409` esplicito che indica la cliente già esistente, supporto `addon_duration_minutes` su `/api/services`, e supporto `serviceIds`/`service_ids` su `/api/public/studio/:slug/slots`, `/book` e `/api/public/manage/:token` (`/reschedule`).
  - [`src/server/db/tenant.ts`](../src/server/db/tenant.ts), [`src/server/cron/reminders.ts`](../src/server/cron/reminders.ts) e [`src/server/ai/agent.ts`](../src/server/ai/agent.ts): supporto `service_names_snapshot` nei promemoria e parametro `service_names` multi-trattamento per Nina (`get_available_slots`, `book_appointment`).
- **Frontend (`src/client/`):**
  - Creato [`src/client/components/ui/PhoneInput.tsx`](../src/client/components/ui/PhoneInput.tsx) con dropdown prefisso Paese e auto-formattazione E.164, integrato in [`CalendarPage.tsx`](../src/client/pages/CalendarPage.tsx), [`ClientsPage.tsx`](../src/client/pages/ClientsPage.tsx), [`SettingsPage.tsx`](../src/client/pages/SettingsPage.tsx) e [`PublicBookingPage.tsx`](../src/client/pages/PublicBookingPage.tsx).
  - [`CalendarPage.tsx`](../src/client/pages/CalendarPage.tsx): azioni rapide **Modifica / Sposta**, **Disdici** ed **Elimina**, più modale multi-trattamento con durata e prezzo modificabili a mano.
  - [`ClientsPage.tsx`](../src/client/pages/ClientsPage.tsx): modifica diretta di nome, telefono e `@instagram` in scheda cliente con banner errore/successo differenziati.
  - [`SettingsPage.tsx`](../src/client/pages/SettingsPage.tsx): campo opzionale *Se abbinato (min)* e modifica inline dei trattamenti nel listino.
  - [`PublicBookingPage.tsx`](../src/client/pages/PublicBookingPage.tsx) e [`ManageAppointmentPage.tsx`](../src/client/pages/ManageAppointmentPage.tsx): selezione multi-trattamento e gestione slot su durata reale.
- **Verifiche eseguite:** creata [`tests/trello-bugs.test.ts`](../tests/trello-bugs.test.ts) (6 test); eseguiti `npm run db:migrate:local` (`0008` ✅), `npm run typecheck` (0 errori), `npm test` (**64/64 test verdi su 14/14 file**) e `npm run build` (SSR + client verdi).

---

## 2026-12-15 — Audit & Fix Visuali "Soft Beauty" + Creazione `DESIGN.md`

- **Audit statico e fix visuali su `src/client/`:**
  - Rimozione di tutte le emoji dai badge/testi UI in [`CalendarPage.tsx`](../src/client/pages/CalendarPage.tsx), [`FinancePage.tsx`](../src/client/pages/FinancePage.tsx), [`ClientsPage.tsx`](../src/client/pages/ClientsPage.tsx) e [`ManageAppointmentPage.tsx`](../src/client/pages/ManageAppointmentPage.tsx) (ora zero emoji nei `.tsx`).
  - Risolti tutti i no-op hover (`bg-X ... hover:bg-X`) su pulsanti e link in [`CalendarPage.tsx`](../src/client/pages/CalendarPage.tsx), [`ClientsPage.tsx`](../src/client/pages/ClientsPage.tsx), [`InboxPage.tsx`](../src/client/pages/InboxPage.tsx), [`SettingsPage.tsx`](../src/client/pages/SettingsPage.tsx), [`ManageAppointmentPage.tsx`](../src/client/pages/ManageAppointmentPage.tsx) e [`AdminPage.tsx`](../src/client/pages/AdminPage.tsx).
  - Migliorati contrasto e coerenza visiva: wordmark [`AppShell.tsx`](../src/client/components/AppShell.tsx) in `text-primary-strong` (`#6B2D3E`), bottone *"Link cliente"* in `text-ink`, CTA *"Invia WhatsApp"* in `bg-whatsapp` (`#287A59`) `min-h-11 rounded-button`, barra progresso WhatsApp in [`FinancePage.tsx`](../src/client/pages/FinancePage.tsx) coerente con hero (`bg-nude` su `bg-white/25`) e header impilabile su mobile (`flex-col sm:flex-row`).
  - Corretti centrature `44×44` (`grid place-items-center`) su bottoni solo-icona e allineamento compatto per *"Torna a oggi"*, link inline nell'inbox e `×` nei pill chiusure di [`SettingsPage.tsx`](../src/client/pages/SettingsPage.tsx).
- **Creazione [`DESIGN.md`](../DESIGN.md):** sintetizzato il design system semantico *"Soft Beauty"* (atmosfera, ruoli cromatici con hex esatti, gerarchia tipografica, componenti, principi di layout e guardrail accessibilità) secondo la skill `design-md`.
- **Verifiche post-fix:** `npm run typecheck` (`tsc --noEmit`, 0 errori), `npx vitest run` (**58/58 test verdi su 13/13 file**), `npm run build` (`vite build` SSR + client completata) e ispezione visiva di `logo-mark.webp` e `logo-full.webp`.
- Aggiornati [`memory/status.md`](./status.md) e [`memory/changelog.md`](./changelog.md).

---

## 2026-12-08 — Restyling "Soft Beauty": Fase 0 (asset & token) completata
- Creato `PLAN_VISUALS.md` e design system `design-system/aesthetic-book/` (MASTER.md, tokens.css/json) con la skill `ui-ux-pro-max` (Python 3.12 installato).
- Fase 0: token Tailwind v4 (`@theme`) in `src/client/index.css`, font self-hosted (`@fontsource-variable/inter` + `playfair-display`), logo ottimizzati in `public/brand/` (mark, full, icone PWA 192/512), `manifest.json`/`index.html`/`sw.js` aggiornati (theme `#92576A`), rimosso `public/icon.svg`. `tsc` e `vite build` verdi. - Fase 1: creati i componenti condivisi in `src/client/components/ui/` (`Button`, `Card`, `TextField/SelectField/TextAreaField`, `Tag`, `Tabs/SegmentedControl`, `EmptyState`, `Metric/Progress`, `PageHeader`, `cx`, barrel `index.ts`); non ancora usati dalle pagine. `tsc` e build verdi. Fasi 2–4 (shell, pagine) da fare.
- Fase 2: nuovo `src/client/components/AppShell.tsx` (header con logo-mark + wordmark + "Link Bio IG" + logout, sidebar 220px ≥701px, bottom-nav ≤700px con safe-area); `App.tsx` ora lo usa (routing/logica invariati). `tsc`, build e 58/58 test verdi. Fasi 3–4 (pagine) da fare.
- Fase 3: tutte le pagine (`Auth`, `PublicBooking`, `ManageAppointment`, `Calendar`, `Clients`, `Finance`, `Inbox`, `Settings`, `Admin`, `PrivacyPolicy`) migrate ai token "Soft Beauty" (script: ~1000 sostituzioni `stone/rose/red/emerald/amber/slate` → `ink/muted/line/primary/blush/danger/success/warning`, `rounded-xl/lg` → `rounded-card/input`, h1 in Playfair); `PageHeader` su Agenda/Clienti/Entrate/Studio; logo completo in Accesso e logo-mark nella prenotazione pubblica. `tsc`, build e 58/58 test verdi; **nessun controllo visivo in browser ancora eseguito**. Restano: rifinitura (bottoni piccoli `text-xs` <44px, uso dei componenti `ui/` al posto delle classi inline) e Fase 4.
- Rifinitura (2026-12-08): 80 bottoni con `min-h-11` (+`min-w-11` se icon-only) e raggio 10px, 65 campi form con `min-h-[46px]`/`border-field`/`rounded-input`, `cursor:pointer` globale (Tailwind v4 lo toglie ai bottoni), h1 in Playfair semibold, icona Admin in `primary-strong`. Audit contrasto token: tutte le coppie ≥4.5:1 tranne `nude` su `primary` (3.67) e `muted` su `line` (4.22), da evitare. `tsc`, build, 58/58 test verdi; ancora nessun controllo visivo in browser.

---

## 2026-12-07 — Inizializzazione Meta Business Portfolio & Attivazione e-SIM WhatsApp Centrale (`+393534369059`)

- **Meta Business Portfolio:** inizializzato da Chiara e Gino su Meta Business Suite (`business_id: 1405483724788231`).
- **e-SIM dedicata WhatsApp Cloud API (`DEC-010`):** attivata sul numero **`+393534369059`** (numero "vergine" centrale per promemoria `UTILITY` e alert escalation; promemoria ricarica minima €5 ogni 11 mesi, prossima entro `2027-11-07`).
- Aggiornati [`memory/status.md`](./status.md), [`memory/decisions.md`](./decisions.md) e [`.agents/startup-context.md`](../.agents/startup-context.md).

## 2026-12-06 — Wave 2 Cybersecurity Hardening (`RISK-01`..`RISK-09`), Differential Review, Migrazione `0007` & Suite Regressione

- **Audit Wave 2 & Differential Security Review (`security-audit`, `differential-review`, SonarQube):**
  - Revisionato l'intero diff Wave 2 (`src/server/*`, `src/client/*`, `migrations/0007_wave2_security_hardening.sql`, `public/sw.js`, `.forgejo/workflows/*`, `.githooks/pre-commit`, `.env.example`).
  - **Fix applicati durante la review:**
    - Aggiornate le immagini CI/CD da `node:22-bookworm-slim` a `node:22-bookworm` in [`.forgejo/workflows/ci-security.yaml`](../.forgejo/workflows/ci-security.yaml) e [`.forgejo/workflows/deploy.yaml`](../.forgejo/workflows/deploy.yaml) per garantire la presenza di `git` per `git ls-files`.
    - Rafforzato il binding `reminder_wamid` su `POST /api/webhooks/whatsapp` in [`src/server/index.ts`](../src/server/index.ts): quando `msg.context.id` identifica un appuntamento il cui stato non è più `'reminder_sent'`, il fallback verso altri appuntamenti viene saltato per prevenire mutazioni cross-studio.
  - **Stabilizzazione e copertura regressione:**
    - Fissati i fake timer (`2026-11-30T10:00:00.000Z`) sui test con date statiche in [`tests/agent-instagram.test.ts`](../tests/agent-instagram.test.ts) e [`tests/gdpr.test.ts`](../tests/gdpr.test.ts).
    - Creata [`tests/security-wave2.test.ts`](../tests/security-wave2.test.ts) (7 test) a copertura di tutti i 9 rischi `RISK-01`..`RISK-09`: anti-flood `ai_paused`/`owner_wa_alert`, isolamento 2-turn prompt injection (`flagged_category IS NULL`), rate-limit `ai_sender`, max 1 booking/turno, sanitizer schemaless, dedup `webhook_dedup`, binding `reminder_wamid` + protezione opt-out + consenso/rimborso quota cron, rate limiter atomico `RETURNING` & `409` overlap atomico, revoca sessioni admin + `SameSite=Strict` + `503` segreti placeholder, `bodyLimit` 64 KB (`413`) + CSRF cookie HTTPS (`X-Requested-With: AestheticBook`), TTL 3 giorni `/m/:token` (`410`), blocco `"/\\evil.com"` in [`public/sw.js`](../public/sw.js) e mascheramento errori Graph API in [`src/server/instagram/client.ts`](../src/server/instagram/client.ts).
  - **Verifiche eseguite:** `npm run db:migrate:local` (`0007_wave2_security_hardening.sql` applicata ✅), `npm run typecheck` (0 errori), `npm test` (**58/58 test verdi su 13/13 file**), `npm run build` verde e `npm audit --audit-level=moderate` (`0 vulnerabilities`).
  - **Migrazioni D1 remote, Deploy & Git (2026-12-06):** applicate le migrazioni remote su `aesthetic-book-db` (`0007_wave2_security_hardening.sql` ✅), deployato su Cloudflare (`https://aesthetic-book.com`, Version ID `1fe72b72-be76-46f3-928f-12b1b2585a90`), verificati `/api/health` (`200 OK`) e security headers live (CSP, HSTS, `nosniff`, `DENY`).
  - Aggiornati [`docs/08-cybersecurity-audit-report.md`](../docs/08-cybersecurity-audit-report.md) e [`memory/status.md`](./status.md).

## 2026-12-02 — Setup Forgejo Actions CI/CD, Deploy Cloudflare, Renovate & Audit Hooks

- **Aggiunta configurazione CI/CD e sicurezza per Codeberg (`xalengineering/aesthetic-book`):**
  - [`.forgejo/workflows/ci-security.yaml`](../.forgejo/workflows/ci-security.yaml): esegue `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, `npx cf deploy --prebuilt --mode production --dry-run` e `npm audit --audit-level=high` su `push` (`main`), `pull_request`, schedulazione settimanale (lunedì 07:00 UTC) e `workflow_dispatch`.
  - [`.forgejo/workflows/deploy.yaml`](../.forgejo/workflows/deploy.yaml): esegue verifica segreti, `typecheck`, `test`, `npm audit --audit-level=high`, `build`, eventuale `cf d1 migrations apply` su `workflow_dispatch` (`run_migrations`) e deploy `npx cf deploy --prebuilt --mode production --provision=false` con segreti Cloudflare limitati agli step di migrazione/deploy (`CF_SEND_TELEMETRY=false`), su `push` in `main` (ignorando `docs/**`, `memory/**`, `.agents/**`, `*.md`).
  - [`.forgejo/workflows/renovate.yaml`](../.forgejo/workflows/renovate.yaml) + [`renovate.json`](../renovate.json): alternativa a Dependabot su Forgejo (`RENOVATE_PLATFORM: forgejo`, schedulazione lunedì e giovedì 04:00 UTC) con PR di aggiornamento dipendenze e alert di sicurezza (`vulnerabilityAlerts`).
- **Fix vulnerabilità & gate locali pre-commit/pre-push:**
  - Aggiunto override `"ws": "^8.23.1"` in [`package.json`](../package.json) / [`package-lock.json`](../package-lock.json) per risolvere `GHSA-37g9-w4hg-h9qr` (`npm audit --audit-level=high` → `0 vulnerabilities`).
  - Aggiunti hook [`.githooks/pre-commit`](../.githooks/pre-commit) e [`.githooks/pre-push`](../.githooks/pre-push) (attivati via `core.hooksPath` e script `prepare` in `package.json`) per bloccare commit/push con vulnerabilità `high`/`critical`.

## 2026-12-01 — Allineamento Aggiornamenti Drive (Inbox Delete, WhatsApp Calendar, Public Booking), Fix Test Temporali & Regola Milestone

- **Verifica e integrazione modifiche arrivate via Drive (`2026-11-30`):**
  - [`src/server/index.ts`](../src/server/index.ts): aggiunti `DELETE /api/inbox/simulator` e `DELETE /api/inbox/:id` (tenant-scoped) e messaggio esplicito `closure_label` in `GET /api/public/studio/:slug/slots` quando non ci sono slot per `min_advance_hours`.
  - [`src/client/pages/InboxPage.tsx`](../src/client/pages/InboxPage.tsx): aggiunta UI con conferma a due passaggi per eliminare una conversazione o pulire le chat di prova `web_sim`, più fix responsive mobile (`min-w-0`, `overflow-hidden`, `break-words`).
  - [`src/client/pages/PublicBookingPage.tsx`](../src/client/pages/PublicBookingPage.tsx): rispettati `min_advance_hours` e `max_advance_days` nel date picker, visualizzazione `closureLabel`, consensi GDPR separati (Privacy Policy v2.0 obbligatoria vs promemoria WhatsApp facoltativo) e schermata post-prenotazione *"In attesa di conferma"* con link a `/m/:token`.
  - [`src/client/pages/CalendarPage.tsx`](../src/client/pages/CalendarPage.tsx): aggiunto pulsante **Invia WhatsApp** (`https://wa.me/...`) con messaggio precompilato e link `/m/:token` sugli appuntamenti attivi.
  - [`tests/inbox-delete.test.ts`](../tests/inbox-delete.test.ts): nuova suite Vitest (2/2 test verdi) per `DELETE /api/inbox/:id` e `DELETE /api/inbox/simulator`.
- **Stabilizzazione test dipendenti dalla data:**
  - Applicato `vi.useFakeTimers({ toFake: ["Date"] })` + `vi.setSystemTime("2026-11-26T10:00:00.000Z")` in [`tests/gdpr.test.ts`](../tests/gdpr.test.ts) e [`tests/security-injection-upload-ssrf.test.ts`](../tests/security-injection-upload-ssrf.test.ts) (le date `2026-12-01` erano diventate nel passato rispetto alla data odierna) → **51/51 test Vitest verdi** (12/12 file).
- **Aggiornamento regole agenti:**
  - Aggiunta in [`AGENTS.md`](../AGENTS.md) la regola obbligatoria di aggiornare la memoria del progetto ogni volta che viene raggiunto un milestone.

## 2026-11-27 — Cybersecurity Audit Completo, Hardening Multi-Livello & Conformità OWASP ASI Top 10

- **Installate 4 skill difensive (`cloudflare`, `security-and-hardening`, `security-best-practices`, `security-threat-model`) ed eseguito audit STRIDE + OWASP Top 10 + OWASP ASI Top 10:**
  - **Chiusi 12/12 finding di sicurezza (`SEC-01`..`SEC-12`):**
    - *Fail-closed* su `/api/cron/reminders`, `/api/cron/retention`, `/api/webhooks/whatsapp` e `/api/webhooks/instagram` (rimosso fallback hardcoded `WA_VERIFY_TOKEN` e `if (!appSecret) return true`, aggiunto confronto constant-time e limite payload 256 KB).
    - Creati `src/server/security.ts` e `migrations/0006_security_hardening.sql`: indice univoco `idx_studios_ig_account_id_unique`, tabella `rate_limits` su D1 (applicata a login studio/admin, registrazione, waitlist, booking e manage) e tabella `security_audit_logs` senza PII.
    - Hardening sessioni e auth (`src/server/auth.ts`): `sessions.id` ora salva solo `SHA-256(token)`, cookie `__Host-ab_session` / `__Host-ab_admin_session` su HTTPS, `DUMMY_PASSWORD_HASH` anti-timing-oracle al login, dominio HMAC `admin_v1.` e nuovo endpoint `/api/auth/logout-all`.
    - Sicurezza upload & rete: verifica binaria magic bytes (solo JPEG/PNG/WebP) + `Content-Security-Policy: default-src 'none'; sandbox` sulle foto clienti; allowlist domini ufficiali anti-SSRF e blocco conflitti cross-tenant (`409`) su Web Push; middleware CSRF (`Sec-Fetch-Site`, `Origin`, `Content-Type: application/json`), `public/_headers` con CSP/HSTS/nosniff/DENY per la SPA statica e `workersDev: false` in `cloudflare.config.ts`.
    - Integrità business & Agente AI Nina (`guardrail.ts`, `agent.ts`): verifica slot reali `getAvailableSlots` e `service.active` su `book`/`reschedule`, `cancel` atomico anti-spam, normalizzazione anti-offuscamento guardrail (zero-width/separatori), `detectPromptInjectionAttempt` pre-LLM, `sanitizeAiOutput` contro link di phishing, risposta statica server-side su `escalate_to_human`, protezione anti-hijack `ig_scoped_user_id` e circuit breaker mensile `MAX_MONTHLY_AI_TURNS`.
  - Aggiunte 3 suite Vitest dedicate (`tests/security-auth-tenant.test.ts`, `tests/security-injection-upload-ssrf.test.ts`, `tests/security-ai-owasp-asi.test.ts` → **49/49 test verdi**, `tsc --noEmit` 0 errori, `npm audit` 0 vulnerabilità) e pubblicato il report in [`docs/08-cybersecurity-audit-report.md`](../docs/08-cybersecurity-audit-report.md).

## 2026-11-26 — Upgrade Privacy Policy v2.0 & Compliance Engineering GDPR (Skill `privacy-policy` + `gdpr-compliant`)

- **Installate a livello di progetto e applicate le skill `privacy-policy` e `gdpr-compliant`:**
  - Aggiornata [`src/client/pages/PrivacyPolicyPage.tsx`](../src/client/pages/PrivacyPolicyPage.tsx) alla **v2.0**: aggiunto riepilogo esecutivo ("In sintesi"), indice navigabile, tutte le 14 sezioni richieste (ruoli Art. 28, dati raccolti, basi giuridiche Art. 6 e 9, trasparenza AI Art. 50 EU AI Act & Art. 22 GDPR, tabella Sub-Responsabili Cloudflare/Meta/Google, trasferimenti extra-SEE, tabella Data Retention, diritti Art. 15–22, tabella cookie `ab_session`, sicurezza Art. 32 & Data Breach 72h, tutela minori 14 anni, modifiche 30 gg, note legali pre-lancio).
  - Risolti bug e gap GDPR nel codice:
    - Corretto `POST /api/public/studio/:slug/book` che impostava erroneamente `gdpr_health_consent_at` alla prenotazione pubblica; separati i consensi non pre-spuntati (Privacy Policy obbligatoria vs Promemoria WhatsApp facoltativo) e registrati eventi immutabili in `consent_records` (`migrations/0003_gdpr_compliance.sql`) con IP anonimizzato e hashato (`anonymizeIp`, `hashAnonymizedIp` in `src/server/gdpr.ts`).
    - Aggiunto blocco server-side e UI per dati sanitari Art. 9 (`allergies`) senza consenso esplicito, esclusa la stringa `allergies` da `listClients`, minimizzato il payload pubblico `/api/public/manage/:token` e rimossi i dati PII dai log dry-run WhatsApp e dal gestore errori globale RFC 7807.
    - Implementati diritti **Art. 15/20** (esportazione JSON cliente e account studio), **Art. 17** (cancellazione completa D1 + R2), **Art. 18** (limitazione trattamento che sospende cron WhatsApp e risposte AI), **Art. 7** (toggle 1-tap promemoria WhatsApp su `/m/:token`), password minima 12 caratteri alla registrazione studio, header di sicurezza (`Referrer-Policy: no-referrer`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`) e job automatico di retention (`src/server/cron/retention.ts`).
    - Creata documentazione RoPA/Sub-responsabili/DPIA/Breach Runbook/Checklist legale in [`docs/07-gdpr-ropa-e-compliance.md`](../docs/07-gdpr-ropa-e-compliance.md) e test dedicati in `tests/gdpr.test.ts`.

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

