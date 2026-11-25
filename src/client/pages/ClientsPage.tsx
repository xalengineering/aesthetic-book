import React, { useEffect, useState } from "react";
import {
  Search,
  UserPlus,
  AlertTriangle,
  Camera,
  Trash2,
  ArrowLeft,
  CalendarClock,
} from "lucide-react";
import { apiFetch, compressImageToDataUrl, formatDateTimeIt } from "../lib/api";
import type {
  AppointmentRecord,
  ClientPhoto,
  ClientRecord,
  Studio,
  TechnicalProfile,
} from "../../shared/types";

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

  // Edit technical profile
  const [tech, setTech] = useState<TechnicalProfile>({});
  const [allergies, setAllergies] = useState("");
  const [notes, setNotes] = useState("");
  const [healthConsent, setHealthConsent] = useState(false);
  const [photoConsent, setPhotoConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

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
    }>(`/api/clients/${id}`);
    setDetail(res);
    setTech(res.client.technical_profile || {});
    setAllergies(res.client.allergies || "");
    setNotes(res.client.notes || "");
    setHealthConsent(Boolean(res.client.gdpr_health_consent_at));
    setPhotoConsent(Boolean(res.client.photo_consent_at));
  }

  useEffect(() => {
    loadClients();
  }, []);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId]);

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch("/api/clients", {
      method: "POST",
      body: JSON.stringify({ full_name: newName, phone_e164: newPhone, ig_username: newIg }),
    });
    setNewName("");
    setNewPhone("");
    setNewIg("");
    setShowNew(false);
    await loadClients();
  }

  async function handleSaveDetail(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/clients/${detail.client.id}`, {
        method: "PUT",
        body: JSON.stringify({
          allergies,
          notes,
          technical_profile: tech,
          gdpr_health_consent: healthConsent,
          photo_consent: photoConsent,
        }),
      });
      setFeedback("Scheda tecnica salvata!");
      await loadDetail(detail.client.id);
      await loadClients();
    } finally {
      setSaving(false);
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
      setFeedback(err instanceof Error ? err.message : "Errore upload foto");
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
          className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-stone-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Torna alle clienti
        </button>

        <div className="bg-white rounded-2xl border border-stone-200 p-5">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-lg font-bold text-stone-900">{client.full_name}</h2>
              <p className="text-xs text-stone-500">
                {client.phone_e164 || "Nessun numero"}
                {client.ig_username ? ` · @${client.ig_username}` : ""}
              </p>
            </div>
            {client.no_show_count > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-800 text-xs font-semibold">
                {client.no_show_count} buche storiche
              </span>
            )}
          </div>
        </div>

        {/* Scheda Tecnica Modulare */}
        <form
          onSubmit={handleSaveDetail}
          className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4"
        >
          <h3 className="text-sm font-bold text-stone-900">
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
                <label className="block text-xs text-stone-500 mb-1">Curvatura</label>
                <input
                  value={tech.curl || ""}
                  onChange={(e) => setTech({ ...tech, curl: e.target.value })}
                  placeholder="Es. C / CC / D / L"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-500 mb-1">Lunghezze</label>
                <input
                  value={tech.lengths || ""}
                  onChange={(e) => setTech({ ...tech, lengths: e.target.value })}
                  placeholder="Es. 8-10-12-11mm"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-500 mb-1">Spessore</label>
                <input
                  value={tech.thickness || ""}
                  onChange={(e) => setTech({ ...tech, thickness: e.target.value })}
                  placeholder="Es. 0.07 / 0.10"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-500 mb-1">Colla usata</label>
                <input
                  value={tech.glue || ""}
                  onChange={(e) => setTech({ ...tech, glue: e.target.value })}
                  placeholder="Marca / lotto"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-stone-500 mb-1">Effetto / Mappatura</label>
                <input
                  value={tech.eye_map || ""}
                  onChange={(e) => setTech({ ...tech, eye_map: e.target.value })}
                  placeholder="Es. Cat Eye morbido, occhio sensibile ai fumi"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-stone-500 mb-1">Forma / Tipo pelle</label>
                <input
                  value={tech.nail_shape || tech.skin_type || ""}
                  onChange={(e) => setTech({ ...tech, nail_shape: e.target.value })}
                  placeholder="Es. Mandorla / Pelle sensibile"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-500 mb-1">Prodotto / Gel</label>
                <input
                  value={tech.gel_brand || ""}
                  onChange={(e) => setTech({ ...tech, gel_brand: e.target.value })}
                  placeholder="Marca e tonalità"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-red-700 mb-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              Allergie / Sensibilità (Art. 9 GDPR)
            </label>
            <input
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="Es. Rossore con fumi colla, allergia lattice..."
              className="w-full rounded-xl border border-red-200 bg-red-50/40 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs text-stone-500 mb-1">Note generali</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-stone-100">
            <label className="flex items-center gap-2 text-xs text-stone-700">
              <input
                type="checkbox"
                checked={healthConsent}
                onChange={(e) => setHealthConsent(e.target.checked)}
                className="rounded text-rose-700"
              />
              Consenso GDPR registrato per dati allergie/sensibilità
            </label>
            <label className="flex items-center gap-2 text-xs text-stone-700">
              <input
                type="checkbox"
                checked={photoConsent}
                onChange={(e) => setPhotoConsent(e.target.checked)}
                className="rounded text-rose-700"
              />
              Consenso GDPR registrato per archivio foto prima/dopo
            </label>
          </div>

          {feedback && (
            <p className="text-xs font-medium text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl">
              {feedback}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-rose-700 text-white text-sm font-semibold hover:bg-rose-800"
          >
            {saving ? "Salvataggio..." : "Salva scheda cliente"}
          </button>
        </form>

        {/* Foto Prima/Dopo */}
        <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-stone-900">Foto Prima / Dopo (Private)</h3>
            <label
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                photoConsent
                  ? "bg-rose-50 text-rose-800 border border-rose-200"
                  : "bg-stone-100 text-stone-400 cursor-not-allowed"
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
            <p className="text-xs text-stone-400">
              Attiva e salva il consenso GDPR foto sopra per caricare immagini.
            </p>
          )}
          {photos.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {photos.map((p) => (
                <div key={p.id} className="relative rounded-xl overflow-hidden border border-stone-200">
                  <img src={p.url} alt={p.label} className="w-full h-32 object-cover" />
                  <button
                    onClick={() => handleDeletePhoto(p.id)}
                    className="absolute top-1.5 right-1.5 p-1.5 rounded-full bg-black/60 text-white"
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
        <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-2">
          <h3 className="text-sm font-bold text-stone-900">Storico trattamenti</h3>
          {history.length === 0 ? (
            <p className="text-xs text-stone-400">Nessun appuntamento registrato.</p>
          ) : (
            history.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between py-2 border-b last:border-0 border-stone-100 text-xs"
              >
                <div>
                  <p className="font-semibold text-stone-800">{h.service_name || "Trattamento"}</p>
                  <p className="text-stone-500">{formatDateTimeIt(h.starts_at)}</p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 font-medium">
                  {h.status}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              loadClients(e.target.value);
            }}
            placeholder="Cerca cliente per nome, telefono o IG..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-stone-200 text-sm"
          />
        </div>
        <button
          onClick={() => setShowNew(!showNew)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-700 text-white text-xs font-semibold"
        >
          <UserPlus className="w-4 h-4" />
          Nuova
        </button>
      </div>

      {showNew && (
        <form
          onSubmit={handleCreateClient}
          className="bg-white rounded-2xl border border-rose-200 p-4 space-y-3"
        >
          <h3 className="text-sm font-bold text-stone-900">Nuova Cliente</h3>
          <div className="grid sm:grid-cols-3 gap-2.5">
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nome e cognome *"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
            <input
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="WhatsApp (333...)"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
            <input
              value={newIg}
              onChange={(e) => setNewIg(e.target.value)}
              placeholder="@instagram"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-semibold"
          >
            Salva cliente
          </button>
        </form>
      )}

      <div className="space-y-2.5">
        {clients.map((c) => (
          <button
            key={c.id}
            onClick={() => setSelectedId(c.id)}
            className="w-full text-left bg-white rounded-2xl border border-stone-200 p-4 hover:border-rose-300 transition flex items-center justify-between gap-3"
          >
            <div>
              <p className="font-bold text-sm text-stone-900">{c.full_name}</p>
              <p className="text-xs text-stone-500">
                {c.phone_e164 || "Senza telefono"}
                {c.allergies && (
                  <span className="text-red-600 font-medium"> · ⚠️ {c.allergies}</span>
                )}
              </p>
              {c.recommended_refill_date && (
                <p className="inline-flex items-center gap-1 text-[11px] text-rose-700 mt-1">
                  <CalendarClock className="w-3.5 h-3.5" />
                  Refill consigliato: {c.recommended_refill_date}
                </p>
              )}
            </div>
            {c.no_show_count > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-semibold">
                {c.no_show_count} buche
              </span>
            )}
          </button>
        ))}
        {clients.length === 0 && (
          <div className="bg-white rounded-2xl border border-dashed border-stone-300 p-8 text-center text-xs text-stone-500">
            Nessuna cliente trovata. Le clienti vengono create automaticamente anche quando prenotano dal link pubblico.
          </div>
        )}
      </div>
    </div>
  );
}
