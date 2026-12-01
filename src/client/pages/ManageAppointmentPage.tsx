import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { CheckCircle2, Calendar, XCircle, MapPin, Lock } from "lucide-react";
import { apiFetch, formatDateTimeIt } from "../lib/api";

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
  client_name: string;
  service_id: string | null;
  service_name: string;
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
    if (!rescheduleMode || !appt?.studio_slug || !appt.service_id) return;
    setClosureLabel(null);
    apiFetch<{ slots: SlotItem[]; closure_label?: string | null }>(
      `/api/public/studio/${appt.studio_slug}/slots?date=${dateStr}&serviceId=${appt.service_id}`
    ).then((res) => {
      setSlots(res.slots);
      setClosureLabel(res.closure_label ?? null);
    });
  }, [rescheduleMode, dateStr, appt]);

  async function handleConfirm() {
    setActionError(null);
    await apiFetch(`/api/public/manage/${token}/confirm`, { method: "POST" });
    setMessage("Grazie! Appuntamento confermato ✅");
    await loadAppt();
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
      <div className="min-h-screen flex items-center justify-center p-4 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!appt) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 text-sm text-stone-500">
        Caricamento appuntamento...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-rose-50/40 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-rose-100 p-6 space-y-4 shadow-xs">
        <div>
          <p className="text-xs font-semibold text-rose-700 uppercase">{appt.studio_name}</p>
          <h1 className="text-xl font-bold text-stone-900 mt-1">Ciao {appt.client_name}</h1>
          <p className="text-sm text-stone-600 mt-1">
            {appt.service_name} · <strong>{formatDateTimeIt(appt.starts_at)}</strong>
          </p>
          <p className="text-xs text-stone-500 mt-1">
            Stato attuale: <strong className="uppercase">{appt.status}</strong>
          </p>
        </div>

        {message && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs p-3 font-medium">
            {message}
          </div>
        )}
        {actionError && (
          <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs p-3 font-medium">
            {actionError}
          </div>
        )}

        {appt.status === "confirmed" && appt.studio_address && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 space-y-2 text-left">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
              <div className="text-xs text-stone-800 space-y-1">
                <p className="font-bold text-stone-900">Indirizzo dello studio</p>
                <p>{appt.studio_address}</p>
                {appt.studio_address_notes && (
                  <p className="text-stone-600">
                    <strong>Indicazioni / citofono:</strong> {appt.studio_address_notes}
                  </p>
                )}
              </div>
            </div>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(appt.studio_address)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs font-semibold text-rose-700 underline"
            >
              Apri su Google Maps →
            </a>
          </div>
        )}

        {appt.status !== "confirmed" &&
          appt.status !== "cancelled_early" &&
          appt.status !== "completed" &&
          appt.has_studio_address && (
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 flex items-start gap-2 text-xs text-stone-600">
              <Lock className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
              <span>
                L'indirizzo esatto dello studio e le indicazioni compariranno qui subito dopo aver
                confermato la tua presenza.
              </span>
            </div>
          )}

        {appt.status !== "cancelled_early" && appt.status !== "completed" && (
          <div className="space-y-2.5 pt-2">
            {appt.status !== "confirmed" && (
              <button
                onClick={handleConfirm}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Confermo la mia presenza
              </button>
            )}
            <button
              onClick={() => setRescheduleMode(!rescheduleMode)}
              className="w-full py-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <Calendar className="w-4 h-4" />
              Devo spostare data/orario
            </button>
            <button
              onClick={handleCancel}
              disabled={appt.can_cancel_online === false}
              className="w-full py-2.5 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <XCircle className="w-4 h-4" />
              Disdici appuntamento
            </button>
            {appt.can_cancel_online === false && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-center">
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
          <div className="pt-3 border-t border-stone-100 space-y-3">
            <input
              type="date"
              value={dateStr}
              min={minDateStr}
              max={maxDateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              {slots.map((s) => (
                <button
                  key={s.starts_at}
                  onClick={() => handleReschedule(s.starts_at)}
                  className="py-2 rounded-xl border border-stone-200 hover:border-rose-500 text-xs font-semibold"
                >
                  {s.label_local}
                </button>
              ))}
              {slots.length === 0 && (
                <p className="col-span-3 text-xs text-stone-400">
                  {closureLabel || "Nessuno slot libero in questa data."}
                </p>
              )}
            </div>
          </div>
          );
        })()}

        <div className="pt-3 border-t border-stone-100 space-y-2 text-center">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 border border-stone-200 px-3 py-2 text-left text-[11px] text-stone-600">
            <span>
              Promemoria WhatsApp 24h:{" "}
              <strong>{appt.wa_reminder_opt_out ? "Disattivati" : "Attivi"}</strong>
            </span>
            <button
              type="button"
              onClick={() => handleToggleReminders(Boolean(appt.wa_reminder_opt_out))}
              className="shrink-0 font-semibold text-rose-700 hover:underline"
            >
              {appt.wa_reminder_opt_out ? "Riattiva" : "Disattiva"}
            </button>
          </div>
          <Link to="/privacy" className="inline-block text-[11px] text-stone-400 hover:text-rose-700 underline">
            Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
