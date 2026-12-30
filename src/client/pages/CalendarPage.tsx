import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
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
  Calendar,
  Pencil,
  Trash2,
  Ban,
  MoreHorizontal,
  AlertTriangle,
  X,
} from "lucide-react";
import { apiFetch, formatEuro, formatTimeIt } from "../lib/api";
import type { AppointmentRecord, ClientRecord, ServiceItem, Studio } from "../../shared/types";
import { computeServicesBundle, formatDurationLabel } from "../../shared/services";
import { getAppointmentStatusLabel, getAppointmentStatusTone } from "../../shared/status";
import { copyToClipboard } from "../../shared/clipboard";
import { isValidPhoneE164 } from "../../shared/phone";
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Modal,
  PageHeader,
  PhoneInput,
  SegmentedControl,
  SelectField,
  Tag,
  TextField,
} from "../components/ui";

interface Props {
  studio: Studio;
}

type ConfirmActionState =
  | { type: "no_show"; appt: AppointmentRecord }
  | { type: "cancel"; appt: AppointmentRecord }
  | { type: "delete"; appt: AppointmentRecord };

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

function toTimeInput(d: Date): string {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function getMondayOfWeek(d: Date): Date {
  const res = new Date(d);
  const dow = (res.getDay() + 6) % 7;
  res.setDate(res.getDate() - dow);
  res.setHours(0, 0, 0, 0);
  return res;
}

function getDayClosureBadge(
  dateKey: string,
  dateObj: Date,
  studio: Studio
): { label: string; kind: "ferie" | "weekly" } | null {
  const closures = studio.booking_rules?.closures ?? [];
  for (const c of closures) {
    if (c.start_date && c.end_date && dateKey >= c.start_date && dateKey <= c.end_date) {
      return {
        label: c.label?.trim() || (c.period === "full" ? "Ferie" : "Chiusura parziale"),
        kind: "ferie",
      };
    }
  }
  const closedDates = studio.booking_rules?.closed_dates ?? [];
  if (closedDates.includes(dateKey)) {
    return { label: "Chiuso", kind: "ferie" };
  }
  const dayHours = studio.opening_hours?.[String(dateObj.getDay())] ?? [];
  if (dayHours.length === 0) {
    return { label: "Chiuso", kind: "weekly" };
  }
  return null;
}

const ONBOARDING_DISMISSED_KEY = "ab_onboarding_dismissed_v1";

export default function CalendarPage({ studio }: Props) {
  const phoneId = useId();
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState<"day" | "week" | "month">("day");
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copyBanner, setCopyBanner] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<{
    apptId: string;
    clientName: string;
    prevStatus: string;
    priceCents: number;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(ONBOARDING_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  const [showModal, setShowModal] = useState(false);
  const [editingAppt, setEditingAppt] = useState<AppointmentRecord | null>(null);
  const [editStatus, setEditStatus] = useState<string>("booked");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // New / Edit appointment form state
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [dateInput, setDateInput] = useState(() => toDateInput(new Date()));
  const [timeInput, setTimeInput] = useState("10:00");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [priceEur, setPriceEur] = useState("50");
  const [notes, setNotes] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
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
      const mon = getMondayOfWeek(start);
      end.setTime(mon.getTime());
      end.setDate(end.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      return {
        fromIso: mon.toISOString(),
        toIso: end.toISOString(),
        rangeLabel: `${mon.getDate()}–${end.getDate()} ${new Intl.DateTimeFormat("it-IT", {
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
    setLoadError(null);
    try {
      const [apptsRes, servRes, cliRes] = await Promise.all([
        apiFetch<{ appointments: AppointmentRecord[] }>(
          `/api/appointments?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`
        ),
        apiFetch<{ services: ServiceItem[] }>("/api/services"),
        apiFetch<{ clients: ClientRecord[] }>("/api/clients"),
      ]);
      const activeServices = servRes.services.filter((s) => s.active);
      setAppointments(apptsRes.appointments);
      setServices(activeServices);
      setClients(cliRes.clients);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Impossibile caricare l'agenda.");
    } finally {
      setLoading(false);
    }
  }

  function applyBundleFromServiceIds(nextIds: string[], catalog = services) {
    const picked = nextIds
      .map((id) => catalog.find((s) => s.id === id))
      .filter((s): s is ServiceItem => Boolean(s));
    if (picked.length === 0) return;
    const bundle = computeServicesBundle(picked);
    setDurationMinutes(String(bundle.totalDurationMinutes));
    setPriceEur((bundle.totalPriceCents / 100).toFixed(bundle.totalPriceCents % 100 === 0 ? 0 : 2));
  }

  function openNewModal(prefillDate?: string, prefillTime?: string, prefillClientId?: string) {
    setEditingAppt(null);
    setEditStatus("booked");
    setClientName("");
    setClientPhone("");
    setSelectedClientId(prefillClientId ?? "");
    setDateInput(prefillDate ?? toDateInput(anchorDate));
    setTimeInput(prefillTime ?? "10:00");
    setNotes("");
    setModalError(null);
    if (services.length > 0) {
      const initialIds = [services[0].id];
      setSelectedServiceIds(initialIds);
      applyBundleFromServiceIds(initialIds);
    } else {
      setSelectedServiceIds([]);
      setDurationMinutes("60");
      setPriceEur("50");
    }
    setShowModal(true);
  }

  function openEditModal(appt: AppointmentRecord) {
    setOpenMenuId(null);
    setEditingAppt(appt);
    setEditStatus(appt.status);
    const start = new Date(appt.starts_at);
    const end = new Date(appt.ends_at);
    const durMin = Math.max(15, Math.round((end.getTime() - start.getTime()) / 60_000) || 60);
    const initialIds =
      appt.service_ids && appt.service_ids.length > 0
        ? appt.service_ids
        : appt.service_id
          ? [appt.service_id]
          : [];
    setSelectedServiceIds(initialIds);
    setDateInput(toDateInput(start));
    setTimeInput(toTimeInput(start));
    setDurationMinutes(String(durMin));
    setPriceEur((appt.price_cents / 100).toFixed(appt.price_cents % 100 === 0 ? 0 : 2));
    setNotes(appt.notes || "");
    setModalError(null);
    setShowModal(true);
  }

  function toggleModalService(id: string) {
    const nextIds = selectedServiceIds.includes(id)
      ? selectedServiceIds.filter((x) => x !== id)
      : [...selectedServiceIds, id];
    setSelectedServiceIds(nextIds);
    // In modifica preserva prezzo/durata personalizzati dall'operatrice
    if (!editingAppt) {
      applyBundleFromServiceIds(nextIds);
    }
  }

  useEffect(() => {
    loadData();
  }, [fromIso, toIso]);

  useEffect(() => {
    const newClientId = searchParams.get("newClientId");
    if (!newClientId || loading) return;
    if (clients.some((c) => c.id === newClientId)) {
      openNewModal(undefined, undefined, newClientId);
      const next = new URLSearchParams(searchParams);
      next.delete("newClientId");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, loading, clients]);

  useEffect(() => {
    if (!openMenuId) return;
    function handleClose(e: MouseEvent | KeyboardEvent) {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") setOpenMenuId(null);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-appt-menu]")) {
        setOpenMenuId(null);
      }
    }
    window.addEventListener("mousedown", handleClose);
    window.addEventListener("keydown", handleClose);
    return () => {
      window.removeEventListener("mousedown", handleClose);
      window.removeEventListener("keydown", handleClose);
    };
  }, [openMenuId]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  function shiftDate(delta: number) {
    const d = new Date(anchorDate);
    if (view === "day") d.setDate(d.getDate() + delta);
    else if (view === "week") d.setDate(d.getDate() + delta * 7);
    else d.setMonth(d.getMonth() + delta);
    setAnchorDate(d);
  }

  async function handleStatusChange(
    appt: AppointmentRecord,
    status: string,
    opts?: { skipUndo?: boolean }
  ) {
    setLoadError(null);
    const prevStatus = appt.status;
    try {
      await apiFetch(`/api/appointments/${appt.id}/status`, {
        method: "POST",
        body: JSON.stringify({ status }),
      });
      if (status === "completed" && !opts?.skipUndo) {
        if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
        setUndoToast({
          apptId: appt.id,
          clientName: appt.client_name || "Cliente",
          prevStatus,
          priceCents: appt.price_cents,
        });
        undoTimerRef.current = window.setTimeout(() => setUndoToast(null), 7000);
      } else if (opts?.skipUndo) {
        setUndoToast(null);
      }
      await loadData();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Impossibile aggiornare lo stato.");
    }
  }

  async function executeConfirmAction() {
    if (!confirmAction) return;
    setConfirmLoading(true);
    setLoadError(null);
    try {
      if (confirmAction.type === "no_show") {
        await apiFetch(`/api/appointments/${confirmAction.appt.id}/status`, {
          method: "POST",
          body: JSON.stringify({ status: "no_show" }),
        });
      } else if (confirmAction.type === "cancel") {
        await apiFetch(`/api/appointments/${confirmAction.appt.id}/status`, {
          method: "POST",
          body: JSON.stringify({ status: "cancelled_early" }),
        });
      } else {
        await apiFetch(`/api/appointments/${confirmAction.appt.id}`, { method: "DELETE" });
      }
      setConfirmAction(null);
      setOpenMenuId(null);
      await loadData();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Operazione non riuscita.");
    } finally {
      setConfirmLoading(false);
    }
  }

  async function handleSaveAppointment(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput) || !/^\d{2}:\d{2}$/.test(timeInput)) {
      setModalError("Inserisci una data e un orario validi.");
      return;
    }
    const localDt = new Date(`${dateInput}T${timeInput}:00`);
    if (Number.isNaN(localDt.getTime())) {
      setModalError("Data o orario non validi. Controlla i valori inseriti.");
      return;
    }
    if (!editingAppt && !selectedClientId && clientPhone.trim() && !isValidPhoneE164(clientPhone)) {
      setModalError("Numero WhatsApp incompleto o non valido.");
      return;
    }
    const parsedPriceEur = parseFloat(priceEur.replace(",", "."));
    if (!Number.isFinite(parsedPriceEur) || parsedPriceEur < 0) {
      setModalError("Inserisci un prezzo valido (es. 50 o 55,50).");
      return;
    }

    setSaving(true);
    try {
      const parsedDuration = Math.max(5, Math.min(720, Math.round(Number(durationMinutes) || 60)));
      const endDt = new Date(localDt.getTime() + parsedDuration * 60_000);
      const priceCents = Math.round(parsedPriceEur * 100);

      if (editingAppt) {
        await apiFetch(`/api/appointments/${editingAppt.id}`, {
          method: "PUT",
          body: JSON.stringify({
            service_ids: selectedServiceIds,
            service_id: selectedServiceIds[0] || null,
            starts_at: localDt.toISOString(),
            ends_at: endDt.toISOString(),
            price_cents: priceCents,
            notes: notes || null,
          }),
        });
        if (editStatus && editStatus !== editingAppt.status) {
          await apiFetch(`/api/appointments/${editingAppt.id}/status`, {
            method: "POST",
            body: JSON.stringify({ status: editStatus }),
          });
        }
      } else {
        await apiFetch("/api/appointments", {
          method: "POST",
          body: JSON.stringify({
            client_id: selectedClientId || undefined,
            client_name: selectedClientId ? undefined : clientName,
            client_phone: selectedClientId ? undefined : clientPhone,
            service_ids: selectedServiceIds,
            service_id: selectedServiceIds[0] || null,
            starts_at: localDt.toISOString(),
            ends_at: endDt.toISOString(),
            price_cents: priceCents,
            notes,
          }),
        });
      }
      setShowModal(false);
      setEditingAppt(null);
      setClientName("");
      setClientPhone("");
      setSelectedClientId("");
      setNotes("");
      await loadData();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Errore salvataggio appuntamento");
    } finally {
      setSaving(false);
    }
  }

  async function copyManageLink(appt: AppointmentRecord) {
    const url = `${window.location.origin}/m/${appt.manage_token}`;
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopyBanner(null);
      setCopiedId(appt.id);
      setTimeout(() => setCopiedId(null), 2000);
    } else {
      setCopyBanner(`Copia bloccata dal browser. Link cliente: ${url}`);
    }
  }

  const sortedAppointments = useMemo(
    () =>
      [...appointments].sort(
        (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
      ),
    [appointments]
  );

  const appointmentsByDate = useMemo(() => {
    const map = new Map<string, AppointmentRecord[]>();
    for (const appt of sortedAppointments) {
      const key = toDateInput(new Date(appt.starts_at));
      const list = map.get(key) ?? [];
      list.push(appt);
      map.set(key, list);
    }
    return map;
  }, [sortedAppointments]);

  const weekDays = useMemo(() => {
    const mon = getMondayOfWeek(anchorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mon);
      d.setDate(mon.getDate() + i);
      const key = toDateInput(d);
      return {
        date: d,
        key,
        shortLabel: new Intl.DateTimeFormat("it-IT", { weekday: "short" }).format(d),
        fullLabel: new Intl.DateTimeFormat("it-IT", {
          weekday: "long",
          day: "numeric",
          month: "short",
        }).format(d),
        items: appointmentsByDate.get(key) ?? [],
      };
    });
  }, [anchorDate, appointmentsByDate]);

  const monthCells = useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const leadingEmpty = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ key: string; date: Date; dayNumber: number; items: AppointmentRecord[] } | null> = [];
    for (let i = 0; i < leadingEmpty; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const d = new Date(year, month, day);
      const key = toDateInput(d);
      cells.push({
        key,
        date: d,
        dayNumber: day,
        items: appointmentsByDate.get(key) ?? [],
      });
    }
    return cells;
  }, [anchorDate, appointmentsByDate]);

  const activeCount = useMemo(
    () =>
      appointments.filter(
        (a) => a.status !== "cancelled_early" && a.status !== "no_show"
      ).length,
    [appointments]
  );

  function renderAppointmentCard(appt: AppointmentRecord, showDatePrefix: boolean) {
    const isCancelled = appt.status === "cancelled_early";
    const isClosed = isCancelled || appt.status === "completed" || appt.status === "no_show";
    const canConfirm = appt.status === "booked" || appt.status === "reminder_sent";
    const canComplete = appt.status === "confirmed";
    const waUrl = !isClosed ? buildWhatsAppReminderUrl(appt, studio.name) : null;
    const menuOpen = openMenuId === appt.id;

    return (
      <Card key={appt.id} className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-muted">
              <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="font-semibold text-ink tabular-nums">
                {showDatePrefix &&
                  `${new Intl.DateTimeFormat("it-IT", {
                    weekday: "short",
                    day: "2-digit",
                    month: "2-digit",
                  }).format(new Date(appt.starts_at))} · `}
                {formatTimeIt(appt.starts_at)} – {formatTimeIt(appt.ends_at)}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <Link
                to={`/clients?id=${encodeURIComponent(appt.client_id)}`}
                className="text-base font-bold text-ink hover:text-primary underline-offset-2 hover:underline truncate"
                title="Apri scheda cliente"
              >
                {appt.client_name}
              </Link>
              {appt.client_has_allergies && (
                <Tag tone="danger" className="inline-flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                  Allergie
                </Tag>
              )}
            </div>
            <p className="text-xs text-muted">
              {appt.service_name || "Trattamento"} ·{" "}
              <span className="font-semibold text-ink tabular-nums">
                {formatEuro(appt.price_cents)}
              </span>
              {appt.client_phone && <span className="text-muted"> · {appt.client_phone}</span>}
            </p>
            {appt.notes && <p className="text-xs text-muted mt-1 italic">"{appt.notes}"</p>}
          </div>
          <Tag tone={getAppointmentStatusTone(appt.status)} className={isCancelled ? "line-through" : ""}>
            {getAppointmentStatusLabel(appt.status)}
          </Tag>
        </div>

        {/* Azioni: max 1 primaria + WhatsApp + menu compatto Altro (senza layout shift) */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
          {canConfirm && (
            <Button
              variant="success"
              onClick={() => handleStatusChange(appt, "confirmed")}
              className="px-3 py-1.5 text-xs"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Conferma
            </Button>
          )}
          {canComplete && (
            <Button
              variant="info"
              onClick={() => handleStatusChange(appt, "completed")}
              className="px-3 py-1.5 text-xs tabular-nums"
            >
              Completa (+{formatEuro(appt.price_cents)})
            </Button>
          )}
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-button text-xs font-semibold bg-whatsapp text-white hover:brightness-110 transition no-underline"
              title="Apri WhatsApp con messaggio e link di conferma già pronti"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </a>
          )}
          <div className="relative ml-auto" data-appt-menu>
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Altre azioni appuntamento"
              onClick={() => setOpenMenuId(menuOpen ? null : appt.id)}
              className="min-h-11 inline-flex items-center gap-1 px-3 py-1.5 rounded-button text-xs font-medium bg-neutral-bg text-ink hover:brightness-95 transition"
            >
              <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
              Altro
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 bottom-full z-20 mb-1.5 w-52 rounded-card border border-line bg-card p-1.5 shadow-lg space-y-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => openEditModal(appt)}
                  className="min-h-11 w-full flex items-center gap-2 rounded-button px-3 py-2 text-left text-xs font-medium text-ink hover:bg-neutral-bg"
                >
                  <Pencil className="w-3.5 h-3.5 shrink-0" />
                  Modifica / Sposta
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => copyManageLink(appt)}
                  className="min-h-11 w-full flex items-center gap-2 rounded-button px-3 py-2 text-left text-xs font-medium text-ink hover:bg-neutral-bg"
                >
                  {copiedId === appt.id ? (
                    <Check className="w-3.5 h-3.5 shrink-0 text-success" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                  )}
                  {copiedId === appt.id ? "Link copiato" : "Copia link cliente"}
                </button>
                {!isClosed && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => setConfirmAction({ type: "no_show", appt })}
                      className="min-h-11 w-full flex items-center gap-2 rounded-button px-3 py-2 text-left text-xs font-medium text-danger hover:bg-danger-bg"
                    >
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                      Segna Buca
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => setConfirmAction({ type: "cancel", appt })}
                      className="min-h-11 w-full flex items-center gap-2 rounded-button px-3 py-2 text-left text-xs font-medium text-warning hover:bg-warning-bg"
                    >
                      <Ban className="w-3.5 h-3.5 shrink-0" />
                      Disdici
                    </button>
                  </>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setConfirmAction({ type: "delete", appt })}
                  className="min-h-11 w-full flex items-center gap-2 rounded-button px-3 py-2 text-left text-xs font-medium text-danger hover:bg-danger-bg"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  Elimina
                </button>
              </div>
            )}
          </div>
        </div>
      </Card>
    );
  }

  const anchorKey = toDateInput(anchorDate);
  const anchorClosure = getDayClosureBadge(anchorKey, anchorDate, studio);
  const selectedDayAppointments = appointmentsByDate.get(anchorKey) ?? [];

  function dismissOnboarding() {
    setOnboardingDismissed(true);
    try {
      window.localStorage.setItem(ONBOARDING_DISMISSED_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={`${activeCount} ${activeCount === 1 ? "appuntamento attivo" : "appuntamenti attivi"}`}
        title="La tua agenda"
        description="Organizza gli appuntamenti del tuo studio."
      />

      {!onboardingDismissed && (
        <Card className="border-nude bg-blush/60 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase text-primary">Primi passi nello studio</p>
              <p className="text-xs text-muted mt-0.5">
                Tre azioni rapide per iniziare a ricevere prenotazioni senza buchi in agenda.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissOnboarding}
              aria-label="Chiudi guida iniziale"
              className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-button text-muted hover:bg-card hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3 text-xs">
            <Link
              to="/settings"
              className="rounded-button border border-line bg-card p-3 hover:border-primary transition no-underline"
            >
              <p className="font-semibold text-ink">1. Orari e listino</p>
              <p className="text-muted mt-0.5">Verifica trattamenti, prezzi e ferie in Studio.</p>
            </Link>
            <button
              type="button"
              onClick={async () => {
                const url = `${window.location.origin}/b/${studio.slug}`;
                const ok = await copyToClipboard(url);
                setCopyBanner(
                  ok
                    ? "Link prenotazione copiato! Incollalo nella bio Instagram."
                    : `Copia manualmente il tuo link bio: ${url}`
                );
              }}
              className="min-h-11 rounded-button border border-line bg-card p-3 text-left hover:border-primary transition"
            >
              <p className="font-semibold text-ink">2. Copia link Bio IG</p>
              <p className="text-muted mt-0.5">Condividi /b/{studio.slug} su Instagram.</p>
            </button>
            <Link
              to="/inbox"
              className="rounded-button border border-line bg-card p-3 hover:border-primary transition no-underline"
            >
              <p className="font-semibold text-ink">3. Prova l&apos;assistente</p>
              <p className="text-muted mt-0.5">Testa {studio.assistant_name} in Posta prima di partire.</p>
            </Link>
          </div>
        </Card>
      )}

      {copyBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-card border border-nude bg-blush px-4 py-2.5 text-xs text-ink"
        >
          <span className="break-all">{copyBanner}</span>
          <button
            type="button"
            onClick={() => setCopyBanner(null)}
            aria-label="Chiudi avviso"
            className="min-h-11 min-w-11 grid place-items-center text-muted hover:text-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {undoToast && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-info/30 bg-info-bg px-4 py-2.5 text-xs text-ink"
        >
          <span>
            Appuntamento di <strong>{undoToast.clientName}</strong> completato (+
            {formatEuro(undoToast.priceCents)} registrati in Entrate).
          </span>
          <Button
            variant="neutral"
            onClick={() =>
              handleStatusChange(
                { id: undoToast.apptId, status: "completed", client_name: undoToast.clientName, price_cents: undoToast.priceCents } as AppointmentRecord,
                undoToast.prevStatus,
                { skipUndo: true }
              )
            }
            className="px-3 py-1.5 text-xs"
          >
            Annulla
          </Button>
        </div>
      )}

      {/* View Switcher + New CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          label="Vista agenda"
          value={view}
          onChange={setView}
          options={[
            { value: "day", label: "Giorno" },
            { value: "week", label: "Settimana" },
            { value: "month", label: "Mese" },
          ]}
        />

        <Button variant="primary" onClick={() => openNewModal()} className="text-xs">
          <Plus className="w-4 h-4" />
          Nuovo appuntamento
        </Button>
      </div>

      {/* Period Navigator */}
      <Card className="px-3 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between">
        <button
          type="button"
          aria-label="Periodo precedente"
          onClick={() => shiftDate(-1)}
          className="grid min-h-11 min-w-11 place-items-center rounded-button text-muted transition hover:bg-neutral-bg hover:text-ink"
        >
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <div className="text-center">
          <p className="text-sm font-semibold capitalize text-ink">{rangeLabel}</p>
          <button
            type="button"
            onClick={() => setAnchorDate(new Date())}
            className="min-h-11 inline-flex items-center justify-center px-2 text-xs font-medium text-primary hover:underline"
          >
            Torna a oggi
          </button>
        </div>
        <button
          type="button"
          aria-label="Periodo successivo"
          onClick={() => shiftDate(1)}
          className="grid min-h-11 min-w-11 place-items-center rounded-button text-muted transition hover:bg-neutral-bg hover:text-ink"
        >
          <ChevronRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </Card>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-danger/30 bg-danger-bg px-4 py-3 text-xs text-danger"
        >
          <span>{loadError}</span>
          <Button variant="danger" onClick={loadData} className="px-3 py-1.5 text-xs">
            Riprova
          </Button>
        </div>
      )}

      {/* Views */}
      {loading ? (
        <Card className="text-center py-10 text-muted text-sm">Caricamento agenda...</Card>
      ) : view === "day" ? (
        <>
          {anchorClosure && (
            <div className="rounded-card border border-warning/30 bg-warning-bg px-4 py-2.5 text-xs font-medium text-warning">
              Giornata segnata come <strong>{anchorClosure.label}</strong> nelle regole dello studio.
            </div>
          )}
          {sortedAppointments.length === 0 ? (
            <Card>
              <EmptyState
                icon={Calendar}
                title={anchorClosure ? `Studio ${anchorClosure.label.toLowerCase()}` : "Giornata libera"}
                description={`Nessun appuntamento fissato per questa data. Aggiungine uno o condividi /b/${studio.slug} su Instagram.`}
                action={
                  <Button variant="secondary" onClick={() => openNewModal()}>
                    <Plus className="w-4 h-4" />
                    Aggiungi appuntamento
                  </Button>
                }
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {sortedAppointments.map((appt, index) => {
                const prev = index > 0 ? sortedAppointments[index - 1] : null;
                const gapMinutes = prev
                  ? Math.round(
                      (new Date(appt.starts_at).getTime() - new Date(prev.ends_at).getTime()) /
                        60_000
                    )
                  : 0;
                return (
                  <React.Fragment key={appt.id}>
                    {prev && gapMinutes >= 30 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-dashed border-nude bg-blush/40 px-4 py-2.5 text-xs">
                        <span className="text-muted tabular-nums">
                          Spazio libero ·{" "}
                          <strong className="text-ink">
                            {formatTimeIt(prev.ends_at)} – {formatTimeIt(appt.starts_at)}
                          </strong>{" "}
                          ({formatDurationLabel(gapMinutes)})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            openNewModal(
                              toDateInput(new Date(prev.ends_at)),
                              toTimeInput(new Date(prev.ends_at))
                            )
                          }
                          className="min-h-11 px-2.5 font-semibold text-primary hover:underline"
                        >
                          + Prenota in questo spazio
                        </button>
                      </div>
                    )}
                    {renderAppointmentCard(appt, false)}
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </>
      ) : view === "week" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-7 gap-1.5">
            {weekDays.map((day) => {
              const isSelected = day.key === anchorKey;
              const closure = getDayClosureBadge(day.key, day.date, studio);
              return (
                <button
                  key={day.key}
                  type="button"
                  onClick={() => setAnchorDate(day.date)}
                  className={`min-h-11 rounded-card border p-2 text-center transition ${
                    isSelected
                      ? "border-primary bg-blush"
                      : closure
                        ? "border-line bg-neutral-bg/60 hover:border-nude"
                        : "border-line bg-card hover:border-nude"
                  }`}
                >
                  <span className="block text-[11px] uppercase text-muted">{day.shortLabel}</span>
                  <span className="block text-sm font-bold text-ink tabular-nums">
                    {day.date.getDate()}
                  </span>
                  <span className="mt-0.5 inline-block text-[11px] font-semibold text-primary tabular-nums">
                    {day.items.length > 0 ? `${day.items.length}` : closure ? "×" : "·"}
                  </span>
                </button>
              );
            })}
          </div>

          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase text-muted capitalize">
                  {new Intl.DateTimeFormat("it-IT", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  }).format(anchorDate)}
                </p>
                {anchorClosure && (
                  <Tag tone="warning" className="mt-1">
                    {anchorClosure.label}
                  </Tag>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => openNewModal(anchorKey, "10:00")}
                  className="text-xs"
                >
                  + Aggiungi
                </Button>
                <Button variant="neutral" onClick={() => setView("day")} className="text-xs">
                  Apri vista Giorno
                </Button>
              </div>
            </div>
            {selectedDayAppointments.length === 0 ? (
              <p className="text-xs text-muted">Nessun appuntamento in questa giornata.</p>
            ) : (
              <div className="space-y-2.5">
                {selectedDayAppointments.map((appt) => renderAppointmentCard(appt, false))}
              </div>
            )}
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase text-muted">
              {["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {monthCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="min-h-14 rounded-button bg-canvas/50" />;
                }
                const isToday = cell.key === toDateInput(new Date());
                const isSelected = cell.key === anchorKey;
                const closure = getDayClosureBadge(cell.key, cell.date, studio);
                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => setAnchorDate(cell.date)}
                    className={`min-h-14 rounded-button border p-1.5 flex flex-col items-center justify-between transition ${
                      isSelected
                        ? "border-primary bg-blush"
                        : closure
                          ? "border-line bg-neutral-bg/50 hover:border-nude"
                          : isToday
                            ? "border-nude bg-card"
                            : "border-line bg-card hover:border-nude"
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        isToday ? "text-primary" : "text-ink"
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    {cell.items.length > 0 ? (
                      <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-on-primary tabular-nums">
                        {cell.items.length}
                      </span>
                    ) : closure ? (
                      <span className="text-[10px] text-muted">{closure.kind === "ferie" ? "Ferie" : "Chiuso"}</span>
                    ) : (
                      <span className="text-[10px] text-muted">·</span>
                    )}
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase text-muted capitalize">
                  {new Intl.DateTimeFormat("it-IT", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  }).format(anchorDate)}
                </p>
                {anchorClosure && (
                  <Tag tone="warning" className="mt-1">
                    {anchorClosure.label}
                  </Tag>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => openNewModal(anchorKey, "10:00")}
                  className="text-xs"
                >
                  + Aggiungi
                </Button>
                <Button variant="neutral" onClick={() => setView("day")} className="text-xs">
                  Apri vista Giorno
                </Button>
              </div>
            </div>
            {selectedDayAppointments.length === 0 ? (
              <p className="text-xs text-muted">Nessun appuntamento in questa giornata.</p>
            ) : (
              <div className="space-y-2.5">
                {selectedDayAppointments.map((appt) => renderAppointmentCard(appt, false))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* New / Edit Appointment Modal */}
      <Modal
        open={showModal}
        onClose={() => {
          setShowModal(false);
          setEditingAppt(null);
          setModalError(null);
        }}
        title={
          editingAppt
            ? `Modifica appuntamento · ${editingAppt.client_name}`
            : "Nuovo Appuntamento"
        }
      >
        {modalError && (
          <div
            role="alert"
            className="mb-3 rounded-card bg-danger-bg border border-danger/30 text-danger text-xs p-3 font-medium"
          >
            {modalError}
          </div>
        )}

        <form onSubmit={handleSaveAppointment} className="space-y-3.5">
          {!editingAppt && clients.length > 0 && (
            <SelectField
              label="Cliente esistente (oppure lascia vuoto per crearne una nuova)"
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
            >
              <option value="">+ Nuova cliente</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} {c.phone_e164 ? `(${c.phone_e164})` : ""}
                </option>
              ))}
            </SelectField>
          )}

          {!editingAppt && !selectedClientId && (
            <div className="space-y-3">
              <TextField
                label="Nome e cognome *"
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Giulia Rossi"
              />
              <div className="grid gap-1.5">
                <label htmlFor={phoneId} className="font-medium">
                  WhatsApp (per promemoria 24h)
                </label>
                <PhoneInput
                  id={phoneId}
                  value={clientPhone}
                  onChange={setClientPhone}
                  placeholder="333 1234567"
                />
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-medium text-ink">
                Trattamenti (puoi selezionarne più di uno)
              </span>
              {selectedServiceIds.length > 0 && (
                <span className="text-[11px] font-semibold text-primary">
                  {selectedServiceIds.length} selezionat
                  {selectedServiceIds.length === 1 ? "o" : "i"}
                </span>
              )}
            </div>
            {services.length === 0 ? (
              <p className="text-xs text-muted">Nessun trattamento configurato nel listino.</p>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                {services.map((s) => {
                  const active = selectedServiceIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleModalService(s.id)}
                      className={`min-h-11 w-full text-left px-3 py-2 rounded-input border text-xs flex items-center justify-between gap-2 transition ${
                        active
                          ? "border-primary bg-blush text-ink"
                          : "border-line bg-card text-muted hover:border-nude"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-ink truncate">{s.name}</p>
                        <p className="text-[11px] text-muted tabular-nums">
                          {formatEuro(s.price_cents)} · {s.duration_minutes} min
                          {s.addon_duration_minutes
                            ? ` (+${s.addon_duration_minutes} min se abbinato)`
                            : ""}
                        </p>
                      </div>
                      <span
                        className={`size-5 shrink-0 rounded-full border grid place-items-center ${
                          active
                            ? "bg-primary border-primary text-white"
                            : "border-field text-transparent"
                        }`}
                      >
                        <Check className="w-3 h-3" strokeWidth={2.4} />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Data *"
              type="date"
              required
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
            />
            <TextField
              label="Ora *"
              type="time"
              required
              value={timeInput}
              onChange={(e) => setTimeInput(e.target.value)}
            />
          </div>

          {editingAppt && (
            <SelectField
              label="Stato appuntamento"
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value)}
            >
              <option value="booked">Prenotato</option>
              <option value="reminder_sent">Promemoria inviato</option>
              <option value="confirmed">Confermato</option>
              <option value="rescheduled">Spostato</option>
              <option value="completed">Completato</option>
              <option value="no_show">Buca</option>
              <option value="cancelled_early">Disdetto</option>
            </SelectField>
          )}

          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Durata (minuti) *"
              type="number"
              min={5}
              max={720}
              required
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              hint={formatDurationLabel(Number(durationMinutes) || 0)}
            />
            <TextField
              label="Prezzo (€) *"
              type="text"
              inputMode="decimal"
              required
              value={priceEur}
              onChange={(e) => setPriceEur(e.target.value)}
            />
          </div>

          <TextField
            label="Note"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Es. ha già ciglia fatte altrove"
          />

          <Button type="submit" variant="primary" disabled={saving} className="w-full py-3 text-sm">
            {saving
              ? "Salvataggio..."
              : editingAppt
                ? "Salva modifiche"
                : "Salva in agenda"}
          </Button>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        loading={confirmLoading}
        tone={confirmAction?.type === "cancel" ? "warning" : "danger"}
        title={
          confirmAction?.type === "no_show"
            ? "Segnare buca?"
            : confirmAction?.type === "cancel"
              ? "Disdire appuntamento?"
              : "Eliminare appuntamento?"
        }
        message={
          confirmAction?.type === "no_show"
            ? `Confermi che "${confirmAction.appt.client_name}" non si è presentata alle ${formatTimeIt(confirmAction.appt.starts_at)}?`
            : confirmAction?.type === "cancel"
              ? `Disdire l'appuntamento di "${confirmAction.appt.client_name}" (${formatTimeIt(confirmAction.appt.starts_at)})? Resterà nello storico ma libererà l'orario.`
              : `Eliminare definitivamente l'appuntamento di "${confirmAction?.appt.client_name ?? ""}"? Eventuali voci già registrate in Entrate restano intatte.`
        }
        confirmLabel={
          confirmAction?.type === "no_show"
            ? "Conferma Buca"
            : confirmAction?.type === "cancel"
              ? "Conferma disdetta"
              : "Elimina definitivamente"
        }
        onCancel={() => setConfirmAction(null)}
        onConfirm={executeConfirmAction}
      />
    </div>
  );
}
