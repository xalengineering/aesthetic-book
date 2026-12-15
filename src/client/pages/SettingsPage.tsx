import React, { useEffect, useState } from "react";
import { Link } from "react-router";
import { Bell, Plus, Trash2, Save, ShieldCheck, Download, Pencil } from "lucide-react";
import { apiFetch, formatEuro } from "../lib/api";
import type {
  BookingRules,
  OpeningHours,
  ServiceItem,
  Studio,
  StudioClosureEntry,
} from "../../shared/types";
import { PageHeader, PhoneInput } from "../components/ui";

interface Props {
  studio: Studio;
  onStudioUpdated: (studio: Studio) => void;
  onAccountDeleted?: () => void;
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

export default function SettingsPage({ studio, onStudioUpdated, onAccountDeleted }: Props) {
  const [name, setName] = useState(studio.name);
  const [category, setCategory] = useState(studio.category);
  const [assistantName, setAssistantName] = useState(studio.assistant_name);
  const [ownerWa, setOwnerWa] = useState(studio.owner_alert_whatsapp || "");
  const [igAccountId, setIgAccountId] = useState(studio.ig_account_id || "");
  const [address, setAddress] = useState(studio.address || "");
  const [addressNotes, setAddressNotes] = useState(studio.address_notes || "");
  const [rules, setRules] = useState<BookingRules>(studio.booking_rules);
  const [hours, setHours] = useState<OpeningHours>(studio.opening_hours);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [closureStart, setClosureStart] = useState("");
  const [closureEnd, setClosureEnd] = useState("");
  const [closurePeriod, setClosurePeriod] = useState<StudioClosureEntry["period"]>("full");
  const [closureLabelInput, setClosureLabelInput] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [gdprMsg, setGdprMsg] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);

  // New service form
  const [sName, setSName] = useState("");
  const [sPrice, setSPrice] = useState("50");
  const [sDuration, setSDuration] = useState("75");
  const [sAddonDuration, setSAddonDuration] = useState("");
  const [sRefill, setSRefill] = useState(false);

  // Edit existing service state
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editSName, setEditSName] = useState("");
  const [editSPrice, setEditSPrice] = useState("");
  const [editSDuration, setEditSDuration] = useState("");
  const [editSAddonDuration, setEditSAddonDuration] = useState("");
  const [editSRefill, setEditSRefill] = useState(false);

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
        address: address || null,
        address_notes: addressNotes || null,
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
    const addonNum = sAddonDuration.trim() ? Number(sAddonDuration) : null;
    await apiFetch("/api/services", {
      method: "POST",
      body: JSON.stringify({
        name: sName,
        price_cents: Math.round((euros || 0) * 100),
        duration_minutes: Number(sDuration) || 60,
        addon_duration_minutes: addonNum && addonNum > 0 ? addonNum : null,
        is_refill: sRefill,
        refill_weeks_recommended: sRefill ? 3 : null,
      }),
    });
    setSName("");
    setSAddonDuration("");
    await loadServices();
  }

  function startEditService(s: ServiceItem) {
    setEditingServiceId(s.id);
    setEditSName(s.name);
    setEditSPrice((s.price_cents / 100).toFixed(s.price_cents % 100 === 0 ? 0 : 2));
    setEditSDuration(String(s.duration_minutes));
    setEditSAddonDuration(s.addon_duration_minutes ? String(s.addon_duration_minutes) : "");
    setEditSRefill(s.is_refill);
  }

  async function handleUpdateService(e: React.FormEvent) {
    e.preventDefault();
    if (!editingServiceId) return;
    const euros = parseFloat(editSPrice.replace(",", "."));
    const addonNum = editSAddonDuration.trim() ? Number(editSAddonDuration) : null;
    await apiFetch(`/api/services/${editingServiceId}`, {
      method: "PUT",
      body: JSON.stringify({
        name: editSName,
        price_cents: Math.round((euros || 0) * 100),
        duration_minutes: Number(editSDuration) || 60,
        addon_duration_minutes: addonNum && addonNum > 0 ? addonNum : null,
        is_refill: editSRefill,
        refill_weeks_recommended: editSRefill ? 3 : null,
      }),
    });
    setEditingServiceId(null);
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

  async function handleExportStudio() {
    setGdprMsg(null);
    const payload = await apiFetch<Record<string, unknown>>("/api/account/export");
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `studio-${studio.slug}-gdpr-export.json`;
    a.click();
    URL.revokeObjectURL(url);
    setGdprMsg("Esportazione JSON completata.");
  }

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!deletePassword) return;
    const confirmed = window.confirm(
      "ATTENZIONE: questa operazione elimina definitivamente lo studio, tutte le clienti, gli appuntamenti, le foto R2 e le entrate. Procedere?"
    );
    if (!confirmed) return;
    setDeletingAccount(true);
    setGdprMsg(null);
    try {
      await apiFetch("/api/account", {
        method: "DELETE",
        body: JSON.stringify({ password: deletePassword }),
      });
      onAccountDeleted?.();
    } catch (err) {
      setGdprMsg(err instanceof Error ? err.message : "Errore eliminazione account");
    } finally {
      setDeletingAccount(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={`${studio.name} · Pilota`} title="Il tuo studio" description="Profilo, regole agenda e configurazione." />
      {/* Studio Info & Regole */}
      <form
        onSubmit={handleSaveStudio}
        className="bg-card rounded-card border border-line p-5 space-y-4"
      >
        <h2 className="text-base font-bold text-ink">Profilo Studio & Regole Agenda</h2>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-muted mb-1">Nome studio</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-muted mb-1">Categoria scheda clienti</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as Studio["category"])}
              className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm bg-card"
            >
              <option value="lash">Lashmaker / Sopracciglia</option>
              <option value="nail">Onicotecnica / Unghie</option>
              <option value="aesthetics">Centro Estetico</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-muted mb-1">Nome assistente digitale</label>
            <input
              value={assistantName}
              onChange={(e) => setAssistantName(e.target.value)}
              className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-muted mb-1">
              Tuo WhatsApp per alert disdette / escalation
            </label>
            <PhoneInput
              value={ownerWa}
              onChange={setOwnerWa}
              placeholder="333 1234567"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-muted mb-1">
              Instagram Business Account ID (opzionale, per DM automatici)
            </label>
            <input
              value={igAccountId}
              onChange={(e) => setIgAccountId(e.target.value)}
              placeholder="Es. 17841400000000000"
              className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-muted mb-1">
              Indirizzo dello studio (inviato solo dopo conferma)
            </label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Es. Via Emilia 12, Sassuolo (MO)"
              className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-muted mb-1">
              Citofono / indicazioni di accesso (opzionale)
            </label>
            <input
              value={addressNotes}
              onChange={(e) => setAddressNotes(e.target.value)}
              placeholder="Es. Scala B, citofono Rossi, parcheggio interno"
              className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Toggle Regole Opzionali */}
        <div className="pt-3 border-t border-line space-y-2.5">
          <div className="flex items-center justify-between text-sm">
            <span className="text-ink">Pausa tra appuntamenti (minuti)</span>
            <input
              type="number"
              min={0}
              max={120}
              value={rules.pause_minutes}
              onChange={(e) => setRules({ ...rules, pause_minutes: Number(e.target.value) })}
              className="w-20 rounded-input border border-field px-2.5 py-1 text-sm text-right min-h-[46px]"
            />
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <div>
              <span className="text-ink">Ultimo orario prenotabile (opzionale)</span>
              <p className="text-[11px] text-muted">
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
                className="rounded-input border border-field px-2.5 py-1 text-sm min-h-[46px]"
              />
              {rules.last_booking_time && (
                <button
                  type="button"
                  onClick={() => setRules({ ...rules, last_booking_time: null })}
                  className="min-h-11 min-w-11 text-[11px] text-muted hover:text-ink"
                >
                  Rimuovi
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <div>
              <span className="text-ink">Preavviso minimo per prenotare (ore)</span>
              <p className="text-[11px] text-muted">
                Es. 48 ore: impedisce alle clienti di prenotare con troppo poco preavviso.
              </p>
            </div>
            <input
              type="number"
              min={0}
              max={168}
              value={rules.min_advance_hours ?? 48}
              onChange={(e) =>
                setRules({
                  ...rules,
                  min_advance_hours: Math.max(0, Math.min(168, Number(e.target.value) || 0)),
                })
              }
              className="w-20 rounded-input border border-field px-2.5 py-1 text-sm text-right min-h-[46px]"
            />
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <div>
              <span className="text-ink">Anticipo massimo prenotazioni (giorni)</span>
              <p className="text-[11px] text-muted">
                Es. 30 giorni (1 mese): definisce fino a quando le clienti possono prenotare.
              </p>
            </div>
            <input
              type="number"
              min={1}
              max={180}
              value={rules.max_advance_days ?? 30}
              onChange={(e) =>
                setRules({
                  ...rules,
                  max_advance_days: Math.max(1, Math.min(180, Number(e.target.value) || 30)),
                })
              }
              className="w-20 rounded-input border border-field px-2.5 py-1 text-sm text-right min-h-[46px]"
            />
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <div>
              <span className="text-ink">Preavviso minimo disdetta online (ore)</span>
              <p className="text-[11px] text-muted">
                Es. 24 ore: sotto questa soglia la cliente deve contattare lo studio.
              </p>
            </div>
            <input
              type="number"
              min={0}
              max={72}
              value={rules.cancel_notice_hours ?? 24}
              onChange={(e) =>
                setRules({
                  ...rules,
                  cancel_notice_hours: Math.max(0, Math.min(72, Number(e.target.value) || 0)),
                })
              }
              className="w-20 rounded-input border border-field px-2.5 py-1 text-sm text-right min-h-[46px]"
            />
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <div>
              <span className="text-ink">Blocca prenotazioni dopo N buche</span>
              <p className="text-[11px] text-muted">
                Es. 3 buche: invita a chiamare lo studio (0 = disattivato).
              </p>
            </div>
            <input
              type="number"
              min={0}
              max={10}
              value={rules.max_no_shows_before_block ?? 3}
              onChange={(e) =>
                setRules({
                  ...rules,
                  max_no_shows_before_block: Math.max(0, Math.min(10, Number(e.target.value) || 0)),
                })
              }
              className="w-20 rounded-input border border-field px-2.5 py-1 text-sm text-right min-h-[46px]"
            />
          </div>
          <label className="flex items-center justify-between text-sm text-ink">
            <span>Richiedi acconto per nuove clienti</span>
            <input
              type="checkbox"
              checked={rules.require_deposit}
              onChange={(e) => setRules({ ...rules, require_deposit: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between text-sm text-ink">
            <span>Differenzia prezzi refill (2/3/4+ settimane)</span>
            <input
              type="checkbox"
              checked={rules.differentiate_refill_pricing}
              onChange={(e) =>
                setRules({ ...rules, differentiate_refill_pricing: e.target.checked })
              }
            />
          </label>
          <label className="flex items-center justify-between text-sm text-ink">
            <span>Chiedi sempre se ha lavoro fatto da altra collega</span>
            <input
              type="checkbox"
              checked={rules.ask_external_work_removal}
              onChange={(e) => setRules({ ...rules, ask_external_work_removal: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm text-ink">
            <div>
              <span>Chiudi automaticamente nei giorni festivi italiani</span>
              <p className="text-[11px] text-muted">
                Capodanno, Epifania, Pasqua/Pasquetta, 25/4, 1/5, 2/6, Ferragosto, 1/11, 8/12, Natale, S. Stefano.
              </p>
            </div>
            <input
              type="checkbox"
              checked={rules.close_italian_holidays ?? true}
              onChange={(e) =>
                setRules({ ...rules, close_italian_holidays: e.target.checked })
              }
            />
          </label>
          <div className="pt-2 space-y-2.5">
            <div>
              <span className="text-sm text-ink">Chiusure straordinarie, mezze giornate & ferie</span>
              <p className="text-[11px] text-muted">
                Puoi bloccare singole giornate, mezze giornate (09:00–13:00 o 13:00–18:00) oppure un intero periodo ferie (Dal → Al).
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[10px] text-muted mb-0.5">Dal *</label>
                <input
                  type="date"
                  value={closureStart}
                  onChange={(e) => {
                    setClosureStart(e.target.value);
                    if (!closureEnd || closureEnd < e.target.value) {
                      setClosureEnd(e.target.value);
                    }
                  }}
                  className="w-full rounded-input border border-line px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-muted mb-0.5">Al (opzionale)</label>
                <input
                  type="date"
                  value={closureEnd}
                  min={closureStart || undefined}
                  onChange={(e) => setClosureEnd(e.target.value)}
                  className="w-full rounded-input border border-field px-2 py-1.5 text-xs min-h-[46px]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-muted mb-0.5">Fascia</label>
                <select
                  value={closurePeriod}
                  onChange={(e) => setClosurePeriod(e.target.value as StudioClosureEntry["period"])}
                  className="w-full rounded-input border border-field px-2 py-1.5 text-xs bg-card min-h-[46px]"
                >
                  <option value="full">Giornata intera</option>
                  <option value="morning">Mattina (09:00–13:00)</option>
                  <option value="afternoon">Pomeriggio (13:00–18:00)</option>
                </select>
              </div>
              <div className="flex items-end gap-1.5">
                <input
                  type="text"
                  value={closureLabelInput}
                  onChange={(e) => setClosureLabelInput(e.target.value)}
                  placeholder="Nota (es. Ferie)"
                  className="min-w-0 flex-1 rounded-input border border-field px-2 py-1.5 text-xs min-h-[46px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!closureStart) return;
                    const endDate =
                      closureEnd && closureEnd >= closureStart ? closureEnd : closureStart;
                    const entry: StudioClosureEntry = {
                      start_date: closureStart,
                      end_date: endDate,
                      period: closurePeriod,
                      ...(closureLabelInput.trim() ? { label: closureLabelInput.trim() } : {}),
                    };
                    setRules({
                      ...rules,
                      closures: [...(rules.closures ?? []), entry],
                    });
                    setClosureStart("");
                    setClosureEnd("");
                    setClosurePeriod("full");
                    setClosureLabelInput("");
                  }}
                  className="min-h-11 shrink-0 px-3 py-1.5 rounded-button bg-neutral-bg hover:bg-line text-xs font-semibold text-ink"
                >
                  Aggiungi
                </button>
              </div>
            </div>
            {((rules.closures ?? []).length > 0 || (rules.closed_dates ?? []).length > 0) && (
              <div className="flex flex-wrap gap-1.5">
                {(rules.closures ?? []).map((c, idx) => {
                  const rangeLabel =
                    c.start_date === c.end_date ? c.start_date : `${c.start_date} → ${c.end_date}`;
                  const periodLabel =
                    c.period === "morning"
                      ? "Mattina 09–13"
                      : c.period === "afternoon"
                        ? "Pomeriggio 13–18"
                        : "Tutto il giorno";
                  return (
                    <span
                      key={`${c.start_date}-${c.end_date}-${c.period}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-blush border border-nude px-2.5 py-1 text-[11px] font-medium text-primary"
                    >
                      {rangeLabel} · {periodLabel}
                      {c.label ? ` (${c.label})` : ""}
                      <button
                        type="button"
                        onClick={() =>
                          setRules({
                            ...rules,
                            closures: (rules.closures ?? []).filter((_, i) => i !== idx),
                          })
                        }
                        className="inline-flex size-6 -mr-1 items-center justify-center rounded-full text-primary hover:bg-nude/60 hover:text-primary-strong font-bold"
                      >
                        ×
                      </button>
                    </span>
                  );
                })}
                {(rules.closed_dates ?? []).map((d) => (
                  <span
                    key={d}
                    className="inline-flex items-center gap-1.5 rounded-full bg-blush border border-nude px-2.5 py-1 text-[11px] font-medium text-primary"
                  >
                    {d} · Tutto il giorno
                    <button
                      type="button"
                      onClick={() =>
                        setRules({
                          ...rules,
                          closed_dates: (rules.closed_dates ?? []).filter((x) => x !== d),
                        })
                      }
                      className="inline-flex size-6 -mr-1 items-center justify-center rounded-full text-primary hover:bg-nude/60 hover:text-primary-strong font-bold"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Orari Apertura */}
        <div className="pt-3 border-t border-line space-y-2">
          <p className="text-xs font-bold text-ink">Orari di apertura</p>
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
                  <span className="font-medium text-ink">{label}</span>
                </label>
                {isOpen ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="time"
                      value={range[0]}
                      onChange={(e) =>
                        setHours({ ...hours, [key]: [[e.target.value, range[1]]] })
                      }
                      className="rounded-input border border-field px-2 py-1 min-h-[46px]"
                    />
                    <span>–</span>
                    <input
                      type="time"
                      value={range[1]}
                      onChange={(e) =>
                        setHours({ ...hours, [key]: [[range[0], e.target.value]] })
                      }
                      className="rounded-input border border-field px-2 py-1 min-h-[46px]"
                    />
                  </div>
                ) : (
                  <span className="text-muted">Chiuso</span>
                )}
              </div>
            );
          })}
        </div>

        {statusMsg && (
          <p className="text-xs font-medium text-success bg-success-bg px-3 py-2 rounded-card">
            {statusMsg}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-button bg-primary text-white text-xs font-semibold"
          >
            <Save className="w-4 h-4" />
            Salva impostazioni
          </button>
          <button
            type="button"
            onClick={handleEnablePush}
            className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-button bg-neutral-bg text-ink text-xs font-semibold hover:bg-line"
          >
            <Bell className="w-4 h-4 text-primary" />
            Attiva Notifiche Push PWA
          </button>
        </div>
      </form>

      {/* Listino Servizi */}
      <div className="bg-card rounded-card border border-line p-5 space-y-4">
        <h2 className="text-base font-bold text-ink">Listino Trattamenti & Prezzi</h2>
        {services.length === 0 ? (
          <div className="rounded-card border border-dashed border-field bg-canvas p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-muted">
              Il tuo listino è vuoto: inserisci i tuoi trattamenti qui sotto oppure carica qualche
              servizio di esempio da personalizzare.
            </p>
            <button
              type="button"
              onClick={handleSeedExampleServices}
              className="min-h-11 shrink-0 px-3 py-2 rounded-button border border-nude bg-blush text-primary text-xs font-semibold hover:bg-nude/60 transition"
            >
              Carica servizi di esempio
            </button>
          </div>
        ) : (
          <div className="divide-y divide-line">
            {services.map((s) =>
              editingServiceId === s.id ? (
                <form key={s.id} onSubmit={handleUpdateService} className="py-3 space-y-2.5">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <input
                      required
                      value={editSName}
                      onChange={(e) => setEditSName(e.target.value)}
                      placeholder="Nome trattamento *"
                      className="col-span-2 rounded-input border border-field px-3 py-2 text-sm min-h-[46px]"
                    />
                    <input
                      required
                      value={editSPrice}
                      onChange={(e) => setEditSPrice(e.target.value)}
                      placeholder="Prezzo €"
                      className="rounded-input border border-field px-3 py-2 text-sm min-h-[46px]"
                    />
                    <input
                      required
                      type="number"
                      min={1}
                      max={720}
                      value={editSDuration}
                      onChange={(e) => setEditSDuration(e.target.value)}
                      placeholder="Minuti"
                      className="rounded-input border border-field px-3 py-2 text-sm min-h-[46px]"
                    />
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={editSAddonDuration}
                      onChange={(e) => setEditSAddonDuration(e.target.value)}
                      placeholder="Se abbinato (min)"
                      title="Durata opzionale se aggiunto a un altro trattamento"
                      className="rounded-input border border-field px-3 py-2 text-sm min-h-[46px]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs text-muted">
                      <input
                        type="checkbox"
                        checked={editSRefill}
                        onChange={(e) => setEditSRefill(e.target.checked)}
                      />
                      È un trattamento di refill
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingServiceId(null)}
                        className="min-h-11 px-3 py-1.5 rounded-button bg-neutral-bg text-xs font-medium text-muted hover:text-ink"
                      >
                        Annulla
                      </button>
                      <button
                        type="submit"
                        className="min-h-11 px-3.5 py-1.5 rounded-button bg-primary text-white text-xs font-semibold hover:bg-primary-strong transition"
                      >
                        Salva
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <div key={s.id} className="py-2.5 flex items-center justify-between text-sm gap-2">
                  <div>
                    <p className="font-semibold text-ink">{s.name}</p>
                    <p className="text-xs text-muted">
                      {formatEuro(s.price_cents)} · {s.duration_minutes} min
                      {s.addon_duration_minutes
                        ? ` (+${s.addon_duration_minutes} min se abbinato)`
                        : ""}
                      {s.is_refill ? " · Refill" : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditService(s)}
                      className="grid min-h-11 min-w-11 place-items-center rounded-button text-muted transition hover:bg-neutral-bg hover:text-ink"
                      title="Modifica trattamento"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteService(s.id)}
                      className="grid min-h-11 min-w-11 place-items-center rounded-button text-muted transition hover:bg-danger-bg hover:text-danger"
                      title="Elimina trattamento"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        )}

        <form onSubmit={handleAddService} className="pt-3 border-t border-line space-y-2.5">
          <p className="text-xs font-bold text-ink">Aggiungi trattamento</p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input
              required
              value={sName}
              onChange={(e) => setSName(e.target.value)}
              placeholder="Nome trattamento *"
              className="col-span-2 rounded-input border border-field px-3 py-2 text-sm min-h-[46px]"
            />
            <input
              required
              value={sPrice}
              onChange={(e) => setSPrice(e.target.value)}
              placeholder="Prezzo €"
              className="rounded-input border border-field px-3 py-2 text-sm min-h-[46px]"
            />
            <input
              required
              type="number"
              min={1}
              max={720}
              value={sDuration}
              onChange={(e) => setSDuration(e.target.value)}
              placeholder="Minuti"
              className="rounded-input border border-field px-3 py-2 text-sm min-h-[46px]"
            />
            <input
              type="number"
              min={1}
              max={720}
              value={sAddonDuration}
              onChange={(e) => setSAddonDuration(e.target.value)}
              placeholder="Se abbinato (min)"
              title="Durata opzionale se aggiunto a un altro trattamento"
              className="rounded-input border border-field px-3 py-2 text-sm min-h-[46px]"
            />
          </div>
          <p className="text-[11px] text-muted">
            "Se abbinato (min)" è opzionale: indica quanto tempo aggiungere quando questo trattamento viene prenotato insieme a un altro (es. Laminazione 60 min da sola, 30 min se abbinata alle extension).
          </p>
          <label className="flex items-center gap-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={sRefill}
              onChange={(e) => setSRefill(e.target.checked)}
            />
            È un trattamento di refill
          </label>
          <button
            type="submit"
            className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-primary text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            Aggiungi al listino
          </button>
        </form>
      </div>

      {/* Privacy, GDPR & Dati Studio */}
      <div className="bg-card rounded-card border border-line p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            <h2 className="text-base font-bold text-ink">Privacy, GDPR & Dati Studio</h2>
          </div>
          <Link to="/privacy" className="text-xs font-semibold text-primary hover:underline">
            Leggi Privacy Policy (v2.0)
          </Link>
        </div>

        <p className="text-xs text-muted leading-relaxed">
          Puoi esercitare in autonomia i diritti di accesso e portabilità (Art. 15/20 GDPR)
          esportando l'archivio completo dello studio in formato JSON, oppure richiedere
          l'eliminazione immediata dell'account e di tutti i dati associati (Art. 17 GDPR).
        </p>

        <button
          type="button"
          onClick={handleExportStudio}
          className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-button bg-neutral-bg hover:bg-line text-ink text-xs font-semibold"
        >
          <Download className="w-4 h-4 text-primary" />
          Esporta tutti i dati Studio (JSON)
        </button>

        <form
          onSubmit={handleDeleteAccount}
          className="pt-3 border-t border-line space-y-2.5"
        >
          <p className="text-xs font-semibold text-danger">
            Zona pericolosa — Elimina account Studio e dati (Art. 17 GDPR)
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              required
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Conferma con la tua password"
              className="flex-1 rounded-input border border-danger/30 px-3 py-2 text-xs min-h-[46px]"
            />
            <button
              type="submit"
              disabled={deletingAccount || !deletePassword}
              className="min-h-11 px-4 py-2 rounded-button border border-danger/30 bg-danger-bg text-danger hover:brightness-95 transition text-xs font-semibold disabled:opacity-60"
            >
              {deletingAccount ? "Eliminazione..." : "Elimina account definitivamente"}
            </button>
          </div>
        </form>

        {gdprMsg && (
          <p className="text-xs font-medium text-success bg-success-bg px-3 py-2 rounded-card">
            {gdprMsg}
          </p>
        )}
      </div>
    </div>
  );
}
