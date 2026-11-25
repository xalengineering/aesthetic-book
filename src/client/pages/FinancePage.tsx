import React, { useEffect, useState } from "react";
import { Plus, Trash2, ShieldCheck, MessageSquare } from "lucide-react";
import { apiFetch, formatEuro } from "../lib/api";
import type { FinanceEntry, PilotDashboardMetrics } from "../../shared/types";

export default function FinancePage() {
  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [metrics, setMetrics] = useState<PilotDashboardMetrics | null>(null);
  const [entries, setEntries] = useState<FinanceEntry[]>([]);

  const [entryType, setEntryType] = useState<"income" | "expense">("expense");
  const [amountEur, setAmountEur] = useState("");
  const [category, setCategory] = useState("Materiali / Colle");
  const [note, setNote] = useState("");

  async function loadFinance(ym = period) {
    const res = await apiFetch<{ entries: FinanceEntry[]; metrics: PilotDashboardMetrics }>(
      `/api/finance?period=${encodeURIComponent(ym)}`
    );
    setEntries(res.entries);
    setMetrics(res.metrics);
  }

  useEffect(() => {
    loadFinance(period);
  }, [period]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const euros = parseFloat(amountEur.replace(",", "."));
    if (!euros || euros <= 0) return;
    await apiFetch("/api/finance", {
      method: "POST",
      body: JSON.stringify({
        entry_type: entryType,
        amount_cents: Math.round(euros * 100),
        category,
        note,
      }),
    });
    setAmountEur("");
    setNote("");
    await loadFinance(period);
  }

  async function handleDelete(id: string) {
    await apiFetch(`/api/finance/${id}`, { method: "DELETE" });
    await loadFinance(period);
  }

  const maxBar = Math.max(metrics?.income_cents || 1, metrics?.expense_cents || 1, 1);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-stone-900">Entrate, Uscite & KPI Pilota</h2>
          <p className="text-xs text-stone-500">
            Riepilogo personale non fiscale (per la fiscalità resta il tuo commercialista).
          </p>
        </div>
        <input
          type="month"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          className="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium"
        />
      </div>

      {metrics && (
        <>
          {/* KPI Pilota Anti-Buca */}
          <div className="bg-gradient-to-br from-rose-700 to-rose-900 text-white rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-rose-100">
                <ShieldCheck className="w-4 h-4" />
                Risultati Anti-Buca (Pilota)
              </span>
              <span className="text-xs bg-white/15 px-2.5 py-0.5 rounded-full">
                Baseline: {metrics.baseline_no_show_rate_pct}%
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-1">
              <div>
                <p className="text-2xl font-bold">{metrics.no_show_rate_pct}%</p>
                <p className="text-[11px] text-rose-100">Tasso buche attuale</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{formatEuro(metrics.estimated_saved_cents)}</p>
                <p className="text-[11px] text-rose-100">Valore salvato stimato</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{metrics.confirmed_count}</p>
                <p className="text-[11px] text-rose-100">Conferme WA ✅</p>
              </div>
            </div>
            {/* Cap Promemoria WhatsApp */}
            <div className="pt-2 border-t border-white/15">
              <div className="flex items-center justify-between text-[11px] text-rose-100 mb-1">
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="w-3.5 h-3.5" />
                  Promemoria WhatsApp usati questo mese
                </span>
                <span className="font-semibold">
                  {metrics.wa_utility_sent} / {metrics.monthly_wa_reminder_cap}
                </span>
              </div>
              <div className="w-full h-2 bg-white/20 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-300 rounded-full"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((metrics.wa_utility_sent / metrics.monthly_wa_reminder_cap) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Grafico Personale Entrate vs Uscite */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 rounded-xl bg-emerald-50">
                <p className="text-[11px] text-emerald-700 font-medium">Entrate</p>
                <p className="text-base font-bold text-emerald-900">
                  {formatEuro(metrics.income_cents)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-red-50">
                <p className="text-[11px] text-red-700 font-medium">Uscite</p>
                <p className="text-base font-bold text-red-900">
                  {formatEuro(metrics.expense_cents)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-stone-100">
                <p className="text-[11px] text-stone-600 font-medium">Saldo mese</p>
                <p className="text-base font-bold text-stone-900">
                  {formatEuro(metrics.net_cents)}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-3 text-xs">
                <span className="w-14 text-stone-500">Entrate</span>
                <div className="flex-1 h-4 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all"
                    style={{ width: `${Math.round((metrics.income_cents / maxBar) * 100)}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="w-14 text-stone-500">Uscite</span>
                <div className="flex-1 h-4 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-rose-500 rounded-full transition-all"
                    style={{ width: `${Math.round((metrics.expense_cents / maxBar) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Aggiungi movimento */}
      <form
        onSubmit={handleAdd}
        className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3"
      >
        <h3 className="text-sm font-bold text-stone-900">Registra entrata o spesa</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <select
            value={entryType}
            onChange={(e) => {
              const t = e.target.value as "income" | "expense";
              setEntryType(t);
              setCategory(t === "income" ? "Trattamento" : "Materiali / Colle");
            }}
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm bg-white"
          >
            <option value="expense">Uscita (-)</option>
            <option value="income">Entrata (+)</option>
          </select>
          <input
            type="text"
            required
            value={amountEur}
            onChange={(e) => setAmountEur(e.target.value)}
            placeholder="Importo € (es. 35)"
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Categoria"
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Nota (opzionale)"
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-semibold"
        >
          <Plus className="w-4 h-4" />
          Aggiungi movimento
        </button>
      </form>

      {/* Storico movimenti */}
      <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100">
        {entries.map((e) => (
          <div key={e.id} className="p-3.5 flex items-center justify-between text-xs">
            <div>
              <p className="font-semibold text-stone-900">{e.category}</p>
              <p className="text-stone-500">
                {e.occurred_on} {e.note ? `· ${e.note}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={`font-bold text-sm ${
                  e.entry_type === "income" ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                {e.entry_type === "income" ? "+" : "-"}
                {formatEuro(e.amount_cents)}
              </span>
              <button
                onClick={() => handleDelete(e.id)}
                className="text-stone-400 hover:text-red-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
        {entries.length === 0 && (
          <p className="p-6 text-center text-xs text-stone-400">
            Nessun movimento registrato in questo mese.
          </p>
        )}
      </div>
    </div>
  );
}
