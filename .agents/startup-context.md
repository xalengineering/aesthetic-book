# Startup Context — Aesthetic-Book

> **Ultimo aggiornamento:** 2026-11-22  
> **Nota:** Documento fattuale di riferimento letto da tutte le skill e sessioni di lavoro. I campi ancora da verificare dopo le risposte della sorella e le interviste sono marcati esplicitamente come `TBD`.

## Company
- **Name:** Aesthetic-Book *(nome provvisorio da `APP PER ESTETISTA.pdf`)*
- **One-liner:** Segretaria AI su chat social (Instagram/WhatsApp) + Motore di Refill automatico pensata per micro-operatrici beauty (a partire dalle lashmaker), con agenda snella e schede tecniche.
- **Stage:** Idea / Discovery (pre-codice, pre-validazione)
- **Founded:** 2026-11 (fase esplorativa)
- **Location:** Sassuolo (MO), Emilia-Romagna, Italia (target iniziale: distretto Sassuolo/Modena → Italia)
- **Legal entity:** TBD (ancora nessun soggetto giuridico dedicato; side-project / introito parallelo)

## Product
- **What it does:** Risponde in automatico (o in bozza approvabile con 1 tap) alle richieste prezzi e prenotazioni su Instagram DM e WhatsApp mentre l'estetista lavora in cabina; gestisce spostamenti/cancellazioni in agenda, dirotta le contestazioni verso il personale umano e invia reminder proattivi (giorno prima e refill a 3 settimane).
- **Category:** Vertical B2B Micro-SaaS / AI Assistant per Beauty & Lash Care
- **Platform:** Web App / PWA mobile-first proposta per l'MVP (vs richiesta iniziale app nativa iOS/Android — `TBD` post-confronto con la sorella)
- **Tech stack:** TBD (nessun codice ancora scritto; da definire solo dopo la validazione MVP)
- **Current state:** Idea — raccolti 13 requisiti iniziali in `APP PER ESTETISTA.pdf`, completata analisi critica/mercato, in attesa di risposte della sorella via email.

## Market
- **Target customer:** Lashmaker, brow artist, onicotecniche ed estetiste indipendenti / micro-centri (1–3 postazioni) in Italia, con forte acquisizione via Instagram/WhatsApp e trattamenti a ciclo ricorrente (refill 2–4 settimane).
- **ICP (ipotesi iniziale):** Lashmaker autonoma o titolare di micro-studio (come a Sassuolo/provincia di Modena) che riceve prenotazioni su WhatsApp e Instagram DM, oggi gestisce l'agenda manualmente (carta/Calendar) o con strumenti basici, perde tempo la sera nelle chat e subisce *no-show* o mancati refill.
- **TAM/SAM/SOM (Italia, stime 2026-11-22):**
  - **Contesto:** ~35.000 centri estetici formalmente attivi in Italia (Confestetica/Confartigianato/CNA; 604 imprese attive in provincia di Modena — CNA Modena/Lapam).
  - **TAM:** €12,2M – €16,4M/anno (35.000 × ACV €348–€468/anno a €29–€39/mese).
  - **SAM:** €1,7M – €2,3M/anno (~4.900 micro-operatrici social-driven senza vincoli legacy).
  - **SOM (Anno 1 / Anno 3):** Anno 1: 30–60 clienti (€1.000–€2.300 MRR) · Anno 3: 100–200 clienti (€3.500–€7.800 MRR).
- **Competitors:**
  - *Agenda entry:* VenereBCloud (~€12/mese), Primo Basic (€13/mese), Fresha Independent (~€15–€20/mese + 20% nuovi clienti marketplace).
  - *Gestionali completi:* CutApp (da €24,90/mese + €9,90 WA), Treatwell Pro (€39–€49/mese + commissioni nuovi clienti), Venere Cloud (€45–€65/mese), Planity (~€99/mese).
  - *AI Receptionist in Italia:* Estetiste.app (€59 + IVA/mese), Salon in Cloud ("Eva"), CutApp AI, CitaPro.
- **Positioning:** Non un gestionale generico completo (magazzino/cassa), ma un assistente AI specializzato su regole ciglia/refill, vocali WhatsApp, modalità bozza 1-tap e ponte IG DM → WhatsApp.

## Business Model
- **Revenue model:** SaaS in abbonamento mensile (ipotizzato) + possibile pacchetto iniziale *Done-For-You* (setup assistito + canone mensile).
- **Pricing:** Ipotizzato €29 – €39/mese (con tetto messaggi WhatsApp inclusi per proteggere il margine); opzione Piano B €150 setup + €39/mese. Stato: `TBD` (da validare con test di pagamento).
- **Current MRR/ARR:** €0 (pre-lancio).
- **Key metrics (target da monitorare):** Risposte chat/settimana della sorella (`TBD`), % clienti recuperati al refill (`TBD`), numero di *Presale* pagati nel test (`target ≥ 5`), margine lordo/cliente dopo costi WhatsApp API + LLM (target ≥ €17–€21/mese).

## Team
- **Founders:**
  - **Co-founder Tech & Product (Utente):** sviluppo prodotto, AI, strategia e validazione.
  - **Co-founder Dominio & Distribution (Sorella):** estetista lashmaker basata a Sassuolo (MO), prima utente/laboratorio vivo e conoscenza del settore. Disponibilità commerciale/comunicativa: `TBD`.
- **Team size:** 2 persone (part-time / side project).
- **Key hires needed:** Nessuno in fase Discovery.
- **Advisors/board:** Nessuno; network colleghe Sassuolo/Modena da attivare per interviste (`TBD`).

## Fundraising
- **Total raised:** €0 (autofinanziato / bootstrap).
- **Last round:** N/A
- **Current runway:** Bootstrap (obiettivo budget validazione: < €100).
- **Next raise:** N/A (obiettivo: introito parallelo sostenibile, non VC).

## Goals
- **Next 3 months:**
  1. Raccogliere i dati reali della sorella via email (volumi chat, vocali, no-show, listini, disponibilità).
  2. Completare 10–15 interviste a colleghe lashmaker/estetiste tra Sassuolo/Modena e community online.
  3. Eseguire un esperimento *Concierge/Wizard of Oz* sullo studio della sorella e un test *Presale* (target ≥ 5 paganti prima di scrivere codice di produzione).
- **Next 12 months:** TBD (dipende dal verdetto Persevere / Pivot / Kill post-validazione; benchmark SOM Anno 1 = 30–60 clienti paganti).
- **Biggest challenge right now:** Validare desiderabilità e disponibilità a pagare reali (superando il bias N=1 della sorella e la concorrenza già presente in Italia con AI) prima di investire tempo nello sviluppo.
