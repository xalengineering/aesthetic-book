import React, { useEffect, useState } from "react";
import { Bell, Plus, Trash2, Save } from "lucide-react";
import { apiFetch, formatEuro } from "../lib/api";
import type { BookingRules, OpeningHours, ServiceItem, Studio } from "../../shared/types";

interface Props {
  studio: Studio;
  onStudioUpdated: (studio: Studio) => void;
}

const DAY_LABELS: Array<{ key: string; label: string }> = [
  { key: "1", label: "Lunedì" },
  { key: "2", label: "Martedì" },
  { key: "3", label: "Mercoledì" },
  { key: "4", label: "Giovedì" },
  { key: "5", label: "Venerdì" },
  { key: "6", label: "Sabato" },
  { key: "0", label: "Domenica" },
];

export default function SettingsPage({ studio, onStudioUpdated }: Props) {
  const [name, setName] = useState(studio.name);
  const [category, setCategory] = useState(studio.category);
  const [assistantName, setAssistantName] = useState(studio.assistant_name);
  const [ownerWa, setOwnerWa] = useState(studio.owner_alert_whatsapp || "");
  const [igAccountId, setIgAccountId] = useState(studio.ig_account_id || "");
  const [rules, setRules] = useState<BookingRules>(studio.booking_rules);
  const [hours, setHours] = useState<OpeningHours>(studio.opening_hours);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // New service form
  const [sName, setSName] = useState("");
  const [sPrice, setSPrice] = useState("50");
  const [sDuration, setSDuration] = useState("75");
  const [sRefill, setSRefill] = useState(false);

  async function loadServices() {
    const res = await apiFetch<{ services: ServiceItem[] }>("/api/services");
    setServices(res.services);
  }

  useEffect(() => {
    loadServices();
  }, []);

  async function handleSaveStudio(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    const res = await apiFetch<{ studio: Studio }>("/api/studio", {
      method: "PUT",
      body: JSON.stringify({
        name,
        category,
        assistant_name: assistantName,
        owner_alert_whatsapp: ownerWa || null,
        ig_account_id: igAccountId || null,
        booking_rules: rules,
        opening_hours: hours,
      }),
    });
    onStudioUpdated(res.studio);
    setStatusMsg("Impostazioni studio salvate!");
  }

  async function handleAddService(e: React.FormEvent) {
    e.preventDefault();
    const euros = parseFloat(sPrice.replace(",", "."));
    await apiFetch("/api/services", {
      method: "POST",
      body: JSON.stringify({
        name: sName,
        price_cents: Math.round((euros || 0) * 100),
        duration_minutes: Number(sDuration) || 60,
        is_refill: sRefill,
        refill_weeks_recommended: sRefill ? 3 : null,
      }),
    });
    setSName("");
    await loadServices();
  }

  async function handleDeleteService(id: string) {
    await apiFetch(`/api/services/${id}`, { method: "DELETE" });
    await loadServices();
  }

  async function handleSeedExampleServices() {
    setStatusMsg(null);
    const res = await apiFetch<{ services: ServiceItem[] }>("/api/services/seed-examples", {
      method: "POST",
    });
    setServices(res.services);
    setStatusMsg("Servizi di esempio caricati: puoi modificarli o eliminarli liberamente.");
  }

  function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = atob(base64);
    const output = new Uint8Array(new ArrayBuffer(rawData.length));
    for (let i = 0; i < rawData.length; ++i) {
      output[i] = rawData.charCodeAt(i);
    }
    return output;
  }

  async function handleEnablePush() {
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      setStatusMsg("Il tuo browser non supporta le notifiche push.");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") {
      setStatusMsg("Permesso notifiche negato sul dispositivo.");
      return;
    }
    const { publicKey } = await apiFetch<{ publicKey: string | null }>("/api/push/vapid-key");
    if (!publicKey) {
      setStatusMsg("Notifiche browser autorizzate (chiavi VAPID server da configurare).");
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
    await apiFetch("/api/push/subscribe", {
      method: "POST",
      body: JSON.stringify(sub.toJSON()),
    });
    setStatusMsg("Notifiche Push PWA attivate su questo dispositivo!");
  }

  return (
    <div className="space-y-5">
      {/* Studio Info & Regole */}
      <form
        onSubmit={handleSaveStudio}
        className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4"
      >
        <h2 className="text-base font-bold text-stone-900">Profilo Studio & Regole Agenda</h2>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-stone-500 mb-1">Nome studio</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-stone-500 mb-1">Categoria scheda clienti</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as Studio["category"])}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm bg-white"
            >
              <option value="lash">Lashmaker / Sopracciglia</option>
              <option value="nail">Onicotecnica / Unghie</option>
              <option value="aesthetics">Centro Estetico</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-stone-500 mb-1">Nome assistente digitale</label>
            <input
              value={assistantName}
              onChange={(e) => setAssistantName(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-stone-500 mb-1">
              Tuo WhatsApp per alert disdette / escalation
            </label>
            <input
              value={ownerWa}
              onChange={(e) => setOwnerWa(e.target.value)}
              placeholder="+39 333..."
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-stone-500 mb-1">
              Instagram Business Account ID (opzionale, per DM automatici)
            </label>
            <input
              value={igAccountId}
              onChange={(e) => setIgAccountId(e.target.value)}
              placeholder="Es. 17841400000000000"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Toggle Regole Opzionali */}
        <div className="pt-3 border-t border-stone-100 space-y-2.5">
          <div className="flex items-center justify-between text-sm">
            <span className="text-stone-700">Pausa tra appuntamenti (minuti)</span>
            <input
              type="number"
              min={0}
              max={120}
              value={rules.pause_minutes}
              onChange={(e) => setRules({ ...rules, pause_minutes: Number(e.target.value) })}
              className="w-20 rounded-lg border border-stone-200 px-2.5 py-1 text-sm text-right"
            />
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <div>
              <span className="text-stone-700">Ultimo orario prenotabile (opzionale)</span>
              <p className="text-[11px] text-stone-400">
                Es. 18:00: blocca prenotazioni dopo quell'ora anche per trattamenti brevi.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="time"
                value={rules.last_booking_time || ""}
                onChange={(e) =>
                  setRules({ ...rules, last_booking_time: e.target.value || null })
                }
                className="rounded-lg border border-stone-200 px-2.5 py-1 text-sm"
              />
              {rules.last_booking_time && (
                <button
                  type="button"
                  onClick={() => setRules({ ...rules, last_booking_time: null })}
                  className="text-[11px] text-stone-400 hover:text-stone-700"
                >
                  Rimuovi
                </button>
              )}
            </div>
          </div>
          <label className="flex items-center justify-between text-sm text-stone-700">
            <span>Richiedi acconto per nuove clienti</span>
            <input
              type="checkbox"
              checked={rules.require_deposit}
              onChange={(e) => setRules({ ...rules, require_deposit: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between text-sm text-stone-700">
            <span>Differenzia prezzi refill (2/3/4+ settimane)</span>
            <input
              type="checkbox"
              checked={rules.differentiate_refill_pricing}
              onChange={(e) =>
                setRules({ ...rules, differentiate_refill_pricing: e.target.checked })
              }
            />
          </label>
          <label className="flex items-center justify-between text-sm text-stone-700">
            <span>Chiedi sempre se ha lavoro fatto da altra collega</span>
            <input
              type="checkbox"
              checked={rules.ask_external_work_removal}
              onChange={(e) => setRules({ ...rules, ask_external_work_removal: e.target.checked })}
            />
          </label>
        </div>

        {/* Orari Apertura */}
        <div className="pt-3 border-t border-stone-100 space-y-2">
          <p className="text-xs font-bold text-stone-700">Orari di apertura</p>
          {DAY_LABELS.map(({ key, label }) => {
            const range = hours[key]?.[0];
            const isOpen = Boolean(range);
            return (
              <div key={key} className="flex items-center justify-between gap-2 text-xs">
                <label className="flex items-center gap-2 w-28">
                  <input
                    type="checkbox"
                    checked={isOpen}
                    onChange={(e) =>
                      setHours({
                        ...hours,
                        [key]: e.target.checked ? [["09:00", "19:00"]] : [],
                      })
                    }
                  />
                  <span className="font-medium text-stone-800">{label}</span>
                </label>
                {isOpen ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="time"
                      value={range[0]}
                      onChange={(e) =>
                        setHours({ ...hours, [key]: [[e.target.value, range[1]]] })
                      }
                      className="rounded-lg border border-stone-200 px-2 py-1"
                    />
                    <span>–</span>
                    <input
                      type="time"
                      value={range[1]}
                      onChange={(e) =>
                        setHours({ ...hours, [key]: [[range[0], e.target.value]] })
                      }
                      className="rounded-lg border border-stone-200 px-2 py-1"
                    />
                  </div>
                ) : (
                  <span className="text-stone-400">Chiuso</span>
                )}
              </div>
            );
          })}
        </div>

        {statusMsg && (
          <p className="text-xs font-medium text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl">
            {statusMsg}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-700 text-white text-xs font-semibold"
          >
            <Save className="w-4 h-4" />
            Salva impostazioni
          </button>
          <button
            type="button"
            onClick={handleEnablePush}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-100 text-stone-800 text-xs font-semibold hover:bg-stone-200"
          >
            <Bell className="w-4 h-4 text-rose-700" />
            Attiva Notifiche Push PWA
          </button>
        </div>
      </form>

      {/* Listino Servizi */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <h2 className="text-base font-bold text-stone-900">Listino Trattamenti & Prezzi</h2>
        {services.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-stone-600">
              Il tuo listino è vuoto: inserisci i tuoi trattamenti qui sotto oppure carica qualche
              servizio di esempio da personalizzare.
            </p>
            <button
              type="button"
              onClick={handleSeedExampleServices}
              className="shrink-0 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs font-semibold hover:bg-rose-100"
            >
              Carica servizi di esempio
            </button>
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {services.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <p className="font-semibold text-stone-900">{s.name}</p>
                  <p className="text-xs text-stone-500">
                    {formatEuro(s.price_cents)} · {s.duration_minutes} min
                    {s.is_refill ? " · Refill" : ""}
                  </p>
                </div>
                <button
                  onClick={() => handleDeleteService(s.id)}
                  className="text-stone-400 hover:text-red-600 p-1"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddService} className="pt-3 border-t border-stone-100 space-y-2.5">
          <p className="text-xs font-bold text-stone-700">Aggiungi trattamento</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <input
              required
              value={sName}
              onChange={(e) => setSName(e.target.value)}
              placeholder="Nome trattamento *"
              className="col-span-2 rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
            <input
              required
              value={sPrice}
              onChange={(e) => setSPrice(e.target.value)}
              placeholder="Prezzo €"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
            <input
              required
              type="number"
              value={sDuration}
              onChange={(e) => setSDuration(e.target.value)}
              placeholder="Minuti"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-stone-600">
            <input
              type="checkbox"
              checked={sRefill}
              onChange={(e) => setSRefill(e.target.checked)}
            />
            È un trattamento di refill
          </label>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            Aggiungi al listino
          </button>
        </form>
      </div>
    </div>
  );
}
