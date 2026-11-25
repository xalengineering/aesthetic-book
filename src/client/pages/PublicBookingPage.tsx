import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { CheckCircle2, Sparkles, Clock } from "lucide-react";
import { apiFetch, formatEuro } from "../lib/api";
import type { ServiceItem } from "../../shared/types";

interface PublicStudioInfo {
  name: string;
  slug: string;
  category: string;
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
  const [selectedSlot, setSelectedSlot] = useState<SlotItem | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [gdprConsent, setGdprConsent] = useState(false);
  const [bookedToken, setBookedToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);

  useEffect(() => {
    if (!slug) return;
    apiFetch<{ studio: PublicStudioInfo; services: ServiceItem[] }>(`/api/public/studio/${slug}`)
      .then((res) => {
        setStudio(res.studio);
        setServices(res.services);
      })
      .catch((err) => setError(err.message));
  }, [slug]);

  useEffect(() => {
    if (!slug || !selectedService || !dateStr) return;
    setLoadingSlots(true);
    setSelectedSlot(null);
    apiFetch<{ slots: SlotItem[] }>(
      `/api/public/studio/${slug}/slots?date=${dateStr}&serviceId=${selectedService.id}`
    )
      .then((res) => setSlots(res.slots))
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
          gdpr_consent: gdprConsent,
        }),
      });
      setBookedToken(res.manage_token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Errore prenotazione");
    }
  }

  if (bookedToken && studio && selectedService && selectedSlot) {
    return (
      <div className="min-h-screen bg-rose-50/50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl border border-rose-100 p-6 text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
          <h1 className="text-xl font-bold text-stone-900">Prenotazione confermata!</h1>
          <p className="text-sm text-stone-600">
            Ti aspettiamo da <strong>{studio.name}</strong> per{" "}
            <strong>{selectedService.name}</strong> il <strong>{dateStr}</strong> alle{" "}
            <strong>{selectedSlot.label_local}</strong>.
          </p>
          <p className="text-xs text-stone-500">
            Riceverai un promemoria automatico su WhatsApp 24 ore prima per confermare o spostare
            con un tap.
          </p>
          <Link
            to={`/m/${bookedToken}`}
            className="inline-block w-full py-3 rounded-xl bg-rose-700 text-white text-sm font-semibold"
          >
            Gestisci il tuo appuntamento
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
        {selectedService && (
          <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
            <p className="text-xs font-bold text-stone-500 uppercase">2. Scegli giorno e ora</p>
            <input
              type="date"
              value={dateStr}
              min={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setDateStr(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
            />
            {loadingSlots ? (
              <p className="text-xs text-stone-400">Verifica disponibilità...</p>
            ) : slots.length === 0 ? (
              <p className="text-xs text-stone-500">
                Nessun orario libero in questa giornata. Prova un altro giorno!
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
        )}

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
            <label className="flex items-start gap-2 text-xs text-stone-600">
              <input
                type="checkbox"
                required
                checked={gdprConsent}
                onChange={(e) => setGdprConsent(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Acconsento al trattamento dei dati per la gestione dell'appuntamento e l'invio del
                promemoria WhatsApp 24h prima.
              </span>
            </label>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-semibold text-sm"
            >
              Conferma Prenotazione ({selectedSlot.label_local})
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
