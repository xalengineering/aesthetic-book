import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import {
  Search,
  UserPlus,
  AlertTriangle,
  Camera,
  Trash2,
  ArrowLeft,
  CalendarClock,
  CalendarPlus,
  Download,
  ShieldCheck,
  Users,
} from "lucide-react";
import { apiFetch, compressImageToDataUrl, formatDateTimeIt, formatEuro } from "../lib/api";
import { isValidPhoneE164 } from "../../shared/phone";
import type {
  AppointmentRecord,
  ClientPhoto,
  ClientRecord,
  ConsentRecord,
  Studio,
  TechnicalProfile,
} from "../../shared/types";
import { getAppointmentStatusLabel, getConsentPurposeLabel } from "../../shared/status";
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  PageHeader,
  PhoneInput,
  SegmentedControl,
  Tag,
  TextAreaField,
  TextField,
} from "../components/ui";

interface Props {
  studio: Studio;
}

type ClientConfirmState =
  | { type: "block"; client: ClientRecord }
  | { type: "delete"; client: ClientRecord }
  | { type: "photo"; photoId: string; label: string }
  | { type: "discard"; onDiscard?: () => void };

export default function ClientsPage({ studio }: Props) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const newPhoneId = useId();
  const editPhoneId = useId();
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [search, setSearch] = useState("");
  const searchAbortRef = useRef<AbortController | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<"info" | "media" | "gdpr">("info");
  const [detail, setDetail] = useState<{
    client: ClientRecord;
    history: AppointmentRecord[];
    photos: ClientPhoto[];
  } | null>(null);
  const [showNew, setShowNew] = useState(false);

  // New client fields
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newIg, setNewIg] = useState("");
  const [creating, setCreating] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit client info & technical profile
  const [editFullName, setEditFullName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editIg, setEditIg] = useState("");
  const [tech, setTech] = useState<TechnicalProfile>({});
  const [allergies, setAllergies] = useState("");
  const [notes, setNotes] = useState("");
  const [healthConsent, setHealthConsent] = useState(false);
  const [photoConsent, setPhotoConsent] = useState(false);
  const [waOptOut, setWaOptOut] = useState(false);
  const [processingRestricted, setProcessingRestricted] = useState(false);
  const [consents, setConsents] = useState<ConsentRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ClientConfirmState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  async function loadClients(q = search, signal?: AbortSignal) {
    try {
      const res = await apiFetch<{ clients: ClientRecord[] }>(
        `/api/clients${q ? `?q=${encodeURIComponent(q)}` : ""}`,
        signal ? { signal } : undefined
      );
      if (signal?.aborted) return;
      setClients(res.clients);
    } catch (err) {
      if (signal?.aborted || (err instanceof DOMException && err.name === "AbortError")) return;
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore caricamento elenco clienti.",
      });
    }
  }

  async function loadDetail(id: string) {
    setLoadingDetail(true);
    try {
      const res = await apiFetch<{
        client: ClientRecord;
        history: AppointmentRecord[];
        photos: ClientPhoto[];
        consents?: ConsentRecord[];
      }>(`/api/clients/${id}`);
      setDetail(res);
      setEditFullName(res.client.full_name || "");
      setEditPhone(res.client.phone_e164 || "");
      setEditIg(res.client.ig_username || "");
      setTech(res.client.technical_profile || {});
      setAllergies(res.client.allergies || "");
      setNotes(res.client.notes || "");
      setHealthConsent(Boolean(res.client.gdpr_health_consent_at));
      setPhotoConsent(Boolean(res.client.photo_consent_at));
      setWaOptOut(Boolean(res.client.wa_reminder_opt_out));
      setProcessingRestricted(Boolean(res.client.processing_restricted));
      setConsents(res.consents || []);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore caricamento scheda cliente.",
      });
    } finally {
      setLoadingDetail(false);
    }
  }

  useEffect(() => {
    const paramId = searchParams.get("id");
    if (paramId) {
      setSelectedId(paramId);
      setDetailTab("info");
    }
  }, [searchParams]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      searchAbortRef.current?.abort();
      const ctrl = new AbortController();
      searchAbortRef.current = ctrl;
      loadClients(search, ctrl.signal);
    }, 250);
    return () => {
      window.clearTimeout(timer);
      searchAbortRef.current?.abort();
    };
  }, [search]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId]);

  const isDirty = useMemo(() => {
    if (!detail) return false;
    const c = detail.client;
    return (
      editFullName !== (c.full_name || "") ||
      editPhone !== (c.phone_e164 || "") ||
      editIg !== (c.ig_username || "") ||
      allergies !== (c.allergies || "") ||
      notes !== (c.notes || "") ||
      healthConsent !== Boolean(c.gdpr_health_consent_at) ||
      photoConsent !== Boolean(c.photo_consent_at) ||
      waOptOut !== Boolean(c.wa_reminder_opt_out) ||
      processingRestricted !== Boolean(c.processing_restricted) ||
      JSON.stringify(tech) !== JSON.stringify(c.technical_profile || {})
    );
  }, [
    detail,
    editFullName,
    editPhone,
    editIg,
    allergies,
    notes,
    healthConsent,
    photoConsent,
    waOptOut,
    processingRestricted,
    tech,
  ]);

  function exitDetail() {
    setSelectedId(null);
    setDetail(null);
    setFeedback(null);
    setDetailTab("info");
    if (searchParams.get("id")) {
      const next = new URLSearchParams(searchParams);
      next.delete("id");
      setSearchParams(next, { replace: true });
    }
  }

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault();
    if (creating) return;
    setCreateError(null);
    if (!newName.trim()) {
      setCreateError("Inserisci nome e cognome della cliente.");
      return;
    }
    if (newPhone.trim() && !isValidPhoneE164(newPhone.trim())) {
      setCreateError("Inserisci un numero WhatsApp valido (es. +39 333 1234567) oppure lascialo vuoto.");
      return;
    }
    setCreating(true);
    try {
      await apiFetch("/api/clients", {
        method: "POST",
        body: JSON.stringify({
          full_name: newName.trim(),
          phone_e164: newPhone.trim() || null,
          ig_username: newIg.trim() || null,
        }),
      });
      setNewName("");
      setNewPhone("");
      setNewIg("");
      setShowNew(false);
      await loadClients();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Errore creazione cliente");
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveDetail(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    if (!editFullName.trim()) {
      setFeedback({ type: "error", text: "Il nome della cliente è obbligatorio." });
      return;
    }
    if (editPhone.trim() && !isValidPhoneE164(editPhone.trim())) {
      setFeedback({
        type: "error",
        text: "Inserisci un numero WhatsApp valido (es. +39 333 1234567) oppure lascialo vuoto.",
      });
      return;
    }
    if (allergies.trim() && !healthConsent) {
      setFeedback({
        type: "error",
        text: "Attiva il consenso GDPR Art. 9 per salvare note su allergie o sensibilità.",
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/clients/${detail.client.id}`, {
        method: "PUT",
        body: JSON.stringify({
          full_name: editFullName.trim(),
          phone_e164: editPhone || null,
          ig_username: editIg || null,
          allergies,
          notes,
          technical_profile: tech,
          gdpr_health_consent: healthConsent,
          photo_consent: photoConsent,
          wa_reminder_opt_out: waOptOut,
          processing_restricted: processingRestricted,
        }),
      });
      setFeedback({ type: "success", text: "Anagrafica, scheda tecnica e preferenze GDPR salvate!" });
      await loadDetail(detail.client.id);
      await loadClients();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore salvataggio scheda",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleExportClient() {
    if (!detail) return;
    setFeedback(null);
    try {
      const payload = await apiFetch<Record<string, unknown>>(
        `/api/clients/${detail.client.id}/export`
      );
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cliente-${detail.client.id.slice(0, 8)}-gdpr.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore esportazione dati cliente.",
      });
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !detail) return;
    setUploading(true);
    setFeedback(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      await apiFetch(`/api/clients/${detail.client.id}/photos`, {
        method: "POST",
        body: JSON.stringify({
          label: `Foto ${new Date().toLocaleDateString("it-IT")}`,
          data_url: dataUrl,
          mime_type: dataUrl.startsWith("data:image/webp") ? "image/webp" : "image/jpeg",
        }),
      });
      await loadDetail(detail.client.id);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore upload foto",
      });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleDeletePhoto(photoId: string) {
    if (!detail) return;
    setFeedback(null);
    try {
      await apiFetch(`/api/clients/${detail.client.id}/photos/${photoId}`, { method: "DELETE" });
      await loadDetail(detail.client.id);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore eliminazione foto.",
      });
    }
  }

  async function handleResetNoShows(client: ClientRecord) {
    setFeedback(null);
    try {
      await apiFetch(`/api/clients/${client.id}`, {
        method: "PUT",
        body: JSON.stringify({ no_show_count: 0, booking_blocked: false }),
      });
      setFeedback({
        type: "success",
        text: "Cliente sbloccata e contatore buche azzerato.",
      });
      await loadDetail(client.id);
      await loadClients();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore azzeramento buche.",
      });
    }
  }

  async function handleUnblock(client: ClientRecord) {
    setFeedback(null);
    try {
      await apiFetch(`/api/clients/${client.id}`, {
        method: "PUT",
        body: JSON.stringify({ booking_blocked: false, no_show_count: 0 }),
      });
      setFeedback({
        type: "success",
        text: "Prenotazioni riabilitate per la cliente.",
      });
      await loadDetail(client.id);
      await loadClients();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Errore sblocco cliente.",
      });
    }
  }

  async function executeConfirm() {
    if (!confirmState) return;
    if (confirmState.type === "discard") {
      const cb = confirmState.onDiscard;
      setConfirmState(null);
      if (cb) {
        cb();
      } else {
        exitDetail();
      }
      return;
    }
    setConfirmLoading(true);
    setFeedback(null);
    try {
      if (confirmState.type === "block") {
        await apiFetch(`/api/clients/${confirmState.client.id}`, {
          method: "PUT",
          body: JSON.stringify({ booking_blocked: true }),
        });
        setFeedback({
          type: "success",
          text: "Cliente bloccata: non potrà prenotare online né con Nina.",
        });
        await loadDetail(confirmState.client.id);
        await loadClients();
      } else if (confirmState.type === "photo") {
        await handleDeletePhoto(confirmState.photoId);
      } else {
        setDeletingId(confirmState.client.id);
        await apiFetch(`/api/clients/${confirmState.client.id}`, { method: "DELETE" });
        if (selectedId === confirmState.client.id) {
          exitDetail();
        }
        await loadClients();
      }
      setConfirmState(null);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Operazione non riuscita.",
      });
    } finally {
      setConfirmLoading(false);
      setDeletingId(null);
    }
  }

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  if (selectedId && (loadingDetail || !detail)) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={exitDetail}
          className="min-h-11 min-w-11 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
        >
          <ArrowLeft className="w-4 h-4" />
          Torna alle clienti
        </button>
        <Card className="py-8 text-center text-sm text-muted">
          Caricamento scheda cliente...
        </Card>
      </div>
    );
  }

  if (selectedId && detail) {
    const { client, history, photos } = detail;
    const persistedPhotoConsent = Boolean(client.photo_consent_at);
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => (isDirty ? setConfirmState({ type: "discard" }) : exitDetail())}
            className="min-h-11 min-w-11 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
          >
            <ArrowLeft className="w-4 h-4" />
            Torna alle clienti
          </button>
          <Button
            variant="secondary"
            onClick={() => {
              const targetUrl = `/calendar?newClientId=${encodeURIComponent(client.id)}`;
              if (isDirty) {
                setConfirmState({ type: "discard", onDiscard: () => navigate(targetUrl) });
              } else {
                navigate(targetUrl);
              }
            }}
            className="text-xs"
          >
            <CalendarPlus className="w-4 h-4" />
            Nuovo appuntamento
          </Button>
        </div>

        <Card>
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-ink break-words">{client.full_name}</h2>
                {isDirty && <Tag tone="warning">Modifiche non salvate</Tag>}
              </div>
              <p className="text-xs text-muted">
                {client.phone_e164 || "Nessun numero"}
                {client.ig_username ? ` · @${client.ig_username}` : ""}
              </p>
            </div>
            {(() => {
              const maxNoShows = studio.booking_rules.max_no_shows_before_block ?? 3;
              const isAutoBlocked = maxNoShows > 0 && client.no_show_count >= maxNoShows;
              const isBlocked = Boolean(client.booking_blocked) || isAutoBlocked;
              return (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line sm:border-0 sm:pt-0 sm:justify-end">
                  {client.no_show_count > 0 && (
                    <Tag tone="danger">{client.no_show_count} buche storiche</Tag>
                  )}
                  {isBlocked && (
                    <span className="px-2.5 py-1 rounded-full bg-danger text-white text-xs font-semibold">
                      Prenotazione bloccata
                    </span>
                  )}
                  {isBlocked ? (
                    <Button variant="success" onClick={() => handleUnblock(client)} className="text-xs">
                      Sblocca prenotazioni
                    </Button>
                  ) : (
                    <>
                      {client.no_show_count > 0 && (
                        <Button variant="neutral" onClick={() => handleResetNoShows(client)} className="text-xs">
                          Azzera buche
                        </Button>
                      )}
                      <Button
                        variant="warning"
                        onClick={() => setConfirmState({ type: "block", client })}
                        className="text-xs"
                      >
                        Blocca prenotazioni
                      </Button>
                    </>
                  )}
                </div>
              );
            })()}
          </div>
        </Card>

        {feedback && (
          <p
            role={feedback.type === "error" ? "alert" : undefined}
            className={`text-xs font-medium px-3 py-2 rounded-card ${
              feedback.type === "error"
                ? "text-danger bg-danger-bg border border-danger/30"
                : "text-success bg-success-bg"
            }`}
          >
            {feedback.text}
          </p>
        )}

        <SegmentedControl
          label="Sezione scheda cliente"
          value={detailTab}
          onChange={setDetailTab}
          options={[
            { value: "info", label: "Anagrafica & Scheda" },
            { value: "media", label: `Foto & Storico (${history.length})` },
            { value: "gdpr", label: "Privacy & GDPR" },
          ]}
        />

        {detailTab === "info" && (
          <Card>
            <form noValidate onSubmit={handleSaveDetail} className="space-y-4">
              <div className="space-y-3 pb-3 border-b border-line">
                <h3 className="text-sm font-bold text-ink">Anagrafica & Contatti</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <TextField
                    label="Nome e cognome *"
                    required
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                  />
                  <TextField
                    label="Instagram (@username)"
                    value={editIg}
                    onChange={(e) => setEditIg(e.target.value)}
                    placeholder="es. giulia.rossi"
                  />
                  <div className="sm:col-span-2 grid gap-1.5">
                    <label htmlFor={editPhoneId} className="font-medium">
                      Telefono / WhatsApp (univoco per studio)
                    </label>
                    <PhoneInput
                      id={editPhoneId}
                      value={editPhone}
                      onChange={setEditPhone}
                      placeholder="333 1234567"
                    />
                  </div>
                </div>
              </div>

              <h3 className="text-sm font-bold text-ink">
                Scheda Tecnica (
                {studio.category === "lash"
                  ? "Mappatura Ciglia"
                  : studio.category === "nail"
                    ? "Scheda Unghie"
                    : "Scheda Estetica"}
                )
              </h3>

              {studio.category === "lash" ? (
                <div className="grid grid-cols-2 gap-3">
                  <TextField
                    label="Curvatura"
                    value={tech.curl || ""}
                    onChange={(e) => setTech({ ...tech, curl: e.target.value })}
                    placeholder="Es. C / CC / D / L"
                  />
                  <TextField
                    label="Lunghezze"
                    value={tech.lengths || ""}
                    onChange={(e) => setTech({ ...tech, lengths: e.target.value })}
                    placeholder="Es. 8-10-12-11mm"
                  />
                  <TextField
                    label="Spessore"
                    value={tech.thickness || ""}
                    onChange={(e) => setTech({ ...tech, thickness: e.target.value })}
                    placeholder="Es. 0.07 / 0.10"
                  />
                  <TextField
                    label="Colla usata"
                    value={tech.glue || ""}
                    onChange={(e) => setTech({ ...tech, glue: e.target.value })}
                    placeholder="Marca / lotto"
                  />
                  <TextField
                    label="Effetto / Mappatura"
                    value={tech.eye_map || ""}
                    onChange={(e) => setTech({ ...tech, eye_map: e.target.value })}
                    placeholder="Es. Cat Eye morbido, occhio sensibile ai fumi"
                    wrapperClassName="col-span-2"
                  />
                </div>
              ) : studio.category === "nail" ? (
                <div className="grid grid-cols-2 gap-3">
                  <TextField
                    label="Forma"
                    value={tech.nail_shape || ""}
                    onChange={(e) => setTech({ ...tech, nail_shape: e.target.value })}
                    placeholder="Es. Mandorla / Squoval"
                  />
                  <TextField
                    label="Lunghezza"
                    value={tech.nail_length || ""}
                    onChange={(e) => setTech({ ...tech, nail_length: e.target.value })}
                    placeholder="Es. Corta / Media / 2"
                  />
                  <TextField
                    label="Base / Gel"
                    value={tech.gel_brand || ""}
                    onChange={(e) => setTech({ ...tech, gel_brand: e.target.value })}
                    placeholder="Marca base, builder o tonalità"
                  />
                  <TextField
                    label="Note cuticole"
                    value={tech.cuticle_notes || ""}
                    onChange={(e) => setTech({ ...tech, cuticle_notes: e.target.value })}
                    placeholder="Es. Cuticole delicate, dry manicure"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <TextField
                    label="Tipo pelle"
                    value={tech.skin_type || ""}
                    onChange={(e) => setTech({ ...tech, skin_type: e.target.value })}
                    placeholder="Es. Mista / Sensibile / Secca"
                  />
                  <TextField
                    label="Trattamento"
                    value={tech.treatment_protocol || ""}
                    onChange={(e) => setTech({ ...tech, treatment_protocol: e.target.value })}
                    placeholder="Es. Pulizia ultrasuoni / Protocollo viso"
                  />
                  <TextField
                    label="Prodotti / Sieri"
                    value={tech.products_used || ""}
                    onChange={(e) => setTech({ ...tech, products_used: e.target.value })}
                    placeholder="Es. Acido mandelico 10%, siero lenitivo"
                  />
                  <TextField
                    label="Reattività"
                    value={tech.skin_reactivity || ""}
                    onChange={(e) => setTech({ ...tech, skin_reactivity: e.target.value })}
                    placeholder="Es. Rossore lieve su zigomi"
                  />
                </div>
              )}

              <div className="grid gap-1.5">
                <label htmlFor="client-allergies" className="flex items-center gap-1.5 font-semibold text-danger">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Allergie / Sensibilità (Art. 9 GDPR)
                </label>
                <input
                  id="client-allergies"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="Es. Rossore con fumi colla, allergia lattice..."
                  className="w-full rounded-input border border-danger/30 bg-danger-bg px-3 py-2 text-sm min-h-[46px]"
                />
              </div>

              <TextAreaField
                label="Note generali"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />

              <div className="space-y-1.5 pt-2 border-t border-line">
                <label className="flex min-h-11 items-center gap-2.5 text-xs text-ink">
                  <input
                    type="checkbox"
                    checked={healthConsent}
                    onChange={(e) => setHealthConsent(e.target.checked)}
                    className="size-5 shrink-0 accent-primary"
                  />
                  Consenso GDPR Art. 9 per dati allergie/sensibilità
                </label>
                <label className="flex min-h-11 items-center gap-2.5 text-xs text-ink">
                  <input
                    type="checkbox"
                    checked={photoConsent}
                    onChange={(e) => setPhotoConsent(e.target.checked)}
                    className="size-5 shrink-0 accent-primary"
                  />
                  Consenso GDPR per archivio foto prima/dopo
                </label>
                <label className="flex min-h-11 items-center gap-2.5 text-xs text-ink">
                  <input
                    type="checkbox"
                    checked={waOptOut}
                    onChange={(e) => setWaOptOut(e.target.checked)}
                    className="size-5 shrink-0 accent-primary"
                  />
                  Disattiva promemoria WhatsApp 24h (opt-out cliente)
                </label>
                <label className="flex min-h-11 items-center gap-2.5 text-xs text-ink">
                  <input
                    type="checkbox"
                    checked={processingRestricted}
                    onChange={(e) => setProcessingRestricted(e.target.checked)}
                    className="size-5 shrink-0 accent-primary"
                  />
                  Limita trattamento (Art. 18 GDPR — sospende AI e promemoria)
                </label>
              </div>

              <Button type="submit" variant="primary" disabled={saving} className="w-full text-sm">
                {saving ? "Salvataggio..." : "Salva scheda cliente"}
              </Button>
            </form>
          </Card>
        )}

        {detailTab === "media" && (
          <div className="space-y-4">
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">Foto Prima / Dopo (Private)</h3>
                <label
                  className={`min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-button text-xs font-semibold transition ${
                    persistedPhotoConsent
                      ? "bg-blush text-primary border border-nude hover:bg-nude/60 cursor-pointer"
                      : "bg-neutral-bg text-muted cursor-not-allowed"
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  {uploading ? "Caricamento..." : "Aggiungi foto"}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={!persistedPhotoConsent || uploading}
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>
              {!persistedPhotoConsent && (
                <p className="text-xs text-muted">
                  {photoConsent
                    ? "Salva prima il consenso nella scheda Anagrafica per sbloccare il caricamento."
                    : "Attiva e salva il consenso GDPR foto nella scheda anagrafica per caricare immagini."}
                </p>
              )}
              {photos.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {photos.map((p) => (
                    <div key={p.id} className="relative rounded-card overflow-hidden border border-line">
                      <img src={p.url} alt={p.label} className="w-full h-32 object-cover" />
                      <button
                        type="button"
                        aria-label={`Elimina foto ${p.label}`}
                        onClick={() =>
                          setConfirmState({ type: "photo", photoId: p.id, label: p.label })
                        }
                        className="grid min-h-11 min-w-11 place-items-center absolute top-1.5 right-1.5 rounded-full bg-black/60 text-white transition hover:bg-black/75"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="space-y-2">
              <h3 className="text-sm font-bold text-ink">Storico trattamenti</h3>
              {history.length === 0 ? (
                <p className="text-xs text-muted">Nessun appuntamento registrato.</p>
              ) : (
                history.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 py-2 border-b last:border-0 border-line text-xs"
                  >
                    <div>
                      <p className="font-semibold text-ink">
                        {h.service_name || "Trattamento"} ·{" "}
                        <span className="text-primary tabular-nums">{formatEuro(h.price_cents)}</span>
                      </p>
                      <p className="text-muted">{formatDateTimeIt(h.starts_at)}</p>
                    </div>
                    <Tag tone="neutral">{getAppointmentStatusLabel(h.status)}</Tag>
                  </div>
                ))
              )}
            </Card>
          </div>
        )}

        {detailTab === "gdpr" && (
          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-bold text-ink">Diritti GDPR & Registro Consensi</h3>
            </div>
            <div className="grid sm:grid-cols-2 gap-2 text-xs text-muted">
              <p>
                Consenso allergie (Art. 9):{" "}
                <strong className="text-ink">
                  {client.gdpr_health_consent_at
                    ? formatDateTimeIt(client.gdpr_health_consent_at)
                    : "Non concesso"}
                </strong>
              </p>
              <p>
                Consenso foto:{" "}
                <strong className="text-ink">
                  {client.photo_consent_at ? formatDateTimeIt(client.photo_consent_at) : "Non concesso"}
                </strong>
              </p>
              <p>
                Promemoria WhatsApp:{" "}
                <strong className="text-ink">
                  {client.wa_reminder_opt_out
                    ? "Disattivato (opt-out)"
                    : client.wa_reminder_consent_at
                      ? `Attivo (${formatDateTimeIt(client.wa_reminder_consent_at)})`
                      : "Attivo"}
                </strong>
              </p>
              <p>
                Scadenza retention (24 mesi):{" "}
                <strong className="text-ink">
                  {client.retention_expires_at ? client.retention_expires_at.slice(0, 10) : "24 mesi"}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="neutral" onClick={handleExportClient} className="text-xs">
                <Download className="w-3.5 h-3.5 text-primary" />
                Esporta dati (JSON)
              </Button>
              <Button
                variant="danger"
                disabled={deletingId === client.id}
                onClick={() => setConfirmState({ type: "delete", client })}
                className="text-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingId === client.id ? "Eliminazione..." : "Elimina cliente e foto (Art. 17)"}
              </Button>
            </div>

            {consents.length > 0 && (
              <div className="pt-2 border-t border-line space-y-1">
                <p className="text-xs font-semibold text-muted">
                  Ultimi eventi consenso registrati:
                </p>
                {consents.slice(0, 6).map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between text-xs text-muted"
                  >
                    <span>
                      <strong className="text-ink">{getConsentPurposeLabel(c.purpose)}</strong> ·{" "}
                      {c.granted ? "Concesso" : "Revocato/Negato"} (v{c.policy_version})
                    </span>
                    <span>{formatDateTimeIt(c.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        <ConfirmDialog
          open={Boolean(confirmState)}
          loading={confirmLoading}
          tone={
            confirmState?.type === "block" || confirmState?.type === "discard"
              ? "warning"
              : "danger"
          }
          title={
            confirmState?.type === "block"
              ? "Bloccare prenotazioni online?"
              : confirmState?.type === "photo"
                ? "Eliminare questa foto?"
                : confirmState?.type === "discard"
                  ? "Scartare le modifiche non salvate?"
                  : "Eliminare definitivamente la cliente?"
          }
          message={
            confirmState?.type === "block"
              ? `Bloccare "${confirmState.client.full_name}"? Non potrà più prenotare online o tramite Nina e verrà invitata a chiamare lo studio.`
              : confirmState?.type === "photo"
                ? `Eliminare definitivamente "${confirmState.label}" dall'archivio privato della cliente?`
                : confirmState?.type === "discard"
                  ? "Hai modificato alcuni dati della scheda cliente senza salvarli. Vuoi uscire comunque?"
                  : `Eliminare definitivamente "${confirmState?.type === "delete" ? confirmState.client.full_name : ""}"? Verranno rimossi anche la scheda tecnica, gli appuntamenti e le foto private (le voci già registrate in Entrate restano intatte).`
          }
          confirmLabel={
            confirmState?.type === "block"
              ? "Blocca cliente"
              : confirmState?.type === "photo"
                ? "Elimina foto"
                : confirmState?.type === "discard"
                  ? "Esci senza salvare"
                  : "Elimina definitivamente"
          }
          onCancel={() => setConfirmState(null)}
          onConfirm={executeConfirm}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={`${clients.length} ${clients.length === 1 ? "cliente" : "clienti"}`}
        title="Le tue clienti"
        description="Schede, storico trattamenti e contatti."
      />
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            aria-label="Cerca cliente per nome, telefono o Instagram"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cerca cliente per nome, telefono o IG..."
            className="w-full pl-9 pr-3 py-2.5 rounded-input bg-card border border-field text-sm min-h-[46px]"
          />
        </div>
        <Button variant="primary" onClick={() => setShowNew(!showNew)} className="text-xs">
          <UserPlus className="w-4 h-4" />
          Nuova
        </Button>
      </div>

      {feedback?.type === "error" && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-danger/30 bg-danger-bg px-4 py-3 text-xs text-danger"
        >
          <span>{feedback.text}</span>
          <Button
            variant="danger"
            onClick={() => {
              setFeedback(null);
              loadClients(search);
            }}
            className="px-3 py-1.5 text-xs"
          >
            Riprova
          </Button>
        </div>
      )}

      {showNew && (
        <Card className="border-nude">
          <form noValidate onSubmit={handleCreateClient} className="space-y-3">
            <h3 className="text-sm font-bold text-ink">Nuova Cliente</h3>
            {createError && (
              <p role="alert" className="text-xs font-medium text-danger bg-danger-bg border border-danger/30 px-3 py-2 rounded-card">
                {createError}
              </p>
            )}
            <div className="grid sm:grid-cols-3 gap-2.5 items-start">
              <TextField
                label="Nome e cognome *"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Es. Giulia Rossi"
              />
              <div className="grid gap-1.5">
                <label htmlFor={newPhoneId} className="font-medium">
                  WhatsApp (opzionale)
                </label>
                <PhoneInput
                  id={newPhoneId}
                  value={newPhone}
                  onChange={setNewPhone}
                  placeholder="333 1234567"
                />
              </div>
              <TextField
                label="Instagram (opzionale)"
                value={newIg}
                onChange={(e) => setNewIg(e.target.value)}
                placeholder="@instagram"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" variant="primary" disabled={creating} className="text-xs">
                {creating ? "Salvataggio..." : "Salva cliente"}
              </Button>
              <Button
                variant="neutral"
                onClick={() => {
                  setShowNew(false);
                  setCreateError(null);
                }}
                className="text-xs"
              >
                Annulla
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="space-y-2.5">
        {clients.map((c) => (
          <Card
            key={c.id}
            className="hover:border-nude transition flex items-center justify-between gap-3"
          >
            <button
              type="button"
              onClick={() => {
                setDetailTab("info");
                setSelectedId(c.id);
              }}
              className="min-h-11 flex-1 min-w-0 text-left"
            >
              <p className="font-bold text-sm text-ink">{c.full_name}</p>
              <p className="text-xs text-muted">
                {c.phone_e164 || "Senza telefono"}
                {c.ig_username ? ` · @${c.ig_username}` : ""}
                {(c.has_allergies || c.allergies) && (
                  <span className="text-danger font-medium"> · Allergie (vedi scheda)</span>
                )}
              </p>
              {c.recommended_refill_date && (
                <p className="inline-flex items-center gap-1 text-[11px] text-primary mt-1">
                  <CalendarClock className="w-3.5 h-3.5" />
                  Refill consigliato: {c.recommended_refill_date}
                </p>
              )}
            </button>
            <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
              {(c.booking_blocked ||
                ((studio.booking_rules.max_no_shows_before_block ?? 3) > 0 &&
                  c.no_show_count >= (studio.booking_rules.max_no_shows_before_block ?? 3))) && (
                <span className="px-2 py-0.5 rounded-full bg-danger text-white text-[11px] font-semibold">
                  Bloccata
                </span>
              )}
              {c.no_show_count > 0 && <Tag tone="danger">{c.no_show_count} buche</Tag>}
              <button
                type="button"
                aria-label={`Elimina ${c.full_name}`}
                disabled={deletingId === c.id}
                onClick={() => setConfirmState({ type: "delete", client: c })}
                className="grid min-h-11 min-w-11 place-items-center rounded-button text-muted transition hover:text-danger hover:bg-danger-bg disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </Card>
        ))}
        {clients.length === 0 && (
          <Card>
            <EmptyState
              icon={Users}
              title="Nessuna cliente trovata"
              description="Le clienti vengono create automaticamente anche quando prenotano dal tuo link pubblico."
              action={
                <Button variant="secondary" onClick={() => setShowNew(true)}>
                  <UserPlus className="w-4 h-4" />
                  Aggiungi cliente
                </Button>
              }
            />
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        loading={confirmLoading}
        tone="danger"
        title="Eliminare definitivamente la cliente?"
        message={`Eliminare definitivamente "${confirmState?.type === "delete" ? confirmState.client.full_name : ""}"? Verranno rimossi anche la scheda tecnica, gli appuntamenti e le foto private.`}
        confirmLabel="Elimina definitivamente"
        onCancel={() => setConfirmState(null)}
        onConfirm={executeConfirm}
      />
    </div>
  );
}
