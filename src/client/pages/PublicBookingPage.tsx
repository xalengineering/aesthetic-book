import React, { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router";
import { Calendar, Check, CheckCircle2, Clock } from "lucide-react";
import { apiFetch, formatEuro } from "../lib/api";
import type { ServiceItem } from "../../shared/types";
import { computeServicesBundle, formatDurationLabel } from "../../shared/services";
import { PhoneInput } from "../components/ui";

interface PublicStudioInfo {
  name: string;
  slug: string;
  category: string;
  booking_rules?: { min_advance_hours?: number; max_advance_days?: number };
}

interface SlotItem {
  starts_at: string;
  ends_at: string;
  label_local: string;
}

export default function PublicBookingPage() {
  const { slug } = useParams<{ slug: string }>();
  const [studio, setStudio] = useState<PublicStudioInfo | null>(null);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [dateStr, setDateStr] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().slice(0, 10);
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
  const [error, setError] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const selectedServices = useMemo(
    () =>
      selectedServiceIds
        .map((id) => services.find((s) => s.id === id))
        .filter((s): s is ServiceItem => Boolean(s)),
    [selectedServiceIds, services]
  );
  const bundle = useMemo(() => computeServicesBundle(selectedServices), [selectedServices]);

  function toggleService(id: string) {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  useEffect(() => {
    if (!slug) return;
    apiFetch<{ studio: PublicStudioInfo; services: ServiceItem[] }>(`/api/public/studio/${slug}`)
      .then((res) => {
        setStudio(res.studio);
        setServices(res.services);
        const minH = res.studio.booking_rules?.min_advance_hours ?? 48;
        const minD = new Date();
        minD.setDate(minD.getDate() + Math.floor(minH / 24));
        const minStr = minD.toISOString().slice(0, 10);
        setDateStr((prev) => (prev < minStr ? minStr : prev));
      })
      .catch((err) => setError(err.message));
  }, [slug]);

  useEffect(() => {
    if (!slug || selectedServiceIds.length === 0 || !dateStr) {
      setSlots([]);
      setSelectedSlot(null);
      return;
    }
    setLoadingSlots(true);
    setSelectedSlot(null);
    setClosureLabel(null);
    apiFetch<{ slots: SlotItem[]; closure_label?: string | null }>(
      `/api/public/studio/${slug}/slots?date=${dateStr}&serviceIds=${encodeURIComponent(
        selectedServiceIds.join(",")
      )}`
    )
      .then((res) => {
        setSlots(res.slots);
        setClosureLabel(res.closure_label ?? null);
      })
      .finally(() => setLoadingSlots(false));
  }, [slug, selectedServiceIds, dateStr]);

  async function handleBook(e: React.FormEvent) {
    e.preventDefault();
    if (!slug || selectedServiceIds.length === 0 || !selectedSlot) return;
    setError(null);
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
      setError(err instanceof Error ? err.message : "Errore prenotazione");
    }
  }

  if (bookedToken && studio && selectedServices.length > 0 && selectedSlot) {
    return (
      <div className="min-h-screen bg-blush flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-card rounded-[20px] border border-nude p-6 text-center space-y-4 shadow-xs">
          <CheckCircle2 className="w-12 h-12 text-success mx-auto" />
          <span className="inline-block rounded-full bg-success-bg px-3 py-1 text-[11px] font-semibold text-success uppercase tracking-wide">
            Prenotazione registrata
          </span>
          <h1 className="font-display text-xl font-semibold text-ink">Posto riservato!</h1>
          <p className="text-sm text-muted">
            Abbiamo riservato il tuo appuntamento da <strong>{studio.name}</strong> per{" "}
            <strong>{bundle.displayName}</strong> il <strong>{dateStr}</strong> alle{" "}
            <strong>{selectedSlot.label_local}</strong>.
          </p>
          <p className="text-xs text-muted leading-relaxed">
            {bookedWithWa ? (
              <>
                Circa 24 ore prima dell'appuntamento riceverai un{" "}
                <strong>promemoria automatico su WhatsApp</strong> per confermare la tua presenza
                con un tap e ricevere l'indirizzo esatto dello studio.
              </>
            ) : (
              <>
                Conserva il link qui sotto: potrai usarlo nelle{" "}
                <strong>36 ore precedenti l'appuntamento</strong> per confermare la presenza e
                visualizzare l'indirizzo dello studio (oppure per attivare il promemoria WhatsApp).
              </>
            )}
          </p>
          <Link
            to={`/m/${bookedToken}`}
            className="min-h-11 inline-flex items-center justify-center gap-2 w-full py-3 px-4 rounded-button bg-blush border border-nude hover:bg-nude/50 text-primary text-sm font-semibold transition"
          >
            <Calendar className="w-4 h-4 shrink-0" />
            Gestisci, sposta o disdici appuntamento
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-blush via-canvas to-canvas py-8 px-4">
      <div className="max-w-lg mx-auto space-y-5">
        <div className="text-center space-y-1">
          <img src="/brand/logo-mark.webp" alt="" width={64} height={64} className="mx-auto mb-2 size-16 rounded-card object-contain" />
          <h1 className="font-display text-2xl font-semibold text-ink">{studio?.name || "Prenota online"}</h1>
          <p className="text-xs text-muted">
            Scegli il trattamento e l'orario libero — nessuna app da scaricare.
          </p>
        </div>

        {error && (
          <div className="rounded-card bg-danger-bg border border-danger/30 text-danger text-xs p-3">
            {error}
          </div>
        )}

        {/* Step 1: Servizio */}
        <div className="bg-card rounded-card border border-line p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-muted uppercase">1. Scegli i trattamenti</p>
            <span className="text-[11px] text-muted">Anche più di uno</span>
          </div>
          {services.map((s) => {
            const isSelected = selectedServiceIds.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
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
                  <span className="font-bold text-sm text-primary">{formatEuro(s.price_cents)}</span>
                  <span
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
              <span className="font-bold text-primary">
                Totale {formatEuro(bundle.totalPriceCents)}
              </span>
            </div>
          )}
        </div>

        {/* Step 2: Data & Orario */}
        {selectedServices.length > 0 && (() => {
          const minAdvanceHours = studio?.booking_rules?.min_advance_hours ?? 48;
          const minD = new Date();
          minD.setDate(minD.getDate() + Math.floor(minAdvanceHours / 24));
          const minDateStr = minD.toISOString().slice(0, 10);
          const maxAdvanceDays = studio?.booking_rules?.max_advance_days ?? 30;
          const maxD = new Date();
          maxD.setDate(maxD.getDate() + maxAdvanceDays);
          const maxDateStr = maxD.toISOString().slice(0, 10);
          return (
          <div className="bg-card rounded-card border border-line p-4 space-y-3">
            <p className="text-xs font-bold text-muted uppercase">2. Scegli giorno e ora</p>
            <input
              type="date"
              value={dateStr}
              min={minDateStr}
              max={maxDateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="w-full min-h-[46px] rounded-input border border-field px-3 py-2.5 text-sm"
            />
            <p className="text-[11px] text-muted">
              Prenotabile da {minAdvanceHours}h fino a {maxAdvanceDays} giorni prima (entro il {maxDateStr}).
            </p>
            {loadingSlots ? (
              <p className="text-xs text-muted">Verifica disponibilità...</p>
            ) : slots.length === 0 ? (
              <p className="text-xs text-muted">
                {closureLabel || "Tutti gli orari di questa giornata sono già occupati. Prova un altro giorno!"}
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {slots.map((slot) => (
                  <button
                    key={slot.starts_at}
                    type="button"
                    onClick={() => setSelectedSlot(slot)}
                    className={`min-h-11 min-w-11 py-2 rounded-button text-xs font-semibold border transition ${
                      selectedSlot?.starts_at === slot.starts_at
                        ? "bg-primary text-white border-primary"
                        : "bg-card text-ink border-line hover:border-nude"
                    }`}
                  >
                    {slot.label_local}
                  </button>
                ))}
              </div>
            )}
          </div>
          );
        })()}

        {/* Step 3: Dati cliente */}
        {selectedSlot && (
          <form
            onSubmit={handleBook}
            className="bg-card rounded-card border border-line p-4 space-y-3"
          >
            <p className="text-xs font-bold text-muted uppercase">3. I tuoi dati</p>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nome e cognome *"
              className="w-full min-h-[46px] rounded-input border border-field px-3 py-2.5 text-sm"
            />
            <PhoneInput
              required
              value={phone}
              onChange={setPhone}
              placeholder="Numero WhatsApp (333 1234567) *"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Note (es. hai già extension fatte altrove?)"
              className="w-full min-h-[46px] rounded-input border border-field px-3 py-2.5 text-sm"
            />
            <div className="space-y-2.5 pt-1">
              <label className="flex items-start gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  required
                  checked={privacyAccepted}
                  onChange={(e) => setPrivacyAccepted(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Ho letto la{" "}
                  <Link to="/privacy" className="text-primary underline font-medium">
                    Privacy Policy (v2.0)
                  </Link>{" "}
                  per la gestione della prenotazione (obbligatorio).
                </span>
              </label>
              <label className="flex items-start gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={waReminderConsent}
                  onChange={(e) => setWaReminderConsent(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Desidero ricevere il promemoria automatico su WhatsApp 24 ore prima
                  dell'appuntamento per confermare o spostare con un tap (facoltativo, revocabile
                  in qualsiasi momento).
                </span>
              </label>
            </div>
            <button
              type="submit"
              className="min-h-11 min-w-11 w-full py-3 rounded-button bg-primary hover:bg-primary-strong text-white font-semibold text-sm"
            >
              Prenota appuntamento ({selectedSlot.label_local})
            </button>
          </form>
        )}

        <div className="text-center pt-2">
          <Link to="/privacy" className="text-[11px] text-muted hover:text-primary underline">
            Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
