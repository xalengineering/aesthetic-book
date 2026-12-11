# Design System Master — Aesthetic-Book ("Soft Beauty")

> **LOGICA:** per una pagina specifica controlla prima `design-system/aesthetic-book/pages/[page].md`; se esiste, le sue regole **sovrascrivono** questo Master.
>
> **Fonte di verità:** mockup `visuals/logo_piccolo/*.html` + logo `visuals/logo_piattaforma.png`.
> Generato con `ui-ux-pro-max` (`--design-system`, categoria *Beauty/Spa/Wellness*, dials Variance 3 · Motion 3 · Density 6) e **riconciliato** con i mockup: la palette proposta dal generatore (`#EC4899` / accent `#8B5CF6`, testo nero sul primario) è stata **scartata** perché non coerente con il brand. Tenuti dal generatore: tipografia Playfair Display + Inter, stile minimale, regole anti-pattern e checklist.

**Token:** `tokens.css` (variabili `:root`) · `tokens.json` (formato DTCG).

---

## Colori

| Ruolo | Hex | Variabile |
|---|---|---|
| Primary (CTA, link, tab attiva, eyebrow, focus) | `#92576A` | `--color-primary` |
| On primary | `#FFFFFF` | `--color-on-primary` |
| Primary scuro (wordmark logo, hover) | `#6B2D3E` | `--color-primary-strong` |
| Mauve (accenti decorativi) | `#A66D80` | `--color-mauve` |
| Nude (bordi accento, progress) | `#E8CBD3` | `--color-nude` |
| Blush (sfondi secondari, nav attiva, metriche, avatar) | `#F8EDEF` | `--color-blush` |
| Background pagina | `#FCFAF8` | `--color-background` |
| Card | `#FFFFFF` | `--color-card` |
| Foreground / ink | `#44343C` | `--color-foreground` |
| Muted foreground | `#75636C` | `--color-muted-foreground` |
| Border | `#E8DDE0` | `--color-border` |
| Input border | `#CBB8BF` | `--color-input` |
| Ring (focus) | `#92576A` | `--color-ring` |
| Success / bg | `#236348` / `#E7F3EB` | `--color-success` / `--color-success-bg` |
| Danger / bg | `#A6293A` / `#FBE8E8` | `--color-danger` / `--color-danger-bg` |
| Warning / bg | `#805315` / `#FFF3D7` | `--color-warning` / `--color-warning-bg` |
| Info / bg | `#255B80` / `#EAF3FA` | `--color-info` / `--color-info-bg` |
| Neutral / bg | `#44343C` / `#F2EFEE` | `--color-neutral` / `--color-neutral-bg` |
| WhatsApp | `#287A59` | `--color-whatsapp` |

Contrasto minimo 4.5:1 per il testo (da verificare con tool in implementazione). Modalità scura: **fuori scope**.

## Tipografia
- **Titoli:** Playfair Display 600 (h1 `clamp(28px,4vw,40px)`, lh 1.2, ls −0.4px). Wordmark 23px (20px mobile).
- **Corpo/UI:** Inter 400/500/600/700, 15px/1.5. h2 19px, h3 16px.
- **Eyebrow:** 11px, 700, uppercase, tracking 1.6px, colore primary.
- **Hosting:** font **self-hosted** (`@fontsource-variable/inter`, `@fontsource/playfair-display`, subset latin), niente Google Fonts a runtime (GDPR/CSP).

## Spaziatura (density 6)
`--space-xs 4 · sm 8 · md 16 · lg 24 · xl 32 · 2xl 48 · 3xl 64` px. Contenuto `max-width: 1120px`, padding 32px (16px mobile), gap 16px.

## Forme e ombre
- Card: bianco, bordo 1px `border`, radius **16px**, padding 20px (16 mobile), ombra `0 2px 8px #44343C08`.
- Bottoni: min-height **44px**, radius 10px, 600, gap 8px.
- Input/select: min-height 46px, radius 12px, bordo `input`, label sopra.
- Tag/pill: 12px/600, radius pieno. Tabs: contenitore bianco radius 12, voce attiva piena primary (radius 9).
- Ombre extra solo per modali: `0 20px 25px rgba(68,52,60,.15)`.

## Componenti (specifiche)
```css
.btn{min-height:44px;padding:10px 15px;border-radius:10px;font-weight:600;background:var(--color-primary);color:#fff;transition:background-color 180ms,opacity 180ms;cursor:pointer}
.btn:hover{background:var(--color-primary-strong)}
.btn-secondary{background:var(--color-blush);color:var(--color-primary);border:1px solid var(--color-nude)}
.card{background:#fff;border:1px solid var(--color-border);border-radius:16px;padding:20px;box-shadow:0 2px 8px #44343C08}
.input{min-height:46px;border:1px solid var(--color-input);border-radius:12px;padding:10px 12px}
:focus-visible{outline:3px solid var(--color-ring);outline-offset:3px}
```
- **Empty state:** cerchio blush 72px + icona 32px stroke 1.7, titolo, testo muted, CTA secondary.
- **KPI hero:** card piena primary, testo bianco, metriche `#ffffff18`, progress `#ffffff45` + riempimento nude.
- **Navigazione:** sidebar 220px bianca (≥701px), voce attiva blush/primary; bottom-nav fissa ≤700px (icona sopra, label 11px, safe-area), max 5 voci. Icone **lucide-react**, stroke 1.7.

## Stile
Minimalismo morbido ed elegante: molto bianco caldo, bordi sottili, ombre quasi impercettibili, un solo accento (mauve/primary). Pattern: gestionale con shell sidebar + header; viste pubbliche (accesso/prenotazione) con card centrata e logo esteso (`min(100%,360px)`).

## Motion (subtle)
Transizioni 150–250 ms solo su colore/opacity/transform, ease-out; nessun hover che sposti il layout; rispettare `prefers-reduced-motion`. Niente GSAP/scroll reveal necessario.

## Anti-pattern
- ❌ Neon, animazioni aggressive, dark mode, emoji come icone, testo a basso contrasto, focus invisibile, hover con scale che sposta il layout, scroll orizzontale, hex sparsi nei componenti (usare token).

## Checklist pre-consegna
- [ ] Nessuna emoji come icona; set icone unico (lucide)
- [ ] `cursor-pointer` e stati hover/focus/disabled su tutti gli interattivi; target ≥44px
- [ ] Contrasto testo ≥4.5:1; focus ring visibile; `aria-current` sulla nav
- [ ] `prefers-reduced-motion` rispettato
- [ ] Responsive 375 / 768 / 1024 / 1440; nessuno scroll orizzontale; safe-area su mobile
- [ ] Logo con `width/height` (no CLS); font self-hosted con `font-display: swap`
