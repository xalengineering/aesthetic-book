import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { CheckCircle2, Calendar, XCircle, MapPin, Lock } from "lucide-react";
import { apiFetch, formatDateTimeIt } from "../lib/api";
import { getAppointmentStatusLabel } from "../../shared/status";
import { getUpcomingOpenDates, toLocalDateInput } from "../../shared/date";
import type { OpeningHours, StudioClosureEntry } from "../../shared/types";
import { Button, Card, TextField } from "../components/ui";

interface ManagedAppointment {
  id: string;
  studio_name: string;
  studio_slug: string;
  studio_address?: string | null;
  studio_address_notes?: string | null;
  has_studio_address?: boolean;
  opening_hours?: OpeningHours | null;
  closures?: StudioClosureEntry[];
  closed_dates?: string[];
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
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [dateStr, setDateStr] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toLocalDateInput(d);
  });
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [closureLabel, setClosureLabel] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upcomingOpenDates = useMemo(() => {
    if (!appt) return [];
    return getUpcomingOpenDates({
      openingHours: appt.opening_hours,
      closures: appt.closures,
      closedDates: appt.closed_dates,
      minAdvanceHours: appt.min_advance_hours ?? 48,
      maxAdvanceDays: appt.max_advance_days ?? 30,
      count: 7,
    });
  }, [appt]);

  async function loadAppt() {
    if (!token) return;
    try {
      const res = await apiFetch<{ appointment: ManagedAppointment }>(`/api/public/manage/${token}`);
      setAppt(res.appointment);
      const minH = res.appointment.min_advance_hours ?? 48;
      const minD = new Date();
      minD.setDate(minD.getDate() + Math.floor(minH / 24));
      const minStr = toLocalDateInput(minD);
      const openDates = getUpcomingOpenDates({
        openingHours: res.appointment.opening_hours,
        closures: res.appointment.closures,
        closedDates: res.appointment.closed_dates,
        minAdvanceHours: minH,
        maxAdvanceDays: res.appointment.max_advance_days ?? 30,
        count: 7,
      });
      const firstOpen = openDates[0] || minStr;
      setDateStr((prev) => (prev < minStr || openDates.length > 0 ? firstOpen : prev));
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
    setLoadingSlots(true);
    setSlots([]);
    setClosureLabel(null);
    setActionError(null);
    apiFetch<{ slots: SlotItem[]; closure_label?: string | null }>(
      `/api/public/studio/${appt.studio_slug}/slots?date=${dateStr}&${queryParam}`
    )
      .then((res) => {
        setSlots(res.slots);
        setClosureLabel(res.closure_label ?? null);
      })
      .catch((err) => {
        setSlots([]);
        setActionError(err instanceof Error ? err.message : "Errore nel caricamento degli orari disponibili.");
      })
      .finally(() => setLoadingSlots(false));
  }, [rescheduleMode, dateStr, appt]);

  async function handleConfirm() {
    setActionError(null);
    setActionLoading(true);
    try {
      await apiFetch(`/api/public/manage/${token}/confirm`, { method: "POST" });
      setMessage("Grazie! Appuntamento confermato.");
      await loadAppt();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Impossibile confermare ora");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleReschedule(startsAt: string) {
    setActionError(null);
    setActionLoading(true);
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
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCancel() {
    setActionError(null);
    setActionLoading(true);
    try {
      await apiFetch(`/api/public/manage/${token}/cancel`, { method: "POST" });
      setConfirmingCancel(false);
      setMessage("Appuntamento disdetto. Grazie per aver avvisato in anticipo!");
      await loadAppt();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Errore disdetta");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleToggleReminders(enabled: boolean) {
    setActionError(null);
    setActionLoading(true);
    try {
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
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Impossibile aggiornare la preferenza promemoria.");
    } finally {
      setActionLoading(false);
    }
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-blush via-canvas to-canvas flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-nude text-center space-y-4">
          <img
            src="/brand/logo-mark.webp"
            alt=""
            width={56}
            height={56}
            className="mx-auto size-14 rounded-card object-contain"
          />
          <p className="text-sm font-semibold text-danger">{error}</p>
          <p className="text-xs text-muted leading-relaxed">
            Questo link non è più valido o è scaduto. Contatta lo studio su Instagram o WhatsApp per fissare un nuovo orario.
          </p>
          <Link
            to="/"
            className="min-h-11 inline-flex items-center justify-center rounded-button bg-blush border border-nude px-4 py-2.5 text-xs font-semibold text-primary hover:bg-nude/50"
          >
            Torna alla home
          </Link>
        </Card>
      </div>
    );
  }

  if (!appt) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-blush via-canvas to-canvas flex items-center justify-center p-4">
        <Card className="max-w-md w-full text-center text-sm text-muted">
          Caricamento appuntamento...
        </Card>
      </div>
    );
  }

  const isPastAppointment = new Date(appt.starts_at).getTime() < Date.now();
  const isActionLocked =
    appt.status === "cancelled_early" ||
    appt.status === "completed" ||
    appt.status === "no_show" ||
    isPastAppointment;

  return (
    <div className="min-h-screen bg-gradient-to-b from-blush via-canvas to-canvas flex items-center justify-center p-4">
      <Card className="max-w-md w-full border-nude space-y-4">
        <div className="flex items-start gap-3">
          <img
            src="/brand/logo-mark.webp"
            alt=""
            width={44}
            height={44}
            className="size-11 shrink-0 rounded-button object-contain"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-primary uppercase">{appt.studio_name}</p>
            <h1 className="font-display text-xl font-semibold text-ink mt-0.5">Ciao {appt.client_name}</h1>
          </div>
        </div>
        <div>
          <p className="text-sm text-muted">
            {appt.service_name} · <strong>{formatDateTimeIt(appt.starts_at)}</strong>
          </p>
          <p className="text-xs text-muted mt-1">
            Stato attuale: <strong>{getAppointmentStatusLabel(appt.status)}</strong>
          </p>
        </div>

        {message && (
          <div className="rounded-card bg-success-bg border border-success/30 text-success text-xs p-3 font-medium">
            {message}
          </div>
        )}
        {actionError && (
          <div role="alert" className="rounded-card bg-danger-bg border border-danger/30 text-danger text-xs p-3 font-medium">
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
              className="min-h-11 inline-flex items-center text-xs font-semibold text-primary underline"
            >
              Apri su Google Maps →
            </a>
          </div>
        )}

        {appt.status !== "confirmed" &&
          !isActionLocked &&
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

        {(appt.status === "no_show" || isPastAppointment) &&
          appt.status !== "cancelled_early" &&
          appt.status !== "completed" && (
            <div className="rounded-card border border-line bg-canvas p-3 text-xs text-muted">
              {appt.status === "no_show"
                ? "Questo appuntamento risulta segnato come assenza: per fissare un nuovo orario contatta direttamente lo studio."
                : "L'orario di questo appuntamento è già passato e non può più essere modificato online."}
            </div>
          )}

        {!isActionLocked && (
          <div className="space-y-2.5 pt-2">
            {appt.status !== "confirmed" && appt.can_confirm_online !== false && (
              <Button
                variant="success-solid"
                onClick={handleConfirm}
                disabled={actionLoading}
                className="w-full"
              >
                <CheckCircle2 className="w-4 h-4" />
                {actionLoading ? "Operazione in corso..." : "Confermo la mia presenza"}
              </Button>
            )}
            <Button
              variant="neutral"
              onClick={() => {
                setConfirmingCancel(false);
                setRescheduleMode(!rescheduleMode);
              }}
              disabled={actionLoading}
              className="w-full"
            >
              <Calendar className="w-4 h-4" />
              Devo spostare data/orario
            </Button>

            {confirmingCancel ? (
              <div className="rounded-card border border-danger/30 bg-danger-bg p-3.5 space-y-3">
                <p className="text-xs leading-relaxed text-ink">
                  Sei sicura di voler disdire l&apos;appuntamento del{" "}
                  <strong>{formatDateTimeIt(appt.starts_at)}</strong>? L&apos;orario verrà liberato.
                </p>
                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                  <Button
                    variant="neutral"
                    onClick={() => setConfirmingCancel(false)}
                    disabled={actionLoading}
                    className="flex-1 text-xs"
                  >
                    Torna indietro
                  </Button>
                  <Button
                    variant="danger-solid"
                    onClick={handleCancel}
                    disabled={actionLoading}
                    className="flex-1 text-xs"
                  >
                    {actionLoading ? "Disdetta in corso..." : "Conferma disdetta"}
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                variant="outline-danger"
                onClick={() => setConfirmingCancel(true)}
                disabled={actionLoading || appt.can_cancel_online === false}
                className="w-full text-xs"
              >
                <XCircle className="w-4 h-4" />
                Disdici appuntamento
              </Button>
            )}

            {appt.can_cancel_online === false && (
              <p className="text-xs text-warning bg-warning-bg border border-warning/30 rounded-card px-3 py-2 text-center">
                Mancano meno di {appt.cancel_notice_hours ?? 24} ore: per disdire contatta direttamente lo studio.
              </p>
            )}
          </div>
        )}

        {rescheduleMode && !isActionLocked && (() => {
          const minAdvanceHours = appt.min_advance_hours ?? 48;
          const minD = new Date();
          minD.setDate(minD.getDate() + Math.floor(minAdvanceHours / 24));
          const minDateStr = toLocalDateInput(minD);
          const maxAdvanceDays = appt.max_advance_days ?? 30;
          const maxD = new Date();
          maxD.setDate(maxD.getDate() + maxAdvanceDays);
          const maxDateStr = toLocalDateInput(maxD);
          return (
            <div className="pt-3 border-t border-line space-y-3">
              {upcomingOpenDates.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs text-muted">Prossimi giorni aperti</p>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {upcomingOpenDates.map((d) => {
                      const active = dateStr === d;
                      const label = new Intl.DateTimeFormat("it-IT", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                      }).format(new Date(`${d}T12:00:00`));
                      return (
                        <button
                          key={d}
                          type="button"
                          aria-pressed={active}
                          disabled={actionLoading}
                          onClick={() => setDateStr(d)}
                          className={`min-h-11 shrink-0 rounded-button border px-3 py-2 text-xs font-semibold capitalize transition ${
                            active
                              ? "border-primary bg-primary text-white"
                              : "border-line bg-card text-ink hover:border-nude"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <TextField
                label="Scegli una nuova data"
                type="date"
                value={dateStr}
                min={minDateStr}
                max={maxDateStr}
                onChange={(e) => setDateStr(e.target.value)}
                disabled={actionLoading}
              />
              {loadingSlots ? (
                <p className="text-xs text-muted">Verifica disponibilità...</p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {slots.map((s) => (
                    <button
                      key={s.starts_at}
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleReschedule(s.starts_at)}
                      className="min-h-11 min-w-11 py-2 rounded-button border border-line hover:border-primary text-xs font-semibold disabled:opacity-50 tabular-nums"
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
              )}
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
              disabled={actionLoading}
              onClick={() => handleToggleReminders(Boolean(appt.wa_reminder_opt_out))}
              className="min-h-11 min-w-11 shrink-0 font-semibold text-primary hover:underline disabled:opacity-50"
            >
              {appt.wa_reminder_opt_out ? "Riattiva" : "Disattiva"}
            </button>
          </div>
          <Link to="/privacy" className="inline-block text-[11px] text-muted hover:text-primary underline">
            Privacy Policy
          </Link>
        </div>
      </Card>
    </div>
  );
}
