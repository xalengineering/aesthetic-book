# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Primary users:** Independent beauty operators in Italy — launch vertical focused on lashmakers and nail technicians working mainly via Instagram DMs and transitioning from paper agendas, expandable to small beauty centers.
- **Secondary audience (no app account):** End clients booking treatments via Instagram DM, WhatsApp messages, and zero-download public web links (`/b/:slug` and `/m/:token`).

## Product Purpose
Aesthetic-Book reduces no-shows and manual DM scheduling overhead for independent beauty operators by combining a 24/7 AI assistant ("Nina") for Instagram DMs, automated interactive WhatsApp anti-no-show reminders (`Aesthetic Planner`), a mobile-first agenda, modular client technical cards, and a private non-fiscal income/expense tracker.

## Positioning
Designed specifically for solo beauty operators moving off paper agendas and Instagram DMs — not a heavy multi-staff salon ERP. End clients never download an app or create an account; every booking and confirmation happens through familiar channels (Instagram DM, WhatsApp, and instant web links), paired with strict health/allergy escalation guardrails and GDPR Art. 9 technical cards.

## Operating Context
- **Mobile-first studio workflow:** Operators work one-handed between treatments in bright studio lighting using the PWA installed on their phone home screen.
- **Social channel reality:** Most booking inquiries arrive on Instagram DMs after 20:00 and on weekends; Meta's 24-hour Instagram Messaging window prevents proactive reminders on IG DM more than 24h after the last client message, so reminders hand off to WhatsApp Business Cloud API (`UTILITY` templates).
- **Compliance & privacy context (Italy / EU):**
  - EU AI Act Art. 50 soft transparency (Nina introduces herself warmly as a digital assistant).
  - GDPR Art. 9 handling for sensitive client notes (allergies, lash/eye reactions, before/after eye photos) stored on EU infrastructure (D1 EU + R2 EU).
  - No fiscal / SDI / electronic invoicing features (`"fatturato"` / finance view is strictly a private internal estimate of income and expenses; tax compliance remains with the operator's accountant).
- **Operating surfaces:** Operator PWA (`/calendar`, `/inbox`, `/clients`, `/finance`, `/settings`), public landing page (`/`) with waitlist (`#lista-attesa`), operator auth (`/login`), internal admin (`/admin`), privacy policy (`/privacy`), and end-client web links (`/b/:slug`, `/m/:token`).

## Capabilities and Constraints
- **Confirmed capabilities:**
  - Multi-tenant operator PWA with mobile-first agenda (single and combined multi-treatment bookings, edit/move/cancel/delete, configurable rules for deposits/refills/buffers).
  - Automated WhatsApp reminders via `Aesthetic Planner` (`UTILITY` templates from a centralized Aesthetic-Book WhatsApp number, monthly cap to protect per-message unit economics in Italy).
  - Public booking link (`/b/:slug`) and self-service appointment management/confirmation link (`/m/:token`, 36h online confirmation window, studio address revealed on confirmation).
  - AI assistant **Nina** (`@google/genai`, currently in Beta activation) with strict escalation guardrail: physical symptoms (redness, burning, swelling, allergies, ER mentions) or disputes immediately pause AI and alert the operator.
  - Modular client technical cards (lash/nail/basic aesthetics), unique E.164 phone numbers, consent tracking, and private EU-hosted photos.
  - Private internal income/expense tracker (`/finance`) with automatic reconciliation of past appointments.
  - Waitlist signup (`POST /api/waitlist`) with anti-enumeration, honeypot, rate limiting, and GDPR Art. 17 deletion.
- **Technical constraints:**
  - Cloudflare Workers + Hono + React/Vite/Tailwind CSS PWA, D1 EU (`aesthetic-book-db`), R2 EU (`aesthetic-book-photos`), hourly Cron Trigger, Web Push VAPID, Meta WhatsApp & Instagram Cloud API.
  - Strict CSP and GDPR: self-hosted fonts only, no external font CDN calls.
- **Open / undecided facts (TBD):**
  - Final subscription pricing (`TBD`; historical proposal of €15,90/month single plan with 80–100 WA Utility cap is not locked yet, and forfettario vs + IVA treatment is still TBD).
  - Legal entity status (`TBD` — currently a side-project / bootstrap).
  - Instagram Cloud API App Review & live `IG_*` secrets activation (currently pending).
  - Meta Live Mode & WhatsApp Display Name **`Aesthetic Planner`** approval (currently pending).
  - 12-month growth goals (`TBD` pending post-pilot validation).

## Brand Commitments
- **Brand hierarchy:**
  - **Aesthetic-Book** — Main platform name (`https://aesthetic-book.com`, contact email `info@aesthetic-book.com`).
  - **Aesthetic Planner** — Sub-brand for the agenda and automated WhatsApp reminder system (also target WhatsApp Display Name).
  - **Nina** — Name of the 24/7 AI assistant.
- **Voice & tone:** Warm, reassuring, clear Italian tailored to beauty artisans — never cold clinical software jargon, never pushy marketing hype. Soft AI transparency (friendly, never pretending to be human).
- **Existing brand assets:** `public/brand/` (`logo-mark.webp`, `logo-full.webp`, PWA icons), `DESIGN.md` (incumbent "Soft Beauty" design system — left untouched by `init`).
- **Light mode only:** Explicitly scoped to light mode for legibility in bright studio environments (no dark mode).

## Evidence on Hand
- **Confirmed pilot baseline (`Lashesmakerkia_sassuolo`, Sassuolo, MO):**
  - ~1 Instagram DM inquiry/day (mostly after 20:00 and weekends, text-only).
  - ~€50 average ticket.
  - ~30% same-day no-show rate.
  - Near-100% refill return rate (excluding one-off visitors).
  - Studio hours: Mon–Fri, first slot 09:00, last start 18:00 (~20:00 close), 90–120 min average duration, 60 min buffer.
  - Verified live WhatsApp escalation template delivery test (`alert_titolare_escalation_it`).
- **Absences — do NOT fabricate:**
  - €0 MRR (pre-launch, no paying B2B customers yet).
  - No external colleague interviews completed yet (`TC-001` pending).
  - No verified customer testimonials, third-party case studies, review scores, or measured no-show reduction percentages yet.
  - No published pricing claims while pricing remains `TBD`.

## Product Principles
1. **Zero friction for end clients:** Never require clients to download an app or register an account; meet them inside Instagram DM, WhatsApp, and one-tap web links.
2. **Evidence over opinions:** Distinguish real pilot data (chats, bookings, no-shows, payments) from assumptions; never fabricate testimonials, savings claims, or unverified metrics.
3. **Human safety and control first:** Soft AI transparency and mandatory immediate escalation to the operator on physical symptoms, allergies, or disputes.
4. **Simplicity for paper-to-digital operators:** Keep daily workflows fast, scannable, and manageable one-handed between treatments — leave fiscal/SDI complexity to the accountant.
5. **Protect margins and compliance:** Respect Meta's 24h IG window, cap per-message WhatsApp Utility costs, and keep sensitive health/eye data isolated on EU infrastructure.

## Accessibility & Inclusion
- WCAG AA 4.5:1 minimum text contrast, generous mobile touch targets (`44×44px` minimum), visible focus rings, and clear labels/error bindings for form controls (documented in `DESIGN.md`).
- No broader formal certification standard (e.g., WCAG AAA or EN 301 549) established yet.
