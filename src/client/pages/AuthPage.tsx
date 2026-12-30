import React, { useEffect, useId, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { apiFetch } from "../lib/api";
import type { Studio } from "../../shared/types";
import { isValidPhoneE164 } from "../../shared/phone";
import { Button, Card, PhoneInput, SegmentedControl, SelectField, TextField } from "../components/ui";

interface Props {
  onAuthenticated: (studio: Studio) => void;
}

const INVITE_CODE_REGEX = /^[A-Z0-9_-]{3,40}$/i;

export default function AuthPage({ onAuthenticated }: Props) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawInvite = (searchParams.get("invite") || "").trim();
  const inviteParam = INVITE_CODE_REGEX.test(rawInvite) ? rawInvite.toUpperCase() : "";
  const modeParam = searchParams.get("mode");
  const waId = useId();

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
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
    studioName?: string;
    inviteCode?: string;
    ownerWhatsapp?: string;
    privacy?: string;
  }>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [loading, setLoading] = useState(false);
  const passwordId = useId();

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
    if (nextMode === "register") {
      setRegisterView("invite");
    }
    setError(null);
    setSuccessMessage(null);
  }

  function openWaitlistView() {
    setMode("register");
    setRegisterView("waitlist");
    setError(null);
    setSuccessMessage(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const nextErrors: typeof fieldErrors = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Inserisci un indirizzo email valido.";
    }
    if (mode === "login") {
      if (!password) {
        nextErrors.password = "Inserisci la tua password.";
      }
    } else {
      if (!studioName.trim()) {
        nextErrors.studioName = "Inserisci il nome del tuo studio.";
      }
      if (registrationMode === "invite_only" && registerView === "invite" && !inviteCode.trim()) {
        nextErrors.inviteCode = "Inserisci il codice invito ricevuto.";
      }
      if (isInviteRegisterView && password.length < 12) {
        nextErrors.password = "La password deve contenere almeno 12 caratteri.";
      }
      if (ownerWhatsapp.trim() && !isValidPhoneE164(ownerWhatsapp.trim())) {
        nextErrors.ownerWhatsapp = "Inserisci un numero WhatsApp valido (es. +39 333 1234567) oppure lascialo vuoto.";
      }
      if (!privacyAccepted) {
        nextErrors.privacy = "Accetta la Privacy Policy per proseguire.";
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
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

  const isWaitlistView =
    mode === "register" && registrationMode === "invite_only" && registerView === "waitlist";
  const isInviteRegisterView =
    mode === "register" && (registrationMode === "open" || registerView === "invite");

  return (
    <div className="min-h-screen bg-gradient-to-b from-blush via-canvas to-canvas flex items-center justify-center p-4">
      <Card className="w-full max-w-md border-nude p-6 sm:p-8">
        <div className="mb-6 text-center">
          <img
            src="/brand/logo-full.webp"
            alt=""
            width={720}
            height={487}
            className="mx-auto w-full max-w-[280px] rounded-card"
          />
          <h1 className="sr-only">Aesthetic-Book — Agenda e Sistema Anti-Buca Beauty</h1>
        </div>

        {!isWaitlistView ? (
          <div className="mb-6 flex justify-center">
            <SegmentedControl
              label="Modalità di accesso"
              value={mode}
              onChange={switchMode}
              options={[
                { value: "login", label: "Accedi" },
                {
                  value: "register",
                  label: registrationMode === "invite_only" ? "Attiva con invito" : "Crea Studio",
                },
              ]}
            />
          </div>
        ) : (
          <div className="mb-5 flex items-center justify-between gap-2 rounded-card border border-nude bg-blush px-3.5 py-2.5">
            <span className="inline-flex items-center gap-2 text-xs font-medium text-primary-strong">
              <LockKeyhole className="h-3.5 w-3.5 text-primary shrink-0" />
              Richiesta invito Beta
            </span>
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="min-h-11 px-2 text-xs font-semibold text-primary hover:underline"
            >
              ← Torna all&apos;accesso
            </button>
          </div>
        )}

        {isWaitlistView && successMessage ? (
          <div className="space-y-4 rounded-card border border-success/30 bg-success-bg p-4 text-center">
            <p className="text-sm font-semibold text-success">{successMessage}</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <Button variant="secondary" onClick={() => switchMode("login")} className="flex-1 text-xs">
                Torna ad Accedi
              </Button>
              <Button variant="neutral" onClick={() => switchMode("register")} className="flex-1 text-xs">
                Ho un codice invito
              </Button>
            </div>
          </div>
        ) : (
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && registrationMode === "invite_only" && registerView === "invite" && (
            <TextField
              label="Codice invito"
              type="text"
              required
              value={inviteCode}
              error={fieldErrors.inviteCode}
              onChange={(e) => {
                setInviteCode(e.target.value.toUpperCase());
                if (fieldErrors.inviteCode) setFieldErrors((p) => ({ ...p, inviteCode: undefined }));
              }}
              placeholder="Es. LASH-SASSUOLO-01"
              className="uppercase tracking-wider font-mono"
            />
          )}

          {mode === "register" && (
            <>
              <TextField
                label="Nome dello studio"
                type="text"
                required
                value={studioName}
                error={fieldErrors.studioName}
                onChange={(e) => {
                  setStudioName(e.target.value);
                  if (fieldErrors.studioName) setFieldErrors((p) => ({ ...p, studioName: undefined }));
                }}
                placeholder="Es. Lash Studio Sassuolo"
              />
              <SelectField
                label="Specialità principale"
                value={category}
                onChange={(e) => setCategory(e.target.value as "lash" | "nail" | "aesthetics")}
              >
                <option value="lash">Lashmaker / Sopracciglia</option>
                <option value="nail">Onicotecnica / Unghie</option>
                <option value="aesthetics">Centro Estetico</option>
              </SelectField>
              {isWaitlistView && (
                <TextField
                  label="Profilo Instagram (opzionale)"
                  type="text"
                  value={instagramHandle}
                  onChange={(e) => setInstagramHandle(e.target.value)}
                  placeholder="Es. @studio.beauty"
                />
              )}
              <div className="grid gap-1.5">
                <label htmlFor={waId} className="font-medium">
                  {isWaitlistView
                    ? "Tuo WhatsApp per ricevere l'invito (opzionale)"
                    : "Tuo WhatsApp per avvisi disdette (opzionale)"}
                </label>
                <PhoneInput
                  id={waId}
                  value={ownerWhatsapp}
                  error={fieldErrors.ownerWhatsapp}
                  onChange={(v) => {
                    setOwnerWhatsapp(v);
                    if (fieldErrors.ownerWhatsapp) {
                      setFieldErrors((p) => ({ ...p, ownerWhatsapp: undefined }));
                    }
                  }}
                  placeholder="333 1234567"
                />
              </div>
            </>
          )}

          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            error={fieldErrors.email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
            }}
            placeholder="tuo@email.it"
          />

          {(mode === "login" || isInviteRegisterView) && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor={passwordId} className="font-medium">
                  Password
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => setShowForgotHelp((v) => !v)}
                    className="min-h-11 px-2 text-xs font-medium text-primary hover:underline"
                  >
                    Password dimenticata?
                  </button>
                )}
              </div>
              <div className="relative flex items-center">
                <input
                  id={passwordId}
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  required
                  minLength={mode === "register" ? 12 : 6}
                  value={password}
                  aria-invalid={fieldErrors.password ? "true" : undefined}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                  }}
                  placeholder={
                    mode === "register" ? "Minimo 12 caratteri (sicurezza GDPR)" : "La tua password"
                  }
                  className={`w-full min-h-[46px] rounded-input border bg-card pl-3.5 pr-12 py-2 text-sm text-ink ${
                    fieldErrors.password ? "border-danger" : "border-field"
                  }`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Nascondi password" : "Mostra password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1 grid min-h-11 min-w-11 place-items-center rounded-button text-muted hover:text-ink"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p role="alert" className="text-xs font-medium text-danger">
                  {fieldErrors.password}
                </p>
              )}
              {mode === "login" && showForgotHelp && (
                <div className="rounded-card border border-nude bg-blush/60 p-3 text-xs text-ink space-y-1">
                  <p className="font-semibold">Recupero accesso pilota</p>
                  <p className="text-muted">
                    Per motivi di sicurezza il reset self-service via email non è ancora attivo: scrivi a{" "}
                    <a href="mailto:info@aesthetic-book.com" className="font-semibold text-primary underline">
                      info@aesthetic-book.com
                    </a>{" "}
                    indicando l&apos;email dello studio per ricevere un link di ripristino.
                  </p>
                </div>
              )}
            </div>
          )}

          {mode === "register" && (
            <div className="space-y-1">
              <label className="flex min-h-11 items-start gap-2.5 py-1 text-xs text-muted">
                <input
                  type="checkbox"
                  required
                  checked={privacyAccepted}
                  onChange={(e) => {
                    setPrivacyAccepted(e.target.checked);
                    if (fieldErrors.privacy) setFieldErrors((p) => ({ ...p, privacy: undefined }));
                  }}
                  className="mt-0.5 size-5 shrink-0 accent-primary"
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
              {fieldErrors.privacy && (
                <p role="alert" className="text-xs font-medium text-danger">
                  {fieldErrors.privacy}
                </p>
              )}
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-card bg-danger-bg border border-danger/30 text-danger text-xs px-3 py-2.5">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="rounded-card bg-success-bg border border-success/30 text-success text-xs px-3 py-2.5">
              {successMessage}
            </div>
          )}

          <Button type="submit" variant="primary" disabled={loading} className="w-full py-3 text-sm">
            {loading
              ? "Attendere..."
              : mode === "login"
                ? "Entra nel tuo studio"
                : isWaitlistView
                  ? "Richiedi accesso alla lista d'attesa"
                  : "Attiva il tuo studio pilota"}
          </Button>
        </form>
        )}

        {registrationMode === "invite_only" && !isWaitlistView && (
          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={openWaitlistView}
              className="min-h-11 px-2 text-xs font-medium text-primary hover:underline"
            >
              Non hai ancora un codice invito? Iscriviti alla lista d&apos;attesa →
            </button>
          </div>
        )}

        <div className="mt-4 pt-4 border-t border-line flex items-center justify-between text-xs">
          <Link to="/" className="text-muted hover:text-primary underline">
            Torna alla home
          </Link>
          <Link to="/privacy" className="text-muted hover:text-primary underline">
            Privacy Policy
          </Link>
        </div>
      </Card>
    </div>
  );
}
