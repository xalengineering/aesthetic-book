# Documentazione GDPR, RoPA e Checklist Legale — Aesthetic-Book

> **Ultimo aggiornamento:** 2026-11-26 · **Versione Privacy Policy:** `2.0`
> **Riferimenti normativi:** Regolamento (UE) 2016/679 (GDPR), D.Lgs. 196/2003 (Codice Privacy italiano), Regolamento (UE) 2024/1689 (EU AI Act Art. 50).

---

## 1. Registro delle Attività di Trattamento (RoPA — Art. 30 GDPR)

### A. Aesthetic-Book come Titolare del Trattamento (Account Professioniste, Lista d'Attesa & Contatti)

- **Nome trattamento:** Gestione account Studio, autenticazione e configurazione servizio (incluso modulo agenda/promemoria **Aesthetic Planner**)
- **Finalità:** Registrazione, login sicuro, configurazione listino/orari, notifiche operative Web Push e alert disdette/escalation alla titolare
- **Base giuridica:** Contratto (`Art. 6(1)(b)`) · Legittimo interesse sicurezza (`Art. 6(1)(f)`) · Obbligo legale su prova consensi (`Art. 6(1)(c)`)
- **Interessate:** Professioniste beauty (titolari di studio)
- **Categorie di dati:** Email, hash PBKDF2-SHA256 password, nome studio, categoria, numero WhatsApp titolare (opzionale), indirizzo studio (opzionale), endpoint Web Push, timestamp accettazione Privacy Policy
- **Conservazione:** Durata dell'account; cancellazione immediata tramite `DELETE /api/account` (`eraseStudioAccount`)
- **Misure tecniche:** Password ≥ 12 caratteri, cookie `HttpOnly; SameSite=Lax; Secure`, header `Referrer-Policy: no-referrer`, `HSTS`, `X-Frame-Options: DENY`

- **Nome trattamento:** Lista d'attesa Beta Privata (`/api/waitlist`) e Contatti informativi (`info@aesthetic-book.com`)
- **Finalità:** Raccolta richieste di accesso alla Beta Privata su invito e gestione comunicazioni informative/richieste diritti
- **Base giuridica:** Misure precontrattuali su richiesta dell'interessata (`Art. 6(1)(b)`) / Consenso espresso (`Art. 6(1)(a)`) tramite checkbox non preselezionata
- **Interessate:** Professioniste beauty che richiedono invito dalla landing page
- **Categorie di dati:** Nome studio, email, categoria attività, numero WhatsApp (opzionale), username Instagram (opzionale), note libere (opzionale)
- **Conservazione:** Massima **12 mesi** (365 giorni) con pulizia automatica in `runGdprRetentionCleanup` per lead `pending`/`archived`; cancellazione immediata Art. 17 tramite `DELETE /api/admin/waitlist/:id` in `/admin`
- **Misure tecniche:** Rate-limit IP (`5/ora`) + rate-limit hash SHA-256 email (`3/ora`), honeypot anti-bot cookie-free (`website_url`), inserimento atomico `ON CONFLICT DO NOTHING` con risposta uniforme `200 OK` (zero email enumeration), validazione rigorosa sintassi IG/E.164 e instradamento email tramite Cloudflare Email Routing

### B. Aesthetic-Book come Responsabile del Trattamento (Art. 28 GDPR) per conto dello Studio

1. **Prenotazione e Gestione Appuntamenti (`/b/:slug`, `/m/:token`, Agenda)**
   - **Finalità:** Prenotazione trattamenti, gestione calendario, conferme, spostamenti, disdette, rivelazione indirizzo post-conferma
   - **Base giuridica:** Contratto / misure precontrattuali (`Art. 6(1)(b)`)
   - **Dati:** Nome e cognome, telefono E.164, storico appuntamenti, note libere
   - **Conservazione:** 24 mesi dall'ultima attività della cliente (`clients.retention_expires_at`), poi cancellazione automatica via `runGdprRetentionCleanup`

2. **Promemoria Anti-Buca WhatsApp (`runHourlyReminders`)**
   - **Finalità:** Riduzione no-show tramite promemoria 24h prima con pulsanti Conferma / Sposta / Disdici
   - **Base giuridica:** Consenso esplicito separato (`Art. 6(1)(a)`), non pre-selezionato e revocabile in 1 tap su `/m/:token` (`POST /api/public/manage/:token/reminders`)
   - **Registro:** Evento immutabile in `consent_records` (`purpose = 'wa_reminders'`)

3. **Schede Tecniche, Allergie e Foto Prima/Dopo (Art. 9 GDPR)**
   - **Finalità:** Tutela sicurezza trattamento (mappatura ciglia, colle, allergie/sensibilità) e storico visivo privato
   - **Base giuridica:** Consenso esplicito dedicato (`Art. 9(2)(a)` per allergie; `Art. 6(1)(a)` per foto tecniche)
   - **Controlli:** Blocco server-side se si tentano di salvare allergie senza `gdpr_health_consent_at` o foto senza `photo_consent_at`; esclusione delle allergie dalle liste clienti (`listClients`); foto salvate in bucket R2 privato UE

4. **Assistente AI "Nina" e Chat Instagram (`handleIncomingStudioMessage`)**
   - **Finalità:** Risposta automatica su listino, disponibilità e prenotazioni entro finestra 24h Meta; escalation immediata su sintomi fisici o reclami
   - **Base giuridica:** Misure precontrattuali (`Art. 6(1)(b)`) + Trasparenza `Art. 50 EU AI Act`
   - **Conservazione:** Chat simulatore `web_sim` eliminate dopo **30 giorni**; messaggi chat eliminati dopo **365 giorni**

---

## 2. Registro dei Sub-Responsabili (Sub-processors)

| Fornitore | Servizio | Dati trattati | Sede / Regione | Salvaguardie / Stato DPA |
|---|---|---|---|---|
| **Cloudflare, Inc.** | Workers, Static Assets, D1, R2, AI Gateway | Tutto il DB applicativo e le foto private | **UE** (`eu` per D1 e R2) | DPA Cloudflare standard + localizzazione UE (`[⚠️ LEGAL REVIEW REQUIRED]`: archiviare copia firmata prima del lancio) |
| **Meta Platforms Ireland Ltd.** | WhatsApp Cloud API & Instagram Messaging API | Numero E.164, nome cliente, messaggi DM entro 24h | Irlanda / USA | EU-U.S. Data Privacy Framework (DPF) + SCC (`[⚠️ LEGAL REVIEW REQUIRED]`: verificare Meta Business Terms & DPA) |
| **Google LLC / Google Ireland** | Gemini API (`@google/genai`) | Testo messaggi chat DM (solo studi con AI attiva) | UE / USA | Google Cloud / Gemini API Data Processing Addendum + zero training sui dati API |

---

## 3. Valutazione d'Impatto (DPIA — Art. 35 GDPR)

- **Trigger rilevati:**
  1. Trattamento di categorie particolari di dati (`Art. 9`: note su allergie/sensibilità oculari, eventuali segnalazioni di sintomi fisici in chat).
  2. Utilizzo di tecnologie innovative (LLM Gemini per assistente conversazionale AI).
- **Misure di mitigazione già implementate nel codice:**
  - Nessuna raccolta automatica di dati sanitari durante la prenotazione pubblica (`gdpr_health_consent_at` mai impostato al booking).
  - Guardrail deterministico pre-LLM (`src/server/ai/guardrail.ts`) che blocca sintomi fisici prima di chiamare Gemini e mette l'AI in pausa.
  - Minimizzazione dei dati nelle proiezioni di lista (`listClients` non restituisce il testo `allergies`) e negli endpoint pubblici (`/api/public/manage/:token` usa una proiezione minima senza `opening_hours_json` o `booking_rules_json`).
  - Blocco dell'elaborazione AI e dei promemoria WhatsApp quando `processing_restricted = 1` (Art. 18).
  - Esportazione JSON (`Art. 15/20`) e cancellazione completa D1 + R2 (`Art. 17`).
- **Esito:** Rischio residuo basso/accettabile per la fase pilota; `[⚠️ LEGAL REVIEW REQUIRED]` formalizzare documento DPIA firmato prima dell'onboarding commerciale multi-studio.

---

## 4. Workflow Diritti dell'Interessata (DSR — Art. 15–22, scadenza 30 giorni)

| Diritto | Endpoint / Strumento in App | Azione richiesta |
|---|---|---|
| Accesso & Portabilità (Art. 15, 20) | `GET /api/clients/:id/export` · `GET /api/account/export` | Scarica JSON strutturato (`schema: aesthetic-book.gdpr-export.v1`) |
| Rettifica (Art. 16) | `PUT /api/clients/:id` · `PUT /api/studio` | Aggiornamento diretto in D1 |
| Cancellazione / Oblio (Art. 17) | `DELETE /api/clients/:id` · `DELETE /api/account` | Cancella foto su R2, chat/messaggi, consensi, appuntamenti e record |
| Limitazione (Art. 18) | `clients.processing_restricted` via `PUT /api/clients/:id` | Sospende cron WhatsApp e risposte AI |
| Revoca consenso promemoria (Art. 7.3) | `POST /api/public/manage/:token/reminders` | Toggle 1-tap lato cliente + riga immutabile in `consent_records` |

---

## 5. Runbook Violazione dei Dati (Data Breach — Art. 33–34 GDPR)

1. **Rilevamento e Contenimento (entro 1–4 ore):** revocare segreti compromessi (`WA_ACCESS_TOKEN`, `IG_ACCESS_TOKEN`, `GEMINI_API_KEY`, `CRON_SECRET`), invalidare le sessioni in D1 (`DELETE FROM sessions`), isolare il tenant interessato.
2. **Valutazione del rischio (entro 24 ore):** identificare quali tabelle/bucket R2 e quante interessate sono coinvolte (attenzione speciale a foto occhi o note allergie Art. 9).
3. **Notifica al Garante Privacy (entro 72 ore dalla scoperta):** tramite portale ufficiale `www.garanteprivacy.it`, salvo violazione improbabile di presentare rischi per i diritti e le libertà delle persone.
4. **Comunicazione alle interessate (senza ingiustificato ritardo):** obbligatoria se il rischio è elevato, in linguaggio chiaro tramite lo studio Titolare.
5. **Registro interno:** conservare il log dell'incidente e le azioni correttive per almeno **5 anni**.

---

## 6. Checklist Revisione Legale Pre-Lancio (Privacy Policy Skill — Part 3)

- `[⚠️ LEGAL REVIEW REQUIRED]` **Dati societari e Titolare piattaforma:** inserire ragione sociale, Partita IVA, sede legale ed email `privacy@<dominio-custom>` dopo apertura P.IVA e acquisto dominio (`DEC-011`).
- `[⚠️ LEGAL REVIEW REQUIRED]` **Contratto DPA Art. 28 verso le professioniste:** predisporre un allegato/termini di servizio accettati in registrazione dove Aesthetic-Book è nominata Responsabile del trattamento dallo studio cliente.
- `[⚠️ LEGAL REVIEW REQUIRED]` **DPA con sub-responsabili:** archiviare i riferimenti ai DPA di Cloudflare, Meta Platforms Ireland e Google.
- `[⚠️ LEGAL REVIEW REQUIRED]` **Revisione legale italiana:** far validare da un legale privacy italiano il testo di `PrivacyPolicyPage.tsx` e l'informativa sintetica nei flussi DM Instagram prima della promozione commerciale pubblica.
- `[⚠️ LEGAL REVIEW REQUIRED]` **Backup D1 & R2:** verificare e documentare il periodo di conservazione dei backup automatici Cloudflare al momento dell'attivazione del piano a pagamento.
