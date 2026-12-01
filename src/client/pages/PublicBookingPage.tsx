import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router";
import { CheckCircle2, Sparkles, Clock } from "lucide-react";
import { apiFetch, formatEuro } from "../lib/api";
import type { ServiceItem } from "../../shared/types";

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
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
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
    if (!slug || !selectedService || !dateStr) return;
    setLoadingSlots(true);
    setSelectedSlot(null);
    setClosureLabel(null);
    apiFetch<{ slots: SlotItem[]; closure_label?: string | null }>(
      `/api/public/studio/${slug}/slots?date=${dateStr}&serviceId=${selectedService.id}`
    )
      .then((res) => {
        setSlots(res.slots);
        setClosureLabel(res.closure_label ?? null);
      })
      .finally(() => setLoadingSlots(false));
  }, [slug, selectedService, dateStr]);

  async function handleBook(e: React.FormEvent) {
    e.preventDefault();
    if (!slug || !selectedService || !selectedSlot) return;
    setError(null);
    try {
      const res = await apiFetch<{ manage_token: string }>(`/api/public/studio/${slug}/book`, {
        method: "POST",
        body: JSON.stringify({
          service_id: selectedService.id,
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

  if (bookedToken && studio && selectedService && selectedSlot) {
    return (
      <div className="min-h-screen bg-rose-50/50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl border border-rose-100 p-6 text-center space-y-4 shadow-xs">
          <Clock className="w-12 h-12 text-amber-500 mx-auto" />
          <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-[11px] font-semibold text-amber-800 uppercase tracking-wide">
            In attesa di conferma
          </span>
          <h1 className="text-xl font-bold text-stone-900">Prenotazione registrata!</h1>
          <p className="text-sm text-stone-600">
            Abbiamo riservato il tuo posto da <strong>{studio.name}</strong> per{" "}
            <strong>{selectedService.name}</strong> il <strong>{dateStr}</strong> alle{" "}
            <strong>{selectedSlot.label_local}</strong>.
          </p>
          <p className="text-xs text-stone-500 leading-relaxed">
            Per <strong>confermare la tua presenza</strong> e visualizzare l'indirizzo esatto
            dello studio, clicca sul pulsante qui sotto oppure usa il link che riceverai su
            WhatsApp prima dell'appuntamento.
          </p>
          <Link
            to={`/m/${bookedToken}`}
            className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-sm font-semibold transition"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Conferma ora o gestisci appuntamento
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-rose-50 via-stone-50 to-stone-100 py-8 px-4">
      <div className="max-w-lg mx-auto space-y-5">
        <div className="text-center space-y-1">
          <div className="w-12 h-12 rounded-2xl bg-rose-700 text-white flex items-center justify-center mx-auto mb-2">
            <Sparkles className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-stone-900">{studio?.name || "Prenota online"}</h1>
          <p className="text-xs text-stone-500">
            Scegli il trattamento e l'orario libero — nessuna app da scaricare.
          </p>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs p-3">
            {error}
          </div>
        )}

        {/* Step 1: Servizio */}
        <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2.5">
          <p className="text-xs font-bold text-stone-500 uppercase">1. Scegli il trattamento</p>
          {services.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelectedService(s)}
              className={`w-full text-left p-3.5 rounded-xl border transition flex items-center justify-between ${
                selectedService?.id === s.id
                  ? "border-rose-600 bg-rose-50/70"
                  : "border-stone-200 hover:border-rose-300"
              }`}
            >
              <div>
                <p className="font-semibold text-sm text-stone-900">{s.name}</p>
                <p className="text-xs text-stone-500 inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {s.duration_minutes} min
                </p>
              </div>
              <span className="font-bold text-sm text-rose-800">{formatEuro(s.price_cents)}</span>
            </button>
          ))}
        </div>

        {/* Step 2: Data & Orario */}
        {selectedService && (() => {
          const minAdvanceHours = studio?.booking_rules?.min_advance_hours ?? 48;
          const minD = new Date();
          minD.setDate(minD.getDate() + Math.floor(minAdvanceHours / 24));
          const minDateStr = minD.toISOString().slice(0, 10);
          const maxAdvanceDays = studio?.booking_rules?.max_advance_days ?? 30;
          const maxD = new Date();
          maxD.setDate(maxD.getDate() + maxAdvanceDays);
          const maxDateStr = maxD.toISOString().slice(0, 10);
          return (
          <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
            <p className="text-xs font-bold text-stone-500 uppercase">2. Scegli giorno e ora</p>
            <input
              type="date"
              value={dateStr}
              min={minDateStr}
              max={maxDateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
            />
            <p className="text-[11px] text-stone-400">
              Prenotabile da {minAdvanceHours}h fino a {maxAdvanceDays} giorni prima (entro il {maxDateStr}).
            </p>
            {loadingSlots ? (
              <p className="text-xs text-stone-400">Verifica disponibilità...</p>
            ) : slots.length === 0 ? (
              <p className="text-xs text-stone-500">
                {closureLabel || "Tutti gli orari di questa giornata sono già occupati. Prova un altro giorno!"}
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {slots.map((slot) => (
                  <button
                    key={slot.starts_at}
                    type="button"
                    onClick={() => setSelectedSlot(slot)}
                    className={`py-2 rounded-xl text-xs font-semibold border transition ${
                      selectedSlot?.starts_at === slot.starts_at
                        ? "bg-rose-700 text-white border-rose-700"
                        : "bg-white text-stone-800 border-stone-200 hover:border-rose-400"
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
            className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3"
          >
            <p className="text-xs font-bold text-stone-500 uppercase">3. I tuoi dati</p>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nome e cognome *"
              className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
            />
            <input
              required
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Numero WhatsApp (per promemoria 24h) *"
              className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Note (es. hai già extension fatte altrove?)"
              className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
            />
            <div className="space-y-2.5 pt-1">
              <label className="flex items-start gap-2 text-xs text-stone-700">
                <input
                  type="checkbox"
                  required
                  checked={privacyAccepted}
                  onChange={(e) => setPrivacyAccepted(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Ho letto la{" "}
                  <Link to="/privacy" className="text-rose-700 underline font-medium">
                    Privacy Policy (v2.0)
                  </Link>{" "}
                  per la gestione della prenotazione (obbligatorio).
                </span>
              </label>
              <label className="flex items-start gap-2 text-xs text-stone-600">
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
              className="w-full py-3 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-semibold text-sm"
            >
              Prenota appuntamento ({selectedSlot.label_local})
            </button>
          </form>
        )}

        <div className="text-center pt-2">
          <Link to="/privacy" className="text-[11px] text-stone-400 hover:text-rose-700 underline">
            Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
