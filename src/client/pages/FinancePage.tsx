import React, { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2, ShieldCheck, MessageSquare, Receipt } from "lucide-react";
import { apiFetch, formatEuro } from "../lib/api";
import type { FinanceEntry, PilotDashboardMetrics } from "../../shared/types";
import { toLocalDateInput } from "../../shared/date";
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Metric,
  Modal,
  PageHeader,
  Progress,
  SegmentedControl,
  SelectField,
  Tag,
  TextField,
} from "../components/ui";

function defaultDateForPeriod(periodYm: string): string {
  const today = toLocalDateInput(new Date());
  return today.startsWith(periodYm) ? today : `${periodYm}-01`;
}

export default function FinancePage() {
  const [period, setPeriod] = useState(() => toLocalDateInput(new Date()).slice(0, 7));
  const [metrics, setMetrics] = useState<PilotDashboardMetrics | null>(null);
  const [entries, setEntries] = useState<FinanceEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all");

  const [entryType, setEntryType] = useState<"income" | "expense">("expense");
  const [amountEur, setAmountEur] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [category, setCategory] = useState("Materiali / Colle");
  const [occurredOn, setOccurredOn] = useState(() => defaultDateForPeriod(toLocalDateInput(new Date()).slice(0, 7)));
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const [editingEntry, setEditingEntry] = useState<FinanceEntry | null>(null);
  const [editType, setEditType] = useState<"income" | "expense">("expense");
  const [editAmountEur, setEditAmountEur] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editOccurredOn, setEditOccurredOn] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<FinanceEntry | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function loadFinance(ym = period) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ entries: FinanceEntry[]; metrics: PilotDashboardMetrics }>(
        `/api/finance?period=${encodeURIComponent(ym)}`
      );
      setEntries(res.entries);
      setMetrics(res.metrics);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossibile caricare i movimenti del mese.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setOccurredOn(defaultDateForPeriod(period));
    loadFinance(period);
  }, [period]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setAmountError(null);
    const euros = parseFloat(amountEur.replace(",", "."));
    if (!Number.isFinite(euros) || euros <= 0) {
      setAmountError("Inserisci un importo valido maggiore di 0 €.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) {
      setError("Seleziona una data valida per il movimento.");
      return;
    }
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossibile salvare il movimento.");
    } finally {
      setSaving(false);
    }
  }

  function openEditModal(entry: FinanceEntry) {
    setEditingEntry(entry);
    setEditType(entry.entry_type);
    setEditAmountEur((entry.amount_cents / 100).toFixed(entry.amount_cents % 100 === 0 ? 0 : 2));
    setEditCategory(entry.category);
    setEditOccurredOn(entry.occurred_on);
    setEditNote(entry.note || "");
    setEditError(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEntry) return;
    setEditError(null);
    const euros = parseFloat(editAmountEur.replace(",", "."));
    if (!Number.isFinite(euros) || euros <= 0) {
      setEditError("Inserisci un importo valido maggiore di 0 €.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editOccurredOn)) {
      setEditError("Inserisci una data valida.");
      return;
    }
    setSavingEdit(true);
    try {
      await apiFetch(`/api/finance/${editingEntry.id}`, {
        method: "PUT",
        body: JSON.stringify({
          entry_type: editType,
          amount_cents: Math.round(euros * 100),
          category: editCategory,
          occurred_on: editOccurredOn,
          note: editNote || null,
        }),
      });
      setEditingEntry(null);
      await loadFinance(period);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Impossibile aggiornare il movimento.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    setError(null);
    try {
      await apiFetch(`/api/finance/${id}`, { method: "DELETE" });
      setConfirmDeleteEntry(null);
      await loadFinance(period);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossibile eliminare il movimento.");
    } finally {
      setDeletingId(null);
    }
  }

  const filteredEntries = useMemo(
    () => (typeFilter === "all" ? entries : entries.filter((e) => e.entry_type === typeFilter)),
    [entries, typeFilter]
  );

  const maxBar = Math.max(metrics?.income_cents || 1, metrics?.expense_cents || 1, 1);
  const waPct = metrics
    ? Math.round((metrics.wa_utility_sent / Math.max(1, metrics.monthly_wa_reminder_cap)) * 100)
    : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <PageHeader
          eyebrow="Mese selezionato"
          title="Entrate, Uscite e KPI"
          description="Riepilogo personale non fiscale (per la fiscalità resta il tuo commercialista)."
        />
        <div className="sm:w-48">
          <TextField
            label="Mese"
            type="month"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-danger/30 bg-danger-bg px-4 py-3 text-xs text-danger"
        >
          <span>{error}</span>
          <Button variant="danger" onClick={() => loadFinance(period)} className="px-3 py-1.5 text-xs">
            Riprova
          </Button>
        </div>
      )}

      {metrics && (
        <div className={`space-y-4 transition-opacity ${loading ? "opacity-60" : ""}`}>
          {/* KPI Anti-Buca */}
          <Card tone="hero" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blush">
                <ShieldCheck className="w-4 h-4" />
                Risultati Anti-Buca
              </span>
              <span className="text-xs bg-card/15 px-2.5 py-0.5 rounded-full tabular-nums">
                Media buche iniziale: {metrics.baseline_no_show_rate_pct}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-1">
                <Metric
                  onHero
                  label="Valore salvato stimato"
                  value={formatEuro(metrics.estimated_saved_cents)}
                  className="tabular-nums"
                />
              </div>
              <Metric
                onHero
                label="Tasso buche attuale"
                value={`${metrics.no_show_rate_pct}%`}
                className="tabular-nums"
              />
              <Metric
                onHero
                label="Conferme WA"
                value={metrics.confirmed_count}
                className="tabular-nums"
              />
            </div>
            <p className="text-xs text-blush/90">
              Stima basata sugli appuntamenti recuperati rispetto alla media iniziale del{" "}
              {metrics.baseline_no_show_rate_pct}%.
            </p>
            <div className="pt-2 border-t border-white/15 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-blush">
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="w-3.5 h-3.5" />
                  Promemoria WhatsApp usati questo mese
                </span>
                <span className="font-semibold tabular-nums">
                  {metrics.wa_utility_sent} / {metrics.monthly_wa_reminder_cap}
                </span>
              </div>
              <div className={waPct >= 80 ? "ring-2 ring-warning rounded-full" : ""}>
                <Progress
                  value={waPct}
                  label="Promemoria WhatsApp usati questo mese"
                />
              </div>
              {waPct >= 80 && (
                <p className="text-xs font-medium text-warning-bg">
                  Attenzione: hai utilizzato oltre l&apos;80% del limite mensile di promemoria WhatsApp.
                </p>
              )}
            </div>
          </Card>

          {/* Riepilogo Entrate vs Uscite */}
          <Card className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 text-center sm:grid-cols-3">
              <div className="p-3 rounded-card bg-success-bg">
                <p className="text-[11px] text-success font-medium">Entrate</p>
                <p className="text-base font-bold text-success tabular-nums">
                  {formatEuro(metrics.income_cents)}
                </p>
              </div>
              <div className="p-3 rounded-card bg-danger-bg">
                <p className="text-[11px] text-danger font-medium">Uscite</p>
                <p className="text-base font-bold text-danger tabular-nums">
                  {formatEuro(metrics.expense_cents)}
                </p>
              </div>
              <div className="col-span-2 p-3 rounded-card bg-neutral-bg sm:col-span-1">
                <p className="text-[11px] text-muted font-medium">Saldo mese</p>
                <p className="text-base font-bold text-ink tabular-nums">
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
          </Card>
        </div>
      )}

      {/* Aggiungi movimento */}
      <Card>
        <form onSubmit={handleAdd} className="space-y-3">
          <h2 className="text-sm font-bold text-ink">Registra entrata o spesa</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <SelectField
              label="Tipo movimento"
              value={entryType}
              onChange={(e) => {
                const t = e.target.value as "income" | "expense";
                setEntryType(t);
                setCategory(t === "income" ? "Trattamento" : "Materiali / Colle");
              }}
            >
              <option value="expense">Uscita (-)</option>
              <option value="income">Entrata (+)</option>
            </SelectField>
            <TextField
              label="Importo (€) *"
              type="text"
              inputMode="decimal"
              required
              value={amountEur}
              error={amountError ?? undefined}
              onChange={(e) => {
                setAmountEur(e.target.value);
                if (amountError) setAmountError(null);
              }}
              placeholder="Es. 35"
            />
            <TextField
              label="Data *"
              type="date"
              required
              value={occurredOn}
              onChange={(e) => setOccurredOn(e.target.value)}
            />
            <TextField
              label="Categoria"
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Es. Materiali / Colle"
            />
            <TextField
              label="Nota (opzionale)"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Dettaglio rapido"
            />
          </div>
          <Button type="submit" variant="primary" disabled={saving} className="text-xs">
            <Plus className="w-4 h-4" />
            {saving ? "Salvataggio..." : "Aggiungi movimento"}
          </Button>
        </form>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-ink">Movimenti del mese</h2>
        <SegmentedControl
          label="Filtra movimenti"
          value={typeFilter}
          onChange={setTypeFilter}
          options={[
            { value: "all", label: `Tutte (${entries.length})` },
            { value: "income", label: "Entrate" },
            { value: "expense", label: "Uscite" },
          ]}
        />
      </div>

      {/* Storico movimenti */}
      <Card className={`p-0 sm:p-0 divide-y divide-line overflow-hidden ${loading ? "opacity-60" : ""}`}>
        {filteredEntries.map((e) => (
          <div key={e.id} className="p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-ink">{e.category}</p>
                {e.appointment_id && <Tag tone="neutral">Da agenda</Tag>}
              </div>
              <p className="text-muted">
                {e.occurred_on} {e.note ? `· ${e.note}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`font-bold text-sm tabular-nums mr-1 ${
                  e.entry_type === "income" ? "text-success" : "text-primary"
                }`}
              >
                {e.entry_type === "income" ? "+" : "-"}
                {formatEuro(e.amount_cents)}
              </span>
              <button
                type="button"
                aria-label={`Modifica movimento ${e.category}`}
                onClick={() => openEditModal(e)}
                className="grid min-h-11 min-w-11 place-items-center rounded-button text-muted transition hover:bg-neutral-bg hover:text-ink"
              >
                <Pencil className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Elimina movimento ${e.category}`}
                onClick={() => setConfirmDeleteEntry(e)}
                className="grid min-h-11 min-w-11 place-items-center rounded-button text-muted transition hover:bg-danger-bg hover:text-danger"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
        {filteredEntries.length === 0 && (
          <EmptyState
            icon={Receipt}
            title="Nessun movimento in questa vista"
            description="Registra una spesa o completa un appuntamento in agenda per vedere il riepilogo qui."
          />
        )}
      </Card>

      <Modal
        open={Boolean(editingEntry)}
        onClose={() => setEditingEntry(null)}
        title="Modifica movimento"
      >
        <form onSubmit={handleSaveEdit} className="space-y-3">
          {editError && (
            <p role="alert" className="rounded-card bg-danger-bg border border-danger/30 px-3 py-2 text-xs text-danger">
              {editError}
            </p>
          )}
          <SelectField
            label="Tipo movimento"
            value={editType}
            onChange={(e) => setEditType(e.target.value as "income" | "expense")}
          >
            <option value="expense">Uscita (-)</option>
            <option value="income">Entrata (+)</option>
          </SelectField>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Importo (€) *"
              type="text"
              inputMode="decimal"
              required
              value={editAmountEur}
              onChange={(e) => setEditAmountEur(e.target.value)}
            />
            <TextField
              label="Data *"
              type="date"
              required
              value={editOccurredOn}
              onChange={(e) => setEditOccurredOn(e.target.value)}
            />
          </div>
          <TextField
            label="Categoria"
            type="text"
            value={editCategory}
            onChange={(e) => setEditCategory(e.target.value)}
          />
          <TextField
            label="Nota"
            type="text"
            value={editNote}
            onChange={(e) => setEditNote(e.target.value)}
          />
          <div className="flex flex-col-reverse sm:flex-row gap-2 pt-1">
            <Button variant="neutral" onClick={() => setEditingEntry(null)} className="flex-1 text-xs">
              Annulla
            </Button>
            <Button type="submit" variant="primary" disabled={savingEdit} className="flex-1 text-xs">
              {savingEdit ? "Salvataggio..." : "Salva modifiche"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDeleteEntry)}
        loading={Boolean(deletingId)}
        tone="danger"
        title="Eliminare il movimento?"
        message={
          confirmDeleteEntry?.appointment_id
            ? `Eliminare "${confirmDeleteEntry.category}" (${formatEuro(confirmDeleteEntry.amount_cents)})? Nota: questo movimento è stato registrato automaticamente dall'agenda.`
            : `Eliminare definitivamente "${confirmDeleteEntry?.category ?? ""}" (${confirmDeleteEntry ? formatEuro(confirmDeleteEntry.amount_cents) : ""})?`
        }
        confirmLabel="Elimina movimento"
        onCancel={() => setConfirmDeleteEntry(null)}
        onConfirm={() => confirmDeleteEntry && handleDelete(confirmDeleteEntry.id)}
      />
    </div>
  );
}
