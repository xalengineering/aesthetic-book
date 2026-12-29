import React, { useState } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileHeart,
  Link2,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  Button,
  Card,
  PhoneInput,
  Tag,
  TextAreaField,
  TextField,
  buttonClass,
} from "../components/ui";
import { isValidPhoneE164, normalizePhoneE164 } from "../../shared/phone";

interface Props {
  isAuthenticated: boolean;
}

const WAITLIST_EMAIL_REGEX =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const WAITLIST_IG_REGEX = /^[a-zA-Z0-9._]{1,30}$/;

const PILLARS = [
  {
    icon: MessageSquare,
    title: "Promemoria Anti-Buca con Aesthetic Planner",
    description:
      "Messaggi automatici su WhatsApp prima del trattamento con conferma o disdetta anticipata in un tocco, così puoi riempire subito gli orari che si liberano.",
    badge: null,
  },
  {
    icon: Link2,
    title: "Prenotazioni dal Link in Bio, zero app",
    description:
      "Le tue clienti scelgono trattamento singolo o abbinato e orario reale direttamente da Instagram o WhatsApp, senza scaricare nessuna applicazione.",
    badge: null,
  },
  {
    icon: Sparkles,
    title: "Assistente AI \"Nina\" 24/7",
    description:
      "Risponde alle domande frequenti su listino e disponibilità quando hai le mani occupate in cabina, lasciando sempre a te il controllo su allergie o richieste delicate.",
    badge: { label: "In attivazione Beta", tone: "warning" as const },
  },
  {
    icon: TrendingUp,
    title: "Protezione incassi e controllo del tempo",
    description:
      "Panoramica automatica di entrate da agenda, spese dello studio e appuntamenti salvati rispetto ai no-show (strumento gestionale interno non fiscale).",
    badge: null,
  },
  {
    icon: FileHeart,
    title: "Schede tecniche & Privacy GDPR in UE",
    description:
      "Storico trattamenti, note di lavoro, consensi separati e foto prima/dopo custoditi su infrastruttura europea con accesso riservato al tuo studio.",
    badge: null,
  },
];

const PLANNER_STEPS = [
  {
    step: "01",
    title: "Segni in agenda o condividi il link",
    text: "Gestisci trattamenti singoli o combinati con durate reali e regole di preavviso decise da te.",
  },
  {
    step: "02",
    title: "Aesthetic Planner invia il promemoria WhatsApp",
    text: "Nel rispetto del consenso della cliente, invia il riepilogo ufficiale con pulsanti rapidi di conferma o spostamento.",
  },
  {
    step: "03",
    title: "Lavori in cabina senza sorprese",
    text: "Agenda, storico cliente e riepilogo entrate si aggiornano automaticamente a fine trattamento.",
  },
];

const SPECIALTIES = [
  {
    title: "Lashmaker & Brow Artist",
    description:
      "Gestione refill periodici, mappature ciglia, tempi abbinati e note sensibilità organizzate cliente per cliente.",
  },
  {
    title: "Onicotecniche & Nail Studio",
    description:
      "Ricostruzione, refill gel o semipermanente con servizi combinati, senza rincorrere i messaggi la sera.",
  },
  {
    title: "Studi Estetici Indipendenti",
    description:
      "Ordine quotidiano per cabina singola o piccoli team, riducendo le ore vuote senza assumere un centralino.",
  },
];

const FAQS = [
  {
    q: "Cos'è Aesthetic Planner e che legame ha con Aesthetic-Book?",
    a: "Aesthetic Planner è il sistema ufficiale di agenda digitale e promemoria WhatsApp integrato in Aesthetic-Book (aesthetic-book.com). Le tue clienti vedono messaggi chiari e coerenti con lo studio, mentre tu gestisci tutto da un'unica piattaforma.",
  },
  {
    q: "Le mie clienti devono scaricare un'app o creare un account?",
    a: "No. Prenotano dal link in bio direttamente dal browser del telefono e ricevono eventuali promemoria o link di spostamento su WhatsApp.",
  },
  {
    q: "Aesthetic-Book emette fatture elettroniche o scontrini fiscali?",
    a: "No. La sezione Entrate e Uscite è uno strumento privato di controllo gestione interno per misurare il lavoro svolto e gli appuntamenti salvati, senza invii fiscali o SDI: per la fiscalità resta sempre il tuo commercialista.",
  },
  {
    q: "Come vengono protetti i dati delle clienti e i consensi?",
    a: "Database e foto risiedono in Unione Europea con isolamento rigoroso per singolo studio. I promemoria WhatsApp richiedono consenso dedicato e offrono disattivazione immediata in un tocco.",
  },
  {
    q: "Come funziona la Beta Privata su invito?",
    a: "Attiviamo nuovi studi gradualmente per seguire da vicino configurazione listino, orari e canali WhatsApp. L'iscrizione alla lista d'attesa è gratuita e senza impegno.",
  },
];

export default function LandingPage({ isAuthenticated }: Props) {
  const [studioName, setStudioName] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState<"lash" | "nail" | "aesthetics">("lash");
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [instagramHandle, setInstagramHandle] = useState("");
  const [notes, setNotes] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleWaitlistSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const trimmedStudio = studioName.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const cleanedIg = instagramHandle.trim().replace(/^@+/, "");
    const trimmedNotes = notes.trim();

    if (trimmedStudio.length < 2 || trimmedStudio.length > 120) {
      setError("Inserisci il nome del tuo studio (minimo 2 caratteri).");
      return;
    }
    if (!WAITLIST_EMAIL_REGEX.test(trimmedEmail) || trimmedEmail.length > 254) {
      setError("Inserisci un indirizzo email valido.");
      return;
    }
    if (cleanedIg.length > 0 && !WAITLIST_IG_REGEX.test(cleanedIg)) {
      setError("Username Instagram non valido (usa solo lettere, numeri, punti o underscore).");
      return;
    }
    if (whatsappPhone.trim().length > 0) {
      const normalized = normalizePhoneE164(whatsappPhone);
      if (!normalized || !isValidPhoneE164(normalized)) {
        setError("Numero WhatsApp non valido (es. +39 333 1234567).");
        return;
      }
    }
    if (trimmedNotes.length > 400) {
      setError("Le note possono contenere al massimo 400 caratteri.");
      return;
    }
    if (!privacyAccepted) {
      setError("Accetta l'informativa sulla privacy per inviare la richiesta.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "AestheticBook",
        },
        body: JSON.stringify({
          studioName: trimmedStudio,
          email: trimmedEmail,
          category,
          whatsappPhone: whatsappPhone.trim() || undefined,
          instagramHandle: cleanedIg || undefined,
          notes: trimmedNotes || undefined,
          privacy_accepted: true,
          website_url: websiteUrl,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Impossibile inviare la richiesta al momento.");
      }

      setSuccessMessage(
        data.message ||
          "Richiesta ricevuta! Se il tuo studio non era già in lista, ti contatteremo appena sarà disponibile un invito."
      );
      setStudioName("");
      setEmail("");
      setWhatsappPhone("");
      setInstagramHandle("");
      setNotes("");
      setWebsiteUrl("");
      setPrivacyAccepted(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Errore durante l'invio.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Header sticky */}
      <header className="sticky top-0 z-20 border-b border-line bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <a href="#top" className="flex min-w-0 items-center gap-2.5">
            <img
              src="/brand/logo-mark.webp"
              alt="Logo Aesthetic-Book"
              width={40}
              height={40}
              className="h-10 w-10 shrink-0 rounded-xl object-contain"
            />
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-semibold leading-tight text-ink">
                Aesthetic-Book
              </p>
              <p className="truncate text-[11px] font-medium uppercase tracking-wider text-muted">
                Aesthetic Planner · Beauty Management
              </p>
            </div>
          </a>

          <nav
            aria-label="Navigazione principale"
            className="hidden items-center gap-6 text-sm font-medium text-muted md:flex"
          >
            <a href="#pilastri" className="transition hover:text-primary">
              Vantaggi
            </a>
            <a href="#come-funziona" className="transition hover:text-primary">
              Aesthetic Planner
            </a>
            <a href="#faq" className="transition hover:text-primary">
              FAQ
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            {isAuthenticated ? (
              <Link to="/calendar" className={buttonClass("primary")}>
                Vai alla tua Agenda
              </Link>
            ) : (
              <>
                <Link to="/login" className={buttonClass("neutral")}>
                  Accedi
                </Link>
                <a href="#lista-attesa" className={buttonClass("primary")}>
                  Lista d&apos;attesa
                </a>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="border-b border-line bg-gradient-to-b from-blush via-canvas to-canvas px-4 py-12 sm:px-6 sm:py-16 lg:py-20">
          <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <Tag tone="primary">Beta Privata per professioniste beauty · Italia</Tag>

              <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl lg:text-5xl">
                Tu ti prendi cura delle tue clienti. Al resto pensa Aesthetic-Book.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-muted sm:text-lg">
                Con <strong className="font-semibold text-ink">Aesthetic Planner</strong>, il
                sistema di agenda e promemoria WhatsApp di Aesthetic-Book, riduci gli
                appuntamenti saltati, ricevi prenotazioni dal link in bio senza far scaricare
                alcuna app e tieni in ordine la giornata in cabina.
              </p>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <a href="#lista-attesa" className={buttonClass("primary", "px-6")}>
                  Richiedi invito Beta
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a href="#come-funziona" className={buttonClass("secondary", "px-6")}>
                  Scopri Aesthetic Planner
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-medium text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Smartphone className="h-4 w-4 text-primary" />
                  Zero app per le clienti
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquare className="h-4 w-4 text-whatsapp" />
                  Promemoria ufficiali WhatsApp
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-success" />
                  Dati ospitati in UE
                </span>
              </div>
            </div>

            {/* Anteprima UI Soft Beauty in codice */}
            <div className="space-y-4 lg:col-span-6">
              <Card className="border-nude shadow-card">
                <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="grid h-9 w-9 place-items-center rounded-full bg-whatsapp text-on-primary">
                      <MessageSquare className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-ink">Aesthetic Planner</p>
                      <p className="text-[11px] text-muted">
                        Servizio promemoria WhatsApp di Aesthetic-Book
                      </p>
                    </div>
                  </div>
                  <Tag tone="success">Messaggio ufficiale</Tag>
                </div>

                <div className="mt-4 rounded-card border border-line bg-canvas p-4 space-y-3">
                  <p className="text-sm leading-relaxed text-ink">
                    Ciao Giulia, ti ricordiamo il tuo appuntamento per{" "}
                    <strong>Refill Extension Ciglia Volume</strong> domani alle{" "}
                    <strong>15:30</strong>. Puoi confermare o gestire l&apos;orario qui sotto:
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-button border border-success/30 bg-success-bg px-3 py-2 text-xs font-semibold text-success">
                      <Check className="h-4 w-4" />
                      Conferma appuntamento
                    </div>
                    <div className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-button border border-line bg-card px-3 py-2 text-xs font-semibold text-ink">
                      <CalendarClock className="h-4 w-4 text-primary" />
                      Sposta o disdici
                    </div>
                  </div>
                </div>
              </Card>

              <Card className="bg-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-primary" />
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                      Agenda di oggi · Esempio studio
                    </p>
                  </div>
                  <Tag tone="success">Confermato via WhatsApp</Tag>
                </div>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  <div className="rounded-card border border-line bg-canvas p-3">
                    <p className="text-xs font-medium text-muted">10:00 – 11:30</p>
                    <p className="mt-0.5 text-sm font-semibold text-ink">
                      Refill Ciglia Volume
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-success">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confermato · € 65
                    </p>
                  </div>
                  <div className="rounded-card border border-line bg-canvas p-3">
                    <p className="text-xs font-medium text-muted">15:30 – 16:45</p>
                    <p className="mt-0.5 text-sm font-semibold text-ink">
                      Laminazione + Brow
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary">
                      <Clock className="h-3.5 w-3.5" />
                      Promemoria inviato
                    </p>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* I 5 pilastri */}
        <section id="pilastri" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Progettato per il lavoro reale in cabina
            </p>
            <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
              I 5 pilastri del tuo studio sereno
            </h2>
            <p className="text-sm text-muted sm:text-base">
              Meno chat disperse la sera, meno buchi improvvisi in agenda e più chiarezza sui
              risultati del tuo lavoro.
            </p>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.title} className="flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="grid h-10 w-10 place-items-center rounded-card bg-blush text-primary">
                        <Icon className="h-5 w-5" />
                      </div>
                      {item.badge && <Tag tone={item.badge.tone}>{item.badge.label}</Tag>}
                    </div>
                    <h3 className="text-base font-semibold text-ink">{item.title}</h3>
                    <p className="text-sm leading-relaxed text-muted">{item.description}</p>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Sezione Aesthetic Planner */}
        <section
          id="come-funziona"
          className="border-y border-line bg-blush/55 px-4 py-14 sm:px-6 sm:py-16"
        >
          <div className="mx-auto max-w-6xl space-y-8">
            <div className="max-w-3xl space-y-2">
              <Tag tone="primary">Aesthetic Planner</Tag>
              <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
                Come funziona Aesthetic Planner
              </h2>
              <p className="text-sm leading-relaxed text-muted sm:text-base">
                <strong className="font-semibold text-ink">Aesthetic Planner</strong> è il
                sistema di agenda digitale e promemoria WhatsApp integrato nella piattaforma{" "}
                <strong className="font-semibold text-ink">Aesthetic-Book</strong>: accompagna
                ogni appuntamento dalla prenotazione fino al riepilogo in studio.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {PLANNER_STEPS.map((item) => (
                <Card key={item.step} className="space-y-2.5">
                  <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-primary px-2.5 text-xs font-bold text-on-primary">
                    {item.step}
                  </span>
                  <h3 className="text-base font-semibold text-ink">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-muted">{item.text}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Specialità & Prova sociale anonima */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16 space-y-8">
          <div className="grid gap-4 md:grid-cols-3">
            {SPECIALTIES.map((spec) => (
              <Card key={spec.title} className="space-y-2">
                <h3 className="font-display text-lg font-semibold text-ink">{spec.title}</h3>
                <p className="text-sm leading-relaxed text-muted">{spec.description}</p>
              </Card>
            ))}
          </div>

          <Card className="border-nude bg-blush/60">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-card bg-card text-primary border border-line">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-ink">
                    Progettato insieme a professioniste beauty in Italia — pilota operativo attivo
                    in Emilia-Romagna
                  </p>
                  <p className="text-xs text-muted mt-0.5">
                    Ogni funzione nasce dal lavoro quotidiano su agenda reale, refill e gestione
                    delle disdette.
                  </p>
                </div>
              </div>
              <a href="#lista-attesa" className={buttonClass("secondary")}>
                Unisciti al pilota
              </a>
            </div>
          </Card>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-line bg-card/60 px-4 py-14 sm:px-6 sm:py-16">
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="space-y-1.5 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Domande frequenti
              </p>
              <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
                Chiarimenti su Aesthetic-Book e Aesthetic Planner
              </h2>
            </div>

            <div className="space-y-3">
              {FAQS.map((item) => (
                <details
                  key={item.q}
                  className="group rounded-card border border-line bg-card px-5 py-4 shadow-card"
                >
                  <summary className="flex min-h-11 list-none items-center justify-between gap-3 text-sm font-semibold text-ink sm:text-base">
                    <span>{item.q}</span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="mt-3 border-t border-line pt-3 text-sm leading-relaxed text-muted">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Lista d'attesa Beta Privata */}
        <section
          id="lista-attesa"
          className="border-t border-line bg-gradient-to-b from-canvas to-blush/50 px-4 py-14 sm:px-6 sm:py-16"
        >
          <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <Tag tone="primary">Beta Privata su Invito</Tag>
              <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
                Richiedi l&apos;accesso per il tuo studio
              </h2>
              <p className="text-sm leading-relaxed text-muted">
                Durante la Beta Privata attiviamo gli studi su invito per configurare insieme
                listino, regole di prenotazione e promemoria{" "}
                <strong className="font-semibold text-ink">Aesthetic Planner</strong>.
              </p>

              <Card className="space-y-2.5 bg-card">
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Hai già ricevuto un codice invito?
                </p>
                <p className="text-xs leading-relaxed text-muted">
                  Se hai già il tuo codice di attivazione Beta puoi registrare subito il tuo studio
                  oppure accedere alla tua agenda.
                </p>
                <div className="pt-1">
                  <Link to="/login?mode=register" className={buttonClass("secondary")}>
                    Attiva il tuo studio con invito
                  </Link>
                </div>
              </Card>
            </div>

            <Card className="lg:col-span-7 border-nude">
              <form onSubmit={handleWaitlistSubmit} className="space-y-4" noValidate>
                {/* SEC-LP-02: Honeypot cookie-free nascosto agli utenti reali */}
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="website_url">Sito web</label>
                  <input
                    id="website_url"
                    name="website_url"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    label="Nome del tuo studio"
                    required
                    minLength={2}
                    maxLength={120}
                    placeholder="Es. Studio Ciglia Giulia"
                    value={studioName}
                    onChange={(e) => setStudioName(e.target.value)}
                  />
                  <TextField
                    label="Email"
                    type="email"
                    required
                    maxLength={254}
                    placeholder="tuostudio@esempio.it"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <label htmlFor="waitlist-category" className="font-medium">
                      Specialità principale
                    </label>
                    <select
                      id="waitlist-category"
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as "lash" | "nail" | "aesthetics")
                      }
                      className="w-full min-h-[46px] rounded-input border border-field bg-card px-3 py-2.5 text-ink"
                    >
                      <option value="lash">Lashmaker / Sopracciglia</option>
                      <option value="nail">Onicotecnica / Nail</option>
                      <option value="aesthetics">Estetica avanzata / Viso</option>
                    </select>
                  </div>

                  <TextField
                    label="Instagram studio (opzionale)"
                    maxLength={31}
                    placeholder="@tuostudio"
                    value={instagramHandle}
                    onChange={(e) => setInstagramHandle(e.target.value)}
                  />
                </div>

                <div className="grid gap-1.5">
                  <label htmlFor="waitlist-phone" className="font-medium">
                    Numero WhatsApp (opzionale)
                  </label>
                  <PhoneInput
                    id="waitlist-phone"
                    value={whatsappPhone}
                    onChange={setWhatsappPhone}
                    showHint={false}
                  />
                </div>

                <TextAreaField
                  label="Note o città dello studio (opzionale)"
                  rows={3}
                  maxLength={400}
                  placeholder="Es. Lavoro su appuntamento a Modena, vorrei ridurre le buche sui refill..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />

                <label className="flex items-start gap-2.5 text-xs leading-relaxed text-muted">
                  <input
                    type="checkbox"
                    required
                    checked={privacyAccepted}
                    onChange={(e) => setPrivacyAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-field text-primary"
                  />
                  <span>
                    Ho letto l&apos;informativa nella{" "}
                    <Link to="/privacy" className="font-medium text-primary underline">
                      Privacy Policy
                    </Link>{" "}
                    e acconsento al trattamento dei dati per essere ricontattata in merito
                    all&apos;invito Beta (conservazione massima 12 mesi).
                  </span>
                </label>

                {error && (
                  <div
                    role="alert"
                    className="rounded-card border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger"
                  >
                    {error}
                  </div>
                )}

                {successMessage && (
                  <div
                    aria-live="polite"
                    className="rounded-card border border-success/30 bg-success-bg px-3.5 py-2.5 text-xs font-medium text-success"
                  >
                    {successMessage}
                  </div>
                )}

                <Button type="submit" disabled={submitting} className="w-full">
                  {submitting ? "Invio in corso..." : "Invia richiesta in lista d'attesa"}
                </Button>
              </form>
            </Card>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-line bg-card px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="font-display text-base font-semibold text-ink">
              Aesthetic-Book · Aesthetic Planner
            </p>
            <p className="text-xs text-muted">
              Aesthetic Planner è il sistema di agenda digitale e promemoria WhatsApp di
              Aesthetic-Book.
            </p>
            <p className="inline-flex items-center gap-1.5 text-xs text-muted">
              <Lock className="h-3.5 w-3.5 text-primary" />
              Dati ospitati in Unione Europea · Progettato in Italia
            </p>
          </div>

          <div className="flex flex-col gap-2 text-xs sm:items-end">
            <a
              href="mailto:info@aesthetic-book.com"
              className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
            >
              <Mail className="h-3.5 w-3.5" />
              info@aesthetic-book.com
            </a>
            <div className="flex flex-wrap items-center gap-4 text-muted">
              <Link to="/login" className="hover:text-primary">
                Accedi
              </Link>
              <Link to="/login?mode=register" className="hover:text-primary">
                Attiva con invito
              </Link>
              <a href="#lista-attesa" className="hover:text-primary">
                Lista d&apos;attesa
              </a>
              <Link to="/privacy" className="hover:text-primary">
                Privacy Policy
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
