# PLAN_VISUALS — Restyling "Soft Beauty" di Aesthetic-Book

> Stato: **PIANO, NON IMPLEMENTATO.** Nessun file applicativo è stato modificato.
> Fonte: mockup in `visuals/logo_piccolo/*.html` (12 pagine, dati fittizi) + `visuals/logo_grande/*` (variante con logo più grande: clienti, entrate, studio).
> Skill: `ui-ux-pro-max` (checklist priorità 1→10 applicata; vedi §8).

## 1. Obiettivo
Portare la PWA (React 19 + Tailwind v4 + lucide-react, `src/client/`) all'identità visiva dei mockup **"Soft Beauty"**: palette blush/mauve, titoli serif (Playfair Display), UI Inter, card morbide, sidebar su desktop e bottom-nav su mobile. Nessun cambio a logica, API, routing o dati.

## 2. Analisi dei mockup — caratteristiche estratte

### 2.1 Design tokens
| Token | Valore | Uso |
|---|---|---|
| `blush` | `#F8EDEF` | sfondi secondari, voce nav attiva, metriche, avatar |
| `nude` | `#E8CBD3` | bordi di accento, outline attivo, barre progress |
| `mauve` | `#A66D80` | accenti decorativi |
| `primary` | `#92576A` | CTA, link, tab attiva, eyebrow, focus ring |
| `bg` | `#FCFAF8` | sfondo pagina (avorio caldo) |
| `ink` | `#44343C` | testo principale |
| `muted` | `#75636C` | testo secondario |
| `border` | `#E8DDE0` | bordi card/nav/header |
| input border | `#CBB8BF` | bordo campi form |
| `success` | `#236348` su `#E7F3EB` | stati positivi |
| `danger` | `#A6293A` su `#FBE8E8` | errori/no-show |
| `warning` | `#805315` su `#FFF3D7` | attenzione |
| `info` | `#255B80` su `#EAF3FA` | info/blu |
| `neutral` | `#44343C` su `#F2EFEE` | tag neutri |
| `whatsapp` | `#287A59` bianco | CTA WhatsApp |

Contrasto: `#92576A` su bianco ≈ 5.6:1, `#44343C` su `#FCFAF8` ≈ 11:1, `#75636C` su bianco ≈ 5.6:1 → tutti ≥ 4.5:1 (da verificare con tool in fase di implementazione).

### 2.2 Tipografia
- Titoli `h1`: **Playfair Display** 600, `clamp(28px, 4vw, 40px)`, line-height 1.2, letter-spacing −0.4px.
- Wordmark brand: Playfair 600 23px (20px mobile) + sottotitolo `BEAUTY BUSINESS MANAGEMENT` 10px, tracking 1px.
- Corpo: **Inter** 15px/1.5 (400/500/600/700). `h2` 19px, `h3` 16px.
- **Eyebrow**: 11px, 700, uppercase, tracking 1.6px, colore primary (es. "STUDIO BEAUTY · PILOTA").
- Testo secondario `.muted` / `small` in `#75636C`.

### 2.3 Forme, spaziatura, ombre
- Card: bianco, bordo 1px `border`, **radius 16px**, padding 20px (16 mobile), ombra `0 2px 8px #44343c08` (quasi impercettibile).
- Bottoni: min-height **44px**, radius 10px, weight 600, gap 8px; varianti `secondary` (blush + testo primary + bordo nude), `success`, `danger`, `warning`, `neutral`, `blue`, `whatsapp`.
- Input/select: min-height 46px, radius 12px, bordo `#CBB8BF`, label sopra (`display:grid; gap:6px`).
- Tag/pill: 12px/600, radius pieno, padding 5×10.
- Tabs a segmento: contenitore bianco radius 12, voce attiva = pieno primary + testo bianco, radius 9.
- Empty state: cerchio blush 72px con icona 32px stroke, titolo, testo muted, CTA secondary.
- KPI hero: card piena `primary` con testo bianco, metriche `#ffffff18`, barra progress `#ffffff45` + riempimento `nude`.
- Metric tile: blush, radius 12, numero 26px (19px mobile).
- Focus: `outline: 3px solid #92576A; outline-offset: 3px`.

### 2.4 Layout e navigazione
- Header bianco con bordo inferiore: logo 44px (radius 10) + wordmark a sinistra, azione "Link Bio IG" (secondary) a destra.
- Desktop: griglia `220px | 1fr`, **sidebar** bianca con 5 voci (Agenda, Inbox, Clienti, Entrate, Studio), icone line 21px (stroke 1.7, round), voce attiva = blush + testo primary.
- Contenuto `max-width: 1120px`, padding 32px, gap 16px.
- **Mobile ≤700px**: sidebar → **bottom-nav fissa** (icona sopra, label 11px, safe-area), padding-bottom main 105px+safe-area; griglie a 1 colonna; `.three` resta a 3 colonne compatte.
- Pagine coperte: Agenda Giorno/Settimana/Mese, Nuovo appuntamento, Inbox, Clienti + Scheda/Storico, Entrate, Studio + Listino, Prenotazione pubblica, Accesso (logo grande centrato `min(100%,360px)` nella card).

### 2.5 Logo
- `logo_piccolo`: marchio compatto (44px) nell'header + logo esteso solo in Accesso/Prenotazione pubblica.
- `logo_grande`: stessa grafica con logo ingrandito in header. **Decisione richiesta** (vedi §9).
- Asset incorporati nei mockup come data-URI → vanno **estratti in file** (`public/brand/logo-mark.png|svg`, `logo-full.png`) e ottimizzati (WebP/SVG).

### 2.6 Differenze rispetto all'app attuale
Oggi: Tailwind `stone-*`/`rose-*`, font di sistema, header sticky con nome studio, nav a tab orizzontali (`hidden sm:block`) + bottom-nav mobile, container `max-w-4xl`, bottoni pill (`rounded-full`). Il restyling cambia palette, font, shell (sidebar), raggi e bottoni.

## 3. Strategia tecnica
1. **Token in Tailwind v4** (`@theme` in `src/client/index.css`) → classi utility semantiche (`bg-blush`, `text-ink`, `border-line`, `bg-primary`, `font-display`). Niente hex sparsi nei componenti.
2. **Componenti UI condivisi** (`src/client/components/ui/`): `Card`, `Button` (variants), `Field`, `Tag`, `Tabs`, `EmptyState`, `Metric`, `PageHeader` (eyebrow+h1+muted). Le pagine li adottano in modo incrementale.
3. **`AppShell`** (header + sidebar/bottom-nav) estratto da `App.tsx`.
4. **Font**: Playfair Display + Inter self-hosted (`@fontsource-variable/inter`, `@fontsource/playfair-display`) invece di Google Fonts @import → CSP/privacy GDPR più pulite e `font-display: swap` (verificare `public/_headers`).
5. **Icone**: restare su `lucide-react` (già in uso, stile line coerente con i mockup); niente emoji come icone.
6. Mantenere `prefers-reduced-motion`, transizioni 150–200 ms solo su colore/opacity/transform.

## 4. Fasi di implementazione

### Fase 0 — Asset & token
- [NEW] `public/brand/` logo estratti dai mockup; aggiornare `public/icon.svg` / `manifest.json` (`theme_color #92576A`, `background_color #FCFAF8`).
- [MODIFY] `src/client/index.css`: `@theme` con token §2.1, font, `:focus-visible`, `.pb-safe`.
- [MODIFY] `public/_headers`: nessuna origine esterna per i font (self-host).

### Fase 1 — Primitive UI
- [NEW] `src/client/components/ui/{Button,Card,Field,Tag,Tabs,EmptyState,Metric,PageHeader}.tsx`.
- Esempio token:
```css
@theme {
  --color-blush:#F8EDEF; --color-nude:#E8CBD3; --color-mauve:#A66D80;
  --color-canvas:#FCFAF8; --color-ink:#44343C; --color-primary:#92576A;
  --color-muted:#75636C; --color-line:#E8DDE0; --color-field:#CBB8BF;
  --font-display:"Playfair Display",Georgia,serif; --font-sans:Inter,system-ui,sans-serif;
  --radius-card:16px;
}
```

### Fase 2 — Shell
- [MODIFY] `App.tsx` → [NEW] `AppShell.tsx`: header bianco con logo+wordmark+"Link Bio IG"; sidebar 220px (≥701px); bottom-nav con safe-area (≤700px); voce attiva blush/primary; `aria-current="page"`, `aria-label` sul nav; target ≥44px.

### Fase 3 — Pagine (ordine per impatto)
1. `AuthPage.tsx` (Accesso) + `PublicBookingPage.tsx` / `ManageAppointmentPage.tsx` (viste pubbliche: logo grande, card centrata).
2. `CalendarPage.tsx` (tabs Giorno/Settimana/Mese, date nav, empty state, form Nuovo appuntamento).
3. `ClientsPage.tsx` (lista con avatar blush, scheda + storico).
4. `FinancePage.tsx` (KPI hero primary, metric tiles, progress).
5. `InboxPage.tsx` (conversation card con `selected` blush, CTA whatsapp).
6. `SettingsPage.tsx` (Profilo Studio, listino servizi).
7. `AdminPage.tsx`, `PrivacyPolicyPage.tsx`: restyling completo con i componenti condivisi (confermato).

### Fase 4 — Rifinitura
- Dark mode: **fuori scope** (i mockup non lo prevedono).
- Pulizia classi `stone-*`/`rose-*` residue; `grep` di controllo.

## 5. Cosa NON cambia
Logica, API Hono, schema D1, auth, cron, service worker/push, contenuti testuali (salvo eyebrow/titoli allineati ai mockup). Le pagine "Prototipo grafico · dati fittizi" e le barre `preview-switch` dei mockup **non** vanno portate in produzione.

## 6. Rischi
- Pagine grandi (Settings ~32 KB, Clients ~30 KB, Inbox ~29 KB): rischio regressioni → migrazione per pagina con commit separati.
- Layout sidebar riduce larghezza utile del calendario Settimana/Mese su tablet → verificare a 768/1024px.
- Playfair solo per titoli (peso 600) per limitare il peso dei font (< ~60 KB totali, subset latin).
- Test Vitest attuali sono lato server: nessun test UI esistente → verifica prevalentemente visiva.

## 7. Verifica
- `npm run typecheck`, `npm test`, `npm run build` (devono restare verdi: 58/58 test, 0 errori tsc).
- Controllo visivo a 375 / 768 / 1024 / 1440 px di tutte le pagine confrontate con i mockup (screenshot affiancati).
- Contrasto ≥4.5:1, navigazione da tastiera con focus ring visibile, niente scroll orizzontale, CLS basso (logo con `width/height`), `prefers-reduced-motion`.
- Lighthouse mobile (Performance/Accessibility ≥ 90).
- Nessun deploy senza tua conferma (milestone → aggiornare `memory/status.md` e `memory/changelog.md`).

## 8. Note sulla skill ui-ux-pro-max
Python 3.12.10 installato (`%LOCALAPPDATA%\Programs\Python\Python312`; potrebbe servire riaprire il terminale per il PATH). Eseguito `search.py --design-system --persist --tokens css` e generati in `design-system/aesthetic-book/`: [MASTER.md](design-system/aesthetic-book/MASTER.md), `tokens.css`, `tokens.json`.
La palette suggerita dal generatore (`#EC4899`/`#8B5CF6`, testo nero sul primario) **è stata scartata** perché in contrasto con i mockup e con il logo; MASTER e token sono stati riconciliati con i colori dei mockup (aggiunto `--color-primary-strong #6B2D3E`, bordeaux del wordmark nel logo). Tenuti dal generatore: Playfair + Inter, stile minimale, anti-pattern e checklist.

## 9. Decisioni confermate (2026-12-08)
1. **Logo:** versione piccola nell'header; logo completo `visuals/logo_piattaforma.png` (burgundy + rosa, sfondo `#FDF1F4` circa) per Accesso/Prenotazione pubblica e per icone PWA. Va ritagliato/ottimizzato (WebP/PNG) in `public/brand/`.
2. **Font:** self-hosted.
3. **Ambito:** **tutte** le pagine, incluse `AdminPage` e `PrivacyPolicyPage` (Fase 3, punto 7: restyling completo con i componenti condivisi, non solo token).
4. **"Link Bio IG"** resta nell'header.

Rimane aperto solo: via libera esplicito per iniziare l'implementazione.

