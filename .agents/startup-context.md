# Startup Context — Aesthetic-Book

> **Ultimo aggiornamento:** 2026-11-23 *(aggiornato con i dati reali dell'email della sorella — `LC-001`)* · `2026-12-07`: Meta Business Portfolio + e-SIM WA · `2026-12-15`: Restyling Soft Beauty, Fix 4 Bug Trello (`0008`), CI GitHub Actions + Workers Builds · `2026-12-16`: Meta Business Verification approvata, dominio verificato, App `aesthetic_messaggi` (`1858340451862424`) · `2026-12-21`: Audit & Fix Cron Promemoria WhatsApp (`5h..30h`, `booked/confirmed`, finestra conferma `36h`) + fix Workers Builds `--force`  
> **Nota:** Documento fattuale di riferimento letto da tutte le skill e sessioni di lavoro. I campi ancora da verificare dopo le interviste alle colleghe sono marcati come `TBD`.

## Company
- **Name:** Aesthetic-Book *(nome provvisorio da `APP PER ESTETISTA.pdf`)*
- **One-liner:** Assistente AI 24/7 su Instagram DM + sistema Anti-Buca (no-show) con agenda snella e schede tecniche per micro-operatrici beauty (lancio su lashmaker & onicotecniche, estendibile a centri estetici).
- **Stage:** Idea / Discovery (pre-codice; completata prima raccolta dati reali sullo studio pilota di Sassuolo)
- **Founded:** 2026-11 (fase esplorativa)
- **Location:** Sassuolo (MO), Emilia-Romagna, Italia (target iniziale: distretto Sassuolo/Modena → Italia)
- **Legal entity:** TBD (side-project / introito parallelo)

## Product
- **What it does:** App **solo per professioniste** (nessuna app lato cliente). L'AI risponde automaticamente 24/7 su Instagram DM (soprattutto dopo le 20:00 e nel weekend) comunicando il listino prezzi, qualificando la richiesta e fissando l'appuntamento; raccoglie il contatto per inviare promemoria anti-buca interattivi; dirotta immediatamente alla titolare contestazioni e segnalazioni di sintomi fisici (es. rossore occhi); include agenda digitale con regole configurabili (acconto, refill, pause), schede tecniche modulari (mappatura ciglia, colla, allergie, foto) e un grafico personale entrate/uscite (non fiscale).
- **Category:** Vertical B2B Micro-SaaS / AI Assistant & Anti-No-Show per Beauty
- **Platform:** Web App / PWA mobile-first (`DEC-002`) su **Cloudflare Workers + Static Assets** (`https://aesthetic-book.com`, account dedicato `cloudflare.carded208@passinbox.com`, auto-deploy da GitHub `xalengineering/aesthetic-book` tramite Cloudflare Workers Builds + CI su GitHub Actions + mirror passivo su Codeberg); lato cliente solo chat social + link web leggero `/b/:slug` e `/m/:token` senza download (`DEC-006`).
- **Tech stack:** 100% Cloudflare (`DEC-009`) — Workers + Hono + React/Vite/Tailwind PWA + Cloudflare D1 (`aesthetic-book-db`, giurisdizione `eu`, UUID `a4d30e82-1cb3-4450-a5c0-f64e316ef8f7`) + Cloudflare R2 (`aesthetic-book-photos`, `eu`) + Cron Triggers (`0 * * * *`) + Web Push VAPID + WhatsApp Cloud API centrale (`DEC-010`, e-SIM `+393534369059`, Meta Business Portfolio `1405483724788231`) + Gemini 2.5 Flash (Milestone 2).
- **Current state:** Milestone 0, 1 e 2 completate in produzione su Cloudflare con restyling *"Soft Beauty"* e fix dei 4 bug Trello (`0008`): PWA Agenda (con modifica/spostamento, disdetta ed eliminazione appuntamenti), prenotazioni multi-trattamento con durata abbinata, anagrafica clienti modificabile con `PhoneInput` E.164 univoco, Schede tecniche modulari + foto GDPR, Entrate/Uscite & KPI Pilota, Link pubblici `/b/:slug` e `/m/:token`, Cron Anti-Buca WhatsApp con cap 100/mese, Agente AI "Nina" su `@google/genai` Gemini 2.5 Flash (supporto multi-trattamento) + Guardrail sanitario + Webhook Instagram 24h + Inbox PWA `/inbox` con Simulatore Live. **Meta Business Verification approvata** sul Portfolio `Aesthetic-Book` (`1405483724788231`), dominio `aesthetic-book.com` verificato, profilo IG `Lashesmakerkia_sassuolo` collegato al Portfolio, ed e-SIM dedicata (`+393534369059`, attivata `2026-12-07`) pronta; creata Meta App `aesthetic_messaggi` (`1858340451862424`) con `WHATSAPP_BUSINESS_MESSAGING` e `INSTAGRAM_BUSINESS`, in attesa di collegamento numero Cloud API + OTP, template `UTILITY`, webhook, App Review IG e configurazione segreti API reali su Cloudflare (`WA_*`, `IG_*`, `GEMINI_API_KEY`).

## Market
- **Target customer:** Lashmaker, onicotecniche e piccoli centri estetici in Italia che lavorano principalmente via social (Instagram) e gestiscono ancora gli appuntamenti su agenda cartacea.
- **ICP (aggiornato da `LC-001`):** Operatrice beauty indipendente (es. lashmaker a Sassuolo) che usa agenda cartacea, riceve richieste prezzi su Instagram DM da campagne Ads soprattutto dopo le 20:00 e nel weekend (~1/giorno a Sassuolo, di più in città grandi come Bologna), ha un ticket medio di ~€50 e subisce **~30% di no-show il giorno stesso** + clienti che chiedono sconti.
- **TAM/SAM/SOM (Italia, stime 2026-11-22 — da ricalibrare sul pricing finale):**
  - **Contesto:** ~35.000 centri estetici formalmente attivi in Italia (Confestetica/Confartigianato/CNA; 604 imprese attive in provincia di Modena — CNA Modena/Lapam).
  - **TAM:** €12,2M – €16,4M/anno (calcolato a €29–€39/mese; scenderebbe a ~€4,2M/anno a €9,90/mese).
  - **SAM:** ~4.900 micro-operatrici social-driven senza vincoli legacy.
  - **SOM (Anno 1 / Anno 3):** Anno 1: 30–60 clienti · Anno 3: 100–200 clienti *(MRR fortemente dipendente dal prezzo finale: a €9,90/mese 100 clienti = soli €990 MRR lordi; a €24,90/mese = €2.490 MRR)*.
- **Competitors:**
  - *Agenda entry:* VenereBCloud (~€12/mese), Primo Basic (€13/mese), Fresha Independent (~€15–€20/mese + 20% nuovi clienti marketplace).
  - *Gestionali completi:* CutApp (da €24,90/mese + €9,90 WA), Treatwell Pro (€39–€49/mese + commissioni nuovi clienti), Venere Cloud (€45–€65/mese), Planity (~€99/mese).
  - *AI Receptionist in Italia:* Estetiste.app (€59 + IVA/mese), Salon in Cloud ("Eva"), CutApp AI, CitaPro.
- **Positioning:** Non gestionale pesante da grande salone, ma **Assistente IG 24/7 + Anti-Buca** super semplice per chi viene dall'agenda cartacea e dai social, con schede tecniche modulari (lash/nail/estetica) e zero app da far scaricare alle clienti.

## Business Model
- **Revenue model:** SaaS in abbonamento mensile — **piano unico "Tutto Incluso"** al lancio (`DEC-008`), con opzione annuale (2 mesi gratis) e futuro tier *Studio* multi-operatore (€29,90/mese).
- **Pricing:** Proposto **€15,90/mese** (da verificare in forfettario vs + IVA) con **cap 80–100 promemoria WhatsApp Utility/mese** (no SMS, no campagne Marketing incluse) → COGS ~€2,70–€3,80/mese, margine lordo ~€9,50–€12,40/cliente/mese (73–78%). Richiede acquisizione organica (no paid ads B2B).
- **Current MRR/ARR:** €0 (pre-lancio).
- **Key metrics (baseline studio Sassuolo da `LC-001`/`LC-002`):**
  - Richieste IG DM: ~1/giorno (prevalentemente dopo le 20:00 e weekend, solo testo; meno richieste rispetto a Bologna e non tutte convertono).
  - Ticket medio: **€50**.
  - Tasso no-show attuale: **~30%** (3 clienti su 10 il giorno stesso).
  - Tasso ritorno refill: quasi 100% (tranne clienti di passaggio).
  - Orari & regole studio Sassuolo: Lunedì–Venerdì, primo appuntamento 09:00, ultimo ingresso max 18:00 (chiusura effettiva ~20:00), durata media 90–120 min, pausa/margine 60 min tra appuntamenti; profilo IG già Business; listino prezzi esatto in arrivo via foto.

## Team
- **Founders:**
  - **Co-founder Tech & Product (Utente):** sviluppo prodotto, AI, strategia e validazione.
  - **Co-founder Dominio & Distribution (Sorella):** lashmaker basata a Sassuolo (MO), **confermata al 100% la disponibilità a testare in prima persona e metterci la faccia** (Storie/Reels).
- **Team size:** 2 persone (part-time / side project).
- **Key hires needed:** Nessuno in fase Discovery.
- **Advisors/board:** Nessuno; **nessuna rete calda di colleghe** (`LC-002`) → validazione e crescita dovranno passare da outreach diretto su IG, community Facebook/Telegram di categoria e contenuti organici caso studio.

## Fundraising
- **Total raised:** €0 (autofinanziato / bootstrap).
- **Last round:** N/A
- **Current runway:** Bootstrap (obiettivo budget validazione: < €100).
- **Next raise:** N/A (obiettivo: introito parallelo sostenibile, non VC).

## Goals
- **Next 3 months:**
  1. Analizzare gli screenshot delle chat reali della sorella (lamentele rossore occhi) e allinearsi su pricing, trasparenza AI e modello "app solo professioniste".
  2. Completare 10–15 interviste a colleghe (`TC-001`) su no-show, chat IG e disponibilità a pagare.
  3. Eseguire pilota *Concierge* di 2–3 settimane a Sassuolo (`TC-002`) per misurare la reale riduzione del 30% di no-show, poi test *Presale* (`TC-003`).
- **Next 12 months:** TBD (dipende dal verdetto Persevere / Pivot / Kill post-validazione).
- **Biggest challenge right now:** Risolvere il gap tra il **valore reale salvato** (~30% no-show × €50) e il **prezzo percepito** (€9,90/mese) per garantire unit economics sostenibili.
