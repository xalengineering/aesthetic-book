# AGENTS.md — Memoria Operativa di Aesthetic-Book

Questo repository raccoglie l'analisi strategica, le decisioni e il diario di validazione di **Aesthetic-Book** (assistente AI per gestione chat social e motore refill per operatrici beauty in Italia, a partire da uno studio pilota a Sassuolo, MO).

**Stato attuale:** Fase **Discovery** (pre-codice). Non esiste ancora codice applicativo né un repository Git inizializzato.

---

## 1. Protocollo di Avvio Sessione (Obbligatorio)

All'inizio di ogni nuova conversazione o attività su questo progetto:
1. Leggi **sempre** [`memory/status.md`](./memory/status.md) e [`.agents/startup-context.md`](./.agents/startup-context.md) per conoscere la fase attuale, i blocchi aperti e le prossime azioni.
2. Prima di proporre feature, stack tecnologici o cambi di direzione, leggi [`memory/decisions.md`](./memory/decisions.md) e [`memory/assumptions-and-experiments.md`](./memory/assumptions-and-experiments.md).
3. Per i dettagli completi sull'analisi iniziale di mercato e sui vincoli tecnici/normativi italiani, consulta [`docs/01-analisi-idea-e-mercato.md`](./docs/01-analisi-idea-e-mercato.md).

---

## 2. Protocollo di Aggiornamento Memoria

Mantieni questo *repo memory system* vivo e sincronizzato con i fatti emersi in chat:

- **Quando arrivano risposte dalla sorella, interviste o risultati di test:**
  1. Compila una nuova **Learning Card** (`LC-001`, `LC-002`, ...) in [`memory/assumptions-and-experiments.md`](./memory/assumptions-and-experiments.md).
  2. Aggiorna lo stato e le evidenze nella tabella **Mappa delle Assunzioni** (`A1`–`A4`) e aggiungi eventuali nuove `Test Card` (`TC-*`).
  3. Sostituisci i campi `TBD` in [`.agents/startup-context.md`](./.agents/startup-context.md) con i numeri e fatti confermati.
- **Quando viene presa, confermata o scartata una scelta di prodotto/architettura/GTM:**
  - Aggiorna lo stato (`PROPOSTA` → `DECISA` o `SUPERATA`) o aggiungi un nuovo ID (`DEC-006`, ...) in [`memory/decisions.md`](./memory/decisions.md).
- **Ogni volta che viene raggiunto un milestone (o completata una fase significativa):**
  - Aggiorna **obbligatoriamente** [`memory/status.md`](./memory/status.md) e [`memory/changelog.md`](./memory/changelog.md) (e, se applicabile, [`.agents/startup-context.md`](./.agents/startup-context.md) / [`memory/decisions.md`](./memory/decisions.md)) prima di concludere il lavoro.
- **Alla fine di ogni sessione di lavoro significativa:**
  - Aggiorna [`memory/status.md`](./memory/status.md) (fase, *Waiting on*, prossime 3 azioni).
  - Aggiungi una nuova voce in cima (ordine cronologico inverso) a [`memory/changelog.md`](./memory/changelog.md) con la data odierna.

---

## 3. Principi Operativi del Progetto

1. **Evidenze prima del codice (*Testing Business Ideas*):** non iniziare lo sviluppo dell'app completa finché desiderabilità e disponibilità a pagare reali non sono state testate sul campo.
2. **Fatti > Opinioni:** distingui sempre ciò che le persone *dicono* (interviste, complimenti) da ciò che *fanno* (chat reali viste a schermo, numero di clienti recuperati, pagamenti/pre-ordini).
3. **Rispetta i vincoli italiani già emersi:**
   - Meta Instagram Messaging API ha finestra di **24 ore** (niente reminder proattivi a 24h o 3 settimane su IG DM).
   - I reminder WhatsApp Business API hanno costi per messaggio consegnato in Italia (proteggere i margini).
   - Nell'MVP niente funzioni fiscali/SDI ("fatturato" = solo dashboard privata di incassi stimati) e attenzione al GDPR Art. 9 per allergie/foto occhi.
4. **Documentazione sempre aggiornata via MCP `context7`:** prima di scrivere, modificare o revisionare codice che utilizza librerie, SDK o runtime esterni (Hono, React, React Router, Tailwind CSS, Vite, Cloudflare Workers/D1/R2, Gemini SDK, Meta API), interroga sempre il server MCP `context7` (`resolve-library-id` → `query-docs`) per verificare firme, pattern e deprecazioni aggiornate.
5. **Git Push solo a milestone raggiunto:** esegui `git push` verso il repository remoto **solo** quando è stata raggiunta una milestone (o su esplicita richiesta dell'utente), dopo aver verificato che i test passino e che la memoria del progetto sia stata aggiornata.
