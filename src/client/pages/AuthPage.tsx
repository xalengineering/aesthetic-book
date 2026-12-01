import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { LockKeyhole, Sparkles } from "lucide-react";
import { apiFetch } from "../lib/api";
import type { Studio } from "../../shared/types";

interface Props {
  onAuthenticated: (studio: Studio) => void;
}

export default function AuthPage({ onAuthenticated }: Props) {
  const [searchParams] = useSearchParams();
  const inviteParam = (searchParams.get("invite") || "").trim().toUpperCase();

  const [mode, setMode] = useState<"login" | "register">(inviteParam ? "register" : "login");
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
    }
  }, [inviteParam]);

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
          alreadyRegistered: boolean;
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
    <div className="min-h-screen bg-gradient-to-b from-rose-50 via-stone-50 to-stone-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-sm border border-rose-100 p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-2xl bg-rose-700 text-white flex items-center justify-center shadow-sm">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-stone-900">Aesthetic-Book</h1>
            <p className="text-xs text-stone-500">Agenda & Sistema Anti-Buca Beauty</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-stone-100 p-1 rounded-xl mb-6">
          <button
            type="button"
            onClick={() => switchMode("login")}
            className={`py-2 text-sm font-medium rounded-lg transition ${
              mode === "login" ? "bg-white text-rose-800 shadow-xs" : "text-stone-600"
            }`}
          >
            Accedi
          </button>
          <button
            type="button"
            onClick={() => switchMode("register")}
            className={`py-2 text-sm font-medium rounded-lg transition ${
              mode === "register" ? "bg-white text-rose-800 shadow-xs" : "text-stone-600"
            }`}
          >
            Crea Studio
          </button>
        </div>

        {mode === "register" && registrationMode === "invite_only" && (
          <div className="mb-5 rounded-2xl bg-rose-50/70 border border-rose-100 p-3 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-rose-900">
              <LockKeyhole className="w-3.5 h-3.5 text-rose-700 shrink-0" />
              <span>Beta privata su invito</span>
            </div>
            <div className="grid grid-cols-2 gap-1 bg-white/80 p-1 rounded-xl border border-rose-100">
              <button
                type="button"
                onClick={() => switchRegisterView("invite")}
                className={`py-1.5 text-xs font-medium rounded-lg transition ${
                  registerView === "invite"
                    ? "bg-rose-700 text-white shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Ho un codice invito
              </button>
              <button
                type="button"
                onClick={() => switchRegisterView("waitlist")}
                className={`py-1.5 text-xs font-medium rounded-lg transition ${
                  registerView === "waitlist"
                    ? "bg-rose-700 text-white shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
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
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Codice invito
              </label>
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="Es. LASH-SASSUOLO-01"
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm uppercase tracking-wider font-mono focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
          )}

          {mode === "register" && (
            <>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Nome dello studio
                </label>
                <input
                  type="text"
                  required
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  placeholder="Es. Lash Studio Sassuolo"
                  className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Specialità principale
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as "lash" | "nail" | "aesthetics")}
                  className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  <option value="lash">Lashmaker / Sopracciglia</option>
                  <option value="nail">Onicotecnica / Unghie</option>
                  <option value="aesthetics">Centro Estetico</option>
                </select>
              </div>
              {isWaitlistView && (
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Profilo Instagram (opzionale)
                  </label>
                  <input
                    type="text"
                    value={instagramHandle}
                    onChange={(e) => setInstagramHandle(e.target.value)}
                    placeholder="Es. @studio.beauty"
                    className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  {isWaitlistView
                    ? "Tuo WhatsApp per ricevere l'invito (opzionale)"
                    : "Tuo WhatsApp per avvisi disdette (opzionale)"}
                </label>
                <input
                  type="tel"
                  value={ownerWhatsapp}
                  onChange={(e) => setOwnerWhatsapp(e.target.value)}
                  placeholder="Es. 333 1234567"
                  className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tuo@email.it"
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          {(mode === "login" || isInviteRegisterView) && (
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={mode === "register" ? 12 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === "register" ? "Minimo 12 caratteri (sicurezza GDPR)" : "La tua password"
                }
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
          )}

          {mode === "register" && (
            <label className="flex items-start gap-2 text-xs text-stone-600">
              <input
                type="checkbox"
                required
                checked={privacyAccepted}
                onChange={(e) => setPrivacyAccepted(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Ho letto e accetto la{" "}
                <Link to="/privacy" className="text-rose-700 underline font-medium">
                  Privacy Policy (v2.0)
                </Link>{" "}
                {isWaitlistView
                  ? "per essere ricontattata in merito alla lista d'attesa."
                  : "e confermo la gestione conforme al GDPR dei dati delle mie clienti."}
              </span>
            </label>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2.5">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-3 py-2.5">
              {successMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-semibold text-sm transition disabled:opacity-60"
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
        <div className="mt-5 pt-4 border-t border-stone-100 text-center">
          <Link to="/privacy" className="text-xs text-stone-400 hover:text-rose-700 underline">
            Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
