import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { CheckCircle2, Calendar, XCircle } from "lucide-react";
import { apiFetch, formatDateTimeIt } from "../lib/api";

interface ManagedAppointment {
  id: string;
  studio_name: string;
  studio_slug: string;
  client_name: string;
  service_id: string | null;
  service_name: string;
  starts_at: string;
  status: string;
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
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadAppt() {
    if (!token) return;
    try {
      const res = await apiFetch<{ appointment: ManagedAppointment }>(`/api/public/manage/${token}`);
      setAppt(res.appointment);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Link non valido");
    }
  }

  useEffect(() => {
    loadAppt();
  }, [token]);

  useEffect(() => {
    if (!rescheduleMode || !appt?.studio_slug || !appt.service_id) return;
    apiFetch<{ slots: SlotItem[] }>(
      `/api/public/studio/${appt.studio_slug}/slots?date=${dateStr}&serviceId=${appt.service_id}`
    ).then((res) => setSlots(res.slots));
  }, [rescheduleMode, dateStr, appt]);

  async function handleConfirm() {
    await apiFetch(`/api/public/manage/${token}/confirm`, { method: "POST" });
    setMessage("Grazie! Appuntamento confermato ✅");
    await loadAppt();
  }

  async function handleReschedule(startsAt: string) {
    await apiFetch(`/api/public/manage/${token}/reschedule`, {
      method: "POST",
      body: JSON.stringify({ starts_at: startsAt }),
    });
    setRescheduleMode(false);
    setMessage("Appuntamento spostato con successo!");
    await loadAppt();
  }

  async function handleCancel() {
    await apiFetch(`/api/public/manage/${token}/cancel`, { method: "POST" });
    setMessage("Appuntamento disdetto. Grazie per aver avvisato in anticipo!");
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
              className="w-full py-2.5 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <XCircle className="w-4 h-4" />
              Disdici appuntamento
            </button>
          </div>
        )}

        {rescheduleMode && (
          <div className="pt-3 border-t border-stone-100 space-y-3">
            <input
              type="date"
              value={dateStr}
              min={new Date().toISOString().slice(0, 10)}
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
                  Nessuno slot libero in questa data.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
