import React, { useEffect, useState } from "react";
import {
  Search,
  UserPlus,
  AlertTriangle,
  Camera,
  Trash2,
  ArrowLeft,
  CalendarClock,
  Download,
  ShieldCheck,
} from "lucide-react";
import { apiFetch, compressImageToDataUrl, formatDateTimeIt } from "../lib/api";
import type {
  AppointmentRecord,
  ClientPhoto,
  ClientRecord,
  ConsentRecord,
  Studio,
  TechnicalProfile,
} from "../../shared/types";
import { PageHeader, PhoneInput } from "../components/ui";

interface Props {
  studio: Studio;
}

export default function ClientsPage({ studio }: Props) {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  async function loadClients(q = search) {
    const res = await apiFetch<{ clients: ClientRecord[] }>(
      `/api/clients${q ? `?q=${encodeURIComponent(q)}` : ""}`
    );
    setClients(res.clients);
  }

  async function loadDetail(id: string) {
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
  }

  useEffect(() => {
    loadClients();
  }, []);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId]);

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    try {
      await apiFetch("/api/clients", {
        method: "POST",
        body: JSON.stringify({ full_name: newName, phone_e164: newPhone, ig_username: newIg }),
      });
      setNewName("");
      setNewPhone("");
      setNewIg("");
      setShowNew(false);
      await loadClients();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Errore creazione cliente");
    }
  }

  async function handleSaveDetail(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    if (!editFullName.trim()) {
      setFeedback({ type: "error", text: "Il nome della cliente è obbligatorio." });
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
    await apiFetch(`/api/clients/${detail.client.id}/photos/${photoId}`, { method: "DELETE" });
    await loadDetail(detail.client.id);
  }

  async function handleResetNoShows(client: ClientRecord) {
    setFeedback(null);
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
  }

  async function handleToggleBlock(client: ClientRecord, blocked: boolean) {
    if (blocked) {
      const ok = window.confirm(
        `Bloccare "${client.full_name}"? Non potrà più prenotare online o tramite Nina e verrà invitata a chiamare lo studio.`
      );
      if (!ok) return;
    }
    setFeedback(null);
    await apiFetch(`/api/clients/${client.id}`, {
      method: "PUT",
      body: JSON.stringify(
        blocked ? { booking_blocked: true } : { booking_blocked: false, no_show_count: 0 }
      ),
    });
    setFeedback({
      type: "success",
      text: blocked
        ? "Cliente bloccata: non potrà prenotare online né con Nina."
        : "Prenotazioni riabilitate per la cliente.",
    });
    await loadDetail(client.id);
    await loadClients();
  }

  async function handleDeleteClient(client: ClientRecord) {
    const confirmed = window.confirm(
      `Eliminare definitivamente "${client.full_name}"? Verranno rimossi anche la scheda tecnica, gli appuntamenti e le foto private (le voci già registrate in Entrate restano intatte).`
    );
    if (!confirmed) return;
    setDeletingId(client.id);
    try {
      await apiFetch(`/api/clients/${client.id}`, { method: "DELETE" });
      if (selectedId === client.id) {
        setSelectedId(null);
        setDetail(null);
      }
      await loadClients();
    } finally {
      setDeletingId(null);
    }
  }

  if (selectedId && detail) {
    const { client, history, photos } = detail;
    return (
      <div className="space-y-4">
        <button
          onClick={() => {
            setSelectedId(null);
            setDetail(null);
            setFeedback(null);
          }}
          className="min-h-11 min-w-11 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
        >
          <ArrowLeft className="w-4 h-4" />
          Torna alle clienti
        </button>

        <div className="bg-card rounded-card border border-line p-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-ink break-words">{client.full_name}</h2>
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
                    <span className="px-2.5 py-1 rounded-full bg-danger-bg text-danger text-xs font-semibold">
                      {client.no_show_count} buche storiche
                    </span>
                  )}
                  {isBlocked && (
                    <span className="px-2.5 py-1 rounded-full bg-danger text-white text-xs font-semibold">
                      Prenotazione bloccata
                    </span>
                  )}
                  {isBlocked ? (
                    <button
                      type="button"
                      onClick={() => handleToggleBlock(client, false)}
                      className="min-h-11 px-2.5 py-1.5 rounded-button border border-success/30 bg-success-bg text-success hover:brightness-95 transition text-xs font-semibold"
                    >
                      Sblocca prenotazioni
                    </button>
                  ) : (
                    <>
                      {client.no_show_count > 0 && (
                        <button
                          type="button"
                          onClick={() => handleResetNoShows(client)}
                          className="min-h-11 px-2.5 py-1.5 rounded-button border border-line bg-canvas text-ink hover:bg-neutral-bg text-xs font-semibold"
                        >
                          Azzera buche
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleBlock(client, true)}
                        className="min-h-11 px-2.5 py-1.5 rounded-button border border-warning/30 bg-warning-bg text-warning hover:brightness-95 transition text-xs font-semibold"
                      >
                        Blocca prenotazioni
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={deletingId === client.id}
                    onClick={() => handleDeleteClient(client)}
                    className="min-h-11 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-button border border-danger/30 text-danger hover:bg-danger-bg text-xs font-semibold disabled:opacity-50"
                    title="Elimina cliente"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {deletingId === client.id ? "Elimino..." : "Elimina"}
                  </button>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Anagrafica & Scheda Tecnica Modulare */}
        <form
          onSubmit={handleSaveDetail}
          className="bg-card rounded-card border border-line p-5 space-y-4"
        >
          <div className="space-y-3 pb-3 border-b border-line">
            <h3 className="text-sm font-bold text-ink">Anagrafica & Contatti</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted mb-1">Nome e cognome *</label>
                <input
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">Instagram (@username)</label>
                <input
                  value={editIg}
                  onChange={(e) => setEditIg(e.target.value)}
                  placeholder="es. giulia.rossi"
                  className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-muted mb-1">
                  Telefono / WhatsApp (univoco per studio)
                </label>
                <PhoneInput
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
              <div>
                <label className="block text-xs text-muted mb-1">Curvatura</label>
                <input
                  value={tech.curl || ""}
                  onChange={(e) => setTech({ ...tech, curl: e.target.value })}
                  placeholder="Es. C / CC / D / L"
                  className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">Lunghezze</label>
                <input
                  value={tech.lengths || ""}
                  onChange={(e) => setTech({ ...tech, lengths: e.target.value })}
                  placeholder="Es. 8-10-12-11mm"
                  className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">Spessore</label>
                <input
                  value={tech.thickness || ""}
                  onChange={(e) => setTech({ ...tech, thickness: e.target.value })}
                  placeholder="Es. 0.07 / 0.10"
                  className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">Colla usata</label>
                <input
                  value={tech.glue || ""}
                  onChange={(e) => setTech({ ...tech, glue: e.target.value })}
                  placeholder="Marca / lotto"
                  className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-muted mb-1">Effetto / Mappatura</label>
                <input
                  value={tech.eye_map || ""}
                  onChange={(e) => setTech({ ...tech, eye_map: e.target.value })}
                  placeholder="Es. Cat Eye morbido, occhio sensibile ai fumi"
                  className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted mb-1">Forma / Tipo pelle</label>
                <input
                  value={tech.nail_shape || tech.skin_type || ""}
                  onChange={(e) => setTech({ ...tech, nail_shape: e.target.value })}
                  placeholder="Es. Mandorla / Pelle sensibile"
                  className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">Prodotto / Gel</label>
                <input
                  value={tech.gel_brand || ""}
                  onChange={(e) => setTech({ ...tech, gel_brand: e.target.value })}
                  placeholder="Marca e tonalità"
                  className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-danger mb-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              Allergie / Sensibilità (Art. 9 GDPR)
            </label>
            <input
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="Es. Rossore con fumi colla, allergia lattice..."
              className="w-full rounded-input border border-danger/30 bg-danger-bg px-3 py-2 text-sm min-h-[46px]"
            />
          </div>

          <div>
            <label className="block text-xs text-muted mb-1">Note generali</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-line">
            <label className="flex items-center gap-2 text-xs text-ink">
              <input
                type="checkbox"
                checked={healthConsent}
                onChange={(e) => setHealthConsent(e.target.checked)}
                className="rounded text-primary"
              />
              Consenso GDPR Art. 9 per dati allergie/sensibilità
            </label>
            <label className="flex items-center gap-2 text-xs text-ink">
              <input
                type="checkbox"
                checked={photoConsent}
                onChange={(e) => setPhotoConsent(e.target.checked)}
                className="rounded text-primary"
              />
              Consenso GDPR per archivio foto prima/dopo
            </label>
            <label className="flex items-center gap-2 text-xs text-ink">
              <input
                type="checkbox"
                checked={waOptOut}
                onChange={(e) => setWaOptOut(e.target.checked)}
                className="rounded text-primary"
              />
              Disattiva promemoria WhatsApp 24h (opt-out cliente)
            </label>
            <label className="flex items-center gap-2 text-xs text-ink">
              <input
                type="checkbox"
                checked={processingRestricted}
                onChange={(e) => setProcessingRestricted(e.target.checked)}
                className="rounded text-primary"
              />
              Limita trattamento (Art. 18 GDPR — sospende AI e promemoria)
            </label>
          </div>

          {feedback && (
            <p
              className={`text-xs font-medium px-3 py-2 rounded-card ${
                feedback.type === "error"
                  ? "text-danger bg-danger-bg border border-danger/30"
                  : "text-success bg-success-bg"
              }`}
            >
              {feedback.text}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="min-h-11 min-w-11 w-full py-2.5 rounded-button bg-primary text-white text-sm font-semibold hover:bg-primary-strong"
          >
            {saving ? "Salvataggio..." : "Salva scheda cliente"}
          </button>
        </form>

        {/* Foto Prima/Dopo */}
        <div className="bg-card rounded-card border border-line p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-ink">Foto Prima / Dopo (Private)</h3>
            <label
              className={`min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-button text-xs font-semibold cursor-pointer transition ${
                photoConsent
                  ? "bg-blush text-primary border border-nude hover:bg-nude/60"
                  : "bg-neutral-bg text-muted cursor-not-allowed"
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              {uploading ? "Caricamento..." : "Aggiungi foto"}
              <input
                type="file"
                accept="image/*"
                disabled={!photoConsent || uploading}
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </label>
          </div>
          {!photoConsent && (
            <p className="text-xs text-muted">
              Attiva e salva il consenso GDPR foto sopra per caricare immagini.
            </p>
          )}
          {photos.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {photos.map((p) => (
                <div key={p.id} className="relative rounded-card overflow-hidden border border-line">
                  <img src={p.url} alt={p.label} className="w-full h-32 object-cover" />
                  <button
                    onClick={() => handleDeletePhoto(p.id)}
                    className="grid min-h-11 min-w-11 place-items-center absolute top-1.5 right-1.5 rounded-full bg-black/60 text-white transition hover:bg-black/75"
                    title="Elimina foto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Storico trattamenti */}
        <div className="bg-card rounded-card border border-line p-5 space-y-2">
          <h3 className="text-sm font-bold text-ink">Storico trattamenti</h3>
          {history.length === 0 ? (
            <p className="text-xs text-muted">Nessun appuntamento registrato.</p>
          ) : (
            history.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between py-2 border-b last:border-0 border-line text-xs"
              >
                <div>
                  <p className="font-semibold text-ink">{h.service_name || "Trattamento"}</p>
                  <p className="text-muted">{formatDateTimeIt(h.starts_at)}</p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-neutral-bg text-ink font-medium">
                  {h.status}
                </span>
              </div>
            ))
          )}
        </div>

        {/* Diritti GDPR & Registro Consensi */}
        <div className="bg-card rounded-card border border-line p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-bold text-ink">Diritti GDPR & Registro Consensi</h3>
          </div>
          <div className="grid sm:grid-cols-2 gap-2 text-[11px] text-muted">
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
            <button
              type="button"
              onClick={handleExportClient}
              className="min-h-11 inline-flex items-center gap-1.5 px-3 py-2 rounded-button bg-neutral-bg hover:bg-line text-ink text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5 text-primary" />
              Esporta dati (JSON)
            </button>
            <button
              type="button"
              disabled={deletingId === client.id}
              onClick={() => handleDeleteClient(client)}
              className="min-h-11 inline-flex items-center gap-1.5 px-3 py-2 rounded-button border border-danger/30 bg-danger-bg text-danger hover:brightness-95 transition text-xs font-semibold disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deletingId === client.id ? "Eliminazione..." : "Elimina cliente e foto (Art. 17)"}
            </button>
          </div>

          {consents.length > 0 && (
            <div className="pt-2 border-t border-line space-y-1">
              <p className="text-[11px] font-semibold text-muted">
                Ultimi eventi consenso registrati:
              </p>
              {consents.slice(0, 6).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between text-[11px] text-muted"
                >
                  <span>
                    <code>{c.purpose}</code> · {c.granted ? "Concesso" : "Revocato/Negato"} (v
                    {c.policy_version})
                  </span>
                  <span>{formatDateTimeIt(c.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader eyebrow={`${studio.name} · Pilota`} title="Le tue clienti" description="Schede, storico trattamenti e contatti." />
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              loadClients(e.target.value);
            }}
            placeholder="Cerca cliente per nome, telefono o IG..."
            className="w-full pl-9 pr-3 py-2.5 rounded-input bg-card border border-field text-sm min-h-[46px]"
          />
        </div>
        <button
          onClick={() => setShowNew(!showNew)}
          className="min-h-11 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-button bg-primary text-white text-xs font-semibold"
        >
          <UserPlus className="w-4 h-4" />
          Nuova
        </button>
      </div>

      {showNew && (
        <form
          onSubmit={handleCreateClient}
          className="bg-card rounded-card border border-nude p-4 space-y-3"
        >
          <h3 className="text-sm font-bold text-ink">Nuova Cliente</h3>
          {createError && (
            <p className="text-xs font-medium text-danger bg-danger-bg border border-danger/30 px-3 py-2 rounded-card">
              {createError}
            </p>
          )}
          <div className="grid sm:grid-cols-3 gap-2.5 items-start">
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nome e cognome *"
              className="rounded-input border border-field px-3 py-2 text-sm min-h-[46px]"
            />
            <PhoneInput
              value={newPhone}
              onChange={setNewPhone}
              placeholder="WhatsApp (333...)"
            />
            <input
              value={newIg}
              onChange={(e) => setNewIg(e.target.value)}
              placeholder="@instagram"
              className="rounded-input border border-field px-3 py-2 text-sm min-h-[46px]"
            />
          </div>
          <button
            type="submit"
            className="min-h-11 px-4 py-2 rounded-button bg-primary text-white text-xs font-semibold"
          >
            Salva cliente
          </button>
        </form>
      )}

      <div className="space-y-2.5">
        {clients.map((c) => (
          <div
            key={c.id}
            className="w-full bg-card rounded-card border border-line p-4 hover:border-nude transition flex items-center justify-between gap-3"
          >
            <button
              type="button"
              onClick={() => setSelectedId(c.id)}
              className="min-h-11 flex-1 min-w-0 text-left"
            >
              <p className="font-bold text-sm text-ink">{c.full_name}</p>
              <p className="text-xs text-muted">
                {c.phone_e164 || "Senza telefono"}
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
              {c.no_show_count > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-danger-bg text-danger text-[11px] font-semibold">
                  {c.no_show_count} buche
                </span>
              )}
              <button
                type="button"
                disabled={deletingId === c.id}
                onClick={() => handleDeleteClient(c)}
                className="grid min-h-11 min-w-11 place-items-center rounded-button text-muted transition hover:text-danger hover:bg-danger-bg disabled:opacity-50"
                title={`Elimina ${c.full_name}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
        {clients.length === 0 && (
          <div className="bg-card rounded-card border border-dashed border-field p-8 text-center text-xs text-muted">
            Nessuna cliente trovata. Le clienti vengono create automaticamente anche quando prenotano dal link pubblico.
          </div>
        )}
      </div>
    </div>
  );
}
