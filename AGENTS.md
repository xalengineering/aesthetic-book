# AGENTS.md — Memoria Operativa di Aesthetic-Book

**Aesthetic-Book** è una piattaforma SaaS multi-tenant (assistente AI WhatsApp/IG "Nina" + calendario + motore refill) per operatrici beauty in Italia — **Pilota Sassuolo LIVE** su [`https://aesthetic-book.com`](https://aesthetic-book.com).

## Stack, Mappa Codice & Comandi
- **Stack**: Hono + React + Vite + Tailwind CSS su Cloudflare Workers (`cloudflare.config.ts`), D1 EU (`aesthetic-book-db`), R2 EU (`aesthetic-book-photos`), `@google/genai` (Nina), Meta WhatsApp & Instagram Cloud API, Web Push VAPID.
- **File Chiave**: `src/index.ts` (API/cron/webhook), `src/agent.ts` (Nina AI), `src/client/pages/` (`AuthPage`, `CalendarPage`, `ClientsPage`, `FinancePage`, `InboxPage`, `SettingsPage`, `AdminPage`, `PublicBookingPage`, `ManageAppointmentPage`), `src/shared/` (`phone.ts`, `services.ts`), `migrations/`, `tests/`, `DESIGN.md` (guida UI "Soft Beauty").
- **Comandi**: `npm run typecheck`, `npm test`, `npm run db:migrate:local`, `npx cf build`, `npx cf deploy --prebuilt --no-provision --dry-run`. (Profilo `cf` vincolato da `.agents/rules/cloudflare-account.md`.)

## 1. Protocollo di Avvio Sessione (Bounded)
1. All'inizio di ogni sessione, leggi **solo** [`memory/status.md`](./memory/status.md) (mantienilo <80 righe) per fase, blocchi aperti e prossime 3 azioni.
2. Leggi [`.agents/startup-context.md`](./.agents/startup-context.md), [`memory/decisions.md`](./memory/decisions.md), [`memory/assumptions-and-experiments.md`](./memory/assumptions-and-experiments.md) o le prime ~30 righe di [`memory/changelog.md`](./memory/changelog.md) **solo** se il task riguarda decisioni di prodotto, esperimenti o aggiornamento milestone.

## 2. Protocollo di Aggiornamento Memoria
- **Nuove evidenze pilota / interviste:** aggiungi una Learning Card (`LC-*`) e aggiorna la mappa assunzioni in `memory/assumptions-and-experiments.md`; sostituisci eventuali `TBD` in `.agents/startup-context.md`.
- **Scelte di prodotto/architettura:** aggiorna `memory/decisions.md` (`PROPOSTA` → `DECISA` / `SUPERATA`).
- **A fine sessione significativa o milestone:** aggiorna [`memory/status.md`](./memory/status.md) e aggiungi una voce in cima a [`memory/changelog.md`](./memory/changelog.md) (ordine cronologico inverso).

## 3. Principi Operativi & Vincoli Italiani
1. **Evidenze > Opinioni:** distingui sempre ciò che le persone dicono da ciò che fanno (chat reali, clienti recuperati, pagamenti).
2. **Vincoli normativi/canale:**
   - Meta Instagram Messaging API ha finestra **24 ore** (niente reminder proattivi a 24h o 3 settimane su IG DM).
   - I reminder WhatsApp Business API hanno costi per messaggio consegnato in Italia (proteggere i margini e il cap mensile).
   - Niente funzioni fiscali/SDI ("fatturato" = solo dashboard privata di incassi stimati) e massima attenzione GDPR Art. 9 per allergie/foto occhi.
3. **Documentazione via `context7` (mirata):** interroga il server MCP `context7` (`resolve-library-id` → `query-docs`, query su un singolo concetto) **solo** quando aggiungi/aggiorni una libreria, usi un'API non familiare o risolvi un errore legato alla versione — **non** per normali modifiche di codice.
4. **Git Push controllato:** esegui `git push` verso il repository remoto **solo** a milestone raggiunto (con `npm run typecheck` e `npm test` verdi e memoria aggiornata) o su esplicita richiesta dell'utente.
