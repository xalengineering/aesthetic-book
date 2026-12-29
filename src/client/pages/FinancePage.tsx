import React, { useEffect, useState } from "react";
import { Plus, Trash2, ShieldCheck, MessageSquare } from "lucide-react";
import { apiFetch, formatEuro } from "../lib/api";
import type { FinanceEntry, PilotDashboardMetrics } from "../../shared/types";
import { PageHeader, Tag } from "../components/ui";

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
    const currentYm = new Date().toISOString().slice(0, 7);
    const occurredOn = period === currentYm ? new Date().toISOString().slice(0, 10) : `${period}-01`;
    await apiFetch("/api/finance", {
      method: "POST",
      body: JSON.stringify({
        entry_type: entryType,
        amount_cents: Math.round(euros * 100),
        category,
        occurred_on: occurredOn,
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <PageHeader eyebrow="Aesthetic-Book · Pilota" title="Entrate, Uscite e KPI" description="Riepilogo personale non fiscale (per la fiscalità resta il tuo commercialista)." />
        <input
          type="month"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          className="rounded-input border border-field bg-card px-3 py-1.5 text-xs font-medium min-h-[46px]"
        />
      </div>

      {metrics && (
        <>
          {/* KPI Pilota Anti-Buca */}
          <div className="bg-gradient-to-br from-primary to-primary-strong text-white rounded-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blush">
                <ShieldCheck className="w-4 h-4" />
                Risultati Anti-Buca (Pilota)
              </span>
              <span className="text-xs bg-card/15 px-2.5 py-0.5 rounded-full">
                Baseline: {metrics.baseline_no_show_rate_pct}%
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-1">
              <div>
                <p className="text-2xl font-bold">{metrics.no_show_rate_pct}%</p>
                <p className="text-[11px] text-blush">Tasso buche attuale</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{formatEuro(metrics.estimated_saved_cents)}</p>
                <p className="text-[11px] text-blush">Valore salvato stimato</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{metrics.confirmed_count}</p>
                <p className="text-[11px] text-blush">Conferme WA</p>
              </div>
            </div>
            {/* Cap Promemoria WhatsApp */}
            <div className="pt-2 border-t border-white/15">
              <div className="flex items-center justify-between text-[11px] text-blush mb-1">
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="w-3.5 h-3.5" />
                  Promemoria WhatsApp usati questo mese
                </span>
                <span className="font-semibold">
                  {metrics.wa_utility_sent} / {metrics.monthly_wa_reminder_cap}
                </span>
              </div>
              <div className="w-full h-2 bg-white/25 rounded-full overflow-hidden">
                <div
                  className="h-full bg-nude rounded-full"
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
          <div className="bg-card rounded-card border border-line p-5 space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 rounded-card bg-success-bg">
                <p className="text-[11px] text-success font-medium">Entrate</p>
                <p className="text-base font-bold text-success">
                  {formatEuro(metrics.income_cents)}
                </p>
              </div>
              <div className="p-3 rounded-card bg-danger-bg">
                <p className="text-[11px] text-danger font-medium">Uscite</p>
                <p className="text-base font-bold text-danger">
                  {formatEuro(metrics.expense_cents)}
                </p>
              </div>
              <div className="p-3 rounded-card bg-neutral-bg">
                <p className="text-[11px] text-muted font-medium">Saldo mese</p>
                <p className="text-base font-bold text-ink">
                  {formatEuro(metrics.net_cents)}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-3 text-xs">
                <span className="w-14 text-muted">Entrate</span>
                <div className="flex-1 h-4 bg-neutral-bg rounded-full overflow-hidden">
                  <div
                    className="h-full bg-success rounded-full transition-all"
                    style={{ width: `${Math.round((metrics.income_cents / maxBar) * 100)}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="w-14 text-muted">Uscite</span>
                <div className="flex-1 h-4 bg-neutral-bg rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all"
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
        className="bg-card rounded-card border border-line p-4 space-y-3"
      >
        <h3 className="text-sm font-bold text-ink">Registra entrata o spesa</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <select
            value={entryType}
            onChange={(e) => {
              const t = e.target.value as "income" | "expense";
              setEntryType(t);
              setCategory(t === "income" ? "Trattamento" : "Materiali / Colle");
            }}
            className="rounded-input border border-field px-3 py-2 text-sm bg-card min-h-[46px]"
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
            className="rounded-input border border-field px-3 py-2 text-sm min-h-[46px]"
          />
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Categoria"
            className="rounded-input border border-field px-3 py-2 text-sm min-h-[46px]"
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Nota (opzionale)"
            className="rounded-input border border-field px-3 py-2 text-sm min-h-[46px]"
          />
        </div>
        <button
          type="submit"
          className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-primary text-white text-xs font-semibold"
        >
          <Plus className="w-4 h-4" />
          Aggiungi movimento
        </button>
      </form>

      {/* Storico movimenti */}
      <div className="bg-card rounded-card border border-line divide-y divide-line">
        {entries.map((e) => (
          <div key={e.id} className="p-3.5 flex items-center justify-between text-xs">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-ink">{e.category}</p>
                {e.appointment_id && <Tag tone="neutral">Da agenda</Tag>}
              </div>
              <p className="text-muted">
                {e.occurred_on} {e.note ? `· ${e.note}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={`font-bold text-sm ${
                  e.entry_type === "income" ? "text-success" : "text-primary"
                }`}
              >
                {e.entry_type === "income" ? "+" : "-"}
                {formatEuro(e.amount_cents)}
              </span>
              <button
                onClick={() => handleDelete(e.id)}
                className="grid min-h-11 min-w-11 place-items-center rounded-button text-muted transition hover:bg-danger-bg hover:text-danger"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
        {entries.length === 0 && (
          <p className="p-6 text-center text-xs text-muted">
            Nessun movimento registrato in questo mese.
          </p>
        )}
      </div>
    </div>
  );
}
