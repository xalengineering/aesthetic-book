# Design System: Aesthetic-Book ("Soft Beauty")
**Source of Truth:** [`src/client/index.css`](./src/client/index.css) · [`design-system/aesthetic-book/MASTER.md`](./design-system/aesthetic-book/MASTER.md) · [`src/client/components/ui/`](./src/client/components/ui/) · [`public/brand/`](./public/brand/)

> Documento di riferimento semantico e visivo per mantenere coerente l'identità **Soft Beauty** di Aesthetic-Book in ogni nuova schermata, componente o modifica futura. Traduce i token tecnici CSS in linguaggio visivo, spiegando *cosa* usare e *perché*.

---

## 1. Visual Theme & Atmosphere

Aesthetic-Book adotta un'estetica **"Soft Beauty"** ispirata al mondo editoriale wellness e agli studi estetici italiani contemporanei (lashmaker, onicotecniche, centri estetici): **luminosa, calda, ordinata e rassicurante**, lontana sia dalla freddezza clinica dei gestionali medici sia dall'aggressività neon dei SaaS generici.

* **Atmosfera e densità:** Minimalismo morbido con **densità equilibrata (density 6/10)**: ampie superfici bianco caldo e avorio lasciano respirare i contenuti operativi (agenda, schede clienti, inbox IG/WhatsApp, riepilogo entrate), così da ridurre il carico cognitivo di chi lavora tra un trattamento e l'altro da smartphone.
* **Filosofia cromatica:** Un solo accento identitario (malva rosato) su sfondi caldi neutri, accompagnato da toni cipria delicati per segnalare selezioni, stati attivi e tile informativi senza rumore visivo.
* **Modalità luminosa esclusiva:** Il sistema è progettato **solo in light mode**. La modalità scura è intenzionalmente fuori scope per preservare la leggibilità alla luce naturale degli studi estetici e la coerenza con l'identità del brand.

---

## 2. Color Palette & Roles

Ogni colore ha un ruolo semantico preciso. Nei componenti vanno sempre usati i token CSS/Tailwind del tema (mai codici esadecimali sparsi), rispettando il **contrasto minimo WCAG AA 4.5:1** per il testo.

### Brand & Accents
* **Dusty Mauve Rose (`#92576A`, `--color-primary`):** Accento primario del sistema. Usato per le call-to-action principali, i link testuali, le tab attive, gli eyebrow di sezione, le icone attive e il focus ring di accessibilità (`#92576A`). Comunica eleganza artigianale mantenendo ottimo contrasto con testo bianco puro (`#FFFFFF`, `--color-on-primary`).
* **Deep Burgundy Plum (`#6B2D3E`, `--color-primary-strong`):** Tonalità profonda usata per il wordmark tipografico *"Aesthetic-Book"* nell'header, per gli stati hover dei pulsanti primari e per badge o intestazioni ad alto contrasto (es. intestazione console piattaforma).
* **Soft Mauve (`#A66D80`, `--color-mauve`):** Accento secondario decorativo usato nei dettagli grafici del logo e in rifiniture leggere; non va usato per testi piccoli su sfondo chiaro.
* **Petal Blush (`#F8EDEF`, `--color-blush`):** Sfondi secondari morbidi e accoglienti: voce di navigazione attiva nella sidebar/bottom-nav, pulsanti secondari, tile delle metriche, cerchio degli empty state, bolle AI nell'inbox e sfumatura superiore delle schermate pubbliche (login e prenotazione).
* **Silk Nude (`#E8CBD3`, `--color-nude`):** Bordo d'accento sottile per schede selezionate, pulsanti secondari, card dell'autenticazione e riempimento delle barre di avanzamento su sfondo scuro (`--color-primary`). **Non usare come colore del testo** né sopra `--color-primary` per scritte piccole (contrasto insufficiente 3.67:1).

### Surfaces & Neutrals
* **Warm Porcelain Canvas (`#FCFAF8`, `--color-canvas`):** Sfondo principale di pagina. La leggera nota calda evita il bianco sterile ospedaliero e riduce l'affaticamento visivo.
* **Pure Crisp White (`#FFFFFF`, `--color-card`):** Superficie delle card, dell'header sticky, della sidebar desktop, della bottom-nav mobile e dei controlli di input. Stacca con discrezione rispetto al canvas caldo.
* **Espresso Plum Ink (`#44343C`, `--color-ink`):** Colore principale per titoli, testo corrente e valori chiave. Più morbido e armonioso del nero puro `#000000`, mantiene leggibilità elevata e tono caldo.
* **Muted Taupe (`#75636C`, `--color-muted`):** Testo secondario, didascalie, placeholder, etichette di navigazione a riposo e descrizioni di supporto. **Non usare sopra superfici `--color-line`** (contrasto 4.22:1, sotto soglia 4.5:1): sopra sfondi neutri chiari usare `--color-ink`.
* **Rose Hairline (`#E8DDE0`, `--color-line`):** Bordi strutturali sottili (`1px`) per separare card, divisori interni, header e contenitori di tab senza appesantire il layout.
* **Warm Field Stroke (`#CBB8BF`, `--color-field`):** Bordo leggermente più marcato riservato ai controlli di input, select e textarea così che i campi compilabili siano immediatamente riconoscibili.
* **Warm Stone Tint (`#F2EFEE`, `--color-neutral-bg`):** Sfondo neutro per bottoni terziari/utilità, badge informativi neutri, stati disabilitati dei campi e contenitori di chat nell'inbox.

### Semantic Status & Channels
* **Sage Forest (`#236348`, `--color-success`) su Mint Mist (`#E7F3EB`, `--color-success-bg`):** Appuntamenti confermati, azioni positive, esiti salvati, codice invito generato ed entrate economiche.
* **Crimson Rose (`#A6293A`, `--color-danger`) su Pale Coral (`#FBE8E8`, `--color-danger-bg`):** Errori di validazione, avvisi allergie (Art. 9 GDPR), appuntamenti marcati come *"Buca"*, badge di escalation nell'inbox e azioni distruttive irreversibili (cancellazione Art. 17).
* **Amber Ochre (`#805315`, `--color-warning`) su Soft Honey (`#FFF3D7`, `--color-warning-bg`):** Promemoria in attesa di conferma, pausa AI manuale, finestre temporali scadute (es. regola 24h Meta Instagram) e blocchi cautelativi.
* **Slate Azure (`#255B80`, `--color-info`) su Ice Sky (`#EAF3FA`, `--color-info-bg`):** Trattamenti completati e indicatori informativi neutri.
* **WhatsApp Emerald (`#287A59`, `--color-whatsapp`):** Riservato esclusivamente alle azioni dirette di invio o apertura chat su WhatsApp, con testo bianco (`#FFFFFF`).

---

## 3. Typography Rules

Il sistema abbina un **serif editoriale** per i titoli identitari a un **sans-serif geometrico-umanista** ad altissima leggibilità per dati, moduli e agenda. Entrambi i font sono **self-hosted sul server** tramite `@fontsource-variable/*` (zero chiamate esterne a Google Fonts a runtime, nel pieno rispetto di GDPR e CSP `font-src 'self'`).

* **Display / Titoli (`Playfair Display Variable`, `--font-display`, fallback `Georgia, serif`):**
  * Usato per il wordmark *"Aesthetic-Book"* nell'header (`20px` su mobile, `23px` da `701px` in su, colore `#6B2D3E`), per i titoli principali di pagina `<h1>` (`clamp(28px, 4vw, 40px)`, interlinea stretta `1.2`, tracking leggermente chiuso) e per gli `<h1>` delle viste pubbliche/auth.
  * **Peso obbligatorio:** **SemiBold (`600`)**. Evitare pesi `700`/`800` sul Playfair Display per non appesantire le grazie.
* **UI & Corpo (`Inter Variable`, `--font-sans`, fallback `system-ui, -apple-system, "Segoe UI", sans-serif`):**
  * Dimensione base del corpo `15px` con interlinea `1.5`, ideale per la lettura rapida su smartphone.
  * Gerarchia interna: intestazioni di sezione (`h2`) intorno a `19px` semibold/bold, titoli card (`h3`) `16px`, testo secondario e label tra `12px` e `14px` (pesi `400` regolare, `500` medium per label e controlli, `600` semibold per CTA e tab, `700` bold solo su valori KPI o nomi cliente chiave).
* **Eyebrow di contesto:** Piccolo soprattitolo sopra gli `<h1>` di pagina (`11px`, peso `700`, tutto maiuscolo, spaziatura lettere molto aperta `+1.6px`, colore `#92576A`) che contestualizza lo studio e la modalità pilota senza rubare spazio verticale.

---

## 4. Component Stylings

I componenti condivisi vivono in `src/client/components/ui/` e vanno preferiti a markup duplicati nelle pagine.

* **Buttons:**
  * Forma compatta con **angoli morbidamente arrotondati (`10px`, `--radius-button`)**, altezza minima garantita **`44px`** (inclusi i pulsanti solo-icona, `44×44px` centrati con griglia/flex per un touch target sicuro anche con una sola mano) e spazio interno `8px` tra icona e testo.
  * **Comportamento:** cursore a mano su tutti i controlli abilitati; transizioni fluide (`180–200ms`) solo su colore di sfondo o opacità, mai con ingrandimenti (`scale`) che spostano il layout. Stato disabilitato attenuato (`opacity 60%`, `cursor: not-allowed`).
  * **Varianti:** *Primary* (`#92576A` → hover `#6B2D3E`, testo bianco), *Secondary* (`#F8EDEF` con bordo `#E8CBD3` e testo `#92576A`), *Neutral* (`#F2EFEE` con testo `#44343C`), più varianti semantiche tenui (*Success*, *Danger*, *Warning*, *Info*) con scurimento leggero (`brightness-95`) in hover e variante dedicata *WhatsApp* (`#287A59` testo bianco).
  * **Eccezione controllata:** i piccoli pulsanti di rimozione `×` dentro pill/chip inline e i link testuali dentro frasi di testo mantengono dimensioni compatte per non rompere l'interlinea.

* **Cards / Containers:**
  * Superfici in bianco puro (`#FFFFFF`) con **angoli generosamente arrotondati (`16px`, `--radius-card`)**, bordo sottile `1px` (`#E8DDE0`) e spazio interno `16px` su mobile / `20px` su desktop.
  * **Profondità ed elevazione:** ombre quasi impercettibili (`0 2px 8px rgba(68, 52, 60, 0.03)`), giusto un soffio di luce per staccare la card dal canvas avorio. Ombre più pronunciate (`0 20px 25px rgba(68, 52, 60, 0.15)`) sono riservate esclusivamente a modali e fogli sovrapposti.
  * **Varianti:** *Selected* (sfondo `#F8EDEF` e bordo `#E8CBD3` per elementi scelti) e *Hero KPI* (sfondo pieno o gradiente `#92576A` → `#6B2D3E`, testo bianco `#FFFFFF`, tile interni traslucidi e barra di avanzamento con riempimento `#E8CBD3` su traccia bianca semitrasparente).

* **Inputs / Forms:**
  * Altezza minima **`46px`** (`min-h-24` per textarea), **angoli arrotondati medi (`12px`, `--radius-input`)**, sfondo bianco (`#FFFFFF`) e tratto definito `1px` in taupe freddo (`#CBB8BF`, `--color-field`).
  * Label sempre visibile **sopra** il campo (`font-medium`), con eventuale testo di aiuto o messaggio di errore collegato via `aria-describedby`.
  * **Stato Focus:** anello ad alta visibilità da **`3px`** in Dusty Mauve Rose (`#92576A`) con offset `3px`, mai soppresso. In caso di errore, bordo `#A6293A`.

* **Navigation & App Shell (`AppShell`):**
  * **Header sticky (`z-20`):** barra bianca con bordo inferiore `#E8DDE0`, logo mark quadrato (`44×44px` su desktop, `36×36px` su mobile) senza testo ritagliato, wordmark Playfair `#6B2D3E` + sottotitolo *"BEAUTY BUSINESS MANAGEMENT"*, nome studio visibile su schermi larghi (`lg`), pulsante secondario *"Link Bio IG"* sempre accessibile nell'header e icona logout `44×44px`.
  * **Desktop (`≥701px`):** griglia a due colonne con sidebar fissa laterale da **`220px`** a sfondo bianco e contenuto principale centrato; voce attiva in `#F8EDEF` con testo `#92576A` e contorno sottile `#E8CBD3`.
  * **Mobile (`≤700px`):** barra di navigazione fissa in basso con massimo 5 voci (icona Lucide sopra, label `11px` sotto, supporto `env(safe-area-inset-bottom)` per iPhone/PWA) e badge numerico/puntino `#A6293A` per le escalation da gestire.

* **Tags, Tabs, Metrics & Empty States:**
  * **Tag / Pill:** completamente a pillola (`rounded-full`), testo `12px` semibold su sfondo semantico pastello con testo ad alto contrasto.
  * **Tabs / Segmented Control:** contenitore bianco con bordo `#E8DDE0` e angoli `12px`; tab attiva piena `#92576A` con testo bianco e angoli interni `9px`.
  * **Empty State:** cerchio blush (`72×72px`) centrato con icona Lucide (`32px`, spessore tratto `1.7`), titolo `19px`, descrizione sintetica in `--color-muted` e CTA secondaria.

---

## 5. Layout Principles

* **Strategia di griglia e contenimento:** Tutte le pagine gestionali vivono dentro un contenitore centrato di larghezza massima **`1120px`**, con padding **`16px`** su mobile (e spazio inferiore adeguato per non finire sotto la bottom-nav) e **`32px`** da `701px` in su, mantenendo un ritmo verticale di `16px–20px` tra blocchi e card.
* **Viste pubbliche e di accesso (Auth, Prenotazione pubblica, Gestione appuntamento):** Card centrata su sfondo con leggera sfumatura superiore blush-to-canvas (`#F8EDEF` → `#FCFAF8`). La pagina di accesso usa il logo esteso orizzontale (`logo-full.webp`, larghezza massima `280–360px`); le pagine pubbliche rivolte alle clienti finali usano il solo pittogramma (`logo-mark.webp`, `64×64px`) per mettere in risalto il nome dello studio estetico.
* **Responsive & Anti-overflow:** Nessuno scroll orizzontale della pagina ai breakpoint `375px`, `768px`, `1024px` e `1440px`. Le intestazioni con selettori laterali (es. selettore mese in *Entrate/Uscite*) impilano gli elementi in colonna su mobile e li affiancano da `sm` in poi. Tutte le tabelle larghe (es. *Privacy Policy*) sono incapsulate in wrapper dedicati con scroll interno.
* **Asset e zero CLS:** Ogni immagine `<img>` del brand dichiara `width` e `height` espliciti (`logo-mark.webp`, `logo-full.webp`, icone PWA PNG `192`/`512` su sfondo cipria chiaro coerente col logo).

---

## 6. Motion, Accessibility & Guardrails

* **Set iconografico unico:** Solo **`lucide-react`** con tratto uniforme **`1.7`** (`strokeWidth={1.7}` nei controlli shell/empty state). **Vietato usare emoji** come icone di stato o nei badge UI (sostituite da etichette testuali chiare e icone vettoriali).
* **Motion discreta:** Transizioni limitate a `150–250ms` `ease-out` su `color`, `background-color`, `opacity` o `transform`. Nessuna animazione decorativa pesante; `@media (prefers-reduced-motion: reduce)` azzera durate e scroll animati a livello globale.
* **Accessibilità integrata:** Focus ring `3px` sempre visibile su navigazione da tastiera, stato attivo `aria-current="page"` sui `NavLink`, `aria-live="polite"` sulle conferme di copia link, `aria-invalid` e `role="alert"` sui campi con errore.
* **Divieti permanenti per codice futuro:**
  1. ❌ Niente colori neon, gradienti saturi o dark mode.
  2. ❌ Niente codici hex raw nei componenti `.tsx`: usare sempre i token di [`src/client/index.css`](./src/client/index.css).
  3. ❌ Niente `text-muted` sopra `bg-line` né `text-nude` sopra `bg-primary` (sotto soglia WCAG 4.5:1).
  4. ❌ Niente `hover:bg-X` uguale a `bg-X` (no-op hover): ogni controllo interattivo deve avere un feedback visibile in hover e `cursor-pointer`.
  5. ❌ Niente chiamate esterne a CDN di font o icone: mantenere asset 100% self-hosted.
