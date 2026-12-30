import React, { useEffect, useId, useMemo, useState } from "react";
import { Link } from "react-router";
import { Bell, Check, Copy, Plus, Trash2, Save, ShieldCheck, Download, Pencil } from "lucide-react";
import { apiFetch, formatEuro } from "../lib/api";
import { copyToClipboard } from "../../shared/clipboard";
import type {
  BookingRules,
  OpeningHours,
  ServiceItem,
  Studio,
  StudioClosureEntry,
} from "../../shared/types";
import {
  Button,
  Card,
  ConfirmDialog,
  PageHeader,
  PhoneInput,
  SegmentedControl,
  SelectField,
  Tag,
  TextField,
} from "../components/ui";

interface Props {
  studio: Studio;
  onStudioUpdated: (studio: Studio) => void;
  onAccountDeleted?: () => void;
}

type SettingsTab = "profile" | "services" | "rules" | "privacy";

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
  const waId = useId();
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
  const [pendingTab, setPendingTab] = useState<SettingsTab | null>(null);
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

  const [savingStudio, setSavingStudio] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [rulesFeedback, setRulesFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [pushFeedback, setPushFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [linkCopyStatus, setLinkCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [confirmDeleteService, setConfirmDeleteService] = useState<ServiceItem | null>(null);
  const [deletingService, setDeletingService] = useState(false);

  const [closureStart, setClosureStart] = useState("");
  const [closureEnd, setClosureEnd] = useState("");
  const [closurePeriod, setClosurePeriod] = useState<StudioClosureEntry["period"]>("full");
  const [closureLabelInput, setClosureLabelInput] = useState("");

  const [deletePassword, setDeletePassword] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [gdprFeedback, setGdprFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);

  // New service form
  const [sName, setSName] = useState("");
  const [sPrice, setSPrice] = useState("50");
  const [sDuration, setSDuration] = useState("75");
  const [sAddonDuration, setSAddonDuration] = useState("");
  const [sRefill, setSRefill] = useState(false);
  const [savingService, setSavingService] = useState(false);
  const [serviceFeedback, setServiceFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Edit existing service state
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editSName, setEditSName] = useState("");
  const [editSPrice, setEditSPrice] = useState("");
  const [editSDuration, setEditSDuration] = useState("");
  const [editSAddonDuration, setEditSAddonDuration] = useState("");
  const [editSRefill, setEditSRefill] = useState(false);

  async function loadServices() {
    try {
      const res = await apiFetch<{ services: ServiceItem[] }>("/api/services");
      setServices(res.services);
    } catch (err) {
      setServiceFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore caricamento listino.",
      });
    }
  }

  useEffect(() => {
    loadServices();
  }, []);

  const isStudioDirty = useMemo(() => {
    return (
      name !== studio.name ||
      category !== studio.category ||
      assistantName !== studio.assistant_name ||
      ownerWa !== (studio.owner_alert_whatsapp || "") ||
      igAccountId !== (studio.ig_account_id || "") ||
      address !== (studio.address || "") ||
      addressNotes !== (studio.address_notes || "") ||
      JSON.stringify(rules) !== JSON.stringify(studio.booking_rules) ||
      JSON.stringify(hours) !== JSON.stringify(studio.opening_hours)
    );
  }, [name, category, assistantName, ownerWa, igAccountId, address, addressNotes, rules, hours, studio]);

  async function handleSaveStudio(e: React.FormEvent) {
    e.preventDefault();
    const setTabFeedback = activeTab === "rules" ? setRulesFeedback : setProfileFeedback;
    setTabFeedback(null);

    for (const { key, label } of DAY_LABELS) {
      const range = hours[key]?.[0];
      if (range && (!range[0] || !range[1] || range[0] >= range[1])) {
        setTabFeedback({
          type: "error",
          text: `Orario non valido per ${label}: l'apertura deve essere precedente alla chiusura.`,
        });
        return;
      }
    }

    let nextRules = rules;
    if (closureStart) {
      const endDate = closureEnd && closureEnd >= closureStart ? closureEnd : closureStart;
      const entry: StudioClosureEntry = {
        start_date: closureStart,
        end_date: endDate,
        period: closurePeriod,
        ...(closureLabelInput.trim() ? { label: closureLabelInput.trim() } : {}),
      };
      nextRules = { ...rules, closures: [...(rules.closures ?? []), entry] };
      setRules(nextRules);
      setClosureStart("");
      setClosureEnd("");
      setClosurePeriod("full");
      setClosureLabelInput("");
    }

    setSavingStudio(true);
    try {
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
          booking_rules: nextRules,
          opening_hours: hours,
        }),
      });
      onStudioUpdated(res.studio);
      setTabFeedback({ type: "success", text: "Impostazioni studio salvate!" });
    } catch (err) {
      setTabFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore durante il salvataggio.",
      });
    } finally {
      setSavingStudio(false);
    }
  }

  async function handleAddService(e: React.FormEvent) {
    e.preventDefault();
    setServiceFeedback(null);
    const euros = parseFloat(sPrice.replace(",", "."));
    if (!Number.isFinite(euros) || euros < 0) {
      setServiceFeedback({
        type: "error",
        text: "Inserisci un prezzo valido (es. 50 o 45,50).",
      });
      return;
    }
    setSavingService(true);
    try {
      const addonNum = sAddonDuration.trim() ? Number(sAddonDuration) : null;
      await apiFetch("/api/services", {
        method: "POST",
        body: JSON.stringify({
          name: sName,
          price_cents: Math.round(euros * 100),
          duration_minutes: Number(sDuration) || 60,
          addon_duration_minutes: addonNum && addonNum > 0 ? addonNum : null,
          is_refill: sRefill,
          refill_weeks_recommended: sRefill ? 3 : null,
        }),
      });
      setSName("");
      setSAddonDuration("");
      setServiceFeedback({ type: "success", text: "Trattamento aggiunto al listino." });
      await loadServices();
    } catch (err) {
      setServiceFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore aggiunta trattamento.",
      });
    } finally {
      setSavingService(false);
    }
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
    setServiceFeedback(null);
    const euros = parseFloat(editSPrice.replace(",", "."));
    if (!Number.isFinite(euros) || euros < 0) {
      setServiceFeedback({
        type: "error",
        text: "Inserisci un prezzo valido (es. 50 o 45,50).",
      });
      return;
    }
    setSavingService(true);
    try {
      const addonNum = editSAddonDuration.trim() ? Number(editSAddonDuration) : null;
      await apiFetch(`/api/services/${editingServiceId}`, {
        method: "PUT",
        body: JSON.stringify({
          name: editSName,
          price_cents: Math.round(euros * 100),
          duration_minutes: Number(editSDuration) || 60,
          addon_duration_minutes: addonNum && addonNum > 0 ? addonNum : null,
          is_refill: editSRefill,
          refill_weeks_recommended: editSRefill ? 3 : null,
        }),
      });
      setEditingServiceId(null);
      setServiceFeedback({ type: "success", text: "Trattamento aggiornato." });
      await loadServices();
    } catch (err) {
      setServiceFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore aggiornamento trattamento.",
      });
    } finally {
      setSavingService(false);
    }
  }

  async function executeDeleteService() {
    if (!confirmDeleteService) return;
    setDeletingService(true);
    setServiceFeedback(null);
    try {
      await apiFetch(`/api/services/${confirmDeleteService.id}`, { method: "DELETE" });
      setConfirmDeleteService(null);
      await loadServices();
    } catch (err) {
      setServiceFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore eliminazione trattamento.",
      });
    } finally {
      setDeletingService(false);
    }
  }

  async function handleSeedExampleServices() {
    setServiceFeedback(null);
    try {
      const res = await apiFetch<{ services: ServiceItem[] }>("/api/services/seed-examples", {
        method: "POST",
      });
      setServices(res.services);
      setServiceFeedback({
        type: "success",
        text: "Servizi di esempio caricati: puoi modificarli o eliminarli liberamente.",
      });
    } catch (err) {
      setServiceFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore caricamento servizi di esempio.",
      });
    }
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
    setPushFeedback(null);
    try {
      if (!("Notification" in window) || !("serviceWorker" in navigator)) {
        setPushFeedback({
          type: "error",
          text: "Il tuo browser non supporta le notifiche push.",
        });
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPushFeedback({
          type: "error",
          text: "Permesso notifiche negato sul dispositivo.",
        });
        return;
      }
      const { publicKey } = await apiFetch<{ publicKey: string | null }>("/api/push/vapid-key");
      if (!publicKey) {
        setPushFeedback({
          type: "info",
          text: "Permesso browser concesso, ma l'invio push non è ancora attivo lato server.",
        });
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
      setPushFeedback({
        type: "success",
        text: "Notifiche Push PWA attivate su questo dispositivo!",
      });
    } catch (err) {
      setPushFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore attivazione notifiche push.",
      });
    }
  }

  async function handleExportStudio() {
    setGdprFeedback(null);
    try {
      const payload = await apiFetch<Record<string, unknown>>("/api/account/export");
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `studio-${studio.slug}-gdpr-export.json`;
      a.click();
      URL.revokeObjectURL(url);
      setGdprFeedback({ type: "success", text: "Esportazione JSON completata." });
    } catch (err) {
      setGdprFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore durante l'esportazione dati.",
      });
    }
  }

  function handleRequestDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!deletePassword) return;
    setConfirmDeleteOpen(true);
  }

  async function executeDeleteAccount() {
    if (!deletePassword) return;
    setDeletingAccount(true);
    setGdprFeedback(null);
    try {
      await apiFetch("/api/account", {
        method: "DELETE",
        body: JSON.stringify({ password: deletePassword }),
      });
      setConfirmDeleteOpen(false);
      onAccountDeleted?.();
    } catch (err) {
      setConfirmDeleteOpen(false);
      setGdprFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore eliminazione account",
      });
    } finally {
      setDeletingAccount(false);
    }
  }

  useEffect(() => {
    if (!isStudioDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isStudioDirty]);

  const publicBookingUrl =
    typeof window !== "undefined" ? `${window.location.origin}/b/${studio.slug}` : `/b/${studio.slug}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <PageHeader
          eyebrow={studio.name}
          title="Il tuo studio"
          description="Profilo, listino, regole agenda e configurazione."
        />
        {isStudioDirty && <Tag tone="warning">Modifiche non salvate</Tag>}
      </div>

      <SegmentedControl
        label="Sezioni impostazioni"
        value={activeTab}
        onChange={(nextTab) => {
          if (nextTab === activeTab) return;
          if (isStudioDirty && (activeTab === "profile" || activeTab === "rules")) {
            setPendingTab(nextTab);
            return;
          }
          setActiveTab(nextTab);
        }}
        options={[
          { value: "profile", label: "Profilo & Orari" },
          { value: "services", label: "Listino" },
          { value: "rules", label: "Regole & Chiusure" },
          { value: "privacy", label: "Notifiche & Privacy" },
        ]}
      />

      {activeTab === "profile" && (
        <Card>
          <form onSubmit={handleSaveStudio} className="space-y-5">
            <h2 className="text-base font-bold text-ink">Profilo Studio & Orari</h2>

            <div className="rounded-card border border-nude bg-blush/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-xs font-bold text-primary">Il tuo link prenotazione pubblico</p>
                <p className="text-xs text-ink truncate font-mono mt-0.5">{publicBookingUrl}</p>
              </div>
              <Button
                variant="secondary"
                onClick={async () => {
                  const ok = await copyToClipboard(publicBookingUrl);
                  setLinkCopyStatus(ok ? "copied" : "failed");
                  window.setTimeout(() => setLinkCopyStatus("idle"), 2500);
                }}
                className="shrink-0 text-xs"
              >
                {linkCopyStatus === "copied" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {linkCopyStatus === "copied"
                  ? "Link copiato!"
                  : linkCopyStatus === "failed"
                    ? "Copia bloccata"
                    : "Copia link"}
              </Button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <TextField
                label="Nome studio"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <SelectField
                label="Categoria scheda clienti"
                value={category}
                onChange={(e) => setCategory(e.target.value as Studio["category"])}
              >
                <option value="lash">Lashmaker / Sopracciglia</option>
                <option value="nail">Onicotecnica / Unghie</option>
                <option value="aesthetics">Centro Estetico</option>
              </SelectField>
              <TextField
                label="Nome assistente digitale"
                value={assistantName}
                onChange={(e) => setAssistantName(e.target.value)}
              />
              <div className="grid gap-1.5">
                <label htmlFor={waId} className="font-medium">
                  Tuo WhatsApp per alert disdette / escalation
                </label>
                <PhoneInput
                  id={waId}
                  value={ownerWa}
                  onChange={setOwnerWa}
                  placeholder="333 1234567"
                />
              </div>
              <TextField
                label="Indirizzo dello studio (inviato solo dopo conferma)"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Es. Via Emilia 12, Sassuolo (MO)"
              />
              <TextField
                label="Citofono / indicazioni di accesso (opzionale)"
                value={addressNotes}
                onChange={(e) => setAddressNotes(e.target.value)}
                placeholder="Es. Scala B, citofono Rossi, parcheggio interno"
              />
            </div>

            <details className="rounded-card border border-line bg-canvas p-3.5 text-xs">
              <summary className="font-semibold text-ink">
                Connessione Instagram DM (Beta — opzionale)
              </summary>
              <p className="mt-1.5 text-muted">
                Collega l&apos;identificativo del tuo profilo Instagram professionale per abilitare le risposte automatiche di {assistantName} sui messaggi diretti.
              </p>
              <div className="mt-3">
                <TextField
                  label="ID profilo Instagram Business"
                  value={igAccountId}
                  onChange={(e) => setIgAccountId(e.target.value)}
                  placeholder="Es. 17841400000000000"
                />
              </div>
            </details>

            {/* Orari Apertura */}
            <div className="pt-3 border-t border-line space-y-2.5">
              <p className="text-xs font-bold text-ink">Orari di apertura</p>
              {DAY_LABELS.map(({ key, label }) => {
                const range = hours[key]?.[0];
                const isOpen = Boolean(range);
                return (
                  <div key={key} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <label className="flex min-h-11 items-center gap-2.5 w-32">
                      <input
                        type="checkbox"
                        checked={isOpen}
                        onChange={(e) =>
                          setHours({
                            ...hours,
                            [key]: e.target.checked ? [["09:00", "19:00"]] : [],
                          })
                        }
                        className="size-5 shrink-0 accent-primary"
                      />
                      <span className="font-medium text-ink">{label}</span>
                    </label>
                    {isOpen ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          aria-label={`Apertura ${label}`}
                          value={range[0]}
                          onChange={(e) =>
                            setHours({ ...hours, [key]: [[e.target.value, range[1]]] })
                          }
                          className="rounded-input border border-field px-2 py-1 min-h-[46px]"
                        />
                        <span>–</span>
                        <input
                          type="time"
                          aria-label={`Chiusura ${label}`}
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

            {profileFeedback && (
              <p
                role={profileFeedback.type === "error" ? "alert" : undefined}
                className={`text-xs font-medium px-3 py-2 rounded-card ${
                  profileFeedback.type === "error"
                    ? "text-danger bg-danger-bg border border-danger/30"
                    : "text-success bg-success-bg"
                }`}
              >
                {profileFeedback.text}
              </p>
            )}

            <Button type="submit" variant="primary" disabled={savingStudio} className="text-xs">
              <Save className="w-4 h-4" />
              {savingStudio ? "Salvataggio..." : "Salva impostazioni"}
            </Button>
          </form>
        </Card>
      )}

      {activeTab === "services" && (
        <Card className="space-y-4">
          <h2 className="text-base font-bold text-ink">Listino Trattamenti & Prezzi</h2>
          {serviceFeedback && (
            <p
              role={serviceFeedback.type === "error" ? "alert" : undefined}
              className={`text-xs font-medium px-3 py-2 rounded-card ${
                serviceFeedback.type === "error"
                  ? "text-danger bg-danger-bg border border-danger/30"
                  : "text-success bg-success-bg"
              }`}
            >
              {serviceFeedback.text}
            </p>
          )}
          {services.length === 0 ? (
            <div className="rounded-card border border-dashed border-field bg-canvas p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-muted">
                Il tuo listino è vuoto: inserisci i tuoi trattamenti qui sotto oppure carica qualche
                servizio di esempio da personalizzare.
              </p>
              <Button variant="secondary" onClick={handleSeedExampleServices} className="shrink-0 text-xs">
                Carica servizi di esempio
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {services.map((s) =>
                editingServiceId === s.id ? (
                  <form key={s.id} onSubmit={handleUpdateService} className="py-3 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                      <TextField
                        label="Nome trattamento *"
                        required
                        value={editSName}
                        onChange={(e) => setEditSName(e.target.value)}
                        wrapperClassName="lg:col-span-2"
                      />
                      <TextField
                        label="Prezzo (€) *"
                        required
                        value={editSPrice}
                        onChange={(e) => setEditSPrice(e.target.value)}
                      />
                      <TextField
                        label="Minuti *"
                        required
                        type="number"
                        min={1}
                        max={720}
                        value={editSDuration}
                        onChange={(e) => setEditSDuration(e.target.value)}
                      />
                      <TextField
                        label="Se abbinato (min)"
                        type="number"
                        min={1}
                        max={720}
                        value={editSAddonDuration}
                        onChange={(e) => setEditSAddonDuration(e.target.value)}
                        placeholder="Opzionale"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex min-h-11 items-center gap-2 text-xs text-muted">
                        <input
                          type="checkbox"
                          checked={editSRefill}
                          onChange={(e) => setEditSRefill(e.target.checked)}
                          className="size-5 shrink-0 accent-primary"
                        />
                        È un trattamento di refill
                      </label>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="neutral"
                          onClick={() => setEditingServiceId(null)}
                          className="text-xs"
                        >
                          Annulla
                        </Button>
                        <Button type="submit" variant="primary" disabled={savingService} className="text-xs">
                          {savingService ? "Salvo..." : "Salva"}
                        </Button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <div key={s.id} className="py-2.5 flex items-center justify-between text-sm gap-2">
                    <div>
                      <p className="font-semibold text-ink">{s.name}</p>
                      <p className="text-xs text-muted tabular-nums">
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
                        aria-label={`Modifica ${s.name}`}
                        onClick={() => startEditService(s)}
                        className="grid min-h-11 min-w-11 place-items-center rounded-button text-muted transition hover:bg-neutral-bg hover:text-ink"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Elimina ${s.name}`}
                        onClick={() => setConfirmDeleteService(s)}
                        className="grid min-h-11 min-w-11 place-items-center rounded-button text-muted transition hover:bg-danger-bg hover:text-danger"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )
              )}
            </div>
          )}

          <form onSubmit={handleAddService} className="pt-3 border-t border-line space-y-3">
            <p className="text-xs font-bold text-ink">Aggiungi trattamento</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <TextField
                label="Nome trattamento *"
                required
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                placeholder="Es. Refill Volume"
                wrapperClassName="lg:col-span-2"
              />
              <TextField
                label="Prezzo (€) *"
                required
                value={sPrice}
                onChange={(e) => setSPrice(e.target.value)}
                placeholder="50"
              />
              <TextField
                label="Durata (min) *"
                required
                type="number"
                min={1}
                max={720}
                value={sDuration}
                onChange={(e) => setSDuration(e.target.value)}
              />
              <TextField
                label="Se abbinato (min)"
                type="number"
                min={1}
                max={720}
                value={sAddonDuration}
                onChange={(e) => setSAddonDuration(e.target.value)}
                placeholder="Opzionale"
              />
            </div>
            <p className="text-[11px] text-muted">
              &ldquo;Se abbinato (min)&rdquo; è opzionale: indica quanto tempo aggiungere quando questo trattamento viene prenotato insieme a un altro (es. Laminazione 60 min da sola, 30 min se abbinata alle extension).
            </p>
            <label className="flex min-h-11 items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={sRefill}
                onChange={(e) => setSRefill(e.target.checked)}
                className="size-5 shrink-0 accent-primary"
              />
              È un trattamento di refill
            </label>
            <Button type="submit" variant="primary" disabled={savingService} className="text-xs">
              <Plus className="w-4 h-4" />
              {savingService ? "Aggiunta..." : "Aggiungi al listino"}
            </Button>
          </form>
        </Card>
      )}

      {activeTab === "rules" && (
        <Card>
          <form onSubmit={handleSaveStudio} className="space-y-6">
            <h2 className="text-base font-bold text-ink">Regole Agenda & Chiusure</h2>

            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted">
                Tempi & Preavvisi
              </h3>
              <div className="flex items-center justify-between gap-3 text-sm">
                <label htmlFor="rule-pause" className="text-ink">
                  Pausa tra appuntamenti (minuti)
                </label>
                <input
                  id="rule-pause"
                  type="number"
                  min={0}
                  max={120}
                  value={rules.pause_minutes}
                  onChange={(e) => setRules({ ...rules, pause_minutes: Number(e.target.value) })}
                  className="w-24 rounded-input border border-field px-2.5 py-1 text-sm text-right min-h-[46px]"
                />
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <div>
                  <label htmlFor="rule-last-time" className="text-ink">
                    Ultimo orario prenotabile (opzionale)
                  </label>
                  <p className="text-[11px] text-muted">
                    Es. 18:00: blocca prenotazioni dopo quell&apos;ora anche per trattamenti brevi.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    id="rule-last-time"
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
                  <label htmlFor="rule-min-adv" className="text-ink">
                    Preavviso minimo per prenotare (ore)
                  </label>
                  <p className="text-[11px] text-muted">
                    Es. 48 ore: impedisce alle clienti di prenotare con troppo poco preavviso.
                  </p>
                </div>
                <input
                  id="rule-min-adv"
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
                  className="w-24 rounded-input border border-field px-2.5 py-1 text-sm text-right min-h-[46px]"
                />
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <div>
                  <label htmlFor="rule-max-adv" className="text-ink">
                    Anticipo massimo prenotazioni (giorni)
                  </label>
                  <p className="text-[11px] text-muted">
                    Es. 30 giorni: definisce fino a quando le clienti possono prenotare.
                  </p>
                </div>
                <input
                  id="rule-max-adv"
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
                  className="w-24 rounded-input border border-field px-2.5 py-1 text-sm text-right min-h-[46px]"
                />
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <div>
                  <label htmlFor="rule-cancel" className="text-ink">
                    Preavviso minimo disdetta online (ore)
                  </label>
                  <p className="text-[11px] text-muted">
                    Es. 24 ore: sotto questa soglia la cliente deve contattare lo studio.
                  </p>
                </div>
                <input
                  id="rule-cancel"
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
                  className="w-24 rounded-input border border-field px-2.5 py-1 text-sm text-right min-h-[46px]"
                />
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <div>
                  <label htmlFor="rule-noshows" className="text-ink">
                    Blocca prenotazioni dopo N buche
                  </label>
                  <p className="text-[11px] text-muted">
                    Es. 3 buche: invita a chiamare lo studio (0 = disattivato).
                  </p>
                </div>
                <input
                  id="rule-noshows"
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
                  className="w-24 rounded-input border border-field px-2.5 py-1 text-sm text-right min-h-[46px]"
                />
              </div>

              <div className="pt-3 border-t border-line space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-muted">
                  Regole clienti
                </h3>
                <label className="flex min-h-11 items-center justify-between gap-3 text-sm text-ink">
                  <span>Richiedi acconto per nuove clienti</span>
                  <input
                    type="checkbox"
                    checked={rules.require_deposit}
                    onChange={(e) => setRules({ ...rules, require_deposit: e.target.checked })}
                    className="size-5 shrink-0 accent-primary"
                  />
                </label>
                <label className="flex min-h-11 items-center justify-between gap-3 text-sm text-ink">
                  <span>Differenzia prezzi refill (2/3/4+ settimane)</span>
                  <input
                    type="checkbox"
                    checked={rules.differentiate_refill_pricing}
                    onChange={(e) =>
                      setRules({ ...rules, differentiate_refill_pricing: e.target.checked })
                    }
                    className="size-5 shrink-0 accent-primary"
                  />
                </label>
                <label className="flex min-h-11 items-center justify-between gap-3 text-sm text-ink">
                  <span>Chiedi sempre se ha lavoro fatto da altra collega</span>
                  <input
                    type="checkbox"
                    checked={rules.ask_external_work_removal}
                    onChange={(e) =>
                      setRules({ ...rules, ask_external_work_removal: e.target.checked })
                    }
                    className="size-5 shrink-0 accent-primary"
                  />
                </label>
                <label className="flex min-h-11 items-center justify-between gap-3 text-sm text-ink">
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
                  className="size-5 shrink-0 accent-primary"
                />
              </label>
              </div>

              <div className="pt-3 border-t border-line space-y-2.5">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted mb-1">
                    Chiusure & Ferie
                  </h3>
                  <span className="text-sm font-semibold text-ink">
                    Chiusure straordinarie, mezze giornate & ferie
                  </span>
                  <p className="text-[11px] text-muted">
                    Puoi bloccare singole giornate, mezze giornate (09:00–13:00 o 13:00–18:00) oppure un intero periodo ferie (Dal → Al).
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
                  <TextField
                    label="Dal *"
                    type="date"
                    value={closureStart}
                    onChange={(e) => {
                      setClosureStart(e.target.value);
                      if (!closureEnd || closureEnd < e.target.value) {
                        setClosureEnd(e.target.value);
                      }
                    }}
                  />
                  <TextField
                    label="Al (opzionale)"
                    type="date"
                    value={closureEnd}
                    min={closureStart || undefined}
                    onChange={(e) => setClosureEnd(e.target.value)}
                  />
                  <SelectField
                    label="Fascia"
                    value={closurePeriod}
                    onChange={(e) => setClosurePeriod(e.target.value as StudioClosureEntry["period"])}
                  >
                    <option value="full">Giornata intera</option>
                    <option value="morning">Mattina (09:00–13:00)</option>
                    <option value="afternoon">Pomeriggio (13:00–18:00)</option>
                  </SelectField>
                  <div className="flex items-end gap-1.5">
                    <TextField
                      label="Nota (opzionale)"
                      type="text"
                      value={closureLabelInput}
                      onChange={(e) => setClosureLabelInput(e.target.value)}
                      placeholder="Es. Ferie"
                      wrapperClassName="min-w-0 flex-1"
                    />
                    <Button
                      variant="neutral"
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
                      className="shrink-0 text-xs"
                    >
                      Aggiungi
                    </Button>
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
                            aria-label={`Rimuovi chiusura ${rangeLabel}`}
                            onClick={() =>
                              setRules({
                                ...rules,
                                closures: (rules.closures ?? []).filter((_, i) => i !== idx),
                              })
                            }
                            className="inline-flex size-11 -mr-1 items-center justify-center rounded-full text-primary hover:bg-nude/60 hover:text-primary-strong font-bold"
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
                          aria-label={`Rimuovi chiusura ${d}`}
                          onClick={() =>
                            setRules({
                              ...rules,
                              closed_dates: (rules.closed_dates ?? []).filter((x) => x !== d),
                            })
                          }
                          className="inline-flex size-11 -mr-1 items-center justify-center rounded-full text-primary hover:bg-nude/60 hover:text-primary-strong font-bold"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {rulesFeedback && (
              <p
                role={rulesFeedback.type === "error" ? "alert" : undefined}
                className={`text-xs font-medium px-3 py-2 rounded-card ${
                  rulesFeedback.type === "error"
                    ? "text-danger bg-danger-bg border border-danger/30"
                    : "text-success bg-success-bg"
                }`}
              >
                {rulesFeedback.text}
              </p>
            )}

            <Button type="submit" variant="primary" disabled={savingStudio} className="text-xs">
              <Save className="w-4 h-4" />
              {savingStudio ? "Salvataggio..." : "Salva regole e chiusure"}
            </Button>
          </form>
        </Card>
      )}

      {activeTab === "privacy" && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <h2 className="text-base font-bold text-ink">Notifiche su questo dispositivo</h2>
            <p className="text-xs text-muted leading-relaxed">
              Ricevi un avviso immediato quando una cliente prenota dal link in bio o quando {assistantName} segnala un&apos;escalation allergia/urgenza.
            </p>
            {pushFeedback && (
              <p
                role={pushFeedback.type === "error" ? "alert" : undefined}
                className={`text-xs font-medium px-3 py-2 rounded-card ${
                  pushFeedback.type === "error"
                    ? "text-danger bg-danger-bg border border-danger/30"
                    : pushFeedback.type === "info"
                      ? "text-warning bg-warning-bg border border-warning/30"
                      : "text-success bg-success-bg"
                }`}
              >
                {pushFeedback.text}
              </p>
            )}
            <Button variant="neutral" onClick={handleEnablePush} className="text-xs">
              <Bell className="w-4 h-4 text-primary" />
              Attiva Notifiche Push PWA
            </Button>
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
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
              esportando l&apos;archivio completo dello studio in formato JSON, oppure richiedere
              l&apos;eliminazione immediata dell&apos;account e di tutti i dati associati (Art. 17 GDPR).
            </p>

            <Button variant="neutral" onClick={handleExportStudio} className="text-xs">
              <Download className="w-4 h-4 text-primary" />
              Esporta tutti i dati Studio (JSON)
            </Button>

            <form
              onSubmit={handleRequestDeleteAccount}
              className="pt-3 border-t border-line space-y-2.5"
            >
              <p className="text-xs font-semibold text-danger">
                Zona pericolosa — Elimina account Studio e dati (Art. 17 GDPR)
              </p>
              <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                <TextField
                  label="Password di conferma"
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Inserisci la tua password"
                  wrapperClassName="flex-1"
                />
                <Button
                  type="submit"
                  variant="danger"
                  disabled={deletingAccount || !deletePassword}
                  className="text-xs"
                >
                  {deletingAccount ? "Eliminazione..." : "Elimina account definitivamente"}
                </Button>
              </div>
            </form>

            {gdprFeedback && (
              <p
                role={gdprFeedback.type === "error" ? "alert" : undefined}
                className={`text-xs font-medium px-3 py-2 rounded-card ${
                  gdprFeedback.type === "error"
                    ? "text-danger bg-danger-bg border border-danger/30"
                    : "text-success bg-success-bg"
                }`}
              >
                {gdprFeedback.text}
              </p>
            )}
          </Card>

          <Card className="bg-canvas text-xs text-muted flex flex-wrap items-center justify-between gap-2">
            <span>Hai bisogno di supporto durante il pilota?</span>
            <a href="mailto:info@aesthetic-book.com" className="font-semibold text-primary hover:underline">
              info@aesthetic-book.com
            </a>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingTab)}
        tone="warning"
        title="Cambiare scheda senza salvare?"
        message="Hai modifiche non salvate nelle impostazioni dello studio. Se cambi scheda ora senza salvare potresti dimenticarle."
        confirmLabel="Cambia scheda"
        cancelLabel="Resta qui"
        onCancel={() => setPendingTab(null)}
        onConfirm={() => {
          if (pendingTab) setActiveTab(pendingTab);
          setPendingTab(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteService)}
        loading={deletingService}
        tone="danger"
        title="Eliminare il trattamento dal listino?"
        message={`Eliminare "${confirmDeleteService?.name ?? ""}" dal listino? Non sarà più prenotabile online.`}
        confirmLabel="Elimina trattamento"
        onCancel={() => setConfirmDeleteService(null)}
        onConfirm={executeDeleteService}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        loading={deletingAccount}
        tone="danger"
        title="Eliminare definitivamente lo studio?"
        message="ATTENZIONE: questa operazione elimina definitivamente lo studio, tutte le clienti, gli appuntamenti, le foto private e le entrate. L'azione non è reversibile."
        confirmLabel="Elimina definitivamente"
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={executeDeleteAccount}
      />
    </div>
  );
}
