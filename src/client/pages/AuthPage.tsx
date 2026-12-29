import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { LockKeyhole } from "lucide-react";
import { apiFetch } from "../lib/api";
import type { Studio } from "../../shared/types";

interface Props {
  onAuthenticated: (studio: Studio) => void;
}

const INVITE_CODE_REGEX = /^[A-Z0-9_-]{3,40}$/i;

export default function AuthPage({ onAuthenticated }: Props) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawInvite = (searchParams.get("invite") || "").trim();
  const inviteParam = INVITE_CODE_REGEX.test(rawInvite) ? rawInvite.toUpperCase() : "";
  const modeParam = searchParams.get("mode");

  const [mode, setMode] = useState<"login" | "register">(
    inviteParam || modeParam === "register" ? "register" : "login"
  );
  const [registrationMode, setRegistrationMode] = useState<"invite_only" | "open">("invite_only");
  const [registerView, setRegisterView] = useState<"invite" | "waitlist">("invite");

  const [inviteCode, setInviteCode] = useState(inviteParam);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [studioName, setStudioName] = useState("");
  const [category, setCategory] = useState<"lash" | "nail" | "aesthetics">("lash");
  const [ownerWhatsapp, setOwnerWhatsapp] = useState("");
  const [instagramHandle, setInstagramHandle] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch<{ mode: "invite_only" | "open" }>("/api/auth/registration-config")
      .then((res) => setRegistrationMode(res.mode))
      .catch(() => setRegistrationMode("invite_only"));
  }, []);

  useEffect(() => {
    if (inviteParam) {
      setMode("register");
      setRegisterView("invite");
      setInviteCode(inviteParam);
    } else if (modeParam === "register") {
      setMode("register");
    }
    // SEC-LP-04: Scrubbing immediato dei parametri ?invite= / ?mode= dalla URL
    if (searchParams.has("invite") || searchParams.has("mode")) {
      setSearchParams({}, { replace: true });
    }
  }, [inviteParam, modeParam, searchParams, setSearchParams]);

  function switchMode(nextMode: "login" | "register") {
    setMode(nextMode);
    setError(null);
    setSuccessMessage(null);
  }

  function switchRegisterView(nextView: "invite" | "waitlist") {
    setRegisterView(nextView);
    setError(null);
    setSuccessMessage(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setLoading(true);
    try {
      if (mode === "login") {
        const res = await apiFetch<{ studio: Studio }>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        onAuthenticated(res.studio);
        return;
      }

      if (registrationMode === "invite_only" && registerView === "waitlist") {
        const res = await apiFetch<{
          ok: boolean;
          message: string;
        }>("/api/waitlist", {
          method: "POST",
          body: JSON.stringify({
            email,
            studioName,
            category,
            instagramHandle,
            whatsappPhone: ownerWhatsapp,
            privacy_accepted: privacyAccepted,
          }),
        });
        setSuccessMessage(res.message);
        return;
      }

      const res = await apiFetch<{ studio: Studio }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          studioName,
          category,
          ownerWhatsapp,
          privacy_accepted: privacyAccepted,
          ...(registrationMode === "invite_only" ? { inviteCode } : {}),
        }),
      });
      onAuthenticated(res.studio);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Errore di accesso");
    } finally {
      setLoading(false);
    }
  }

  const isWaitlistView = mode === "register" && registrationMode === "invite_only" && registerView === "waitlist";
  const isInviteRegisterView =
    mode === "register" && (registrationMode === "open" || registerView === "invite");

  return (
    <div className="min-h-screen bg-gradient-to-b from-blush via-canvas to-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-card rounded-[20px] shadow-sm border border-nude p-6 sm:p-8">
        <div className="mb-6 text-center">
          <img src="/brand/logo-full.webp" alt="" width={720} height={487} className="mx-auto w-full max-w-[280px] rounded-card" />
          <h1 className="sr-only">Aesthetic-Book — Agenda e Sistema Anti-Buca Beauty</h1>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-neutral-bg p-1 rounded-card mb-6">
          <button
            type="button"
            onClick={() => switchMode("login")}
            className={`min-h-11 min-w-11 py-2 text-sm font-medium rounded-button transition ${
              mode === "login" ? "bg-card text-primary shadow-xs" : "text-muted"
            }`}
          >
            Accedi
          </button>
          <button
            type="button"
            onClick={() => switchMode("register")}
            className={`min-h-11 min-w-11 py-2 text-sm font-medium rounded-button transition ${
              mode === "register" ? "bg-card text-primary shadow-xs" : "text-muted"
            }`}
          >
            Crea Studio
          </button>
        </div>

        {mode === "register" && registrationMode === "invite_only" && (
          <div className="mb-5 rounded-card bg-blush border border-nude p-3 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-primary-strong">
              <LockKeyhole className="w-3.5 h-3.5 text-primary shrink-0" />
              <span>Beta privata su invito</span>
            </div>
            <div className="grid grid-cols-2 gap-1 bg-card/80 p-1 rounded-card border border-nude">
              <button
                type="button"
                onClick={() => switchRegisterView("invite")}
                className={`min-h-11 min-w-11 py-1.5 text-xs font-medium rounded-button transition ${
                  registerView === "invite"
                    ? "bg-primary text-white shadow-xs"
                    : "text-muted hover:text-ink"
                }`}
              >
                Ho un codice invito
              </button>
              <button
                type="button"
                onClick={() => switchRegisterView("waitlist")}
                className={`min-h-11 min-w-11 py-1.5 text-xs font-medium rounded-button transition ${
                  registerView === "waitlist"
                    ? "bg-primary text-white shadow-xs"
                    : "text-muted hover:text-ink"
                }`}
              >
                Lista d&apos;attesa
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && registrationMode === "invite_only" && registerView === "invite" && (
            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                Codice invito
              </label>
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="Es. LASH-SASSUOLO-01"
                className="w-full min-h-[46px] rounded-input border border-field px-3.5 py-2.5 text-sm uppercase tracking-wider font-mono focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          )}

          {mode === "register" && (
            <>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Nome dello studio
                </label>
                <input
                  type="text"
                  required
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  placeholder="Es. Lash Studio Sassuolo"
                  className="w-full min-h-[46px] rounded-input border border-field px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Specialità principale
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as "lash" | "nail" | "aesthetics")}
                  className="w-full min-h-[46px] rounded-input border border-field px-3.5 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="lash">Lashmaker / Sopracciglia</option>
                  <option value="nail">Onicotecnica / Unghie</option>
                  <option value="aesthetics">Centro Estetico</option>
                </select>
              </div>
              {isWaitlistView && (
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    Profilo Instagram (opzionale)
                  </label>
                  <input
                    type="text"
                    value={instagramHandle}
                    onChange={(e) => setInstagramHandle(e.target.value)}
                    placeholder="Es. @studio.beauty"
                    className="w-full min-h-[46px] rounded-input border border-field px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  {isWaitlistView
                    ? "Tuo WhatsApp per ricevere l'invito (opzionale)"
                    : "Tuo WhatsApp per avvisi disdette (opzionale)"}
                </label>
                <input
                  type="tel"
                  value={ownerWhatsapp}
                  onChange={(e) => setOwnerWhatsapp(e.target.value)}
                  placeholder="Es. 333 1234567"
                  className="w-full min-h-[46px] rounded-input border border-field px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tuo@email.it"
              className="w-full min-h-[46px] rounded-input border border-field px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {(mode === "login" || isInviteRegisterView) && (
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Password</label>
              <input
                type="password"
                required
                minLength={mode === "register" ? 12 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === "register" ? "Minimo 12 caratteri (sicurezza GDPR)" : "La tua password"
                }
                className="w-full min-h-[46px] rounded-input border border-field px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          )}

          {mode === "register" && (
            <label className="flex items-start gap-2 text-xs text-muted">
              <input
                type="checkbox"
                required
                checked={privacyAccepted}
                onChange={(e) => setPrivacyAccepted(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Ho letto e accetto la{" "}
                <Link to="/privacy" className="text-primary underline font-medium">
                  Privacy Policy (v2.0)
                </Link>{" "}
                {isWaitlistView
                  ? "per essere ricontattata in merito alla lista d'attesa."
                  : "e confermo la gestione conforme al GDPR dei dati delle mie clienti."}
              </span>
            </label>
          )}

          {error && (
            <div className="rounded-card bg-danger-bg border border-danger/30 text-danger text-xs px-3 py-2.5">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="rounded-card bg-success-bg border border-success/30 text-success text-xs px-3 py-2.5">
              {successMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="min-h-11 min-w-11 w-full py-3 rounded-button bg-primary hover:bg-primary-strong text-white font-semibold text-sm transition disabled:opacity-60"
          >
            {loading
              ? "Attendere..."
              : mode === "login"
                ? "Entra nel tuo studio"
                : isWaitlistView
                  ? "Richiedi accesso alla lista d'attesa"
                  : "Attiva il tuo studio pilota"}
          </button>
        </form>
        <div className="mt-5 pt-4 border-t border-line flex items-center justify-between text-xs">
          <Link to="/" className="text-muted hover:text-primary underline">
            Torna alla home
          </Link>
          <Link to="/privacy" className="text-muted hover:text-primary underline">
            Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
