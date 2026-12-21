import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { CheckCircle2, Calendar, XCircle, MapPin, Lock } from "lucide-react";
import { apiFetch, formatDateTimeIt } from "../lib/api";

const STATUS_LABELS: Record<string, string> = {
  booked: "Prenotato",
  reminder_sent: "Promemoria inviato — in attesa di conferma",
  confirmed: "Confermato",
  cancelled_early: "Disdetto",
  completed: "Completato",
  no_show: "Non presentato",
  rescheduled: "Spostato",
};

interface ManagedAppointment {
  id: string;
  studio_name: string;
  studio_slug: string;
  studio_address?: string | null;
  studio_address_notes?: string | null;
  has_studio_address?: boolean;
  min_advance_hours?: number;
  max_advance_days?: number;
  cancel_notice_hours?: number;
  can_cancel_online?: boolean;
  can_confirm_online?: boolean;
  confirm_window_hours?: number;
  client_name: string;
  service_id: string | null;
  service_ids?: string[];
  service_name: string;
  duration_minutes?: number;
  starts_at: string;
  status: string;
  wa_reminder_opt_out?: boolean;
}

interface SlotItem {
  starts_at: string;
  label_local: string;
}

export default function ManageAppointmentPage() {
  const { token } = useParams<{ token: string }>();
  const [appt, setAppt] = useState<ManagedAppointment | null>(null);
  const [rescheduleMode, setRescheduleMode] = useState(false);
  const [dateStr, setDateStr] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [closureLabel, setClosureLabel] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadAppt() {
    if (!token) return;
    try {
      const res = await apiFetch<{ appointment: ManagedAppointment }>(`/api/public/manage/${token}`);
      setAppt(res.appointment);
      const minH = res.appointment.min_advance_hours ?? 48;
      const minD = new Date();
      minD.setDate(minD.getDate() + Math.floor(minH / 24));
      const minStr = minD.toISOString().slice(0, 10);
      setDateStr((prev) => (prev < minStr ? minStr : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Link non valido");
    }
  }

  useEffect(() => {
    loadAppt();
  }, [token]);

  useEffect(() => {
    if (!rescheduleMode || !appt?.studio_slug) return;
    const queryParam = appt.duration_minutes
      ? `durationMinutes=${appt.duration_minutes}`
      : appt.service_ids && appt.service_ids.length > 0
        ? `serviceIds=${encodeURIComponent(appt.service_ids.join(","))}`
        : appt.service_id
          ? `serviceId=${encodeURIComponent(appt.service_id)}`
          : "durationMinutes=60";
    setClosureLabel(null);
    apiFetch<{ slots: SlotItem[]; closure_label?: string | null }>(
      `/api/public/studio/${appt.studio_slug}/slots?date=${dateStr}&${queryParam}`
    ).then((res) => {
      setSlots(res.slots);
      setClosureLabel(res.closure_label ?? null);
    });
  }, [rescheduleMode, dateStr, appt]);

  async function handleConfirm() {
    setActionError(null);
    try {
      await apiFetch(`/api/public/manage/${token}/confirm`, { method: "POST" });
      setMessage("Grazie! Appuntamento confermato.");
      await loadAppt();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Impossibile confermare ora");
    }
  }

  async function handleReschedule(startsAt: string) {
    setActionError(null);
    try {
      await apiFetch(`/api/public/manage/${token}/reschedule`, {
        method: "POST",
        body: JSON.stringify({ starts_at: startsAt }),
      });
      setRescheduleMode(false);
      setMessage("Appuntamento spostato con successo!");
      await loadAppt();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Errore spostamento");
    }
  }

  async function handleCancel() {
    setActionError(null);
    try {
      await apiFetch(`/api/public/manage/${token}/cancel`, { method: "POST" });
      setMessage("Appuntamento disdetto. Grazie per aver avvisato in anticipo!");
      await loadAppt();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Errore disdetta");
    }
  }

  async function handleToggleReminders(enabled: boolean) {
    await apiFetch(`/api/public/manage/${token}/reminders`, {
      method: "POST",
      body: JSON.stringify({ enabled }),
    });
    setMessage(
      enabled
        ? "Promemoria WhatsApp 24h riattivati."
        : "Promemoria WhatsApp disattivati come richiesto (Art. 7 GDPR)."
    );
    await loadAppt();
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 text-sm text-danger">
        {error}
      </div>
    );
  }

  if (!appt) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 text-sm text-muted">
        Caricamento appuntamento...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-blush flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-card rounded-[20px] border border-nude p-6 space-y-4 shadow-xs">
        <div>
          <p className="text-xs font-semibold text-primary uppercase">{appt.studio_name}</p>
          <h1 className="font-display text-xl font-semibold text-ink mt-1">Ciao {appt.client_name}</h1>
          <p className="text-sm text-muted mt-1">
            {appt.service_name} · <strong>{formatDateTimeIt(appt.starts_at)}</strong>
          </p>
          <p className="text-xs text-muted mt-1">
            Stato attuale: <strong>{STATUS_LABELS[appt.status] || appt.status}</strong>
          </p>
        </div>

        {message && (
          <div className="rounded-card bg-success-bg border border-success/30 text-success text-xs p-3 font-medium">
            {message}
          </div>
        )}
        {actionError && (
          <div className="rounded-card bg-danger-bg border border-danger/30 text-danger text-xs p-3 font-medium">
            {actionError}
          </div>
        )}

        {appt.status === "confirmed" && appt.studio_address && (
          <div className="rounded-card border border-nude bg-blush p-4 space-y-2 text-left">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div className="text-xs text-ink space-y-1">
                <p className="font-bold text-ink">Indirizzo dello studio</p>
                <p>{appt.studio_address}</p>
                {appt.studio_address_notes && (
                  <p className="text-muted">
                    <strong>Indicazioni / citofono:</strong> {appt.studio_address_notes}
                  </p>
                )}
              </div>
            </div>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(appt.studio_address)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs font-semibold text-primary underline"
            >
              Apri su Google Maps →
            </a>
          </div>
        )}

        {appt.status !== "confirmed" &&
          appt.status !== "cancelled_early" &&
          appt.status !== "completed" &&
          (appt.has_studio_address || appt.can_confirm_online === false) && (
            <div className="rounded-card border border-line bg-canvas p-3 flex items-start gap-2 text-xs text-muted">
              <Lock className="w-4 h-4 text-muted shrink-0 mt-0.5" />
              <span>
                {appt.can_confirm_online === false
                  ? `La conferma di presenza${
                      appt.has_studio_address ? " (con sblocco dell'indirizzo dello studio)" : ""
                    } si attiva ${
                      appt.confirm_window_hours ?? 36
                    } ore prima dell'appuntamento e tramite il promemoria WhatsApp.`
                  : "L'indirizzo esatto dello studio e le indicazioni compariranno qui subito dopo aver confermato la tua presenza."}
              </span>
            </div>
          )}

        {appt.status !== "cancelled_early" && appt.status !== "completed" && (
          <div className="space-y-2.5 pt-2">
            {appt.status !== "confirmed" && appt.can_confirm_online !== false && (
              <button
                onClick={handleConfirm}
                className="min-h-11 min-w-11 w-full py-3 rounded-button bg-success hover:opacity-90 transition text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Confermo la mia presenza
              </button>
            )}
            <button
              onClick={() => setRescheduleMode(!rescheduleMode)}
              className="min-h-11 min-w-11 w-full py-3 rounded-button bg-neutral-bg hover:bg-line text-ink text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <Calendar className="w-4 h-4" />
              Devo spostare data/orario
            </button>
            <button
              onClick={handleCancel}
              disabled={appt.can_cancel_online === false}
              className="min-h-11 min-w-11 w-full py-2.5 rounded-button border border-danger/30 text-danger hover:bg-danger-bg text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <XCircle className="w-4 h-4" />
              Disdici appuntamento
            </button>
            {appt.can_cancel_online === false && (
              <p className="text-[11px] text-warning bg-warning-bg border border-warning/30 rounded-card px-3 py-2 text-center">
                Mancano meno di {appt.cancel_notice_hours ?? 24} ore: per disdire contatta direttamente lo studio.
              </p>
            )}
          </div>
        )}

        {rescheduleMode && (() => {
          const minAdvanceHours = appt.min_advance_hours ?? 48;
          const minD = new Date();
          minD.setDate(minD.getDate() + Math.floor(minAdvanceHours / 24));
          const minDateStr = minD.toISOString().slice(0, 10);
          const maxAdvanceDays = appt.max_advance_days ?? 30;
          const maxD = new Date();
          maxD.setDate(maxD.getDate() + maxAdvanceDays);
          const maxDateStr = maxD.toISOString().slice(0, 10);
          return (
          <div className="pt-3 border-t border-line space-y-3">
            <input
              type="date"
              value={dateStr}
              min={minDateStr}
              max={maxDateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              {slots.map((s) => (
                <button
                  key={s.starts_at}
                  onClick={() => handleReschedule(s.starts_at)}
                  className="min-h-11 min-w-11 py-2 rounded-button border border-line hover:border-primary text-xs font-semibold"
                >
                  {s.label_local}
                </button>
              ))}
              {slots.length === 0 && (
                <p className="col-span-3 text-xs text-muted">
                  {closureLabel || "Nessuno slot libero in questa data."}
                </p>
              )}
            </div>
          </div>
          );
        })()}

        <div className="pt-3 border-t border-line space-y-2 text-center">
          <div className="flex items-center justify-between gap-2 rounded-card bg-canvas border border-line px-3 py-2 text-left text-[11px] text-muted">
            <span>
              Promemoria WhatsApp 24h:{" "}
              <strong>{appt.wa_reminder_opt_out ? "Disattivati" : "Attivi"}</strong>
            </span>
            <button
              type="button"
              onClick={() => handleToggleReminders(Boolean(appt.wa_reminder_opt_out))}
              className="min-h-11 min-w-11 shrink-0 font-semibold text-primary hover:underline"
            >
              {appt.wa_reminder_opt_out ? "Riattiva" : "Disattiva"}
            </button>
          </div>
          <Link to="/privacy" className="inline-block text-[11px] text-muted hover:text-primary underline">
            Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
