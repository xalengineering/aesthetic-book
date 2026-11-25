# Assunzioni, Test Card e Learning Card — Aesthetic-Book

> Metodo *Testing Business Ideas* (Bland & Osterwalder, Strategyzer).  
> **Regola d'oro:** I fatti osservati (*cosa fanno le persone con tempo, chat reali e soldi*) battono sempre le opinioni (*"che bella idea, la userei"*). Non modificare mai i criteri di successo di una Test Card dopo aver raccolto i dati.

---

## 1. Mappa delle Assunzioni (Aggiornata al 2026-11-23 post-risposte sorella)

| ID | Rischio | Ipotesi (*"Crediamo che..."*) | Ipotesi contraria (anti-bias) | Importanza | Evidenza attuale | Stato |
|---|---|---|---|---|---|---|
| `A1` | Desiderabilità | Le lashmaker/onicotecniche subiscano un dolore acuto da **no-show last-minute (~30%)** e **richieste prezzi su IG DM la sera/weekend** (da Ads) e vogliano un assistente AI automatico + sistema anti-buca. *(Ricalibrata da `LC-001`: i refill tornano già quasi tutti e i vocali sono rari).* | Il volume chat (~1/giorno) è troppo basso per giustificare un'AI e il problema delle buche si risolve solo chiedendo l'acconto (non con un software). | Alta (5/5) | Media su N=1 (`LC-001`: 30% buche a €50, IG DM serali/weekend, zero vocali, refill ok) | `IN CORSO` (da validare su 10–15 colleghe) |
| `A2` | Desiderabilità / Switching | Le operatrici social-driven che oggi usano **agenda cartacea + Instagram** siano disposte a passare a una Web App/PWA dedicata (senza app da far scaricare alle clienti). | Preferiscono restare su agenda cartacea per abitudine e non compilano regolarmente l'agenda digitale. | Alta (4/5) | Iniziale su N=1 (`LC-001`: lei e le colleghe lavorano solo via social/carta, zero lock-in legacy; ok PWA) | `IN CORSO` |
| `A3` | Viabilità | Almeno 5 operatrici su 20 contattate siano disposte a pagare **€15,90/mese** (piano unico tutto incluso con cap 80–100 promemoria WA Utility) e l'acquisizione possa avvenire organicamente (CAC vicino a €0). | Anche a €15,90/mese le micro-operatrici non convertono a freddo (senza una rete calda di colleghe) oppure i costi di acquisizione/supporto superano il margine (~€10–€12/mese). | Alta (5/5) | Unit economics verificate su carta (`DEC-008`: regge a 73–78% margine lordo SOLO con cap WA Utility e CAC organico); WTP esterna ancora non testata (`LC-002`) | `DA TESTARE — PRIORITÀ #1` |
| `A4` | Fattibilità / Compliance | L'integrazione **Instagram DM (risposta 24/7 con trasparenza AI morbida EU AI Act)** + raccolta numero per **promemoria anti-buca** (WhatsApp/SMS) sia semplice da attivare e sostenibile nei costi (<25% del canone). | L'onboarding Meta Business è troppo complesso, i costi per messaggio erodono il margine a prezzi bassi, oppure l'AI gestisce male casi delicati (es. rossore occhi). | Alta (4/5) | Parziale (tariffe Meta e vincolo EU AI Act Art. 50 noti; da testare tecnicamente) | `DA TESTARE` |
| `A5` | Desiderabilità / Valore | Un flusso anti-buca automatico (promemoria interattivo giorno prima + conferma/spostamento facile + eventuale caparra opzionale) abbatta concretamente il tasso di no-show sullo studio pilota di Sassuolo (es. dal 30% al <15%). | Le clienti che danno buca lo fanno comunque se non c'è una penale/acconto, quindi il solo promemoria non riduce i no-show. | Alta (5/5) | Nessuna (da misurare nel test Concierge a Sassuolo) | `DA TESTARE` (priorità #1) |

---

## 2. Test Card Attive (Queue di Esperimenti — Ordine confermato da `/grill-me` il 2026-11-25)

### `TC-002` (PRIORITÀ #1) — Esperimento *Concierge* sullo studio di Sassuolo (Misura reale anti-buca & chat IG)
- **Test name:** Pilota reale 2–3 settimane nello studio della sorella (Sassuolo)
- **Assigned to:** Fratello + Sorella
- **Target deadline:** Avvio immediato dopo conferma email sul piano €15,90/mese
- **Duration:** 2–3 settimane
- **Ipotesi (`A1`, `A4`, `A5`):** Crediamo che rispondere entro 2 minuti alle richieste IG DM (anche dopo le 20 e nel weekend) + inviare un promemoria interattivo di conferma 24–48h prima riduca i no-show sullo studio della sorella dal ~30% a ≤15% senza reazioni negative delle clienti.
- **Test:** Attivare un flusso minimo funzionante sullo studio reale della sorella per 2–3 settimane, registrando ogni richiesta IG, ogni appuntamento fissato e ogni buca/conferma.
- **Metrica:** (1) Tasso di no-show effettivo rispetto al baseline 30%; (2) % richieste IG serali/weekend trasformate in appuntamento; (3) Reazioni delle clienti alla risposta dell'assistente digitale ("Chiara, assistente digitale").
- **Criterio di successo (fissato prima):** No-show ridotti almeno di un terzo (es. ≤20%, idealmente ≤15%), zero lamentele gravi sull'assistente e almeno 3 appuntamenti chiusi fuori orario.
- **Cost of test:** €0 – €30 · **How critical:** 5/5 · **Data reliability:** 4/5 (comportamento reale in studio)

---

### `TC-001` (PRIORITÀ #2, post-risultati pilota) — Outreach peer-to-peer su 25–30 lashmaker & onicotecniche IG
- **Test name:** DM in 2 battute dal profilo IG della sorella verso altre città d'Italia (vedi [`docs/04-piano-outreach-e-pilota.md`](../docs/04-piano-outreach-e-pilota.md))
- **Assigned to:** Fratello (selezione lista 25–30 profili e bozze testi) + Sorella (invio 5 DM/giorno dal proprio profilo)
- **Target deadline:** Subito dopo i primi numeri reali del pilota `TC-002`
- **Duration:** 7–10 giorni
- **Ipotesi (`A1`, `A2`, `A3`):** Crediamo che contattando da collega a collega (senza concorrenza locale, fuori provincia) lashmaker e onicotecniche con 500–5k follower e prenotazioni via DM, almeno metà confermi il problema no-show/chat serali e ≥5 chiedano di provare la beta a ~€15,90/mese dopo aver sentito la storia reale del pilota di Sassuolo.
- **Test:** DM #1 di 2 righe solo sul dolore buche (zero vendita) → solo a chi risponde, DM #2 con la storia autentica del pilota fatto col fratello e domanda aperta sulla fascia ~€15,90/mese.
- **Metrica:** Tasso di risposta al DM #1, % che conferma no-show/chat IG serali, numero di colleghe che chiedono di provare la beta.
- **Criterio di successo (fissato prima):** Su 25–30 DM inviati, **≥ 10–12 risposte**, **≥ 7** che confermano il dolore e **≥ 5** interessate a provare la beta a ~€15,90/mese.
- **Cost of test:** €0 · **How critical:** 5/5 · **Data reliability:** 3/5 (interazione reale non viziata da vendita)

---

### `TC-003` — Test di pagamento reale (*Validation / Presale*)
- **Test name:** Caso Studio Sassuolo + Presale Beta a pagamento
- **Assigned to:** Fratello + Sorella
- **Target deadline:** Dopo i risultati numerici di `TC-002`
- **Duration:** 14 giorni
- **Ipotesi (`A3`):** Crediamo che almeno 5 operatrici beauty (lash/nail/estetica) paghino un accesso beta (€14,90–€19/mese bloccati, rimborsabili) dopo aver visto i numeri reali di riduzione buche ottenuti dalla sorella.
- **Test:** Landing page semplice + 2–3 Storie/Reels della sorella che mostra i numeri reali del suo studio (*"Come ho ridotto le buche del X% senza toccare il telefono la sera"*) + pulsante di pre-adesione a pagamento (o impegno diretto con 20 colleghe).
- **Metrica:** Numero di professioniste (escluse amiche intime/familiari) che pagano il pre-ordine entro 14 giorni.
- **Criterio di successo (fissato prima):** **Persevere** se **≥ 5 paganti** a un prezzo sostenibile per i margini (≥€14,90–€19/mese). Se converte solo a €9,90 o meno → **Pivot** (ridurre radicalmente costi variabili: niente WhatsApp API costoso, solo Web/Email/IG, o modello a scaglioni Base + Pro).
- **Cost of test:** €0 – €100 · **How critical:** 5/5 · **Data reliability:** 5/5

---

## 3. Learning Cards (Registro dei Risultati Osservati)

### `LC-002` — Secondo Scambio Email Sorella (Allineamento, Canale Colleghe & Pricing €15,90)
- **Data:** `2026-11-25`
- **Esperimento / Fonte:** Risposta sorella all'email #2 (`docs/03-email-risposta-sorella.md`)
- **Ipotesi testate:** `A1`, `A3` + assunzione implicita sul canale di distribuzione
- **Cosa credevamo:** Che la sorella potesse intervistare direttamente 5–10 colleghe conosciute (`TC-001`) e che servissero 2 piani (€9,90 Base + €19,90–€24,90 Pro).
- **Cosa abbiamo osservato (Fatti reali):**
  - **Allineamento completo** su posizionamento modulare (`DEC-001`), app solo professioniste (`DEC-006`) e trasparenza AI + guardrail sintomi fisici (`DEC-007`).
  - **Nuovo vincolo di distribuzione:** **Non hanno una rete calda di colleghe a cui chiedere** per le interviste.
  - **Conferma volume/conversione:** A Sassuolo meno richieste rispetto a Bologna e non tutte si convertono in appuntamenti; il problema delle buche resta confermato come il più frequente.
  - **Proposta pricing:** Dubbio sensato sul piano base da €9,90 (rischio di offrire cose già comuni altrove) e richiesta di verificare se un **piano unico completo a €15,90/mese** regge a livello di guadagno.
- **Cosa abbiamo imparato:**
  1. **Il rischio canale sale di priorità:** senza rete calda di colleghe, la validazione esterna (`TC-001`) e la futura acquisizione devono reggere su **canali organici/freddi** (caso studio pubblico IG/TikTok della sorella, gruppi di categoria, outreach diretto).
  2. **€15,90/mese piano unico regge economicamente** (margine lordo ~€9,50–€12,40/cliente/mese, 73–78%) **solo** con tetto a 80–100 promemoria WhatsApp *Utility*/mese (niente SMS né Marketing incluso) e acquisizione organica senza ads B2B a pagamento (`DEC-008`).
- **Decisione (`Persevere` con adattamento canale & pricing):** Confermare il piano unico €15,90/mese (con cap messaggi), sostituire le interviste "amiche" con outreach freddo + avvio del pilota *Concierge* sullo studio di Sassuolo (`TC-002`).

---

### `LC-001` — Risposte Email Iniziale Sorella (Studio Pilota Sassuolo)
- **Data:** `2026-11-23`
- **Esperimento / Fonte:** Risposte email sorella a [`docs/02-email-domande-sorella.md`](../docs/02-email-domande-sorella.md) + nota aggiuntiva
- **Ipotesi testate:** `A1`, `A2`, `A3`, `A4` (baseline studio pilota Sassuolo)
- **Cosa credevamo:**
  1. Volume alto di chat (25–40+/settimana) diviso tra WhatsApp e Instagram, con molti vocali WhatsApp.
  2. Clienti perse sul refill a 3 settimane come dolore economico principale.
  3. Timore locale che le clienti rifiutino l'AI in automatico (necessità modalità bozza 1-tap).
  4. Disponibilità a pagare intorno a €29–€39/mese.
- **Cosa abbiamo osservato (Fatti reali):**
  - **Canale e volumi:** ~**1 richiesta/giorno** a Sassuolo (in crescita grazie a IG Ads; a Bologna c'era più richiesta), **100% su Instagram DM**, quasi tutte chiedono il **listino prezzi**, **solo testo (zero vocali)**, concentrate **dopo le 20:00 e nel weekend**.
  - **Dolore #1 reale:** **~30% di no-show (3 clienti su 10 danno buca il giorno stesso)** su un ticket medio di **€50**! Anche tra le colleghe le due lamentele principali sono **buche** e **richieste di sconti**.
  - **Refill:** Ritornano quasi tutte (salvo clienti di passaggio) → dolore secondario rispetto alle buche.
  - **Agenda attuale:** **Agenda cartacea** (e le colleghe lavorano solo via social → nessuno switch da gestionali complessi).
  - **Casi difficili reali:** Lamentele per **rossore agli occhi post-trattamento** causato dai fumi della colla (incluso un caso in cui la cliente riferiva di essere andata al pronto soccorso, poi senza seguito; screenshot non più reperibili).
  - **Preferenza AI:** Vuole risposta **100% automatica** e tono caldo (es. *"Ciao piacere sono Chiara :-)"*) per non dover cliccare nulla in cabina.
  - **Regole e scheda:** Tutte le regole (acconto, prezzi refill differenziati, pause, lavori altre colleghe) devono essere **opzionali/configurabili**; entusiasta della **scheda tecnica verticale** (mappatura, curvatura, lunghezze, spessore, colla, allergie, foto).
  - **Scope MVP confermato:** Sì a **Web App / PWA** iniziale; "fatturato" = solo **grafico personale entrate/uscite** (niente fiscale/SDI).
  - **Disponibilità a pagare (RED FLAG):** Dichiarato **massimo €9,90/mese** (*"prezzo più appetibile, soprattutto in fase di lancio"*).
  - **Distribuzione (ASSET #1):** **Assolutamente SÌ** a testarla in prima persona e **metterci la faccia** (Storie/Reels/colleghe).
  - **Nota aggiuntiva:** Desiderio di estendere a lashmaker, onicotecniche e centri estetici; dubbio se fare un'app anche per il cliente finale o solo per la professionista collegata ai social.
- **Cosa abbiamo imparato:**
  1. **Pivot del valore principale:** Il vero killer pain è **abbattere il 30% di no-show** (ogni buca = €50 persi) + **catturare/qualificare i lead da Instagram Ads la sera e nel weekend**. Il reminder refill e i vocali WhatsApp passano in secondo piano.
  2. **Allarme Unit Economics:** A **€9,90/mese** i costi variabili di WhatsApp Business API + LLM + supporto rischiano di azzerare i margini e richiedono 300+ clienti per un reddito decente. Serve o ancorare il prezzo al ROI anti-buca (€19–€29/mese, es. con tier Base €9,90 + tier AI/Anti-Buca €24,90), oppure progettare un'architettura a costo variabile quasi zero.
  3. **Vincolo legale/reputazionale AI:** Fingere una persona reale (*"piacere sono Chiara"*) viola lo spirito/obbligo di trasparenza dell'**EU AI Act (Art. 50)**; va usato tono caldo ma dichiarandosi assistente digitale, con **escalation immediata obbligatoria** su sintomi fisici (rossore/bruciore occhi).
  4. **Architettura cliente:** Nessuna app da scaricare per la cliente finale — restare su IG DM + eventuale pagina web di prenotazione/conferma senza download.
- **Decisione (`Pivot parziale / Rifinitura`):** **Persevere sullo spazio beauty social-driven**, ma **Pivot del posizionamento** da *"Segretaria chat + Motore Refill"* a **"Assistente IG 24/7 + Sistema Anti-Buca per operatrici beauty"**; validare subito con `TC-001` (colleghe) e `TC-002` (pilota Sassuolo) se il sistema riduce davvero il 30% di no-show e sblocca un pricing sostenibile.
