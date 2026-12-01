import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import type { ConversationRecord, MessageRecord, Studio } from "../../shared/types";

interface Props {
  studio: Studio;
}

interface SimMessage {
  id: string;
  sender: "client" | "ai" | "system";
  body: string;
  escalated?: boolean;
  usedFallback?: boolean;
  bookingCreated?: { appointmentId: string; serviceName: string; startsAt: string } | null;
}

const QUICK_PROMPTS = [
  "Ciao! Quanto costa la laminazione ciglia e i trattamenti?",
  "Avete posto libero domani per un appuntamento?",
  "Aiuto, mi bruciano gli occhi e sono tutti rossi",
];

function channelLabel(channel: string): string {
  if (channel === "instagram") return "Instagram DM";
  if (channel === "whatsapp") return "WhatsApp";
  return "Simulatore";
}

export default function InboxPage({ studio }: Props) {
  const [tab, setTab] = useState<"inbox" | "simulator">("inbox");

  // Inbox state
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedConv, setSelectedConv] = useState<ConversationRecord | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [within24h, setWithin24h] = useState(true);
  const [replyText, setReplyText] = useState("");
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [sendingReply, setSendingReply] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmClearSim, setConfirmClearSim] = useState(false);
  const [clearingSim, setClearingSim] = useState(false);

  // Simulator state
  const [simUserId, setSimUserId] = useState(() => `sim-${Date.now()}`);
  const [simMessages, setSimMessages] = useState<SimMessage[]>([]);
  const [simInput, setSimInput] = useState("");
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  async function loadConversations(keepSelected = true) {
    setLoadingInbox(true);
    setInboxError(null);
    try {
      const res = await apiFetch<{ conversations: ConversationRecord[] }>("/api/inbox");
      setConversations(res.conversations);
      if (keepSelected && selectedId) {
        const stillExists = res.conversations.some((c) => c.id === selectedId);
        if (stillExists) {
          await loadThread(selectedId);
          return;
        }
      }
      if (res.conversations.length > 0) {
        await loadThread(res.conversations[0].id);
      } else {
        setSelectedId(null);
        setSelectedConv(null);
        setMessages([]);
      }
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : "Errore caricamento inbox");
    } finally {
      setLoadingInbox(false);
    }
  }

  async function loadThread(convId: string) {
    setSelectedId(convId);
    setConfirmDeleteId(null);
    try {
      const res = await apiFetch<{
        conversation: ConversationRecord;
        messages: MessageRecord[];
        within24h: boolean;
      }>(`/api/inbox/${convId}`);
      setSelectedConv(res.conversation);
      setMessages(res.messages);
      setWithin24h(res.within24h);
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : "Errore caricamento chat");
    }
  }

  useEffect(() => {
    loadConversations(false);
  }, []);

  async function handleToggleAi() {
    if (!selectedConv) return;
    const nextPaused = selectedConv.ai_paused !== 1;
    await apiFetch(`/api/inbox/${selectedConv.id}/toggle-ai`, {
      method: "POST",
      body: JSON.stringify({ paused: nextPaused }),
    });
    await loadConversations(true);
  }

  async function handleDeleteConversation(convId: string) {
    setDeletingId(convId);
    setInboxError(null);
    try {
      await apiFetch(`/api/inbox/${convId}`, { method: "DELETE" });
      setConfirmDeleteId(null);
      await loadConversations(false);
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : "Errore eliminazione chat");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleClearSimulator() {
    setClearingSim(true);
    setInboxError(null);
    try {
      await apiFetch("/api/inbox/simulator", { method: "DELETE" });
      setConfirmClearSim(false);
      await loadConversations(true);
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : "Errore pulizia chat di prova");
    } finally {
      setClearingSim(false);
    }
  }

  async function handleSendManualReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedConv || !replyText.trim()) return;
    setSendingReply(true);
    setInboxError(null);
    try {
      await apiFetch(`/api/inbox/${selectedConv.id}/reply`, {
        method: "POST",
        body: JSON.stringify({ text: replyText.trim() }),
      });
      setReplyText("");
      await loadConversations(true);
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : "Invio risposta fallito");
    } finally {
      setSendingReply(false);
    }
  }

  async function sendSimulatedMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || simLoading) return;
    setSimError(null);
    setSimLoading(true);
    const localId = `c-${Date.now()}`;
    setSimMessages((prev) => [...prev, { id: localId, sender: "client", body: trimmed }]);
    setSimInput("");

    try {
      const res = await apiFetch<{
        conversationId: string;
        replied: boolean;
        replyText: string | null;
        escalated: boolean;
        escalationReason: string | null;
        aiPaused: boolean;
        usedFallback?: boolean;
        bookingCreated?: { appointmentId: string; serviceName: string; startsAt: string } | null;
      }>("/api/inbox/simulate", {
        method: "POST",
        body: JSON.stringify({
          externalUserId: simUserId,
          message: trimmed,
        }),
      });

      if (res.replyText) {
        setSimMessages((prev) => [
          ...prev,
          {
            id: `r-${Date.now()}`,
            sender: res.escalated ? "system" : "ai",
            body: res.replyText!,
            escalated: res.escalated,
            usedFallback: res.usedFallback,
            bookingCreated: res.bookingCreated,
          },
        ]);
      } else if (res.aiPaused) {
        setSimMessages((prev) => [
          ...prev,
          {
            id: `p-${Date.now()}`,
            sender: "system",
            body: "AI in pausa su questa conversazione (escalation attiva o takeover manuale).",
            escalated: true,
          },
        ]);
      }
      // Aggiorna la lista inbox in background per trovare la conversazione anche lì
      loadConversations(false).catch(() => {});
    } catch (err) {
      setSimError(err instanceof Error ? err.message : "Errore simulazione");
    } finally {
      setSimLoading(false);
    }
  }

  function resetSimulation() {
    setSimUserId(`sim-${Date.now()}`);
    setSimMessages([]);
    setSimError(null);
  }

  const escalationCount = conversations.filter(
    (c) => c.ai_paused === 1 && Boolean(c.escalation_reason)
  ).length;

  return (
    <div className="space-y-4 min-w-0 max-w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900">
            Inbox & Assistente {studio.assistant_name}
          </h1>
          <p className="text-xs text-slate-500">
            Gestisci chat Instagram, escalation prioritarie e prova {studio.assistant_name} dal vivo
          </p>
        </div>

        <div className="flex w-full sm:w-auto rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab("inbox")}
            className={`flex-1 sm:flex-initial justify-center inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              tab === "inbox" ? "bg-rose-600 text-white" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <MessageCircle className="h-4 w-4" />
            Chat & Escalation
            {escalationCount > 0 && (
              <span className="ml-1 rounded-full bg-amber-300 px-1.5 py-0.5 text-[10px] font-bold text-slate-900">
                {escalationCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab("simulator")}
            className={`flex-1 sm:flex-initial justify-center inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              tab === "simulator"
                ? "bg-rose-600 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Sparkles className="h-4 w-4" />
            Prova {studio.assistant_name}
          </button>
        </div>
      </div>

      {tab === "simulator" ? (
        <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Simulatore DM in tempo reale
              </h2>
              <p className="text-xs text-slate-500">
                Usa il tuo vero listino ({studio.name}) e gli orari configurati in Studio.
              </p>
            </div>
            <button
              type="button"
              onClick={resetSimulation}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Ricomincia simulazione
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={simLoading}
                onClick={() => sendSimulatedMessage(prompt)}
                className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100 disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          <div className="min-h-[260px] max-h-[420px] overflow-y-auto rounded-xl bg-slate-50 p-3 space-y-3">
            {simMessages.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center text-center text-slate-400">
                <Bot className="h-8 w-8 mb-2 text-rose-400" />
                <p className="text-sm font-medium text-slate-600">
                  Scrivi come una cliente su Instagram per testare {studio.assistant_name}
                </p>
                <p className="text-xs mt-1">
                  Puoi usare anche i bottoni rapidi qui sopra (incluso il test guardrail medico).
                </p>
              </div>
            ) : (
              simMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.sender === "client" ? "items-end" : "items-start"
                  }`}
                >
                  <span className="mb-1 text-[10px] font-medium text-slate-500">
                    {msg.sender === "client"
                      ? "Cliente (tu)"
                      : msg.sender === "system"
                      ? "Guardrail / Escalation"
                      : `${studio.assistant_name} (Assistente AI)`}
                  </span>
                  <div
                    className={`max-w-[85%] whitespace-pre-line break-words [overflow-wrap:anywhere] rounded-2xl px-3.5 py-2.5 text-sm ${
                      msg.sender === "client"
                        ? "bg-slate-900 text-white"
                        : msg.sender === "system"
                        ? "border border-red-200 bg-red-50 text-red-900"
                        : "border border-rose-200 bg-white text-slate-800 shadow-sm"
                    }`}
                  >
                    {msg.body}
                  </div>
                  {msg.escalated && (
                    <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-red-700">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      AI messa in pausa automaticamente & titolare avvisata
                    </span>
                  )}
                  {msg.bookingCreated && (
                    <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                      Appuntamento creato in Agenda: {msg.bookingCreated.serviceName}
                    </span>
                  )}
                  {msg.usedFallback && (
                    <span className="mt-0.5 text-[10px] text-slate-400">
                      Risposta generata in modalità listino locale (senza chiave Gemini attiva)
                    </span>
                  )}
                </div>
              ))
            )}
          </div>

          {simError && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{simError}</p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendSimulatedMessage(simInput);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={simInput}
              onChange={(e) => setSimInput(e.target.value)}
              placeholder={`Scrivi un DM a ${studio.assistant_name}...`}
              className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-rose-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={simLoading || !simInput.trim()}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {simLoading ? "..." : "Invia"}
            </button>
          </form>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 min-w-0">
          {/* Lista conversazioni */}
          <div className="md:col-span-5 min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Conversazioni ({conversations.length})
              </h2>
              <div className="flex items-center gap-2">
                {conversations.some((c) => c.channel === "web_sim") &&
                  (confirmClearSim ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={clearingSim}
                        onClick={handleClearSimulator}
                        className="rounded-lg bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        {clearingSim ? "..." : "Conferma"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearSim(false)}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                      >
                        Annulla
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearSim(true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600"
                      title="Elimina tutte le chat di prova del simulatore"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Pulisci test
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() => loadConversations(true)}
                  className="text-xs font-medium text-rose-600 hover:underline"
                >
                  Aggiorna
                </button>
              </div>
            </div>

            {loadingInbox && conversations.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">Caricamento chat...</p>
            ) : conversations.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <MessageCircle className="mx-auto h-7 w-7 text-slate-300" />
                <p className="text-xs text-slate-500">
                  Nessuna chat ancora. Usa il tab{" "}
                  <button
                    type="button"
                    onClick={() => setTab("simulator")}
                    className="font-semibold text-rose-600 underline"
                  >
                    Prova {studio.assistant_name}
                  </button>{" "}
                  per testare subito!
                </p>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[240px] md:max-h-[500px] overflow-y-auto">
                {conversations.map((conv) => {
                  const isSelected = conv.id === selectedId;
                  const isEscalated = conv.ai_paused === 1 && Boolean(conv.escalation_reason);
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => loadThread(conv.id)}
                      className={`w-full min-w-0 overflow-hidden rounded-xl border p-2.5 text-left transition ${
                        isSelected
                          ? "border-rose-300 bg-rose-50/70"
                          : "border-slate-100 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {conv.client_name || conv.external_user_id}
                        </span>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          {channelLabel(conv.channel)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-slate-500">
                        {conv.last_message_body || "Nessun messaggio"}
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        {isEscalated ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                            <AlertTriangle className="h-3 w-3" />
                            Richiede attenzione
                          </span>
                        ) : conv.ai_paused === 1 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            <PauseCircle className="h-3 w-3" />
                            AI in pausa
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            <Bot className="h-3 w-3" />
                            {studio.assistant_name} attiva
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dettaglio thread */}
          <div className="md:col-span-7 min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col min-h-[420px]">
            {inboxError && (
              <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                {inboxError}
              </p>
            )}

            {!selectedConv ? (
              <div className="flex flex-1 items-center justify-center text-xs text-slate-400">
                Seleziona una conversazione per leggere i messaggi e gestire {studio.assistant_name}.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-bold text-slate-900">
                      {selectedConv.client_name || selectedConv.external_user_id}
                    </h3>
                    <p className="truncate text-[11px] text-slate-500">
                      {channelLabel(selectedConv.channel)} • ID {selectedConv.external_user_id}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleToggleAi}
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        selectedConv.ai_paused === 1
                          ? "bg-emerald-600 text-white hover:bg-emerald-700"
                          : "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                      }`}
                    >
                      {selectedConv.ai_paused === 1 ? (
                        <>
                          <PlayCircle className="h-3.5 w-3.5" />
                          Riprendi AI
                        </>
                      ) : (
                        <>
                          <PauseCircle className="h-3.5 w-3.5" />
                          Metti in pausa AI
                        </>
                      )}
                    </button>
                    {confirmDeleteId === selectedConv.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingId === selectedConv.id}
                          onClick={() => handleDeleteConversation(selectedConv.id)}
                          className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {deletingId === selectedConv.id ? "Elimino..." : "Conferma elimina"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="shrink-0 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Annulla
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedConv.id)}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 transition"
                        title="Elimina questa conversazione"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Elimina
                      </button>
                    )}
                  </div>
                </div>

                {selectedConv.escalation_reason && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div className="min-w-0 break-words [overflow-wrap:anywhere]">
                      <strong>Escalation attiva:</strong> {selectedConv.escalation_reason}
                    </div>
                  </div>
                )}

                <div className="my-3 flex-1 max-h-[340px] overflow-y-auto space-y-2.5 rounded-xl bg-slate-50 p-3">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col ${
                        m.sender === "client" ? "items-start" : "items-end"
                      }`}
                    >
                      <span className="mb-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
                        {m.sender === "client" && <User className="h-3 w-3" />}
                        {m.sender === "ai" && <Bot className="h-3 w-3 text-rose-500" />}
                        {m.sender === "client"
                          ? "Cliente"
                          : m.sender === "ai"
                          ? `${studio.assistant_name} (AI)`
                          : m.sender === "owner"
                          ? "Tu (Titolare)"
                          : "Sistema"}
                      </span>
                      <div
                        className={`max-w-[85%] whitespace-pre-line break-words [overflow-wrap:anywhere] rounded-2xl px-3.5 py-2 text-sm ${
                          m.sender === "client"
                            ? "border border-slate-200 bg-white text-slate-800"
                            : m.sender === "owner"
                            ? "bg-slate-900 text-white"
                            : m.sender === "system"
                            ? "border border-red-200 bg-red-50 text-red-900"
                            : "border border-rose-200 bg-rose-50 text-slate-900"
                        }`}
                      >
                        {m.body}
                      </div>
                    </div>
                  ))}
                </div>

                {selectedConv.channel === "instagram" && !within24h && (
                  <p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                    Finestra 24h Meta Instagram scaduta: non è consentito inviare nuovi DM finché la cliente non scrive di nuovo.
                  </p>
                )}

                <form onSubmit={handleSendManualReply} className="flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    disabled={selectedConv.channel === "instagram" && !within24h}
                    placeholder="Rispondi manualmente (mette in pausa l'AI per 2 ore)..."
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-rose-500 focus:outline-none disabled:bg-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={
                      sendingReply ||
                      !replyText.trim() ||
                      (selectedConv.channel === "instagram" && !within24h)
                    }
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    Invia
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
