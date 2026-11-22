# Registro delle Decisioni — Aesthetic-Book

> Traccia tutte le decisioni chiave di prodotto, posizionamento, architettura e validazione.  
> **Stati ammessi:** `PROPOSTA` (da confermare dopo confronto/evidenze) · `DECISA` (approvata e attiva) · `SUPERATA` (sostituita da una nuova decisione, spiegando perché).

## Indice Rapido

| ID | Data | Titolo | Stato | Impatto |
|---|---|---|---|---|
| `DEC-001` | 2026-11-22 | Posizionamento verticale su Lashmaker, Brow & Nail Artist | `PROPOSTA` | Prodotto / GTM |
| `DEC-002` | 2026-11-22 | Web App / PWA mobile-first per l'MVP invece di app native | `PROPOSTA` | Tech / Costi |
| `DEC-003` | 2026-11-22 | Flusso Meta: IG DM (24h) → handoff su WhatsApp per i reminder | `PROPOSTA` | Architettura / Compliance |
| `DEC-004` | 2026-11-22 | Escludere funzioni fiscali/SDI dall'MVP (solo incassi stimati) | `PROPOSTA` | Scope / Normativa |
| `DEC-005` | 2026-11-22 | Validare prima del codice (Email → Interviste → Concierge → Presale) | `PROPOSTA` | Metodo / Rischio |

---

## Dettaglio Decisioni

### DEC-001 — Posizionamento verticale iniziale su Lashmaker, Brow & Nail Artist
- **Stato:** `PROPOSTA` (in attesa di risposte sorella su network e workflow)
- **Contesto:** Il mercato italiano dei gestionali generici per centri estetici ha già concorrenti consolidati tra €12 e €99/mese (Venere, Primo, Fresha, CutApp, Treatwell, Planity, Estetiste.app).
- **Scelta proposta:** Non competere come gestionale generico per tutto il beauty, ma posizionarsi come **Segretaria AI + Motore Refill** specifico per lashmaker/brow/nail (scheda mappatura ciglia, logica refill 2/3/4+ settimane, regola lavori di altre colleghe).
- **Conseguenze:** Riduce drasticamente le feature da costruire nell'MVP (niente magazzino o gestione multi-cabina spa) e migliora il posizionamento rispetto ai competitor generici.

### DEC-002 — Web App / PWA mobile-first per l'MVP invece di app native iOS/Android
- **Stato:** `PROPOSTA` (da verificare con domanda #10 dell'email alla sorella)
- **Contesto:** Il requisito #9 originale chiede il download su Apple App Store e Google Play. Sviluppare due app native da zero raddoppia tempi e manutenzione e introduce tempi di review e potenziali commissioni store del 15–30%.
- **Scelta proposta:** Costruire l'MVP come **Web App / PWA responsive mobile-first** salvabile nella schermata Home del telefono. Valutare wrapper/app native solo dopo aver raggiunto product-market fit e clienti paganti stabili.
- **Conseguenze:** Velocità di iterazione massima e zero costi/commissioni di store in fase iniziale.

### DEC-003 — Separazione canali Meta: IG DM entro 24h → WhatsApp per reminder proattivi
- **Stato:** `PROPOSTA`
- **Contesto:** Instagram Messaging API blocca i messaggi proattivi oltre la finestra di 24 ore dall'ultimo contatto della cliente, rendendo illegali/impossibili i reminder appuntamento e refill a 3 settimane direttamente su IG DM.
- **Scelta proposta:** Usare IG DM per risposta immediata AI (prezzi, disponibilità, chiusura prenotazione entro 24h) chiedendo il numero WhatsApp per conferma e promemoria. Inviare tutti i reminder giorno prima (*Utility*) e refill a 3 settimane (*Marketing*) tramite WhatsApp Business API (con tetto messaggi incluso nel piano per proteggere i margini).
- **Conseguenze:** Azzerato il rischio ban dell'account Instagram; va progettato un onboarding WhatsApp pulito e monitorato il costo per messaggio in Italia.

### DEC-004 — Escludere fiscalità e registratore telematico dall'MVP
- **Stato:** `PROPOSTA` (da verificare con domanda #8 dell'email alla sorella)
- **Contesto:** Il requisito #7 cita "incluso anche il fatturato". In Italia gestire corrispettivi, scontrini elettronici o SDI introduce complessità legale/tecnica e frena le micro-operatrici che già usano un proprio sistema fiscale.
- **Scelta proposta:** Limitare il pannello controllo MVP a una **"Dashboard privata di incassi stimati e valore recuperato dall'AI"** (senza valenza fiscale o integrazione registratore di cassa).
- **Conseguenze:** Riduce rischi legali/tecnici e tempi di sviluppo; da rivedere solo se emergerà come requisito bloccante nelle interviste.

### DEC-005 — Validare desiderabilità e pagamento prima di scrivere codice di produzione
- **Stato:** `PROPOSTA`
- **Contesto:** Costruire prima un prodotto basato solo sulle preferenze della sorella espone al bias N=1 e al rischio di zero acquirenti paganti.
- **Scelta proposta:** Seguire la sequenza *Testing Business Ideas*: (1) dati reali della sorella → (2) 10–15 interviste a colleghe (`TC-001`) → (3) *Concierge / Wizard of Oz* sullo studio di Sassuolo → (4) *Presale* / pilot a pagamento (`TC-002`) prima di sviluppare la piattaforma scalabile.
- **Conseguenze:** Tempo speso nelle prossime 3–4 settimane concentrato su evidenze reali anziché codice speculativo.
