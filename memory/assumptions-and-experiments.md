# Assunzioni, Test Card e Learning Card — Aesthetic-Book

> Metodo *Testing Business Ideas* (Bland & Osterwalder, Strategyzer).  
> **Regola d'oro:** I fatti osservati (*cosa fanno le persone con tempo, chat reali e soldi*) battono sempre le opinioni (*"che bella idea, la userei"*). Non modificare mai i criteri di successo di una Test Card dopo aver raccolto i dati.

---

## 1. Mappa delle Assunzioni (Top-Right = Alta Importanza, Zero Evidenza)

| ID | Rischio | Ipotesi (*"Crediamo che..."*) | Ipotesi contraria (anti-bias) | Importanza | Evidenza attuale | Stato |
|---|---|---|---|---|---|---|
| `A1` | Desiderabilità | Le lashmaker/nail artist indipendenti italiane perdano ≥3h/settimana o ≥2 appuntamenti/mese per gestione manuale chat IG/WA e accettino un assistente AI. | Preferiscono rispondere a mano la sera perché temono che un bot freddo rovini il rapporto fiduciario locale (es. Sassuolo). | Alta (5/5) | Nessuna (solo desideri di 1 persona) | `DA TESTARE` (priorità #1) |
| `A2` | Desiderabilità / Switching | Siano disposte a usare una nuova agenda verticale (Aesthetic-Book) invece di pretendere l'integrazione con Google Calendar / Treatwell / agenda attuale. | Non vogliono migrare agenda/storico e comprerebbero al massimo un plugin AI sopra ciò che usano già. | Alta (4/5) | Nessuna | `DA TESTARE` |
| `A3` | Viabilità | Almeno 5 lashmaker su 20 contattate siano disposte a pagare €29–€39/mese (o €19/mese in beta/presale) per automatizzare chat e reminder refill. | Rifiutano un nuovo canone fisso mensile da €29–€39 quando alternative entry costano €12–€20 o usano WhatsApp gratis. | Alta (5/5) | Nessuna | `DA TESTARE` (priorità #1) |
| `A4` | Fattibilità / Margini | L'onboarding Instagram + WhatsApp API sia gestibile da utenti non tecniche mantenendo i costi API (WhatsApp + LLM) sotto il 25% del canone mensile. | La configurazione Meta Business è troppo complessa per il self-service e i costi per messaggio erodono il margine. | Alta (4/5) | Parziale (tariffe Meta note, onboarding da testare) | `DA TESTARE` |

---

## 2. Test Card Attive (Queue di Esperimenti)

### `TC-001` — Discovery del dolore reale e della paura dell'AI
- **Test name:** Check studio sorella + 15 Customer Interviews / Boomerang
- **Assigned to:** Fratello (analisi) + Sorella (studio pilota e contatti)
- **Target deadline:** Settimana 1–2 dall'invio dell'email (`2026-11-22`)
- **Duration:** 10–14 giorni
- **Ipotesi (`A1`, `A2`):** Crediamo che almeno metà delle lashmaker/onicotecniche indipendenti tra Sassuolo/Modena e community IG riceva >25 messaggi a settimana su IG/WA per prezzi/appuntamenti e consideri *"rispondere in chat e inseguire i refill"* tra i primi 2 problemi del lavoro.
- **Test:**
  1. Raccogliere i numeri reali ultimi 7 giorni sullo studio della sorella via email (`docs/02-email-domande-sorella.md`).
  2. Condurre 15 brevi interviste (15 min) a colleghe chiedendo di mostrare in diretta l'agenda e le chat della settimana appena passata (*Boomerang / A Day in the Life* leggero, senza vendere l'app).
- **Metrica:** Numero di intervistate con >25 chat/settimana che provano già a risolvere il problema (messaggi rapidi, link in bio, software, segretaria) e strumento agenda attualmente usato.
- **Criterio di successo (fissato prima):** Siamo sulla strada giusta se **≥ 8 su 15** hanno il problema in modo frequente (>25 chat/sett.) e **≥ 5 su 15** hanno già cercato/provato una soluzione.
- **Cost of test:** €0 · **How critical:** 5/5 · **Data reliability:** 2/5 (fatti passati osservati in chat, non ancora pagamento)

---

### `TC-002` — Test di disponibilità a pagare reale (*Validation / Presale*)
- **Test name:** Caso Studio Sassuolo + Presale Beta a pagamento
- **Assigned to:** Fratello + Sorella
- **Target deadline:** Settimana 4 (dopo un test *Concierge* di 1–2 settimane sullo studio di Sassuolo)
- **Duration:** 14 giorni
- **Ipotesi (`A3`):** Crediamo che le lashmaker indipendenti paghino almeno €29/mese (validato tramite accesso beta bloccato a €19/mese rimborsabili) per un assistente AI IG/WhatsApp + motore refill dopo aver visto i numeri reali dello studio di una collega.
- **Test:** Pubblicare una landing page semplice + 2–3 video brevi del caso reale nello studio di Sassuolo (Storie/Reels + 3 gruppi di categoria) con pulsante **"Blocca l'accesso Beta a €19/mese (rimborsabili)"** oppure proposta diretta di pre-pagamento a 20 colleghe in target.
- **Metrica:** Numero di estetiste (escluse amiche intime e familiari) che completano il pagamento/impegno scritto al pilot.
- **Criterio di successo (fissato prima):** Siamo sulla strada giusta (**Persevere**) se **≥ 5 estetiste** pagano il pilot entro 14 giorni. Con 0–1 pagamenti nonostante interesse verbale → **Pivot** (es. solo plugin chat senza agenda, modello Done-For-You locale, o cambio nicchia) o **Kill**.
- **Cost of test:** €0 – €100 · **How critical:** 5/5 · **Data reliability:** 5/5 (impegno economico reale)

---

## 3. Learning Cards (Registro dei Risultati Osservati)

> Compila una nuova scheda ogni volta che arrivano risposte sostanziali (a partire dall'email della sorella) o termina un esperimento.

### `LC-000` — Template pronto (da compilare con le risposte dell'email alla sorella → diventerà `LC-001`)
- **Data:** `TBD`
- **Esperimento / Fonte:** Risposte email sorella (`docs/02-email-domande-sorella.md`)
- **Ipotesi testata:** `A1`, `A2`, `A3` (baseline singolo studio a Sassuolo)
- **Cosa credevamo:** Che i volumi di chat IG/WA, i vocali, i no-show e i mancati refill siano abbastanza frequenti da giustificare un'AI dedicata e che la sorella voglia usare il proprio studio come primo caso studio pubblico.
- **Cosa abbiamo osservato:** `TBD`
- **Cosa abbiamo imparato:** `TBD`
- **Decisione (`Persevere` / `Pivot` / `Kill`):** `TBD`
