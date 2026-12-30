import React, { useEffect, useRef, useState } from "react";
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
  SegmentedControl,
  SelectField,
  Tag,
  TextAreaField,
  TextField,
  buttonClass,
} from "../components/ui";
import { isValidPhoneE164, normalizePhoneE164 } from "../../shared/phone";

interface Props {
  isAuthenticated: boolean;
}

const WAITLIST_DRAFT_KEY = "ab_waitlist_draft_v1";
const WAITLIST_EMAIL_REGEX =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const WAITLIST_IG_REGEX = /^[a-zA-Z0-9._]{1,30}$/;

type WaitlistFieldKey =
  | "studioName"
  | "email"
  | "instagramHandle"
  | "whatsappPhone"
  | "notes"
  | "privacyAccepted";

type WaitlistFieldErrors = Partial<Record<WaitlistFieldKey, string>>;

interface WaitlistDraft {
  studioName?: string;
  email?: string;
  category?: "lash" | "nail" | "aesthetics";
  whatsappPhone?: string;
  instagramHandle?: string;
  notes?: string;
  showOptional?: boolean;
}

function normalizeInstagramHandle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const withoutUrl = trimmed.replace(
    /^https?:\/\/(?:www\.)?instagram\.com\//i,
    ""
  );
  const firstSegment = withoutUrl.split(/[/?#]/)[0] || "";
  return firstSegment.replace(/^@+/, "");
}

function readDraft(): WaitlistDraft {
  try {
    const raw = window.sessionStorage.getItem(WAITLIST_DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as WaitlistDraft;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveDraft(draft: WaitlistDraft): void {
  try {
    window.sessionStorage.setItem(WAITLIST_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage errors (e.g. private browsing)
  }
}

function clearDraft(): void {
  try {
    window.sessionStorage.removeItem(WAITLIST_DRAFT_KEY);
  } catch {
    // Ignore storage errors
  }
}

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
    title: "Assistente AI \"Nina\" 24/7 con stop di sicurezza",
    description:
      "Si presenta con chiarezza come assistente digitale e risponde su listino e disponibilità quando lavori. Su allergie, rossore agli occhi o contestazioni si ferma subito e ti avvisa.",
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
      "Storico trattamenti, note sensibilità, consensi separati e foto prima/dopo custoditi su infrastruttura europea con accesso riservato al tuo studio.",
    badge: null,
  },
];

const PLANNER_STEPS = [
  {
    title: "Segni in agenda o condividi il link",
    text: "Gestisci trattamenti singoli o combinati con durate reali e regole di preavviso decise da te.",
  },
  {
    title: "Il promemoria parte su WhatsApp",
    text: "Nel rispetto del consenso della cliente, invia il riepilogo ufficiale con pulsanti rapidi di conferma o spostamento.",
  },
  {
    title: "Lavori in cabina senza sorprese",
    text: "Agenda, storico cliente e riepilogo entrate si aggiornano automaticamente a fine trattamento.",
  },
];

const SPECIALTIES: Array<{
  key: "lash" | "nail" | "aesthetics";
  label: string;
  title: string;
  description: string;
  cardTitle: string;
  fields: Array<{ label: string; value: string }>;
}> = [
  {
    key: "lash",
    label: "Lashmaker",
    title: "Lashmaker & Brow Artist",
    description:
      "Gestione refill periodici, mappature ciglia, tempi abbinati e note sensibilità organizzate cliente per cliente.",
    cardTitle: "Scheda Ciglia · Giulia R.",
    fields: [
      { label: "Curvatura", value: "CC / D morbido" },
      { label: "Lunghezze", value: "8 – 10 – 12 – 11 mm" },
      { label: "Spessore & Colla", value: "0.07 · Lotto 04/26" },
      { label: "Sensibilità (Art. 9)", value: "Occhio sensibile ai fumi" },
    ],
  },
  {
    key: "nail",
    label: "Onicotecnica",
    title: "Onicotecniche & Nail Studio",
    description:
      "Ricostruzione, refill gel o semipermanente con servizi combinati, senza rincorrere i messaggi la sera.",
    cardTitle: "Scheda Unghie · Martina V.",
    fields: [
      { label: "Forma", value: "Mandorla corta" },
      { label: "Base & Gel", value: "Builder Lattiginoso" },
      { label: "Durata refill", value: "75 min (abbinabile)" },
      { label: "Note cabina", value: "Cuticole delicate" },
    ],
  },
  {
    key: "aesthetics",
    label: "Estetica",
    title: "Studi Estetici Indipendenti",
    description:
      "Ordine quotidiano per cabina singola o piccoli team, riducendo le ore vuote senza assumere un centralino.",
    cardTitle: "Scheda Estetica · Elena B.",
    fields: [
      { label: "Tipo pelle", value: "Mista reattiva" },
      { label: "Trattamento", value: "Pulizia viso + Siero lenitivo" },
      { label: "Pausa cabina", value: "30 min tra appuntamenti" },
      { label: "Promemoria WA", value: "Attivo 24h prima" },
    ],
  },
];

const FAQS = [
  {
    q: "Cos'è Aesthetic Planner e che legame ha con Aesthetic-Book?",
    a: "Aesthetic Planner è il modulo ufficiale di agenda digitale e promemoria WhatsApp integrato in Aesthetic-Book (aesthetic-book.com): le tue clienti ricevono messaggi chiari e coerenti, mentre tu gestisci tutto da un'unica app.",
  },
  {
    q: "Le mie clienti devono scaricare un'app o creare un account?",
    a: "No. Prenotano dal link in bio direttamente dal browser del telefono e ricevono eventuali promemoria o link di spostamento su WhatsApp.",
  },
  {
    q: "Come si comporta l'assistente Nina su allergie o lamentele?",
    a: "Nina si presenta sempre come assistente digitale (trasparenza AI) e gestisce domande di listino e disponibilità. Appena rileva sintomi fisici (es. rossore, bruciore, gonfiore, allergie) o contestazioni, interrompe le risposte automatiche e ti manda subito un avviso.",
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
    a: "Attiviamo nuovi studi gradualmente per seguire da vicino configurazione listino, orari e canali WhatsApp. L'iscrizione alla lista d'attesa è gratuita e senza impegno (nessuna carta richiesta).",
  },
];

export default function LandingPage({ isAuthenticated }: Props) {
  const initialDraft = readDraft();

  const [studioName, setStudioName] = useState(initialDraft.studioName || "");
  const [email, setEmail] = useState(initialDraft.email || "");
  const [category, setCategory] = useState<"lash" | "nail" | "aesthetics">(
    initialDraft.category || "lash"
  );
  const [whatsappPhone, setWhatsappPhone] = useState(initialDraft.whatsappPhone || "");
  const [instagramHandle, setInstagramHandle] = useState(initialDraft.instagramHandle || "");
  const [notes, setNotes] = useState(initialDraft.notes || "");
  const [showOptional, setShowOptional] = useState(
    Boolean(
      initialDraft.showOptional ||
        initialDraft.instagramHandle ||
        initialDraft.whatsappPhone ||
        initialDraft.notes
    )
  );
  const [honeypotRef, setHoneypotRef] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [activeSpecialty, setActiveSpecialty] = useState<"lash" | "nail" | "aesthetics">("lash");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<WaitlistFieldErrors>({});
  const [submittedInfo, setSubmittedInfo] = useState<{
    studioName: string;
    email: string;
    message: string;
  } | null>(null);

  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (submittedInfo) return;
    if (!studioName && !email && !whatsappPhone && !instagramHandle && !notes) {
      clearDraft();
      return;
    }
    saveDraft({
      studioName,
      email,
      category,
      whatsappPhone,
      instagramHandle,
      notes,
      showOptional,
    });
  }, [studioName, email, category, whatsappPhone, instagramHandle, notes, showOptional, submittedInfo]);

  function clearFieldError(key: WaitlistFieldKey) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function handleInstagramChange(raw: string) {
    clearFieldError("instagramHandle");
    if (/instagram\.com/i.test(raw)) {
      setInstagramHandle(normalizeInstagramHandle(raw));
      return;
    }
    setInstagramHandle(raw);
  }

  function handleResetForm() {
    setSubmittedInfo(null);
    setSubmitError(null);
    setFieldErrors({});
  }

  async function handleWaitlistSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    const trimmedStudio = studioName.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const cleanedIg = normalizeInstagramHandle(instagramHandle);
    const trimmedNotes = notes.trim();
    const nextErrors: WaitlistFieldErrors = {};

    if (trimmedStudio.length < 2 || trimmedStudio.length > 120) {
      nextErrors.studioName = "Inserisci il nome del tuo studio (minimo 2 caratteri).";
    }
    if (!WAITLIST_EMAIL_REGEX.test(trimmedEmail) || trimmedEmail.length > 254) {
      nextErrors.email = "Inserisci un indirizzo email valido (es. nome@tuostudio.it).";
    }
    if (cleanedIg.length > 0 && !WAITLIST_IG_REGEX.test(cleanedIg)) {
      nextErrors.instagramHandle =
        "Usa solo lo username Instagram (lettere, numeri, punti o underscore, max 30 caratteri).";
    }
    if (whatsappPhone.trim().length > 0) {
      const normalized = normalizePhoneE164(whatsappPhone);
      if (!normalized || !isValidPhoneE164(normalized)) {
        nextErrors.whatsappPhone =
          "Numero WhatsApp non valido (inserisci almeno 7 cifre dopo il prefisso, es. 333 1234567).";
      }
    }
    if (trimmedNotes.length > 400) {
      nextErrors.notes = "Le note possono contenere al massimo 400 caratteri.";
    }
    if (!privacyAccepted) {
      nextErrors.privacyAccepted =
        "Accetta l'informativa sulla privacy per inviare la richiesta.";
    }

    setFieldErrors(nextErrors);
    const errorKeys = Object.keys(nextErrors) as WaitlistFieldKey[];
    if (errorKeys.length > 0) {
      if (
        (nextErrors.instagramHandle || nextErrors.whatsappPhone || nextErrors.notes) &&
        !showOptional
      ) {
        setShowOptional(true);
      }
      requestAnimationFrame(() => {
        const firstInvalid = formRef.current?.querySelector<HTMLElement>(
          '[aria-invalid="true"]'
        );
        firstInvalid?.focus();
      });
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
          whatsappPhone: showOptional ? whatsappPhone.trim() || undefined : undefined,
          instagramHandle: showOptional ? cleanedIg || undefined : undefined,
          notes: showOptional ? trimmedNotes || undefined : undefined,
          privacy_accepted: true,
          ab_hp_ref: honeypotRef,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        if (res.status === 429) {
          const retryAfter = res.headers.get("Retry-After");
          const waitHint = retryAfter
            ? ` Riprova tra circa ${Math.max(1, Math.ceil(Number(retryAfter) / 60))} min.`
            : " Riprova più tardi.";
          setSubmitError(`Troppe richieste inviate in poco tempo.${waitHint}`);
          return;
        }
        setSubmitError(
          data.error ||
            "Non è stato possibile inviare la richiesta al momento. Riprova tra poco o scrivici a info@aesthetic-book.com."
        );
        return;
      }

      clearDraft();
      setSubmittedInfo({
        studioName: trimmedStudio,
        email: trimmedEmail,
        message:
          data.message ||
          "Richiesta ricevuta! Se il tuo studio non era già in lista, ti contatteremo via email appena sarà disponibile un invito.",
      });
      setStudioName("");
      setEmail("");
      setWhatsappPhone("");
      setInstagramHandle("");
      setNotes("");
      setShowOptional(false);
      setHoneypotRef("");
      setPrivacyAccepted(false);
      setFieldErrors({});
    } catch {
      setSubmitError(
        "Connessione assente o instabile. Controlla internet e riprova, oppure scrivici a info@aesthetic-book.com."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a
        href="#top"
        className="fixed left-4 top-4 z-50 -translate-y-24 rounded-button bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition-transform focus:translate-y-0"
      >
        Salta al contenuto principale
      </a>

      {/* Header sticky */}
      <header className="sticky top-0 z-20 border-b border-line bg-card/95 px-4 backdrop-blur-sm sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 py-3 sm:gap-3">
          <a href="#top" className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <img
              src="/brand/logo-mark.webp"
              alt="Logo Aesthetic-Book"
              width={44}
              height={44}
              className="h-9 w-9 shrink-0 rounded-xl object-contain sm:h-11 sm:w-11"
            />
            <div className="min-w-0">
              <p className="truncate font-display text-base font-semibold leading-tight text-primary-strong sm:text-xl">
                Aesthetic-Book
              </p>
              <p className="hidden truncate text-xs font-medium uppercase tracking-wider text-muted sm:block">
                Aesthetic Planner · Studio Beauty
              </p>
            </div>
          </a>

          <nav
            aria-label="Navigazione principale"
            className="hidden items-center gap-6 text-sm font-medium text-muted md:flex"
          >
            <a href="#pilastri" className="transition-colors hover:text-primary">
              Vantaggi
            </a>
            <a href="#come-funziona" className="transition-colors hover:text-primary">
              Come funziona
            </a>
            <a href="#faq" className="transition-colors hover:text-primary">
              FAQ
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {isAuthenticated ? (
              <Link to="/calendar" className={buttonClass("primary", "px-3 sm:px-4")}>
                Vai alla tua Agenda
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className={buttonClass("neutral", "px-2.5 text-xs sm:px-4 sm:text-sm")}
                >
                  Accedi
                </Link>
                <a
                  href="#lista-attesa"
                  className={buttonClass("primary", "px-3 text-xs sm:px-4 sm:text-sm")}
                >
                  <span className="sm:hidden">Lista Beta</span>
                  <span className="hidden sm:inline">Lista d&apos;attesa</span>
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
                Riduci gli appuntamenti saltati con i promemoria WhatsApp di{" "}
                <strong className="font-semibold text-ink">Aesthetic Planner</strong>, ricevi
                prenotazioni dal link in bio senza far scaricare alcuna app e lascia che{" "}
                <strong className="font-semibold text-ink">Nina</strong> gestisca le richieste
                ripetitive quando lavori in cabina.
              </p>

              <div className="space-y-2.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  {isAuthenticated ? (
                    <Link to="/calendar" className={buttonClass("primary", "px-6")}>
                      Vai alla tua Agenda
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  ) : (
                    <a href="#lista-attesa" className={buttonClass("primary", "px-6")}>
                      Richiedi invito Beta
                      <ArrowRight className="h-4 w-4" />
                    </a>
                  )}
                  <a href="#come-funziona" className={buttonClass("secondary", "px-6")}>
                    Come funziona
                  </a>
                </div>
                {!isAuthenticated && (
                  <p className="text-xs font-medium text-muted">
                    Gratuito durante la Beta · nessuna carta richiesta · inviti graduali su
                    approvazione.
                  </p>
                )}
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

            {/* Anteprima smartphone studio (illustrativa, non interattiva) */}
            <figure
              className="lg:col-span-6"
              role="img"
              aria-label="Esempio illustrativo di promemoria WhatsApp e agenda"
            >
              <div className="mx-auto max-w-md rounded-[28px] border border-nude bg-card p-5 shadow-card space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="grid h-9 w-9 place-items-center rounded-full bg-whatsapp text-on-primary">
                      <MessageSquare className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-ink">Aesthetic Planner</p>
                      <p className="text-xs text-muted">
                        Promemoria WhatsApp · esempio
                      </p>
                    </div>
                  </div>
                  <Tag tone="success">24h prima</Tag>
                </div>

                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none rounded-button bg-canvas p-3.5 space-y-2.5"
                >
                  <p className="text-sm leading-relaxed text-ink">
                    Ciao Giulia, ti ricordiamo il tuo appuntamento per{" "}
                    <strong>Refill Extension Ciglia Volume</strong> domani alle{" "}
                    <strong>15:30</strong>.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-button bg-success-bg px-3 py-1.5 text-xs font-semibold text-success">
                      <Check className="h-3.5 w-3.5" />
                      Conferma presenza
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-button bg-neutral-bg px-3 py-1.5 text-xs font-medium text-muted">
                      <CalendarClock className="h-3.5 w-3.5 text-primary" />
                      Sposta orario
                    </span>
                  </div>
                </div>

                <div className="border-t border-line pt-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-primary" />
                      Agenda di oggi
                    </span>
                    <span className="text-primary">Link in bio attivo</span>
                  </div>
                  <div className="divide-y divide-line">
                    <div className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-ink">Refill Ciglia Volume</p>
                        <p className="text-muted tabular-nums">10:00 – 11:30</p>
                      </div>
                      <span className="font-semibold text-success tabular-nums">Confermato · € 65</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-ink">Laminazione + Brow</p>
                        <p className="text-muted tabular-nums">15:30 – 16:45</p>
                      </div>
                      <span className="font-medium text-primary">Da link bio</span>
                    </div>
                  </div>
                </div>
              </div>
            </figure>
          </div>
        </section>

        {/* I 5 pilastri */}
        <section id="pilastri" className="px-4 py-14 sm:px-6 sm:py-16">
          <div className="mx-auto max-w-6xl space-y-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
                I 5 pilastri del tuo studio sereno
              </h2>
              <p className="text-sm text-muted sm:text-base">
                Meno chat disperse la sera, meno buchi improvvisi in agenda e più chiarezza sui
                risultati del tuo lavoro in cabina.
              </p>
            </div>

            <div className="grid gap-8 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-6">
                {PILLARS.slice(0, 2).map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="rounded-card border border-nude bg-blush/45 p-5 sm:p-6 space-y-2.5"
                    >
                      <div className="flex items-center gap-2 text-primary">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="text-xs font-semibold uppercase tracking-wide">
                          Cuore dello studio
                        </span>
                      </div>
                      <h3 className="font-display text-xl font-semibold text-ink">{item.title}</h3>
                      <p className="text-sm leading-relaxed text-muted">{item.description}</p>
                    </div>
                  );
                })}
              </div>

              <div className="divide-y divide-line border-y border-line lg:col-span-6">
                {PILLARS.slice(2).map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="py-5 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="inline-flex items-center gap-2 text-base font-semibold text-ink">
                          <Icon className="h-4 w-4 text-primary shrink-0" />
                          {item.title}
                        </h3>
                        {item.badge && <Tag tone={item.badge.tone}>{item.badge.label}</Tag>}
                      </div>
                      <p className="text-sm leading-relaxed text-muted">{item.description}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Sezione Come funziona */}
        <section
          id="come-funziona"
          className="border-y border-line bg-blush/55 px-4 py-14 sm:px-6 sm:py-16"
        >
          <div className="mx-auto max-w-6xl space-y-8">
            <div className="max-w-3xl space-y-2">
              <Tag tone="primary">Flusso quotidiano</Tag>
              <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
                Come funziona Aesthetic Planner dentro Aesthetic-Book
              </h2>
              <p className="text-sm leading-relaxed text-muted sm:text-base">
                Ogni appuntamento passa in modo naturale dal link in bio fino al promemoria
                WhatsApp e al riepilogo interno a fine trattamento, senza app da far scaricare.
              </p>
            </div>

            <ol className="grid gap-8 border-t border-nude pt-6 md:grid-cols-3">
              {PLANNER_STEPS.map((item, idx) => (
                <li key={item.title} className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                    Passo {idx + 1}
                  </p>
                  <h3 className="text-base font-semibold text-ink">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-muted">{item.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Specialità & Prova sociale anonima */}
        <section className="px-4 py-14 sm:px-6 sm:py-16">
          <div className="mx-auto max-w-6xl space-y-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-xl space-y-2">
                <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
                  Pensato per il tuo tipo di studio
                </h2>
                <p className="text-sm text-muted sm:text-base">
                  Schede tecniche modulari e durate abbinate che si adattano a chi lavora da sola
                  su appuntamento.
                </p>
              </div>
              <SegmentedControl
                label="Scegli specialità"
                value={activeSpecialty}
                onChange={setActiveSpecialty}
                options={SPECIALTIES.map((s) => ({ value: s.key, label: s.label }))}
              />
            </div>

            {(() => {
              const current =
                SPECIALTIES.find((s) => s.key === activeSpecialty) ?? SPECIALTIES[0];
              return (
                <div className="grid gap-6 rounded-card border border-line bg-card p-5 sm:p-7 md:grid-cols-12 md:items-center">
                  <div className="space-y-2 md:col-span-5">
                    <h3 className="font-display text-xl font-semibold text-ink">{current.title}</h3>
                    <p className="text-sm leading-relaxed text-muted">{current.description}</p>
                  </div>
                  <div className="border-t border-line pt-5 md:border-t-0 md:border-l md:pl-7 md:pt-0 md:col-span-7">
                    <p className="border-b border-line pb-2 text-xs font-semibold uppercase tracking-wide text-primary">
                      {current.cardTitle}
                    </p>
                    <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {current.fields.map((f) => (
                        <div key={f.label} className="rounded-button bg-canvas px-3 py-2">
                          <dt className="text-xs font-medium text-muted">{f.label}</dt>
                          <dd className="text-xs font-semibold text-ink mt-0.5">{f.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>
              );
            })()}

            <Card className="border-nude bg-blush/60">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-card border border-line bg-card text-primary">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Progettato insieme a professioniste beauty in Italia — pilota operativo attivo
                      in Emilia-Romagna
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      Ogni funzione nasce dal lavoro quotidiano su agenda reale, refill e gestione
                      delle disdette.
                    </p>
                  </div>
                </div>
                {isAuthenticated ? (
                  <Link to="/calendar" className={buttonClass("secondary")}>
                    Apri la tua Agenda
                  </Link>
                ) : (
                  <a href="#lista-attesa" className={buttonClass("secondary")}>
                    Unisciti al pilota
                  </a>
                )}
              </div>
            </Card>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-line bg-card/60 px-4 py-14 sm:px-6 sm:py-16">
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="space-y-1.5 text-center">
              <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
                Domande frequenti
              </h2>
              <p className="text-sm text-muted">
                Chiarimenti su agenda, promemoria, assistente AI e privacy.
              </p>
            </div>

            <div className="space-y-3">
              {FAQS.map((item) => (
                <details
                  key={item.q}
                  className="group rounded-card border border-line bg-card px-5 py-4 shadow-card"
                >
                  <summary className="flex min-h-11 list-none items-center justify-between gap-3 text-sm font-semibold text-ink transition-colors hover:text-primary sm:text-base">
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
            <div className="order-last space-y-4 lg:order-none lg:col-span-5">
              <Tag tone="primary">Beta Privata su Invito</Tag>
              <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
                {isAuthenticated
                  ? "Il tuo studio è già attivo"
                  : "Richiedi l'accesso per il tuo studio"}
              </h2>
              <p className="text-sm leading-relaxed text-muted">
                {isAuthenticated
                  ? "Puoi gestire appuntamenti, clienti e impostazioni direttamente dalla tua agenda."
                  : "Gratuito durante la Beta e senza carta richiesta: attiviamo gli studi su invito per configurare insieme listino, regole di prenotazione e promemoria WhatsApp."}
              </p>

              <Card className="space-y-2.5 bg-card">
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                  {isAuthenticated ? "Accesso rapido" : "Hai già ricevuto un codice invito?"}
                </p>
                <p className="text-xs leading-relaxed text-muted">
                  {isAuthenticated
                    ? "Torna subito alla schermata operativa del tuo studio."
                    : "Se hai già il tuo codice di attivazione Beta puoi registrare subito il tuo studio oppure accedere alla tua agenda."}
                </p>
                <div className="pt-1">
                  {isAuthenticated ? (
                    <Link to="/calendar" className={buttonClass("secondary")}>
                      Vai alla tua Agenda
                    </Link>
                  ) : (
                    <Link to="/login?mode=register" className={buttonClass("secondary")}>
                      Attiva il tuo studio con invito
                    </Link>
                  )}
                </div>
              </Card>
            </div>

            {isAuthenticated ? (
              <Card className="flex flex-col justify-center gap-4 border-nude lg:col-span-7">
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-success-bg text-success">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-ink">
                      Sei già connessa al tuo studio
                    </h3>
                    <p className="text-sm text-muted">
                      Non devi iscriverti alla lista d&apos;attesa. Puoi tornare subito alla
                      tua agenda per gestire gli appuntamenti di oggi.
                    </p>
                  </div>
                </div>
                <div>
                  <Link to="/calendar" className={buttonClass("primary")}>
                    Vai alla tua Agenda
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </Card>
            ) : submittedInfo ? (
              <Card
                role="status"
                aria-live="polite"
                className="flex flex-col justify-center gap-4 border-nude lg:col-span-7"
              >
                <div className="flex items-start gap-3">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-success-bg text-success">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-display text-xl font-semibold text-ink">
                      Richiesta ricevuta
                    </h3>
                    <p className="text-sm leading-relaxed text-ink">
                      {submittedInfo.message}
                    </p>
                    <p className="text-xs leading-relaxed text-muted">
                      Riferimento indicato:{" "}
                      <strong className="font-semibold text-ink">
                        {submittedInfo.studioName}
                      </strong>{" "}
                      ({submittedInfo.email}). Ti scriveremo via email appena si libera un
                      posto in Beta.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button type="button" variant="secondary" onClick={handleResetForm}>
                    Invia richiesta per un altro studio
                  </Button>
                </div>
              </Card>
            ) : (
              <Card className="border-nude lg:col-span-7">
                <form
                  ref={formRef}
                  onSubmit={handleWaitlistSubmit}
                  className="space-y-4"
                  noValidate
                >
                  {/* SEC-LP-02: Honeypot cookie-free neutrale anti-autofill */}
                  <div className="sr-only" aria-hidden="true">
                    <input
                      id="ab_hp_ref"
                      name="ab_hp_ref"
                      type="text"
                      tabIndex={-1}
                      autoComplete="new-password"
                      value={honeypotRef}
                      onChange={(e) => setHoneypotRef(e.target.value)}
                    />
                  </div>

                  <p className="text-xs text-muted">
                    I campi contrassegnati con <span className="font-semibold text-ink">*</span>{" "}
                    sono obbligatori.
                  </p>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      label="Nome del tuo studio *"
                      required
                      autoComplete="organization"
                      minLength={2}
                      maxLength={120}
                      placeholder="Es. Studio Ciglia Giulia"
                      value={studioName}
                      error={fieldErrors.studioName}
                      onChange={(e) => {
                        clearFieldError("studioName");
                        setStudioName(e.target.value);
                      }}
                    />
                    <TextField
                      label="Email *"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      required
                      maxLength={254}
                      placeholder="tuostudio@esempio.it"
                      value={email}
                      error={fieldErrors.email}
                      onChange={(e) => {
                        clearFieldError("email");
                        setEmail(e.target.value);
                      }}
                    />
                  </div>

                  <SelectField
                    label="Specialità principale *"
                    id="waitlist-category"
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as "lash" | "nail" | "aesthetics")
                    }
                  >
                    <option value="lash">Lashmaker / Sopracciglia</option>
                    <option value="nail">Onicotecnica / Nail</option>
                    <option value="aesthetics">Estetica avanzata / Viso</option>
                  </SelectField>

                  <div className="border-y border-line py-2">
                    <button
                      type="button"
                      aria-expanded={showOptional}
                      aria-controls="waitlist-optional-fields"
                      onClick={() => setShowOptional((prev) => !prev)}
                      className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-sm font-medium text-ink transition-colors hover:text-primary"
                    >
                      <span>Aggiungi Instagram, WhatsApp o città (opzionale)</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-muted transition-transform ${
                          showOptional ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {showOptional && (
                      <div id="waitlist-optional-fields" className="mt-2 space-y-4 pb-2 pt-2">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <TextField
                            label="Instagram studio"
                            hint="Solo username, es. @tuostudio"
                            maxLength={120}
                            placeholder="@tuostudio"
                            value={instagramHandle}
                            error={fieldErrors.instagramHandle}
                            onChange={(e) => handleInstagramChange(e.target.value)}
                          />

                          <div className="grid gap-1.5">
                            <label htmlFor="waitlist-phone" className="font-medium">
                              Numero WhatsApp
                            </label>
                            <PhoneInput
                              id="waitlist-phone"
                              value={whatsappPhone}
                              error={fieldErrors.whatsappPhone}
                              onChange={(val) => {
                                clearFieldError("whatsappPhone");
                                setWhatsappPhone(val);
                              }}
                              showHint
                              autoComplete="tel"
                            />
                          </div>
                        </div>

                        <TextAreaField
                          label="Note o città dello studio"
                          rows={3}
                          maxLength={400}
                          placeholder="Es. Lavoro su appuntamento a Modena, vorrei ridurre le buche sui refill..."
                          value={notes}
                          error={fieldErrors.notes}
                          onChange={(e) => {
                            clearFieldError("notes");
                            setNotes(e.target.value);
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex min-h-11 items-start gap-3">
                      <input
                        id="waitlist-privacy"
                        type="checkbox"
                        required
                        checked={privacyAccepted}
                        aria-invalid={Boolean(fieldErrors.privacyAccepted) || undefined}
                        aria-describedby={
                          fieldErrors.privacyAccepted ? "waitlist-privacy-err" : undefined
                        }
                        onChange={(e) => {
                          clearFieldError("privacyAccepted");
                          setPrivacyAccepted(e.target.checked);
                        }}
                        className="mt-1 h-5 w-5 shrink-0 rounded border-field accent-primary"
                      />
                      <p className="text-[13px] leading-relaxed text-muted">
                        <label htmlFor="waitlist-privacy" className="cursor-pointer">
                          Accetto il trattamento dei dati per essere ricontattata riguardo
                          all&apos;invito Beta (conservazione massima 12 mesi) secondo la{" "}
                        </label>
                        <Link
                          to="/privacy"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-primary underline"
                        >
                          Privacy Policy
                          <span className="sr-only"> (si apre in una nuova scheda)</span>
                        </Link>
                        .
                      </p>
                    </div>
                    {fieldErrors.privacyAccepted && (
                      <small
                        id="waitlist-privacy-err"
                        role="alert"
                        className="block text-xs text-danger"
                      >
                        {fieldErrors.privacyAccepted}
                      </small>
                    )}
                    <p className="text-xs text-muted">
                      Puoi chiedere la cancellazione dalla lista in qualsiasi momento scrivendo a{" "}
                      <a
                        href="mailto:info@aesthetic-book.com"
                        className="font-medium text-primary underline"
                      >
                        info@aesthetic-book.com
                      </a>
                      .
                    </p>
                  </div>

                  {submitError && (
                    <div
                      role="alert"
                      className="rounded-card border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger"
                    >
                      {submitError}
                    </div>
                  )}

                  <Button type="submit" disabled={submitting} className="w-full">
                    {submitting ? "Invio in corso..." : "Invia richiesta in lista d'attesa"}
                  </Button>
                </form>
              </Card>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-line bg-card px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="font-display text-base font-semibold text-primary-strong">
              Aesthetic-Book · Aesthetic Planner
            </p>
            <p className="text-xs text-muted">
              Agenda digitale, link in bio e promemoria WhatsApp per professioniste beauty.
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
