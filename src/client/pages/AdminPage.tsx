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
  valid: { label: "Valido", className: "bg-success-bg text-success border-success/30" },
  exhausted: { label: "Esaurito", className: "bg-neutral-bg text-ink border-line" },
  expired: { label: "Scaduto", className: "bg-warning-bg text-warning border-warning/30" },
  disabled: { label: "Disattivato", className: "bg-danger-bg text-danger border-danger/30" },
};

const WAITLIST_STATUS_BADGE: Record<
  AdminWaitlistLead["status"],
  { label: string; className: string }
> = {
  pending: { label: "In attesa", className: "bg-warning-bg text-warning border-warning/30" },
  invited: { label: "Invitato", className: "bg-success-bg text-success border-success/30" },
  archived: { label: "Archiviato", className: "bg-neutral-bg text-muted border-line" },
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
    return `${window.location.origin}/login?invite=${encodeURIComponent(code)}`;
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
      <div className="min-h-screen flex items-center justify-center bg-canvas text-muted text-sm">
        Verifica sessione amministratore...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-canvas via-canvas to-blush flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-card rounded-[20px] shadow-sm border border-line p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-card bg-primary-strong text-white flex items-center justify-center shadow-sm">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-ink">
                Amministratore Piattaforma
              </h1>
              <p className="text-xs text-muted">Aesthetic-Book · Console separata</p>
            </div>
          </div>

          {!configured && (
            <div className="mb-4 rounded-card bg-warning-bg border border-warning/30 text-warning text-xs px-3 py-2.5">
              Chiave <code>PLATFORM_ADMIN_SECRET</code> non configurata nel Worker. Impostala
              in <code>.dev.vars</code> o nei secret Cloudflare per abilitare l&apos;accesso.
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                Chiave segreta amministratore
              </label>
              <input
                type="password"
                required
                value={secretInput}
                onChange={(e) => setSecretInput(e.target.value)}
                placeholder="Inserisci PLATFORM_ADMIN_SECRET"
                className="w-full min-h-[46px] rounded-input border border-field px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            {authError && (
              <div className="rounded-card bg-danger-bg border border-danger/30 text-danger text-xs px-3 py-2.5">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn || !configured}
              className="min-h-11 min-w-11 w-full py-3 rounded-button bg-primary hover:bg-primary-strong text-white font-semibold text-sm transition disabled:opacity-60"
            >
              {loggingIn ? "Verifica in corso..." : "Accedi alla console piattaforma"}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-line text-center">
            <Link to="/" className="text-xs text-muted hover:text-primary underline">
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
    <div className="min-h-screen bg-canvas flex flex-col">
      <header className="sticky top-0 z-20 bg-card/95 backdrop-blur border-b border-line px-4 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-card bg-primary-strong text-white flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display font-semibold text-ink text-sm sm:text-base truncate">
                Aesthetic-Book · Amministratore Piattaforma
              </h1>
              <p className="text-[11px] text-muted">
                Modalità registrazioni:{" "}
                <span className="font-semibold text-primary">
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
              className="min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-button text-xs font-medium bg-neutral-bg hover:bg-line text-ink transition disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Aggiorna</span>
            </button>
            <button
              type="button"
              onClick={handleAdminLogout}
              className="min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-button text-xs font-medium bg-card border border-line hover:bg-neutral-bg text-ink transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Esci</span>
            </button>
          </div>
        </div>
      </header>

      <nav className="bg-card border-b border-line px-4">
        <div className="max-w-5xl mx-auto flex gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("invites")}
            className={`min-h-11 flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition ${
              activeTab === "invites"
                ? "border-primary text-primary"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Codici Invito</span>
            <span className="rounded-full bg-neutral-bg px-2 py-0.5 text-[11px] text-ink">
              {validInvitesCount} validi
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("waitlist")}
            className={`min-h-11 flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition ${
              activeTab === "waitlist"
                ? "border-primary text-primary"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Lista d&apos;Attesa</span>
            {pendingWaitlistCount > 0 && (
              <span className="rounded-full bg-warning-bg px-2 py-0.5 text-[11px] font-semibold text-warning">
                {pendingWaitlistCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("studios")}
            className={`min-h-11 flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition ${
              activeTab === "studios"
                ? "border-primary text-primary"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Studi &amp; Piattaforma</span>
            <span className="rounded-full bg-neutral-bg px-2 py-0.5 text-[11px] text-ink">
              {studios.length}
            </span>
          </button>
        </div>
      </nav>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 space-y-5">
        {actionError && (
          <div className="rounded-card bg-danger-bg border border-danger/30 text-danger text-xs px-4 py-3">
            {actionError}
          </div>
        )}

        {latestGeneratedCode && (
          <div className="rounded-card bg-success-bg border border-success/30 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-success">
                Nuovo codice invito pronto:{" "}
                <span className="font-mono text-sm tracking-wider">{latestGeneratedCode}</span>
              </p>
              <p className="text-[11px] text-success break-all font-mono">
                {inviteUrlFor(latestGeneratedCode)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyInviteLink(latestGeneratedCode)}
              className="min-h-11 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-button bg-success hover:opacity-90 text-white text-xs font-semibold shrink-0 transition"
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
            <section className="bg-card rounded-card border border-line p-5">
              <h2 className="text-sm font-bold text-ink mb-1">
                Genera codice invito univoco
              </h2>
              <p className="text-xs text-muted mb-4">
                Ogni codice viene generato casualmente (formato <code>AB-XXXX-XXXX</code>) e
                bloccato su D1 in modo che non possa mai ripetersi.
              </p>

              <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-muted mb-1">
                    Nota / destinataria (opzionale)
                  </label>
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Es. Chiara Bologna DM IG"
                    className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    Max usi
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={maxUsesInput}
                    onChange={(e) => setMaxUsesInput(e.target.value)}
                    className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    Scadenza (opzionale)
                  </label>
                  <input
                    type="date"
                    value={expiresAtInput}
                    onChange={(e) => setExpiresAtInput(e.target.value)}
                    className="w-full min-h-[46px] rounded-input border border-field px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="sm:col-span-4 flex justify-end">
                  <button
                    type="submit"
                    disabled={creatingInvite}
                    className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-button bg-primary hover:bg-primary-strong text-white text-xs font-semibold transition disabled:opacity-60"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{creatingInvite ? "Generazione..." : "Genera codice random"}</span>
                  </button>
                </div>
              </form>
            </section>

            <section className="bg-card rounded-card border border-line overflow-hidden">
              <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
                <h2 className="text-sm font-bold text-ink">
                  Elenco codici invito ({invites.length})
                </h2>
              </div>

              {invites.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted">
                  Nessun codice invito generato finora.
                </div>
              ) : (
                <div className="divide-y divide-line">
                  {invites.map((item) => {
                    const badge = INVITE_STATUS_BADGE[item.status];
                    return (
                      <div
                        key={item.code}
                        className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold text-ink tracking-wider">
                              {item.code}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                            <span className="text-xs text-muted">
                              Usi: <strong>{item.used_count}</strong> / {item.max_uses}
                            </span>
                          </div>
                          <div className="text-xs text-muted flex flex-wrap gap-x-4 gap-y-1">
                            <span>Nota: {item.note || "—"}</span>
                            <span>Scadenza: {formatDateIt(item.expires_at)}</span>
                            <span>Creato: {formatDateIt(item.created_at)}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => copyInviteLink(item.code)}
                            className="min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-button text-xs font-medium bg-neutral-bg hover:bg-line text-ink transition"
                          >
                            {copiedKey === item.code ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-success" />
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
                            className={`min-h-11 px-3 py-1.5 rounded-button text-xs font-medium border transition disabled:opacity-60 ${
                              item.active === 1
                                ? "border-danger/30 text-danger hover:bg-danger-bg"
                                : "border-success/30 text-success hover:bg-success-bg"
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
          <section className="bg-card rounded-card border border-line overflow-hidden">
            <div className="px-5 py-3.5 border-b border-line">
              <h2 className="text-sm font-bold text-ink">
                Richieste in Lista d&apos;Attesa ({leads.length})
              </h2>
            </div>

            {leads.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted">
                Nessuna richiesta ricevuta finora.
              </div>
            ) : (
              <div className="divide-y divide-line">
                {leads.map((lead) => {
                  const badge = WAITLIST_STATUS_BADGE[lead.status];
                  return (
                    <div
                      key={lead.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-ink">
                            {lead.studio_name}
                          </span>
                          <span className="text-[11px] uppercase px-2 py-0.5 rounded-full bg-neutral-bg text-muted">
                            {lead.category}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <div className="text-xs text-muted flex flex-wrap gap-x-4 gap-y-1">
                          <span>{lead.email}</span>
                          {lead.instagram_handle && <span>IG: @{lead.instagram_handle}</span>}
                          {lead.whatsapp_phone && <span>WA: {lead.whatsapp_phone}</span>}
                          <span className="text-muted">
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
                            className="min-h-11 px-3 py-1.5 rounded-button bg-primary hover:bg-primary-strong text-white text-xs font-semibold transition disabled:opacity-60"
                          >
                            Approva e crea invito
                          </button>
                        )}
                        {lead.status !== "archived" ? (
                          <button
                            type="button"
                            disabled={busyId === lead.id}
                            onClick={() => handleWaitlistStatus(lead, "archived")}
                            className="min-h-11 px-3 py-1.5 rounded-button border border-line hover:bg-neutral-bg text-ink text-xs font-medium transition disabled:opacity-60"
                          >
                            Archivia
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === lead.id}
                            onClick={() => handleWaitlistStatus(lead, "pending")}
                            className="min-h-11 px-3 py-1.5 rounded-button border border-line hover:bg-neutral-bg text-ink text-xs font-medium transition disabled:opacity-60"
                          >
                            Ripristina
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === lead.id}
                          onClick={async () => {
                            if (
                              !window.confirm(
                                `Eliminare definitivamente la richiesta di "${lead.studio_name}" dalla lista d'attesa (GDPR Art. 17)?`
                              )
                            ) {
                              return;
                            }
                            setActionError(null);
                            setBusyId(lead.id);
                            try {
                              await apiFetch(
                                `/api/admin/waitlist/${encodeURIComponent(lead.id)}`,
                                { method: "DELETE" }
                              );
                              setLeads((prev) => prev.filter((l) => l.id !== lead.id));
                            } catch (err) {
                              setActionError(
                                err instanceof Error
                                  ? err.message
                                  : "Errore eliminazione richiesta"
                              );
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="min-h-11 px-3 py-1.5 rounded-button border border-danger/30 text-danger hover:bg-danger-bg text-xs font-medium transition disabled:opacity-60"
                        >
                          Elimina
                        </button>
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
              <div className="bg-card rounded-card border border-line p-4">
                <p className="text-xs text-muted">Modalità registrazione</p>
                <p className="text-sm font-bold text-ink mt-1">
                  {registrationMode === "invite_only" ? "Invite-Only (Bloccata)" : "Aperta (Open)"}
                </p>
              </div>
              <div className="bg-card rounded-card border border-line p-4">
                <p className="text-xs text-muted">Codice master env</p>
                <p className="text-sm font-bold text-ink mt-1">
                  {hasMasterInviteCode ? "BETA_INVITE_CODE attivo" : "Non impostato"}
                </p>
              </div>
              <div className="bg-card rounded-card border border-line p-4">
                <p className="text-xs text-muted">Periodo utilizzo corrente</p>
                <p className="text-sm font-bold text-ink mt-1">{periodYm || "—"}</p>
              </div>
            </section>

            <section className="bg-card rounded-card border border-line overflow-hidden">
              <div className="px-5 py-3.5 border-b border-line">
                <h2 className="text-sm font-bold text-ink">
                  Studi registrati ({studios.length})
                </h2>
              </div>

              {studios.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted">
                  Nessuno studio registrato.
                </div>
              ) : (
                <div className="divide-y divide-line">
                  {studios.map((s) => (
                    <div
                      key={s.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-ink">{s.name}</span>
                          <span className="text-[11px] uppercase px-2 py-0.5 rounded-full bg-neutral-bg text-muted">
                            {s.category}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-blush text-primary border border-nude">
                            {s.plan_tier}
                          </span>
                        </div>
                        <div className="text-xs text-muted flex flex-wrap gap-x-4 gap-y-1">
                          <span>Titolare: {s.owner_email}</span>
                          <span>Slug: /b/{s.slug}</span>
                          <span>Invito: {s.invite_code_used || "—"}</span>
                          <span className="text-muted">
                            Creato: {formatDateIt(s.created_at)}
                          </span>
                        </div>
                      </div>

                      <div className="text-xs text-muted flex flex-wrap gap-3 shrink-0">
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
