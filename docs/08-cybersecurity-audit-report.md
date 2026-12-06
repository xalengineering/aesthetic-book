# Cybersecurity Audit & Hardening Report — Aesthetic-Book

**Data audit:** `2026-11-27`  
**Ambito:** Full-stack platform (`src/server/*`, `src/client/*`, `public/*`, `migrations/*`, `cloudflare.config.ts`) + nuove API Admin/Monetizzazione (`/api/admin/*`, `invite_codes`, `waitlist_leads`)  
**Stack:** Cloudflare Workers + Static Assets, Hono `^4.7.0`, React 19, Cloudflare D1 (`eu`), Cloudflare R2 (`eu`), Meta WhatsApp/Instagram Webhooks, Google GenAI SDK (`@google/genai`)  
**Framework di riferimento:** STRIDE Threat Modeling · OWASP Top 10:2025 · OWASP Agentic Security Initiative (ASI) Top 10 · GDPR Art. 32

---

## 1. Executive Summary

- **Postura di rischio iniziale (pre-hardening):** **CRITICAL** (2 vulnerabilità Critical fail-open su endpoint cron e webhook Meta, 7 vulnerabilità High tra cui IDOR cross-tenant, Stored XSS tramite upload foto, SSRF su Web Push, assenza di CSP/security headers sulla SPA statica verificata live su `https://aesthetic-book.com`, assenza di rate limiting e double-booking, vettori di prompt injection/profile hijack sull'agente AI Nina).
- **Postura di rischio attuale (post-hardening):** **LOW / HARDENED FOR PRODUCTION** — **12/12 finding risolti nel codice** e coperti da **49 test automatizzati Vitest (11/11 suite verdi)**, `tsc --noEmit` a **0 errori**, `npm audit` a **0 vulnerabilità**, e disattivazione dell'endpoint parallelo `*.workers.dev` (`workersDev: false`).

| Severità | Individuati | Risolti & Testati | Residui nel Codice |
|---|---:|---:|---:|
| **Critical** | 2 | 2 | 0 |
| **High** | 7 | 7 | 0 |
| **Medium** | 2 | 2 | 0 |
| **Low** | 1 | 1 | 0 |
| **Totale** | **12** | **12** | **0** |

---

## 2. Threat Model (STRIDE)

| Minaccia | Categoria STRIDE | Asset / Confine | Impatto | Stato Post-Hardening | Mitigazione Implementata |
|---|---|---|---|---|---|
| Forgiatura webhook WhatsApp/Instagram senza `APP_SECRET` | **S**poofing / **T**ampering | `/api/webhooks/*` → D1 / Gemini / Meta | Critico | **Mitigato** | `verifyMetaSignature` fail-closed (`503`/`401`), formato `^sha256=[0-9a-f]{64}$`, rimosso fallback `WA_VERIFY_TOKEN`, confronto constant-time, body max 256 KB. |
| Esecuzione non autorizzata job orari / retention | **E**levation / **T**ampering | `/api/cron/*` → D1 / R2 / WA | Critico | **Mitigato** | Fail-closed (`503`) se `CRON_SECRET` assente + `constantTimeStringEqual` (`401`). |
| Furto DB D1 con session token in chiaro o cookie tossing | **S**poofing / **I**nfo Disclosure | `sessions` / Cookie browser | Alto | **Mitigato** | `sessions.id` contiene solo `SHA-256(token)`, cookie `__Host-ab_session` e `__Host-ab_admin_session` su HTTPS, endpoint `/api/auth/logout-all`, separazione dominio HMAC `admin_v1.`. |
| Accesso o mutazione cross-tenant (`client_id`, `ig_account_id`, `push`) | **E**levation / **I**nfo Disclosure | Multi-tenancy `studio_id` | Alto | **Mitigato** | Verifica `repo.getClient(body.client_id)` su `POST /api/appointments`, `JOIN ... AND c.studio_id = a.studio_id`, indice `UNIQUE` su `studios.ig_account_id`, blocco `409` su conflitti push/IG. |
| Stored XSS same-origin tramite upload foto SVG/HTML | **T**ampering / **E**levation | `/api/clients/:id/photos*` | Alto | **Mitigato** | Allowlist `image/webp\|jpeg\|png`, ispezione binaria magic bytes (`FF D8 FF`, `89 50 4E 47`, `RIFF..WEBP`), header `Content-Security-Policy: default-src 'none'; sandbox` e `X-Content-Type-Options: nosniff`. |
| SSRF tramite endpoint Web Push arbitrario | **E**levation / **I**nfo Disclosure | `/api/push/subscribe` → Worker `fetch` | Alto | **Mitigato** | `validateWebPushEndpoint` (solo `https:`, blocco IP/localhost/porte, allowlist domini push ufficiali Google FCM, Mozilla, Apple, Microsoft WNS) sia in scrittura sia prima dell'invio. |
| Assenza tracciamento eventi critici | **R**epudiation | Auth / Admin / AI Tool Calls | Medio | **Mitigato** | Nuova tabella `security_audit_logs` con IP anonimizzato e hashato (`actor_ip_hash`), zero PII nei metadati e retention automatica a 365 giorni. |
| Brute-force login/admin/inviti, double-booking e wallet DoS AI | **D**enial of Service | `/api/auth/*`, `/api/admin/login`, `/api/public/*`, `agent.ts` | Alto | **Mitigato** | Rate limiter distribuito su D1 (`rate_limits`), PBKDF2 constant-time anche su email inesistente, verifica slot reali `getAvailableSlots` su `book`/`reschedule`, idempotenza `cancel`, circuit breaker mensile `MAX_MONTHLY_AI_TURNS`. |

---

## 3. Dettaglio Finding e Remediation (SEC-01 .. SEC-12)

### Critical
- **[SEC-01] Endpoint Cron Fail-Open & Confronto Non Constant-Time** *(CVSS 9.1)* — `src/server/index.ts`
  - **Causa:** `if (c.env.CRON_SECRET && secret !== c.env.CRON_SECRET)` permetteva chiamate anonime in assenza della variabile `CRON_SECRET`.
  - **Fix:** Fail-closed immediato (`503`) se `CRON_SECRET` è vuoto e verifica con `constantTimeStringEqual`.
- **[SEC-02] Verifica Firma Meta Webhook Fail-Open & Fallback Token Pubblico** *(CVSS 9.0)* — `src/server/whatsapp/client.ts`, `src/server/index.ts`
  - **Causa:** `if (!appSecret) return true` in `verifyMetaSignature` e fallback hardcoded `"aesthetic-book-verify-token"`.
  - **Fix:** `verifyMetaSignature` rifiuta sempre (`false`) senza secret o con header non conforme; `POST /api/webhooks/whatsapp` e `/instagram` rispondono `503` se non configurati, `413` oltre 256 KB e `401` su firma errata.

### High
- **[SEC-03] Hijack Routing Instagram Cross-Tenant (`ig_account_id`)** *(CVSS 8.2)* — `src/server/db/tenant.ts`, `migrations/0006_security_hardening.sql`
  - **Fix:** Aggiunto controllo applicativo cross-tenant (`409 Conflict`) in `updateStudio` + indice univoco parziale `idx_studios_ig_account_id_unique` in D1.
- **[SEC-04] Cross-Tenant IDOR su `client_id` in Creazione Appuntamenti & JOIN Pubblici** *(CVSS 8.1)* — `src/server/index.ts`
  - **Fix:** Validazione ownership `repo.getClient(body.client_id)` su `POST /api/appointments` e vincolo `AND c.studio_id = a.studio_id` / `AND sv.studio_id = a.studio_id` su tutte le query `/api/public/manage/:token*`.
- **[SEC-05] Stored XSS Same-Origin tramite Upload Foto Cliente** *(CVSS 8.0)* — `src/server/security.ts`, `src/server/index.ts`
  - **Fix:** Validazione formato base64 + verifica binaria magic bytes (solo JPEG, PNG, WebP reali) + risposta blindata con `Content-Security-Policy: default-src 'none'; sandbox`, `X-Content-Type-Options: nosniff` e `Cache-Control: private, no-store`.
- **[SEC-06] SSRF e Cross-Tenant Hijack su Sottoscrizioni Web Push** *(CVSS 7.8)* — `src/server/security.ts`, `src/server/notifications/webpush.ts`, `src/server/index.ts`
  - **Fix:** Allowlist rigorosa domini browser Web Push (`validateWebPushEndpoint`) in ingresso e in uscita, più controllo `409` se l'`endpoint` appartiene a un altro studio.
- **[SEC-07] Mancanza Security Headers/CSP sulla SPA Statica & Protezione CSRF** *(CVSS 7.5)* — `public/_headers`, `src/server/security.ts`, `src/server/index.ts`
  - **Evidenza live pre-fix:** `curl -sI https://aesthetic-book.com` mostrava assenza totale di `CSP`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` sugli asset statici serviti prima del Worker.
  - **Fix:** Creato `public/_headers` (incluso automaticamente nell'output asset Cloudflare) con CSP stretta (`default-src 'self'; script-src 'self'; frame-ancestors 'none'`), HSTS, `nosniff`, `DENY`; aggiunto middleware `enforceCsrfAndJsonOrigin` (`Sec-Fetch-Site`, `Origin`, `Content-Type: application/json`) e `Cache-Control: no-store` sulle API sensibili.
- **[SEC-08] Assenza Rate Limiting (Auth/Admin/Booking), Double-Booking & Spam Disdette** *(CVSS 7.5)* — `src/server/security.ts`, `src/server/index.ts`
  - **Fix:** Rate limiting persistito su D1 per `/api/auth/login` (IP + email hash), `/api/auth/register`, `/api/admin/login` (5/15min), `/api/waitlist`, `/api/public/studio/:slug/book` e `/api/public/manage/*`; verifica reale disponibilità slot via `getAvailableSlots` e `service.active === true` su `book` e `reschedule`; `cancel` reso atomico e idempotente (zero notifiche ripetute).
- **[SEC-09] Hardening Agente AI "Nina" (Prompt Injection, Phishing Link, IG Profile Hijack, Wallet DoS)** *(CVSS 7.4)* — `src/server/ai/guardrail.ts`, `src/server/ai/agent.ts`
  - **Fix:** Normalizzazione NFKC + rimozione caratteri zero-width e punteggiatura inter-lettera nel guardrail medico; detector deterministico pre-LLM `detectPromptInjectionAttempt`; `sanitizeAiOutput` (rimozione URL esterni non appartenenti al dominio dello studio); risposta statica lato server su `escalate_to_human` (ignorando `args.client_reply`); blocco sovrascrittura `ig_scoped_user_id` su clienti esistenti in `book_appointment`; cap input 1.500 char e circuit breaker mensile `MAX_MONTHLY_AI_TURNS` (default 500).

### Medium & Low
- **[SEC-10] Token Sessione in Chiaro in D1 & User Enumeration Timing Side-Channel** *(CVSS 6.5)* — `src/server/auth.ts`, `src/server/index.ts`
  - **Fix:** Hashing `SHA-256` dei token sessione prima del salvataggio in `sessions.id`, `DUMMY_PASSWORD_HASH` per esecuzione PBKDF2 constant-time anche su email inesistente, validazione iterazioni/hex in `verifyPassword`, cookie `__Host-` su HTTPS e nuovo endpoint `POST /api/auth/logout-all`.
- **[SEC-11] Route Duplicata `DELETE /api/clients/:id`, SQL `LIKE` Wildcards & Open Redirect SW** *(CVSS 5.8)* — `src/server/index.ts`, `src/server/gdpr.ts`, `src/server/db/tenant.ts`, `public/sw.js`
  - **Fix:** Rimossa la seconda definizione duplicata di `DELETE /api/clients/:id` consolidando `eraseClientData`; escape di `%`, `_`, `\` nelle ricerche `LIKE`; validazione `YYYY-MM` su `/api/finance`, date ISO e prezzi/durate su servizi e appuntamenti; validazione path relativo sicuro in `public/sw.js`.
- **[SEC-12] PII nei Log Operativi & Esposizione Parallela `*.workers.dev`** *(CVSS 3.8)* — `cloudflare.config.ts`, `src/server/notifications/webpush.ts`, `src/server/whatsapp/client.ts`, `src/server/ai/agent.ts`
  - **Fix:** Impostato `workersDev: false` in `cloudflare.config.ts` e rimossi payload testuali/numeri cliente dai `console.log`/`console.error`.

---

## 4. Scorecard OWASP ASI Top 10 (Agente AI "Nina")

| Controllo OWASP ASI | Stato | Implementazione in Aesthetic-Book |
|---|---|---|
| **ASI-01 Prompt Injection** | **PASS** | Guardrail anti-offuscamento (`NFKC` + strip zero-width/separatori) + `detectPromptInjectionAttempt` pre-LLM + `sanitizePromptField` su `systemInstruction` + cap 1.500 char. |
| **ASI-02 Insecure Tool Use** | **PASS** | Allowlist rigida di 4 tool dichiarativi (`list_services`, `get_available_slots`, `book_appointment`, `escalate_to_human`), validazione E.164/ISO/slot e `sanitizeAiOutput` anti-phishing. |
| **ASI-03 Excessive Agency** | **PASS** | Nessun accesso a shell/rete/SQL arbitrario; ogni query è confinata a `studio.id`; `escalate_to_human` usa solo template statici server-side. |
| **ASI-04 Unauthorized Escalation** | **PASS** | Impedita l'associazione non verificata di `ig_scoped_user_id` a profili clienti esistenti tramite semplice numero telefonico dichiarato in chat. |
| **ASI-05 Trust Boundary** | **PASS** | Separazione netta tra webhook firmati HMAC-SHA256 Meta, simulatore autenticato titolare (`web_sim`) e contesto cliente. |
| **ASI-06 Insufficient Logging** | **PASS** | Ogni tool call AI, blocco prompt injection e attivazione circuit breaker è registrato in `security_audit_logs` senza PII. |
| **ASI-07 Identity Management** | **PASS** | Isolamento tenant legato a `studios.ig_account_id` (`UNIQUE`) e sessioni crittograficamente hashate (`SHA-256` / HMAC `admin_v1`). |
| **ASI-08 Policy Bypass** | **PASS** | Guardrail sanitario (`DEC-007`), blocco clienti (`booking_blocked` / `max_no_shows`), GDPR Art. 18 (`processing_restricted`) e finestra 24h Meta sono tutti applicati in codice deterministico fuori dall'LLM. |
| **ASI-09 Supply Chain** | **PASS** | Lockfile `package-lock.json` verificato (`npm audit` = 0 vulnerabilità su 210 pacchetti), zero esecuzione dinamica di plugin esterni a runtime. |
| **ASI-10 Behavioral Anomaly** | **PASS** | Kill-switch 1-tap per conversazione (`ai_paused`), auto-pausa 2h su `is_echo` della titolare, limite max 5 step per loop tool e circuit breaker mensile `MAX_MONTHLY_AI_TURNS`. |

---

## 5. Checklist Operativa Post-Review (Prima e Dopo il Deploy)

1. **Applicare le migrazioni D1 in remoto (`0005`, `0006`, `0007`) e fare il deploy (dopo aver revisionato il diff):**
   ```powershell
   npm run db:migrate:remote
   npm run deploy
   ```
2. **Verificare i segreti su Cloudflare (`aesthetic-book`):**
   - Assicurarsi che `CRON_SECRET` e `PLATFORM_ADMIN_SECRET` siano configurati con stringhe random ad alta entropia (≥ 32 byte, nessun valore placeholder come `replace-with-random-secret` o `changeme`).
   - Al completamento di Meta Business Verification, caricare `WA_APP_SECRET`, `WA_VERIFY_TOKEN`, `IG_APP_SECRET`, `IG_VERIFY_TOKEN`.
3. **Rifare il login su dispositivi già connessi:**
   - Poiché `sessions.id` ora usa `SHA-256(token)` + `__Host-ab_session`, le vecchie sessioni aperte richiederanno un singolo nuovo login.
4. **Hardening consigliato sulla Dashboard Cloudflare (`aesthetic-book.com`):**
   - Attivare **Bot Fight Mode** e **Cloudflare Managed Ruleset (WAF)** sulla zona `aesthetic-book.com`.
   - Verificare che **SSL/TLS encryption mode** sia su **Full (strict)** e **Always Use HTTPS** sia attivo.

---

## 6. Wave 2 Audit & Remediation (`RISK-01`..`RISK-09`) — `2026-12-06`

**Metodologia:** Adversarial Audit + Differential Security Review (`security-audit`, `differential-review`) e analisi statica SonarQube.  
**Migrazione D1 associata:** `migrations/0007_wave2_security_hardening.sql` (verificata localmente con `npm run db:migrate:local`).  
**Verifica automatizzata:** `tests/security-wave2.test.ts` (7/7 test verdi) — suite complessiva **58/58 test Vitest verdi (13/13 file)**, `tsc --noEmit` 0 errori, `npm run build` verde, `npm audit --audit-level=moderate` 0 vulnerabilità.

| Severità | Individuati (Wave 2) | Risolti & Verificati | Residui nel Codice |
|---|---:|---:|---:|
| **High** | 4 | 4 | 0 |
| **Medium** | 4 | 4 | 0 |
| **Low** | 1 | 1 | 0 |
| **Totale Wave 2** | **9** | **9** | **0** |

### Dettaglio Remediation (`RISK-01`..`RISK-09`)

- **[RISK-01 · High] Flood Guardrail WhatsApp & Ripetizione Risposte su Chat in Pausa** — `src/server/ai/agent.ts`
  - **Fix:** Spostato il controllo `conv.ai_paused === 1` subito dopo il salvataggio del messaggio in ingresso (`messages`), sopprimendo `replyText` e alert WhatsApp ripetuti (`replied: false, aiPaused: true`) e introducendo `notifyOwnerIfAllowed` con doppio rate limit `owner_wa_alert` (1/1800s per conversazione) e `owner_wa_studio` (10/3600s per studio).
- **[RISK-02 · High] 2-Turn Stored Prompt Injection, Abuso AI Per-Sender, Multi-Booking & Link Scheme-less** — `src/server/ai/agent.ts`, `src/server/ai/guardrail.ts`
  - **Fix:** Classificazione pre-LLM salvata su `flagged_category` ed esclusione dalla history Gemini (`WHERE ... AND flagged_category IS NULL`), rate limit per mittente `ai_sender` (12 msg / 10 min con fallback deterministico locale), massimo 1 `book_appointment` per turno (`bookingsInTurn`), ed estensione di `sanitizeAiOutput` ai link esterni senza schema (`www.*`, `wa.me/*`, `bit.ly/*`, ecc.) preservando URL ufficiale e prosa normale.
- **[RISK-03 · High] Replay Webhook WhatsApp, Routing Cross-Studio, Protezione Opt-Out, Consenso Cron & Rimborso Quota** — `src/server/index.ts`, `src/server/security.ts`, `src/server/cron/reminders.ts`, `migrations/0007_wave2_security_hardening.sql`
  - **Fix:** Deduplicazione atomica webhook su `webhook_dedup` via `claimWebhookEvent` (`INSERT OR IGNORE`); binding dei promemoria WhatsApp tramite `appointments.reminder_wamid` (`msg.context.id`) con blocco del fallback cross-studio quando il `wamid` corrisponde a uno stato diverso da `reminder_sent`; blocco dell'azzeramento di `wa_reminder_opt_out` su clienti esistenti in `POST /api/public/studio/:slug/book`; filtro `wa_reminder_consent_at IS NOT NULL OR a.source = 'manual'` e rimborso atomico `refundWhatsAppUtilityQuota` su fallimento invio in `runHourlyReminders`.
- **[RISK-04 · High] Race Condition su Rate Limiter & Double-Booking** — `src/server/security.ts`, `src/server/index.ts`, `src/server/ai/agent.ts`
  - **Fix:** Upsert atomico `INSERT ... ON CONFLICT ... RETURNING` in `checkRateLimit` (con fallback compatibile per mock D1 legacy) e guardia atomica `WHERE NOT EXISTS` su `POST /api/public/studio/:slug/book`, `POST /api/public/manage/:token/reschedule` e `book_appointment` (`409 Conflict` se `changes === 0`).
- **[RISK-05 · Medium] Revoca Sessioni Admin, Cookie `SameSite=Strict` & Blocco Segreti Placeholder** — `src/server/auth.ts`, `src/server/security.ts`, `src/server/index.ts`, `migrations/0007_wave2_security_hardening.sql`
  - **Fix:** Tabella `admin_session_revocations` popolata da `POST /api/admin/logout` e verificata su `/api/admin/session` e `requirePlatformAdmin`; TTL sessione admin ridotto a 4h con cookie `SameSite=Strict`; `isSafeConfiguredSecret` fail-closed (`503`) su segreti deboli o placeholder (`replace-with-random-secret`, `changeme`, ecc.).
- **[RISK-06 · Medium] Payload Body Limit & Protezione CSRF su Cookie HTTPS** — `src/server/index.ts`, `src/server/security.ts`, `src/client/lib/api.ts`, `src/client/pages/AdminPage.tsx`
  - **Fix:** `bodyLimit` Hono differenziato per classe di route (64 KB default `/api/*`, 256 KB `/api/webhooks/*`, 600 KB upload foto → `413`); blocco `same-site` / `cross-site` in `enforceCsrfAndJsonOrigin`, validazione `Referer`, e obbligo di `Origin`, `Sec-Fetch-Site: same-origin` o `X-Requested-With: AestheticBook` sulle richieste HTTPS autenticate con cookie (`403`).
- **[RISK-07 · Medium] TTL 3 Giorni sui Link `/m/:token` & Hardening CI/Pre-Commit** — `src/server/index.ts`, `.forgejo/workflows/*`, `.githooks/pre-commit`, `.env.example`
  - **Fix:** Scadenza `MANAGE_TOKEN_EXPIRY_MS` (3 giorni dopo `ends_at`/`starts_at` → `410 Gone`) su tutti gli endpoint `/api/public/manage/:token*`; rimossi valori segreti precompilati da `.env.example`, rafforzato `.githooks/pre-commit` e workflow Forgejo (`npm ci --ignore-scripts`, `--audit-level=moderate`, SHA pinning `actions/checkout`, controllo file env tracciati).
- **[RISK-08 · Medium] Cleanup Automatico Tabelle Sicurezza in Retention Cron** — `src/server/cron/retention.ts`
  - **Fix:** Esteso `runGdprRetentionCleanup` per eliminare righe scadute da `rate_limits`, `security_audit_logs`, `admin_session_revocations` e `webhook_dedup`.
- **[RISK-09 · Low] Bypass Backslash in `sw.js` & Mascheramento Errori Upstream IG** — `public/sw.js`, `src/server/instagram/client.ts`
  - **Fix:** Blocco esplicito di `\\` e verifica `parsed.origin === self.location.origin` in `public/sw.js` (es. `"/\\evil.com"` → `"/calendar"`); `sendInstagramDm` restituisce solo `Instagram API HTTP <status>` senza esporre `error.message` raw di Meta Graph API.

### Verdetto Differential Review (2026-12-06)

- **Esito:** **PASS (approvato per migrazione remota e deploy)**. Tutte le 9 mitigazioni Wave 2 chiudono le rispettive root cause senza regressioni funzionali.
- **Correzioni applicate durante la differential review:**
  1. Aggiornata l'immagine container da `node:22-bookworm-slim` a `node:22-bookworm` in `.forgejo/workflows/ci-security.yaml` e `.forgejo/workflows/deploy.yaml` per garantire la disponibilità di `git` nello step `git ls-files`.
  2. Chiuso un edge case residuo in `POST /api/webhooks/whatsapp` (`src/server/index.ts`): se `msg.context.id` trova un appuntamento tramite `reminder_wamid` il cui stato non è più `'reminder_sent'`, il webhook interrompe il fallback ed evita di colpire un altro appuntamento `reminder_sent` di uno studio diverso.
  3. Stabilizzati i timer nei test basati su date fisse (`tests/agent-instagram.test.ts`, `tests/gdpr.test.ts`) e creata la suite di regressione `tests/security-wave2.test.ts`.
- **Azione richiesta al deploy:** eseguire `npm run db:migrate:remote` per applicare in produzione su D1 le migrazioni pendenti `0005`, `0006` e `0007`.
