import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import {
  Building2,
  Check,
  Copy,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  Users,
} from "lucide-react";
import { apiFetch } from "../lib/api";

type InviteStatus = "valid" | "disabled" | "exhausted" | "expired";

interface AdminInviteItem {
  code: string;
  note: string | null;
  max_uses: number;
  used_count: number;
  active: number;
  expires_at: string | null;
  created_at: string;
  status: InviteStatus;
}

interface AdminWaitlistLead {
  id: string;
  email: string;
  studio_name: string;
  category: string;
  instagram_handle: string | null;
  whatsapp_phone: string | null;
  notes: string | null;
  status: "pending" | "invited" | "archived";
  created_at: string;
}

interface AdminStudioItem {
  id: string;
  name: string;
  slug: string;
  category: string;
  plan_tier: string;
  monthly_wa_reminder_cap: number;
  invite_code_used: string | null;
  created_at: string;
  owner_email: string;
  wa_utility_sent: number;
  ai_turns_count: number;
}

function formatDateIt(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("it-IT", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

const INVITE_STATUS_BADGE: Record<InviteStatus, { label: string; className: string }> = {
  valid: { label: "Valido", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  exhausted: { label: "Esaurito", className: "bg-stone-100 text-stone-700 border-stone-200" },
  expired: { label: "Scaduto", className: "bg-amber-50 text-amber-800 border-amber-200" },
  disabled: { label: "Disattivato", className: "bg-red-50 text-red-700 border-red-200" },
};

const WAITLIST_STATUS_BADGE: Record<
  AdminWaitlistLead["status"],
  { label: string; className: string }
> = {
  pending: { label: "In attesa", className: "bg-amber-50 text-amber-800 border-amber-200" },
  invited: { label: "Invitato", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  archived: { label: "Archiviato", className: "bg-stone-100 text-stone-600 border-stone-200" },
};

export default function AdminPage() {
  const [checkingSession, setCheckingSession] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [configured, setConfigured] = useState(true);

  const [secretInput, setSecretInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<"invites" | "waitlist" | "studios">("invites");
  const [loadingData, setLoadingData] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [invites, setInvites] = useState<AdminInviteItem[]>([]);
  const [leads, setLeads] = useState<AdminWaitlistLead[]>([]);
  const [studios, setStudios] = useState<AdminStudioItem[]>([]);
  const [registrationMode, setRegistrationMode] = useState<"invite_only" | "open">("invite_only");
  const [hasMasterInviteCode, setHasMasterInviteCode] = useState(false);
  const [periodYm, setPeriodYm] = useState("");

  const [noteInput, setNoteInput] = useState("");
  const [maxUsesInput, setMaxUsesInput] = useState("1");
  const [expiresAtInput, setExpiresAtInput] = useState("");
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [latestGeneratedCode, setLatestGeneratedCode] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAllData = useCallback(async () => {
    setLoadingData(true);
    setActionError(null);
    try {
      const [invitesRes, waitlistRes, studiosRes] = await Promise.all([
        apiFetch<{ invites: AdminInviteItem[] }>("/api/admin/invites"),
        apiFetch<{ leads: AdminWaitlistLead[] }>("/api/admin/waitlist"),
        apiFetch<{
          studios: AdminStudioItem[];
          registrationMode: "invite_only" | "open";
          hasMasterInviteCode: boolean;
          periodYm: string;
        }>("/api/admin/studios"),
      ]);
      setInvites(invitesRes.invites);
      setLeads(waitlistRes.leads);
      setStudios(studiosRes.studios);
      setRegistrationMode(studiosRes.registrationMode);
      setHasMasterInviteCode(studiosRes.hasMasterInviteCode);
      setPeriodYm(studiosRes.periodYm);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Errore caricamento dati admin");
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/admin/session", {
      credentials: "include",
      headers: { "X-Requested-With": "AestheticBook" },
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          authenticated?: boolean;
          configured?: boolean;
        };
        setConfigured(data.configured !== false);
        setAuthenticated(Boolean(res.ok && data.authenticated));
      })
      .catch(() => setAuthenticated(false))
      .finally(() => setCheckingSession(false));
  }, []);

  useEffect(() => {
    if (authenticated) {
      loadAllData();
    }
  }, [authenticated, loadAllData]);

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setLoggingIn(true);
    try {
      await apiFetch<{ ok: boolean }>("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ secret: secretInput }),
      });
      setSecretInput("");
      setAuthenticated(true);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Accesso negato");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleAdminLogout() {
    await apiFetch("/api/admin/logout", { method: "POST" }).catch(() => {});
    setAuthenticated(false);
    setLatestGeneratedCode(null);
  }

  function inviteUrlFor(code: string): string {
    return `${window.location.origin}/?invite=${encodeURIComponent(code)}`;
  }

  async function copyInviteLink(code: string) {
    const url = inviteUrlFor(code);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(code);
      setTimeout(() => setCopiedKey((prev) => (prev === code ? null : prev)), 2000);
    } catch {
      setActionError(`Copia manuale link: ${url}`);
    }
  }

  async function handleCreateInvite(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setCreatingInvite(true);
    try {
      const parsedUses = Number(maxUsesInput) || 1;
      const res = await apiFetch<{ invite: AdminInviteItem }>("/api/admin/invites", {
        method: "POST",
        body: JSON.stringify({
          note: noteInput.trim() || undefined,
          maxUses: parsedUses,
          expiresAt: expiresAtInput || null,
        }),
      });
      setInvites((prev) => [res.invite, ...prev]);
      setLatestGeneratedCode(res.invite.code);
      setNoteInput("");
      setMaxUsesInput("1");
      setExpiresAtInput("");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Errore creazione codice invito");
    } finally {
      setCreatingInvite(false);
    }
  }

  async function handleToggleInvite(item: AdminInviteItem) {
    setActionError(null);
    setBusyId(item.code);
    try {
      const res = await apiFetch<{ invite: AdminInviteItem }>(
        `/api/admin/invites/${encodeURIComponent(item.code)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ active: item.active !== 1 }),
        }
      );
      setInvites((prev) => prev.map((x) => (x.code === item.code ? res.invite : x)));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Errore aggiornamento codice");
    } finally {
      setBusyId(null);
    }
  }

  async function handleApproveWaitlist(lead: AdminWaitlistLead) {
    setActionError(null);
    setBusyId(lead.id);
    try {
      const res = await apiFetch<{
        invite: AdminInviteItem;
        leadId: string;
        status: AdminWaitlistLead["status"];
      }>(`/api/admin/waitlist/${encodeURIComponent(lead.id)}/approve`, {
        method: "POST",
      });
      setInvites((prev) => [res.invite, ...prev]);
      setLeads((prev) =>
        prev.map((l) => (l.id === lead.id ? { ...l, status: "invited" } : l))
      );
      setLatestGeneratedCode(res.invite.code);
      await copyInviteLink(res.invite.code);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Errore approvazione richiesta");
    } finally {
      setBusyId(null);
    }
  }

  async function handleWaitlistStatus(
    lead: AdminWaitlistLead,
    status: AdminWaitlistLead["status"]
  ) {
    setActionError(null);
    setBusyId(lead.id);
    try {
      await apiFetch(`/api/admin/waitlist/${encodeURIComponent(lead.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? { ...l, status } : l)));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Errore aggiornamento stato lead");
    } finally {
      setBusyId(null);
    }
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 text-stone-500 text-sm">
        Verifica sessione amministratore...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-stone-100 via-stone-50 to-rose-50/40 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-sm border border-stone-200 p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-2xl bg-stone-900 text-white flex items-center justify-center shadow-sm">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-stone-900">
                Amministratore Piattaforma
              </h1>
              <p className="text-xs text-stone-500">Aesthetic-Book · Console separata</p>
            </div>
          </div>

          {!configured && (
            <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs px-3 py-2.5">
              Chiave <code>PLATFORM_ADMIN_SECRET</code> non configurata nel Worker. Impostala
              in <code>.dev.vars</code> o nei secret Cloudflare per abilitare l&apos;accesso.
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Chiave segreta amministratore
              </label>
              <input
                type="password"
                required
                value={secretInput}
                onChange={(e) => setSecretInput(e.target.value)}
                placeholder="Inserisci PLATFORM_ADMIN_SECRET"
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            {authError && (
              <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2.5">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn || !configured}
              className="w-full py-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold text-sm transition disabled:opacity-60"
            >
              {loggingIn ? "Verifica in corso..." : "Accedi alla console piattaforma"}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-stone-100 text-center">
            <Link to="/" className="text-xs text-stone-500 hover:text-rose-700 underline">
              Torna all&apos;app studi
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const pendingWaitlistCount = leads.filter((l) => l.status === "pending").length;
  const validInvitesCount = invites.filter((i) => i.status === "valid").length;

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-stone-200 px-4 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-stone-900 text-white flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-stone-900 text-sm sm:text-base truncate">
                Aesthetic-Book · Amministratore Piattaforma
              </h1>
              <p className="text-[11px] text-stone-500">
                Modalità registrazioni:{" "}
                <span className="font-semibold text-rose-700">
                  {registrationMode === "invite_only" ? "Solo su invito" : "Aperta"}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAllData}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 transition disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Aggiorna</span>
            </button>
            <button
              type="button"
              onClick={handleAdminLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Esci</span>
            </button>
          </div>
        </div>
      </header>

      <nav className="bg-white border-b border-stone-200 px-4">
        <div className="max-w-5xl mx-auto flex gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("invites")}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition ${
              activeTab === "invites"
                ? "border-rose-700 text-rose-800"
                : "border-transparent text-stone-500 hover:text-stone-800"
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Codici Invito</span>
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] text-stone-700">
              {validInvitesCount} validi
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("waitlist")}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition ${
              activeTab === "waitlist"
                ? "border-rose-700 text-rose-800"
                : "border-transparent text-stone-500 hover:text-stone-800"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Lista d&apos;Attesa</span>
            {pendingWaitlistCount > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                {pendingWaitlistCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("studios")}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition ${
              activeTab === "studios"
                ? "border-rose-700 text-rose-800"
                : "border-transparent text-stone-500 hover:text-stone-800"
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Studi &amp; Piattaforma</span>
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] text-stone-700">
              {studios.length}
            </span>
          </button>
        </div>
      </nav>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 space-y-5">
        {actionError && (
          <div className="rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-3">
            {actionError}
          </div>
        )}

        {latestGeneratedCode && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-emerald-900">
                Nuovo codice invito pronto:{" "}
                <span className="font-mono text-sm tracking-wider">{latestGeneratedCode}</span>
              </p>
              <p className="text-[11px] text-emerald-800 break-all font-mono">
                {inviteUrlFor(latestGeneratedCode)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyInviteLink(latestGeneratedCode)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shrink-0 transition"
            >
              {copiedKey === latestGeneratedCode ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Link copiato!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copia link invito</span>
                </>
              )}
            </button>
          </div>
        )}

        {activeTab === "invites" && (
          <div className="space-y-5">
            <section className="bg-white rounded-2xl border border-stone-200 p-5">
              <h2 className="text-sm font-bold text-stone-900 mb-1">
                Genera codice invito univoco
              </h2>
              <p className="text-xs text-stone-500 mb-4">
                Ogni codice viene generato casualmente (formato <code>AB-XXXX-XXXX</code>) e
                bloccato su D1 in modo che non possa mai ripetersi.
              </p>

              <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Nota / destinataria (opzionale)
                  </label>
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Es. Chiara Bologna DM IG"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Max usi
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={maxUsesInput}
                    onChange={(e) => setMaxUsesInput(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Scadenza (opzionale)
                  </label>
                  <input
                    type="date"
                    value={expiresAtInput}
                    onChange={(e) => setExpiresAtInput(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
                <div className="sm:col-span-4 flex justify-end">
                  <button
                    type="submit"
                    disabled={creatingInvite}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold transition disabled:opacity-60"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{creatingInvite ? "Generazione..." : "Genera codice random"}</span>
                  </button>
                </div>
              </form>
            </section>

            <section className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-stone-900">
                  Elenco codici invito ({invites.length})
                </h2>
              </div>

              {invites.length === 0 ? (
                <div className="p-8 text-center text-xs text-stone-500">
                  Nessun codice invito generato finora.
                </div>
              ) : (
                <div className="divide-y divide-stone-100">
                  {invites.map((item) => {
                    const badge = INVITE_STATUS_BADGE[item.status];
                    return (
                      <div
                        key={item.code}
                        className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold text-stone-900 tracking-wider">
                              {item.code}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                            <span className="text-xs text-stone-500">
                              Usi: <strong>{item.used_count}</strong> / {item.max_uses}
                            </span>
                          </div>
                          <div className="text-xs text-stone-500 flex flex-wrap gap-x-4 gap-y-1">
                            <span>Nota: {item.note || "—"}</span>
                            <span>Scadenza: {formatDateIt(item.expires_at)}</span>
                            <span>Creato: {formatDateIt(item.created_at)}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => copyInviteLink(item.code)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-800 transition"
                          >
                            {copiedKey === item.code ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                                <span>Copiato</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copia link</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={busyId === item.code}
                            onClick={() => handleToggleInvite(item)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition disabled:opacity-60 ${
                              item.active === 1
                                ? "border-red-200 text-red-700 hover:bg-red-50"
                                : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            }`}
                          >
                            {item.active === 1 ? "Disattiva" : "Riattiva"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === "waitlist" && (
          <section className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-100">
              <h2 className="text-sm font-bold text-stone-900">
                Richieste in Lista d&apos;Attesa ({leads.length})
              </h2>
            </div>

            {leads.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-500">
                Nessuna richiesta ricevuta finora.
              </div>
            ) : (
              <div className="divide-y divide-stone-100">
                {leads.map((lead) => {
                  const badge = WAITLIST_STATUS_BADGE[lead.status];
                  return (
                    <div
                      key={lead.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-stone-900">
                            {lead.studio_name}
                          </span>
                          <span className="text-[11px] uppercase px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                            {lead.category}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <div className="text-xs text-stone-600 flex flex-wrap gap-x-4 gap-y-1">
                          <span>{lead.email}</span>
                          {lead.instagram_handle && <span>IG: @{lead.instagram_handle}</span>}
                          {lead.whatsapp_phone && <span>WA: {lead.whatsapp_phone}</span>}
                          <span className="text-stone-400">
                            Richiesta: {formatDateIt(lead.created_at)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {lead.status !== "invited" && (
                          <button
                            type="button"
                            disabled={busyId === lead.id}
                            onClick={() => handleApproveWaitlist(lead)}
                            className="px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold transition disabled:opacity-60"
                          >
                            Approva e crea invito
                          </button>
                        )}
                        {lead.status !== "archived" ? (
                          <button
                            type="button"
                            disabled={busyId === lead.id}
                            onClick={() => handleWaitlistStatus(lead, "archived")}
                            className="px-3 py-1.5 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-700 text-xs font-medium transition disabled:opacity-60"
                          >
                            Archivia
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === lead.id}
                            onClick={() => handleWaitlistStatus(lead, "pending")}
                            className="px-3 py-1.5 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-700 text-xs font-medium transition disabled:opacity-60"
                          >
                            Ripristina
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === "studios" && (
          <div className="space-y-4">
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white rounded-2xl border border-stone-200 p-4">
                <p className="text-xs text-stone-500">Modalità registrazione</p>
                <p className="text-sm font-bold text-stone-900 mt-1">
                  {registrationMode === "invite_only" ? "Invite-Only (Bloccata)" : "Aperta (Open)"}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-stone-200 p-4">
                <p className="text-xs text-stone-500">Codice master env</p>
                <p className="text-sm font-bold text-stone-900 mt-1">
                  {hasMasterInviteCode ? "BETA_INVITE_CODE attivo" : "Non impostato"}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-stone-200 p-4">
                <p className="text-xs text-stone-500">Periodo utilizzo corrente</p>
                <p className="text-sm font-bold text-stone-900 mt-1">{periodYm || "—"}</p>
              </div>
            </section>

            <section className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-100">
                <h2 className="text-sm font-bold text-stone-900">
                  Studi registrati ({studios.length})
                </h2>
              </div>

              {studios.length === 0 ? (
                <div className="p-8 text-center text-xs text-stone-500">
                  Nessuno studio registrato.
                </div>
              ) : (
                <div className="divide-y divide-stone-100">
                  {studios.map((s) => (
                    <div
                      key={s.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-stone-900">{s.name}</span>
                          <span className="text-[11px] uppercase px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                            {s.category}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200">
                            {s.plan_tier}
                          </span>
                        </div>
                        <div className="text-xs text-stone-600 flex flex-wrap gap-x-4 gap-y-1">
                          <span>Titolare: {s.owner_email}</span>
                          <span>Slug: /b/{s.slug}</span>
                          <span>Invito: {s.invite_code_used || "—"}</span>
                          <span className="text-stone-400">
                            Creato: {formatDateIt(s.created_at)}
                          </span>
                        </div>
                      </div>

                      <div className="text-xs text-stone-600 flex flex-wrap gap-3 shrink-0">
                        <span>
                          WA mese: <strong>{s.wa_utility_sent}</strong> /{" "}
                          {s.monthly_wa_reminder_cap}
                        </span>
                        <span>
                          Turni AI: <strong>{s.ai_turns_count}</strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
