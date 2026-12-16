# Registro delle Decisioni — Aesthetic-Book

> Traccia tutte le decisioni chiave di prodotto, posizionamento, architettura e validazione.  
> **Stati ammessi:** `PROPOSTA` (da confermare dopo confronto/evidenze) · `DECISA` (approvata e attiva) · `SUPERATA` (sostituita da una nuova decisione, spiegando perché).

## Indice Rapido

| ID | Data | Titolo | Stato | Impatto |
|---|---|---|---|---|
| `DEC-001` | 2026-11-25 | Lancio verticale (Lash/Nail) con architettura schede modulare per centri estetici | `DECISA` | Prodotto / GTM |
| `DEC-002` | 2026-11-23 | Web App / PWA mobile-first per l'MVP invece di app native | `DECISA` | Tech / Costi |
| `DEC-003` | 2026-11-22 | Flusso Meta: IG DM (24h) → handoff su WhatsApp/SMS per promemoria anti-buca | `PROPOSTA` | Architettura / Compliance |
| `DEC-004` | 2026-11-23 | Escludere funzioni fiscali/SDI dall'MVP (solo grafico personale entrate/uscite) | `DECISA` | Scope / Normativa |
| `DEC-005` | 2026-11-22 | Validare prima del codice (Email → Interviste → Concierge → Presale) | `DECISA` | Metodo / Rischio |
| `DEC-006` | 2026-11-25 | App solo per professioniste (nessuna app lato cliente; uso via IG DM + link web) | `DECISA` | Prodotto / UX |
| `DEC-007` | 2026-11-25 | Trasparenza AI morbida (EU AI Act) + escalation obbligatoria su sintomi fisici | `DECISA` | Compliance / Sicurezza |
| `DEC-008` | 2026-11-25 | Piano unico lancio a €15,90/mese (con cap 80–100 promemoria WA Utility, no tier €9,90) | `DECISA` | Pricing / Margini |
| `DEC-009` | 2026-11-25 | Stack 100% Cloudflare (Workers + Hono + React/Vite PWA + D1/Drizzle + R2 + Cron + AI Gateway) | `DECISA` | Architettura / Costi |
| `DEC-010` | 2026-11-25 | Numero WhatsApp centrale Aesthetic-Book (Opz. A) + Doppio alert WhatsApp & Web Push PWA | `DECISA` | Messaging / UX |
| `DEC-011` | 2026-11-25 | Custom Domain dedicato pre-lancio pubblico (elimina blocchi ISP su `*.workers.dev` + verifica Meta) | `DECISA` | Infra / Trust / Meta |

---

## Dettaglio Decisioni

### DEC-001 — Lancio verticale (Lash/Nail) con architettura schede modulare per centri estetici
- **Stato:** `PROPOSTA` *(aggiornata il 2026-11-23 dopo nota della sorella)*
- **Contesto:** La sorella vorrebbe estendere l'app a lashmaker, onicotecniche e centri estetici. Tuttavia, comunicare genericamente a "tutti i centri estetici" al lancio ci fa scontrare subito con Venere, Treatwell, Fresha, Planity ed Estetiste.app.
- **Scelta proposta:** Tenere il **prodotto tecnicamente modulare** (schede cliente personalizzabili per settore: Lash, Nail, Estetica base; regole acconto/refill attivabili con toggle), ma fare il **go-to-market iniziale iper-verticale** su lashmaker e onicotecniche tramite il caso studio della sorella, allargando poi ai micro-centri estetici.
- **Conseguenze:** Non chiude la porta al mercato estetica più ampio, ma mantiene altissima la rilevanza del messaggio di lancio e semplifica l'MVP.

### DEC-002 — Web App / PWA mobile-first per l'MVP invece di app native iOS/Android
- **Stato:** `DECISA` *(confermata dalla sorella il 2026-11-23: "Direi che come inizio va bene!")*
- **Contesto:** Sviluppare due app native da zero raddoppia tempi e manutenzione e introduce review store e potenziali commissioni in-app del 15–30%.
- **Scelta:** Costruire l'MVP come **Web App / PWA responsive mobile-first** salvabile sulla schermata Home del telefono. Valutare app native solo dopo aver validato clienti paganti stabili.
- **Conseguenze:** Velocità di iterazione massima e zero costi/commissioni di store in fase iniziale.

### DEC-003 — Separazione canali Meta: IG DM entro 24h → WhatsApp/SMS per promemoria anti-buca
- **Stato:** `PROPOSTA` *(rafforzata dal fatto che il 100% delle richieste della sorella arriva su Instagram DM)*
- **Contesto:** Instagram Messaging API blocca i messaggi proattivi oltre la finestra di 24 ore dall'ultimo contatto della cliente. Poiché le prenotazioni avvengono su IG DM giorni prima, i promemoria anti-buca il giorno prima non possono passare da IG DM.
- **Scelta proposta:** Usare IG DM per risposta immediata AI 24/7 (listino prezzi, qualifica, proposta slot) chiedendo il numero di cellulare per conferma e promemoria. Inviare i promemoria anti-buca (24–48h prima con conferma/spostamento) via WhatsApp Business API (categoria *Utility*, ~\$0,030) o SMS/link web, monitorando strettamente il costo variabile rispetto al prezzo dell'abbonamento.
- **Conseguenze:** Azzerato il rischio ban IG; il costo per messaggio impatta direttamente il pricing (vedi alert €9,90/mese in `LC-001`).

### DEC-004 — Escludere fiscalità e registratore telematico dall'MVP
- **Stato:** `DECISA` *(confermata dalla sorella il 2026-11-23: "Solo per una cosa personale, tipo un grafico dove la titolare registra le sue entrate ed uscite. Per il discorso fiscale ci penserà direttamente il commercialista.")*
- **Scelta:** Includere solo una dashboard privata e leggera di **entrate/uscite personali** e **valore recuperato (appuntamenti salvati/fissati)**, senza alcuna funzione fiscale/SDI.
- **Conseguenze:** Riduce drasticamente complessità legale e tempi di sviluppo.

### DEC-005 — Validare desiderabilità e pagamento prima di scrivere codice di produzione
- **Stato:** `DECISA`
- **Scelta:** Procedere con la sequenza *Testing Business Ideas*: analisi dati reali sorella (`LC-001`, completata) → interviste colleghe (`TC-001`) + pilota *Concierge* a Sassuolo (`TC-002`) → *Presale* (`TC-003`).

### DEC-006 — App solo per professioniste (nessuna app lato cliente)
- **Stato:** `DECISA` *(confermata dalla sorella il 2026-11-25)*
- **Contesto:** La sorella ha chiesto se convenga creare l'app anche per la cliente finale o collegare l'app della professionista ai social.
- **Scelta:** **Nessuna app da scaricare per le clienti finali.** Solo la professionista usa Aesthetic-Book (PWA). Le clienti continuano a scrivere su **Instagram DM** (zero attrito) e, quando serve scegliere uno slot o confermare/spostare per evitare no-show, aprono un semplice **link web istantaneo** (zero download, zero registrazione).
- **Conseguenze:** Tasso di conversione molto più alto rispetto a chiedere il download di un'app, metà lavoro di sviluppo e manutenzione.

### DEC-007 — Trasparenza AI morbida (EU AI Act) + escalation obbligatoria su sintomi fisici
- **Stato:** `DECISA` *(confermata dalla sorella il 2026-11-25)*
- **Contesto:** La sorella vorrebbe che l'AI si presentasse come persona reale (*"Ciao piacere sono Chiara :-)"*) e ha segnalato lamentele reali per **rossore agli occhi post-trattamento** (fumi colla, incluso un caso di pronto soccorso).
- **Scelta:**
  1. Mantenere tono caldo, amichevole e con emoji, ma presentandosi in modo trasparente come assistente digitale (es. *"Ciao! Sono Chiara, l'assistente digitale di [Nome] 😊"*), nel rispetto degli obblighi di trasparenza dell'**EU AI Act (Art. 50)** e per proteggere la fiducia delle clienti locali.
  2. Impostare un **guardrail rigido**: qualsiasi messaggio con sintomi fisici/fastidi (rossore, bruciore, gonfiore, allergia, pronto soccorso) o contestazione blocca risposte autonome dell'AI, invia un messaggio empatico neutro e notifica immediatamente la titolare.
- **Conseguenze:** Elimina rischi legali e sanitari senza sacrificare la percezione di accoglienza della chat.

### DEC-008 — Piano unico lancio a €15,90/mese (con cap 80–100 promemoria WA Utility)
- **Stato:** `DECISA` *(confermata il 2026-11-25)*
- **Contesto:** Un piano base da €9,90/mese senza AI non offre differenziazione reale rispetto a VenereBCloud (€12) o all'agenda cartacea. La sorella ha proposto un piano unico intermedio da **€15,90/mese**.
- **Scelta:** Adottare un **piano unico "Tutto Incluso" a €15,90/mese** (opzione annuale €159/anno = 2 mesi gratis; futuro piano *Studio* multi-operatore a €29,90/mese), con cap 80–100 promemoria WhatsApp *Utility*/mese e acquisizione organica.

### DEC-009 — Stack 100% Cloudflare (Workers + Hono + React/Vite PWA + D1/Drizzle + R2 + Cron)
- **Stato:** `DECISA` *(approvata il 2026-11-25; account Cloudflare dedicato `cloudflare.carded208@passinbox.com`, profilo `cf` `aesthetic-book`, URL `https://aesthetic-book.aesthetic-book.workers.dev`)*
- **Scelta:** Evitare Vercel/Render/Supabase e isolare completamente l'infrastruttura su un account Cloudflare dedicato (separato dalla wiki diabete): unico Worker con Static Assets (React + Vite + Tailwind PWA + API Hono + Cron Trigger orario), Cloudflare D1 (`a4d30e82-1cb3-4450-a5c0-f64e316ef8f7`, `eu`), Cloudflare R2 privato (`aesthetic-book-photos`, `eu`) per foto ciglia GDPR e Gemini 2.5 Flash via Cloudflare AI Gateway.

### DEC-010 — Numero WhatsApp centrale Aesthetic-Book (Opzione A) + Doppio Alert Titolare
- **Stato:** `DECISA` *(approvata il 2026-11-25)*
- **Scelta:** Usare un **numero WhatsApp Cloud API centrale gestito da Aesthetic-Book** per i promemoria `UTILITY` (onboarding 0 minuti per le estetiste; futura Opzione B "numero WhatsApp proprio" come add-on sul piano Studio). Notifiche di escalation sanitaria/contestazioni e disdette verso la titolare tramite **WhatsApp + Web Push PWA**.
- **Asset attivati (2026-12-07):** e-SIM dedicata "vergine" attiva sul numero **`+393534369059`** (ricarica minima €5 ogni 11 mesi per evitare disattivazione operatore, prossima entro ~`2027-11-07`); Meta Business Portfolio inizializzato da Chiara e Gino (`business_id: 1405483724788231`).

### DEC-011 — Custom Domain dedicato pre-lancio pubblico (elimina blocchi ISP su `*.workers.dev`)
- **Stato:** `DECISA` *(implementata con `aesthetic-book.com`, `workersDev: false` e dominio verificato su Meta Business Suite il 2026-12-16)*
- **Contesto:** L'URL `https://aesthetic-book.aesthetic-book.workers.dev` funziona correttamente da rete mobile, ma su alcuni ISP/filtri fissi italiani `*.workers.dev` subisce errori TLS/HSTS in Chrome. Inoltre Meta richiede un dominio reale per Business Verification e fiducia delle clienti sui link `/b/:slug` e `/m/:token`.
- **Scelta proposta:** Registrare un dominio dedicato (~€8–10/anno) sull'account Cloudflare `cloudflare.carded208@passinbox.com`, collegarlo in `cloudflare.config.ts` (`domains: [...]`), aggiornare `APP_BASE_URL` e usarlo per Universal SSL ed Email Routing.
