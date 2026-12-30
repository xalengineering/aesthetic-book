import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useParams, Link } from "react-router";
import { Calendar, Check, CheckCircle2, Clock, Copy, Download } from "lucide-react";
import { apiFetch, formatEuro } from "../lib/api";
import type { OpeningHours, ServiceItem, StudioClosureEntry } from "../../shared/types";
import { computeServicesBundle, formatDurationLabel } from "../../shared/services";
import { buildAppointmentIcs, getUpcomingOpenDates, toLocalDateInput } from "../../shared/date";
import { copyToClipboard } from "../../shared/clipboard";
import { isValidPhoneE164 } from "../../shared/phone";
import { Button, Card, EmptyState, PhoneInput, TextField } from "../components/ui";

interface PublicStudioInfo {
  name: string;
  slug: string;
  category: string;
  opening_hours?: OpeningHours;
  booking_rules?: {
    min_advance_hours?: number;
    max_advance_days?: number;
    closed_dates?: string[];
    closures?: StudioClosureEntry[];
  };
}

interface SlotItem {
  starts_at: string;
  ends_at: string;
  label_local: string;
}

function formatItalianDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(parsed);
}

function formatChipDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(parsed);
}

function getNotesPlaceholder(category?: string): string {
  if (category === "nail") {
    return "Es. hai già gel o semipermanente da rimuovere o preferenze di forma?";
  }
  if (category === "aesthetics") {
    return "Es. pelle sensibile, allergie o esigenze particolari?";
  }
  return "Es. hai già extension fatte altrove o porti lenti a contatto?";
}

function getItalianHour(labelLocal: string): number {
  const hour = Number.parseInt(labelLocal.split(":")[0] || "0", 10);
  return Number.isFinite(hour) ? hour : 0;
}

export default function PublicBookingPage() {
  const { slug } = useParams<{ slug: string }>();
  const phoneId = useId();
  const [studio, setStudio] = useState<PublicStudioInfo | null>(null);
  const [loadingStudio, setLoadingStudio] = useState(true);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [dateStr, setDateStr] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return toLocalDateInput(tomorrow);
  });
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [closureLabel, setClosureLabel] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<SlotItem | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [waReminderConsent, setWaReminderConsent] = useState(false);
  const [bookedToken, setBookedToken] = useState<string | null>(null);
  const [bookedWithWa, setBookedWithWa] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [submitting, setSubmitting] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fullNameError, setFullNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [privacyError, setPrivacyError] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const step2Ref = useRef<HTMLDivElement | null>(null);
  const step3Ref = useRef<HTMLDivElement | null>(null);

  const upcomingOpenDates = useMemo(() => {
    if (!studio) return [];
    return getUpcomingOpenDates({
      openingHours: studio.opening_hours,
      closures: studio.booking_rules?.closures,
      closedDates: studio.booking_rules?.closed_dates,
      minAdvanceHours: studio.booking_rules?.min_advance_hours ?? 48,
      maxAdvanceDays: studio.booking_rules?.max_advance_days ?? 30,
      count: 7,
    });
  }, [studio]);

  function scrollToSection(el: HTMLElement | null) {
    if (!el || typeof window === "undefined") return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
  }

  const selectedServices = useMemo(
    () =>
      selectedServiceIds
        .map((id) => services.find((s) => s.id === id))
        .filter((s): s is ServiceItem => Boolean(s)),
    [selectedServiceIds, services]
  );
  const bundle = useMemo(() => computeServicesBundle(selectedServices), [selectedServices]);

  function toggleService(id: string) {
    const isAddingFirst = selectedServiceIds.length === 0 && !selectedServiceIds.includes(id);
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    if (isAddingFirst) {
      window.setTimeout(() => scrollToSection(step2Ref.current), 60);
    }
  }

  const loadStudio = useCallback(() => {
    if (!slug) return;
    setLoadingStudio(true);
    setStudioError(null);
    apiFetch<{ studio: PublicStudioInfo; services: ServiceItem[] }>(`/api/public/studio/${slug}`)
      .then((res) => {
        setStudio(res.studio);
        setServices(res.services);
        const minH = res.studio.booking_rules?.min_advance_hours ?? 48;
        const minD = new Date();
        minD.setDate(minD.getDate() + Math.floor(minH / 24));
        const minStr = toLocalDateInput(minD);
        const openDates = getUpcomingOpenDates({
          openingHours: res.studio.opening_hours,
          closures: res.studio.booking_rules?.closures,
          closedDates: res.studio.booking_rules?.closed_dates,
          minAdvanceHours: minH,
          maxAdvanceDays: res.studio.booking_rules?.max_advance_days ?? 30,
          count: 7,
        });
        const firstOpen = openDates[0] || minStr;
        setDateStr((prev) => (prev < minStr || openDates.length > 0 ? firstOpen : prev));
      })
      .catch((err) =>
        setStudioError(err instanceof Error ? err.message : "Impossibile caricare lo studio.")
      )
      .finally(() => setLoadingStudio(false));
  }, [slug]);

  useEffect(() => {
    loadStudio();
  }, [loadStudio]);

  useEffect(() => {
    if (!slug || selectedServiceIds.length === 0 || !dateStr) {
      setSlots([]);
      setSelectedSlot(null);
      return;
    }
    setLoadingSlots(true);
    setSelectedSlot(null);
    setClosureLabel(null);
    setSlotsError(null);
    apiFetch<{ slots: SlotItem[]; closure_label?: string | null }>(
      `/api/public/studio/${slug}/slots?date=${dateStr}&serviceIds=${encodeURIComponent(
        selectedServiceIds.join(",")
      )}`
    )
      .then((res) => {
        setSlots(res.slots);
        setClosureLabel(res.closure_label ?? null);
      })
      .catch((err) => {
        setSlots([]);
        setSlotsError(
          err instanceof Error ? err.message : "Errore nel caricamento degli orari disponibili."
        );
      })
      .finally(() => setLoadingSlots(false));
  }, [slug, selectedServiceIds, dateStr]);

  async function handleBook(e: React.FormEvent) {
    e.preventDefault();
    if (!slug || selectedServiceIds.length === 0 || !selectedSlot || submitting) return;
    setSubmitError(null);
    setFullNameError(null);
    setPhoneError(null);
    setPrivacyError(null);

    let hasErr = false;
    if (!fullName.trim()) {
      setFullNameError("Inserisci il tuo nome e cognome.");
      hasErr = true;
    }
    if (!isValidPhoneE164(phone.trim())) {
      setPhoneError("Inserisci un numero WhatsApp valido (es. +39 333 1234567).");
      hasErr = true;
    }
    if (!privacyAccepted) {
      setPrivacyError("Accetta la Privacy Policy per completare la prenotazione.");
      hasErr = true;
    }
    if (hasErr) return;

    setSubmitting(true);
    try {
      const res = await apiFetch<{ manage_token: string }>(`/api/public/studio/${slug}/book`, {
        method: "POST",
        body: JSON.stringify({
          service_id: selectedServiceIds[0],
          service_ids: selectedServiceIds,
          starts_at: selectedSlot.starts_at,
          full_name: fullName,
          phone,
          notes,
          privacy_acknowledged: privacyAccepted,
          wa_reminder_consent: waReminderConsent,
        }),
      });
      setBookedWithWa(waReminderConsent);
      setBookedToken(res.manage_token);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Errore prenotazione");
    } finally {
      setSubmitting(false);
    }
  }

  if (bookedToken && studio && selectedServices.length > 0 && selectedSlot) {
    const manageUrl = `${window.location.origin}/m/${bookedToken}`;

    const activeToken = bookedToken;
    const activeStudio = studio;
    const activeSlot = selectedSlot;

    async function handleCopyManageUrl() {
      const ok = await copyToClipboard(manageUrl);
      setCopyStatus(ok ? "copied" : "failed");
      window.setTimeout(() => setCopyStatus("idle"), 3000);
    }

    function handleDownloadIcs() {
      const ics = buildAppointmentIcs({
        id: activeToken,
        title: bundle.displayName || "Appuntamento",
        studioName: activeStudio.name,
        startsAt: activeSlot.starts_at,
        endsAt: activeSlot.ends_at,
        manageUrl,
      });
      const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `appuntamento-${activeStudio.slug}.ics`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    return (
      <div className="min-h-screen bg-gradient-to-b from-blush via-canvas to-canvas flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-nude text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-success mx-auto" />
          <span className="inline-block rounded-full bg-success-bg px-3 py-1 text-[11px] font-semibold text-success uppercase tracking-wide">
            Prenotazione registrata
          </span>
          <h1 className="font-display text-xl font-semibold text-ink">Posto riservato!</h1>
          <p className="text-sm text-muted">
            Abbiamo riservato il tuo appuntamento da <strong>{studio.name}</strong> per{" "}
            <strong>{bundle.displayName}</strong>{" "}
            <strong>{formatItalianDate(dateStr)}</strong> alle{" "}
            <strong>{selectedSlot.label_local}</strong>.
          </p>
          <p className="text-xs text-muted leading-relaxed">
            {bookedWithWa ? (
              <>
                Circa 24 ore prima dell&apos;appuntamento riceverai un{" "}
                <strong>promemoria automatico su WhatsApp</strong> per confermare la tua presenza
                con un tap e ricevere l&apos;indirizzo esatto dello studio.
              </>
            ) : (
              <>
                Salva subito il link qui sotto o aggiungi l&apos;appuntamento al calendario: potrai
                usarlo nelle <strong>36 ore precedenti</strong> per confermare e ricevere
                l&apos;indirizzo dello studio.
              </>
            )}
          </p>
          <div className="space-y-2 pt-1">
            <Link
              to={`/m/${bookedToken}`}
              className="min-h-11 inline-flex items-center justify-center gap-2 w-full py-3 px-4 rounded-button bg-primary text-white hover:bg-primary-strong text-sm font-semibold transition"
            >
              <Calendar className="w-4 h-4 shrink-0" />
              Gestisci, sposta o disdici appuntamento
            </Link>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Button variant="secondary" onClick={handleCopyManageUrl} className="w-full text-xs">
                {copyStatus === "copied" ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <Copy className="w-4 h-4 shrink-0" />
                )}
                {copyStatus === "copied"
                  ? "Link copiato!"
                  : copyStatus === "failed"
                    ? "Copia sotto"
                    : "Copia link appuntamento"}
              </Button>
              <Button variant="neutral" onClick={handleDownloadIcs} className="w-full text-xs">
                <Download className="w-4 h-4 shrink-0" />
                Aggiungi al calendario (.ics)
              </Button>
            </div>
            {copyStatus === "failed" && (
              <div className="rounded-input border border-line bg-canvas p-2.5 text-left text-xs">
                <p className="font-medium text-ink mb-1">Copia manualmente questo link:</p>
                <p className="break-all select-all text-primary">{manageUrl}</p>
              </div>
            )}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-blush via-canvas to-canvas py-8 px-4">
      <div className="max-w-lg mx-auto space-y-5">
        <div className="text-center space-y-1">
          <img
            src="/brand/logo-mark.webp"
            alt=""
            width={64}
            height={64}
            className="mx-auto mb-2 size-16 rounded-card object-contain"
          />
          <h1 className="font-display text-2xl font-semibold text-ink">
            {studio?.name || "Prenota online"}
          </h1>
          <p className="text-xs text-muted">
            Scegli il trattamento e l&apos;orario libero — nessuna app da scaricare.
          </p>
        </div>

        {studioError ? (
          <Card className="text-center space-y-3">
            <EmptyState
              icon={Calendar}
              title="Pagina prenotazione non disponibile"
              description={studioError}
              action={
                <Button variant="secondary" onClick={loadStudio}>
                  Riprova
                </Button>
              }
            />
          </Card>
        ) : loadingStudio ? (
          <Card className="text-center text-sm text-muted py-8">
            Caricamento trattamenti dello studio...
          </Card>
        ) : services.length === 0 ? (
          <Card>
            <EmptyState
              icon={Calendar}
              title="Nessun trattamento disponibile online"
              description="Al momento questo studio non ha trattamenti prenotabili dal link pubblico. Contatta lo studio su Instagram o WhatsApp."
              action={
                <Button variant="secondary" onClick={loadStudio}>
                  Aggiorna
                </Button>
              }
            />
          </Card>
        ) : (
          <>
            {/* Barra avanzamento 3 passi */}
            <nav aria-label="Avanzamento prenotazione" className="grid grid-cols-3 gap-2 text-center text-xs">
              {[
                { n: 1, label: "Trattamento", done: selectedServices.length > 0, active: selectedServices.length === 0 },
                { n: 2, label: "Orario", done: Boolean(selectedSlot), active: selectedServices.length > 0 && !selectedSlot },
                { n: 3, label: "Dati", done: false, active: Boolean(selectedSlot) },
              ].map((step) => (
                <div
                  key={step.n}
                  className={`rounded-card border px-2 py-2 font-medium transition ${
                    step.done
                      ? "border-nude bg-blush text-primary"
                      : step.active
                        ? "border-primary bg-card text-ink font-semibold"
                        : "border-line bg-card text-muted"
                  }`}
                >
                  {step.n}. {step.label}
                </div>
              ))}
            </nav>

            {/* Step 1: Servizio */}
            <Card className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-muted uppercase">1. Scegli i trattamenti</p>
                <span className="text-xs text-muted">Anche più di uno</span>
              </div>
              {services.map((s) => {
                const isSelected = selectedServiceIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleService(s.id)}
                    className={`min-h-11 min-w-11 w-full text-left p-3.5 rounded-button border transition flex items-center justify-between gap-3 ${
                      isSelected
                        ? "border-primary bg-blush"
                        : "border-line hover:border-nude"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-ink">{s.name}</p>
                      <p className="text-xs text-muted inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {s.duration_minutes} min
                        {s.addon_duration_minutes && selectedServiceIds.length > 0 && !isSelected
                          ? ` (+${s.addon_duration_minutes} min se abbinato)`
                          : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold text-sm text-primary tabular-nums">
                        {formatEuro(s.price_cents)}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`size-5 rounded-full border grid place-items-center ${
                          isSelected
                            ? "bg-primary border-primary text-white"
                            : "border-field text-transparent"
                        }`}
                      >
                        <Check className="w-3 h-3" strokeWidth={2.4} />
                      </span>
                    </div>
                  </button>
                );
              })}
              {selectedServices.length > 0 && (
                <div className="rounded-input bg-canvas border border-line px-3 py-2 flex items-center justify-between text-xs">
                  <span className="text-muted">
                    <strong className="text-ink">{selectedServices.length}</strong>{" "}
                    {selectedServices.length === 1 ? "trattamento" : "trattamenti"} ·{" "}
                    <strong className="text-ink">
                      {formatDurationLabel(bundle.totalDurationMinutes)}
                    </strong>
                  </span>
                  <span className="font-bold text-primary tabular-nums">
                    Totale {formatEuro(bundle.totalPriceCents)}
                  </span>
                </div>
              )}
            </Card>

            {/* Step 2: Data & Orario */}
            {selectedServices.length > 0 && (() => {
              const minAdvanceHours = studio?.booking_rules?.min_advance_hours ?? 48;
              const minD = new Date();
              minD.setDate(minD.getDate() + Math.floor(minAdvanceHours / 24));
              const minDateStr = toLocalDateInput(minD);
              const maxAdvanceDays = studio?.booking_rules?.max_advance_days ?? 30;
              const maxD = new Date();
              maxD.setDate(maxD.getDate() + maxAdvanceDays);
              const maxDateStr = toLocalDateInput(maxD);
              const morningSlots = slots.filter((s) => getItalianHour(s.label_local) < 13);
              const afternoonSlots = slots.filter((s) => getItalianHour(s.label_local) >= 13);
              const usePeriods = slots.length > 6 && morningSlots.length > 0 && afternoonSlots.length > 0;

              function renderSlotGrid(list: SlotItem[]) {
                return (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {list.map((slot) => {
                      const active = selectedSlot?.starts_at === slot.starts_at;
                      return (
                        <button
                          key={slot.starts_at}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            const wasEmpty = !selectedSlot;
                            setSelectedSlot(slot);
                            if (wasEmpty) {
                              window.setTimeout(() => scrollToSection(step3Ref.current), 60);
                            }
                          }}
                          className={`min-h-11 min-w-11 py-2 rounded-button text-xs font-semibold border transition tabular-nums ${
                            active
                              ? "bg-primary text-white border-primary"
                              : "bg-card text-ink border-line hover:border-nude"
                          }`}
                        >
                          {slot.label_local}
                        </button>
                      );
                    })}
                  </div>
                );
              }

              return (
                <div ref={step2Ref}>
                  <Card className="space-y-3">
                    <p className="text-xs font-bold text-muted uppercase">2. Scegli giorno e ora</p>
                    {upcomingOpenDates.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs text-muted">Prossimi giorni aperti</p>
                        <div className="flex gap-2 overflow-x-auto pb-1">
                          {upcomingOpenDates.map((d) => {
                            const active = dateStr === d;
                            return (
                              <button
                                key={d}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setDateStr(d)}
                                className={`min-h-11 shrink-0 rounded-button border px-3 py-2 text-xs font-semibold capitalize transition ${
                                  active
                                    ? "border-primary bg-primary text-white"
                                    : "border-line bg-card text-ink hover:border-nude"
                                }`}
                              >
                                {formatChipDate(d)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <TextField
                      label="Giorno"
                      type="date"
                      value={dateStr}
                      min={minDateStr}
                      max={maxDateStr}
                      onChange={(e) => setDateStr(e.target.value)}
                      hint={`Prenotabile da ${minAdvanceHours}h fino a ${maxAdvanceDays} giorni prima (entro il ${formatItalianDate(maxDateStr)}).`}
                    />
                  {slotsError && (
                    <div role="alert" className="rounded-card bg-danger-bg border border-danger/30 text-danger text-xs p-3">
                      {slotsError}
                    </div>
                  )}
                  {loadingSlots ? (
                    <p className="text-xs text-muted">Verifica disponibilità...</p>
                  ) : slots.length === 0 ? (
                    <p className="text-xs text-muted">
                      {closureLabel || "Tutti gli orari di questa giornata sono già occupati. Prova un altro giorno!"}
                    </p>
                  ) : usePeriods ? (
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-muted">Mattina</p>
                        {renderSlotGrid(morningSlots)}
                      </div>
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-muted">Pomeriggio</p>
                        {renderSlotGrid(afternoonSlots)}
                      </div>
                    </div>
                  ) : (
                    renderSlotGrid(slots)
                  )}
                  </Card>
                </div>
              );
            })()}

            {/* Step 3: Dati cliente */}
            {selectedSlot && (
              <div ref={step3Ref}>
                <Card>
                  <form noValidate onSubmit={handleBook} className="space-y-3">
                    <p className="text-xs font-bold text-muted uppercase">3. I tuoi dati</p>
                    <div className="rounded-input border border-nude bg-blush/60 px-3 py-2.5 text-xs space-y-0.5">
                      <p className="font-semibold text-ink">{bundle.displayName}</p>
                      <p className="text-muted">
                        {formatItalianDate(dateStr)} · ore <strong className="text-ink">{selectedSlot.label_local}</strong> ·{" "}
                        {formatDurationLabel(bundle.totalDurationMinutes)} ·{" "}
                        <strong className="text-primary tabular-nums">{formatEuro(bundle.totalPriceCents)}</strong>
                      </p>
                    </div>
                    <TextField
                      label="Nome e cognome *"
                      required
                      value={fullName}
                      error={fullNameError ?? undefined}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (fullNameError) setFullNameError(null);
                      }}
                      placeholder="Es. Giulia Rossi"
                    />
                    <div className="grid gap-1.5">
                      <label htmlFor={phoneId} className="font-medium">
                        Numero WhatsApp *
                      </label>
                      <PhoneInput
                        id={phoneId}
                        required
                        value={phone}
                        error={phoneError ?? undefined}
                        onChange={(v) => {
                          setPhone(v);
                          if (phoneError) setPhoneError(null);
                        }}
                        placeholder="333 1234567"
                      />
                    </div>
                    <TextField
                      label="Note (opzionale)"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={getNotesPlaceholder(studio?.category)}
                    />
                    <div className="space-y-2 pt-1">
                      <label className="flex min-h-11 items-start gap-2.5 py-1 text-xs text-ink">
                        <input
                          type="checkbox"
                          required
                          checked={privacyAccepted}
                          onChange={(e) => {
                            setPrivacyAccepted(e.target.checked);
                            if (privacyError) setPrivacyError(null);
                          }}
                          className="mt-0.5 size-5 shrink-0 accent-primary"
                        />
                        <span>
                          Ho letto la{" "}
                          <Link to="/privacy" className="text-primary underline font-medium">
                            Privacy Policy (v2.0)
                          </Link>{" "}
                          per la gestione della prenotazione (obbligatorio).
                        </span>
                      </label>
                      {privacyError && (
                        <p role="alert" className="text-xs font-medium text-danger">
                          {privacyError}
                        </p>
                      )}
                    <label className="flex min-h-11 items-start gap-2.5 py-1 text-xs text-muted">
                      <input
                        type="checkbox"
                        checked={waReminderConsent}
                        onChange={(e) => setWaReminderConsent(e.target.checked)}
                        className="mt-0.5 size-5 shrink-0 accent-primary"
                      />
                      <span>
                        Desidero ricevere il promemoria automatico su WhatsApp 24 ore prima
                        dell&apos;appuntamento per confermare o spostare con un tap (facoltativo, revocabile
                        in qualsiasi momento).
                      </span>
                    </label>
                  </div>
                  {submitError && (
                    <div role="alert" className="rounded-card bg-danger-bg border border-danger/30 text-danger text-xs p-3">
                      {submitError}
                    </div>
                  )}
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={submitting}
                    className="w-full py-3 text-sm"
                  >
                    {submitting
                      ? "Prenotazione in corso..."
                      : `Prenota appuntamento (${selectedSlot.label_local})`}
                  </Button>
                </form>
              </Card>
              </div>
            )}
          </>
        )}

        <div className="text-center pt-2">
          <Link to="/privacy" className="text-xs text-muted hover:text-primary underline">
            Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
