import React, { useEffect, useMemo, useState } from "react";
import {
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  MessageCircle,
  Sparkles,
} from "lucide-react";
import { apiFetch, formatEuro, formatTimeIt } from "../lib/api";
import type { AppointmentRecord, ClientRecord, ServiceItem, Studio } from "../../shared/types";
import { PageHeader } from "../components/ui";

interface Props {
  studio: Studio;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  booked: { label: "Prenotato", cls: "bg-neutral-bg text-ink" },
  reminder_sent: { label: "Promemoria inviato", cls: "bg-warning-bg text-warning" },
  confirmed: { label: "Confermato", cls: "bg-success-bg text-success" },
  completed: { label: "Completato", cls: "bg-info-bg text-info" },
  cancelled_early: { label: "Disdetto in tempo", cls: "bg-neutral-bg text-muted line-through" },
  no_show: { label: "Buca", cls: "bg-danger-bg text-danger" },
  rescheduled: { label: "Spostato", cls: "bg-blush text-primary-strong" },
};

function buildWhatsAppReminderUrl(appt: AppointmentRecord, studioName: string): string | null {
  if (!appt.client_phone) return null;
  const digits = appt.client_phone.replace(/\D/g, "");
  if (digits.length < 6) return null;
  const d = new Date(appt.starts_at);
  const dateStr = new Intl.DateTimeFormat("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(d);
  const timeStr = formatTimeIt(appt.starts_at);
  const manageUrl = `${window.location.origin}/m/${appt.manage_token}`;
  const msg = `Ciao ${appt.client_name}! Ti ricordo il tuo appuntamento da ${studioName} per ${
    appt.service_name || "il tuo trattamento"
  } il ${dateStr} alle ${timeStr}. Conferma la tua presenza (e vedi l'indirizzo dello studio) o sposta l'orario da qui: ${manageUrl}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

function toDateInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function CalendarPage({ studio }: Props) {
  const [view, setView] = useState<"day" | "week" | "month">("day");
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewModal, setShowNewModal] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New appointment form state
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [dateInput, setDateInput] = useState(() => toDateInput(new Date()));
  const [timeInput, setTimeInput] = useState("10:00");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const { fromIso, toIso, rangeLabel } = useMemo(() => {
    const start = new Date(anchorDate);
    const end = new Date(anchorDate);
    if (view === "day") {
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
      return {
        fromIso: start.toISOString(),
        toIso: end.toISOString(),
        rangeLabel: new Intl.DateTimeFormat("it-IT", {
          weekday: "long",
          day: "numeric",
          month: "long",
        }).format(anchorDate),
      };
    }
    if (view === "week") {
      const dow = (start.getDay() + 6) % 7; // Monday = 0
      start.setDate(start.getDate() - dow);
      start.setHours(0, 0, 0, 0);
      end.setTime(start.getTime());
      end.setDate(end.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      return {
        fromIso: start.toISOString(),
        toIso: end.toISOString(),
        rangeLabel: `${start.getDate()}–${end.getDate()} ${new Intl.DateTimeFormat("it-IT", {
          month: "long",
        }).format(end)}`,
      };
    }
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    end.setMonth(start.getMonth() + 1, 0);
    end.setHours(23, 59, 59, 999);
    return {
      fromIso: start.toISOString(),
      toIso: end.toISOString(),
      rangeLabel: new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric" }).format(
        anchorDate
      ),
    };
  }, [anchorDate, view]);

  async function loadData() {
    setLoading(true);
    try {
      const [apptsRes, servRes, cliRes] = await Promise.all([
        apiFetch<{ appointments: AppointmentRecord[] }>(
          `/api/appointments?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`
        ),
        apiFetch<{ services: ServiceItem[] }>("/api/services"),
        apiFetch<{ clients: ClientRecord[] }>("/api/clients"),
      ]);
      setAppointments(apptsRes.appointments);
      setServices(servRes.services.filter((s) => s.active));
      setClients(cliRes.clients);
      if (!serviceId && servRes.services.length > 0) {
        setServiceId(servRes.services[0].id);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [fromIso, toIso]);

  function shiftDate(delta: number) {
    const d = new Date(anchorDate);
    if (view === "day") d.setDate(d.getDate() + delta);
    else if (view === "week") d.setDate(d.getDate() + delta * 7);
    else d.setMonth(d.getMonth() + delta);
    setAnchorDate(d);
  }

  async function handleStatusChange(id: string, status: string) {
    await apiFetch(`/api/appointments/${id}/status`, {
      method: "POST",
      body: JSON.stringify({ status }),
    });
    await loadData();
  }

  async function handleCreateAppointment(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const localDt = new Date(`${dateInput}T${timeInput}:00`);
      await apiFetch("/api/appointments", {
        method: "POST",
        body: JSON.stringify({
          client_id: selectedClientId || undefined,
          client_name: selectedClientId ? undefined : clientName,
          client_phone: selectedClientId ? undefined : clientPhone,
          service_id: serviceId || null,
          starts_at: localDt.toISOString(),
          notes,
        }),
      });
      setShowNewModal(false);
      setClientName("");
      setClientPhone("");
      setSelectedClientId("");
      setNotes("");
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  function copyManageLink(appt: AppointmentRecord) {
    const url = `${window.location.origin}/m/${appt.manage_token}`;
    navigator.clipboard.writeText(url);
    setCopiedId(appt.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="space-y-4">
      <PageHeader eyebrow={`${studio.name} · Pilota`} title="La tua agenda" description="Organizza gli appuntamenti del tuo studio." />
      {/* View Switcher + Date Nav */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-card border border-line rounded-card p-1">
          {(["day", "week", "month"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`min-h-11 px-3 py-1.5 rounded-button text-xs font-medium transition ${
                view === v ? "bg-primary text-white" : "text-muted hover:bg-neutral-bg"
              }`}
            >
              {v === "day" ? "Giorno" : v === "week" ? "Settimana" : "Mese"}
            </button>
          ))}
        </div>

        <button
          onClick={() => {
            setDateInput(toDateInput(anchorDate));
            setShowNewModal(true);
          }}
          className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-primary hover:bg-primary-strong text-white text-xs font-semibold shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Nuovo appuntamento
        </button>
      </div>

      {/* Period Navigator */}
      <div className="flex items-center justify-between bg-card rounded-card border border-line px-3 py-2.5">
        <button
          onClick={() => shiftDate(-1)}
          className="grid min-h-11 min-w-11 place-items-center rounded-button text-muted transition hover:bg-neutral-bg"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="text-center">
          <p className="text-sm font-semibold capitalize text-ink">{rangeLabel}</p>
          <button
            onClick={() => setAnchorDate(new Date())}
            className="inline-flex items-center justify-center px-2 py-1 text-[11px] font-medium text-primary hover:underline"
          >
            Torna a oggi
          </button>
        </div>
        <button
          onClick={() => shiftDate(1)}
          className="grid min-h-11 min-w-11 place-items-center rounded-button text-muted transition hover:bg-neutral-bg"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Appointments List */}
      {loading ? (
        <div className="text-center py-12 text-muted text-sm">Caricamento agenda...</div>
      ) : appointments.length === 0 ? (
        <div className="bg-card rounded-card border border-dashed border-field p-8 text-center">
          <Sparkles className="w-8 h-8 text-nude mx-auto mb-2" />
          <p className="text-sm font-medium text-ink">
            Nessun appuntamento in questo periodo
          </p>
          <p className="text-xs text-muted mt-1">
            Aggiungi un appuntamento o condividi il tuo link{" "}
            <span className="font-mono text-primary">/b/{studio.slug}</span> su Instagram.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {appointments.map((appt) => {
            const badge = STATUS_BADGE[appt.status] || STATUS_BADGE.booked;
            return (
              <div
                key={appt.id}
                className="bg-card rounded-card border border-line p-4 shadow-2xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-muted">
                      <Clock className="w-3.5 h-3.5 text-primary" />
                      <span className="font-semibold text-ink">
                        {view !== "day" &&
                          `${new Intl.DateTimeFormat("it-IT", {
                            weekday: "short",
                            day: "2-digit",
                            month: "2-digit",
                          }).format(new Date(appt.starts_at))} · `}
                        {formatTimeIt(appt.starts_at)} – {formatTimeIt(appt.ends_at)}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-ink mt-1">{appt.client_name}</h3>
                    <p className="text-xs text-muted">
                      {appt.service_name || "Trattamento"} ·{" "}
                      <span className="font-semibold text-ink">
                        {formatEuro(appt.price_cents)}
                      </span>
                      {appt.client_phone && (
                        <span className="text-muted"> · {appt.client_phone}</span>
                      )}
                    </p>
                    {appt.notes && (
                      <p className="text-xs text-muted mt-1 italic">"{appt.notes}"</p>
                    )}
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>

                {/* Quick Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
                  {appt.status !== "confirmed" && appt.status !== "completed" && (
                    <button
                      onClick={() => handleStatusChange(appt.id, "confirmed")}
                      className="min-h-11 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-button text-xs font-medium bg-success-bg text-success hover:brightness-95 transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Conferma
                    </button>
                  )}
                  {appt.status !== "completed" && (
                    <button
                      onClick={() => handleStatusChange(appt.id, "completed")}
                      className="min-h-11 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-button text-xs font-medium bg-info-bg text-info hover:brightness-95 transition"
                    >
                      Completa (+{formatEuro(appt.price_cents)})
                    </button>
                  )}
                  {appt.status !== "no_show" && appt.status !== "completed" && (
                    <button
                      onClick={() => handleStatusChange(appt.id, "no_show")}
                      className="min-h-11 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-button text-xs font-medium bg-danger-bg text-danger hover:brightness-95 transition"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Segna Buca
                    </button>
                  )}
                  {(() => {
                    const isActive =
                      appt.status !== "cancelled_early" &&
                      appt.status !== "completed" &&
                      appt.status !== "no_show";
                    const waUrl = isActive ? buildWhatsAppReminderUrl(appt, studio.name) : null;
                    if (!waUrl) return null;
                    return (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-11 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-button text-xs font-semibold bg-whatsapp text-white hover:opacity-90 transition"
                        title="Apri WhatsApp con messaggio e link di conferma già pronti"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Invia WhatsApp
                      </a>
                    );
                  })()}
                  <button
                    onClick={() => copyManageLink(appt)}
                    className="min-h-11 ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-button text-xs font-medium text-ink bg-neutral-bg hover:bg-line transition"
                    title="Link per la cliente (conferma o sposta senza app)"
                  >
                    {copiedId === appt.id ? (
                      <Check className="w-3.5 h-3.5 text-success" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === appt.id ? "Copiato" : "Link cliente"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Appointment Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-card w-full sm:max-w-md rounded-t-3xl sm:rounded-[20px] p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink">Nuovo Appuntamento</h2>
              <button
                onClick={() => setShowNewModal(false)}
                className="min-h-11 min-w-11 text-muted hover:text-ink text-sm"
              >
                Chiudi
              </button>
            </div>

            <form onSubmit={handleCreateAppointment} className="space-y-3.5">
              {clients.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    Cliente esistente (oppure lascia vuoto per crearne una nuova)
                  </label>
                  <select
                    value={selectedClientId}
                    onChange={(e) => setSelectedClientId(e.target.value)}
                    className="w-full min-h-[46px] rounded-input border border-field px-3 py-2.5 text-sm bg-card"
                  >
                    <option value="">+ Nuova cliente</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name} {c.phone_e164 ? `(${c.phone_e164})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {!selectedClientId && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">
                      Nome e cognome *
                    </label>
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Giulia Rossi"
                      className="w-full min-h-[46px] rounded-input border border-field px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">
                      WhatsApp (per promemoria 24h)
                    </label>
                    <input
                      type="tel"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="333 1234567"
                      className="w-full min-h-[46px] rounded-input border border-field px-3 py-2.5 text-sm"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-muted mb-1">Trattamento</label>
                <select
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                  className="w-full min-h-[46px] rounded-input border border-field px-3 py-2.5 text-sm bg-card"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {formatEuro(s.price_cents)} ({s.duration_minutes} min)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="w-full min-h-[46px] rounded-input border border-field px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Ora *</label>
                  <input
                    type="time"
                    required
                    value={timeInput}
                    onChange={(e) => setTimeInput(e.target.value)}
                    className="w-full min-h-[46px] rounded-input border border-field px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1">Note</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Es. ha già ciglia fatte altrove"
                  className="w-full min-h-[46px] rounded-input border border-field px-3 py-2.5 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="min-h-11 min-w-11 w-full py-3 rounded-button bg-primary hover:bg-primary-strong text-white font-semibold text-sm disabled:opacity-60"
              >
                {saving ? "Salvataggio..." : "Salva in agenda"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
