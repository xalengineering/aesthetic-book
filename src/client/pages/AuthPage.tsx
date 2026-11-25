import React, { useState } from "react";
import { Sparkles } from "lucide-react";
import { apiFetch } from "../lib/api";
import type { Studio } from "../../shared/types";

interface Props {
  onAuthenticated: (studio: Studio) => void;
}

export default function AuthPage({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [studioName, setStudioName] = useState("");
  const [category, setCategory] = useState<"lash" | "nail" | "aesthetics">("lash");
  const [ownerWhatsapp, setOwnerWhatsapp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { email, password, studioName, category, ownerWhatsapp };
      const res = await apiFetch<{ studio: Studio }>(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      onAuthenticated(res.studio);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Errore di accesso");
    } finally {
      setLoading(false);
    }
  }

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
            onClick={() => setMode("login")}
            className={`py-2 text-sm font-medium rounded-lg transition ${
              mode === "login" ? "bg-white text-rose-800 shadow-xs" : "text-stone-600"
            }`}
          >
            Accedi
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`py-2 text-sm font-medium rounded-lg transition ${
              mode === "register" ? "bg-white text-rose-800 shadow-xs" : "text-stone-600"
            }`}
          >
            Crea Studio
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Tuo WhatsApp per avvisi disdette (opzionale)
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

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimo 6 caratteri"
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2.5">
              {error}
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
                : "Attiva il tuo studio pilota"}
          </button>
        </form>
      </div>
    </div>
  );
}
